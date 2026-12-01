/**
 * Shared TRON AI Voice Playback Controller & State Machine Helpers.
 *
 * Responsibilities:
 * - Guarantee single active playback (no overlapping Audio or SpeechSynthesis instances)
 * - Revoke owned `blob:` URLs cleanly on replace/dispose (prevents memory leaks)
 * - Preserve last playable audio URL for no-cost replay (avoids duplicate TTS calls)
 * - Handle mobile/Safari autoplay rejections (`NotAllowedError`) cleanly for tap-to-play recovery
 * - Provide explicit AudioContext gesture unlock for iOS Safari / Android Chrome
 */

import { stopBrowserSpeechFallback } from './browserSpeechFallback';

export type CanonicalVoiceStage =
  | 'IDLE'
  | 'RECORDING'
  | 'TRANSCRIBING'
  | 'THINKING'
  | 'SYNTHESIZING'
  | 'SPEAKING'
  | 'READY'
  | 'ERROR';

export interface PlayAudioOptions {
  /** Whether the controller owns this `blob:` URL and should revoke it when replaced. */
  isBlobUrl?: boolean;
  /** Keep URL stored for replay after completion. */
  retainForReplay?: boolean;
  onStart?: () => void;
  onEnded?: () => void;
  onAutoplayBlocked?: () => void;
  onError?: (err: Error) => void;
}

export type PlayAudioOutcome = 'playing' | 'blocked' | 'error' | 'superseded';

export class TronAudioPlayer {
  private audio: HTMLAudioElement | null = null;
  private ownedBlobUrl: string | null = null;
  private lastPlayableUrl: string | null = null;
  private lastUrlIsBlob = false;
  private generation = 0;
  private muted = false;
  private unlockContext: AudioContext | null = null;

  get currentGeneration(): number {
    return this.generation;
  }

  get hasReplayableAudio(): boolean {
    return Boolean(this.lastPlayableUrl);
  }

  get replayUrl(): string | null {
    return this.lastPlayableUrl;
  }

  /**
   * Call synchronously inside a user click/tap handler so subsequent async
   * audio playback succeeds on iOS Safari / Android Chrome.
   */
  unlockOnUserGesture(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      if (!this.unlockContext || this.unlockContext.state === 'closed') {
        this.unlockContext = new AudioCtx();
      }
      if (this.unlockContext.state === 'suspended') {
        void this.unlockContext.resume().catch(() => {});
      }
    } catch {
      // Ignore environments without AudioContext unlock capability
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.audio) {
      this.audio.muted = muted;
      if (muted) {
        try {
          this.audio.pause();
        } catch {
          // ignore
        }
      }
    }
    if (muted) {
      stopBrowserSpeechFallback();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  /**
   * Stop any active HTMLAudioElement or browser SpeechSynthesis playback.
   * Optionally keeps the last replay URL unless `clearReplay` is true.
   */
  stop(options?: { clearReplay?: boolean; invalidateGeneration?: boolean }): void {
    if (options?.invalidateGeneration !== false) {
      this.generation += 1;
    }
    stopBrowserSpeechFallback();

    if (this.audio) {
      this.audio.onended = null;
      this.audio.onerror = null;
      this.audio.onplay = null;
      try {
        this.audio.pause();
        this.audio.currentTime = 0;
      } catch {
        // ignore
      }
      this.audio = null;
    }

    if (options?.clearReplay) {
      this.revokeOwnedBlob();
      this.lastPlayableUrl = null;
      this.lastUrlIsBlob = false;
    }
  }

  /**
   * Play a server audio URL or `blob:` URL, enforcing single-active audio.
   */
  async playUrl(url: string, options: PlayAudioOptions = {}): Promise<PlayAudioOutcome> {
    const cleanUrl = (url || '').trim();
    if (!cleanUrl) {
      return 'error';
    }

    const retain = options.retainForReplay !== false;
    const prevOwnedBlob = this.ownedBlobUrl;
    const nextIsBlob = Boolean(options.isBlobUrl || cleanUrl.startsWith('blob:'));

    // Stop previous audio first without revoking if we're playing the exact same blob URL
    this.stop({ clearReplay: false });
    const myGen = this.generation;

    if (prevOwnedBlob && prevOwnedBlob !== cleanUrl) {
      try {
        URL.revokeObjectURL(prevOwnedBlob);
      } catch {
        // ignore
      }
      if (this.ownedBlobUrl === prevOwnedBlob) {
        this.ownedBlobUrl = null;
      }
    }

    if (nextIsBlob) {
      this.ownedBlobUrl = cleanUrl;
    }
    if (retain) {
      this.lastPlayableUrl = cleanUrl;
      this.lastUrlIsBlob = nextIsBlob;
    }

    if (this.muted) {
      options.onEnded?.();
      return 'playing';
    }

    const audio = new Audio(cleanUrl);
    audio.preload = 'auto';
    audio.muted = this.muted;
    this.audio = audio;

    let endedOrErrored = false;

    audio.onended = () => {
      if (endedOrErrored) return;
      endedOrErrored = true;
      if (this.audio === audio) {
        this.audio = null;
      }
      if (this.generation !== myGen) return;
      options.onEnded?.();
    };

    audio.onerror = () => {
      if (endedOrErrored) return;
      endedOrErrored = true;
      if (this.audio === audio) {
        this.audio = null;
      }
      if (this.generation !== myGen) return;
      // Clear cached replay URL if it failed (e.g. expired 404 clip)
      if (this.lastPlayableUrl === cleanUrl) {
        this.lastPlayableUrl = null;
      }
      options.onError?.(new Error('Audio clip could not be loaded or has expired'));
    };

    try {
      await audio.play();
      if (this.generation !== myGen) {
        try {
          audio.pause();
        } catch {
          // ignore
        }
        return 'superseded';
      }
      options.onStart?.();
      return 'playing';
    } catch (err: unknown) {
      if (this.generation !== myGen) {
        return 'superseded';
      }
      const errName = ((err as { name?: string })?.name || '').toLowerCase();
      const errMsg = ((err as { message?: string })?.message || '').toLowerCase();
      const isAutoplayBlock =
        errName === 'notallowederror' ||
        errMsg.includes('interact with the document') ||
        errMsg.includes('user didn') ||
        errMsg.includes('autoplay');

      if (isAutoplayBlock) {
        // Keep `this.audio` and `lastPlayableUrl` ready for explicit tap-to-play recovery
        options.onAutoplayBlocked?.();
        return 'blocked';
      }

      if (this.audio === audio) {
        this.audio = null;
      }
      if (this.lastPlayableUrl === cleanUrl) {
        this.lastPlayableUrl = null;
      }
      options.onError?.(err instanceof Error ? err : new Error(String(err)));
      return 'error';
    }
  }

  /**
   * Resume a blocked audio element or replay the cached clip URL without regenerating TTS.
   */
  async replayLast(options: Omit<PlayAudioOptions, 'isBlobUrl' | 'retainForReplay'> = {}): Promise<PlayAudioOutcome> {
    if (this.audio && !this.muted) {
      const myGen = this.generation;
      this.audio.onended = () => {
        if (this.audio) this.audio = null;
        if (this.generation !== myGen) return;
        options.onEnded?.();
      };
      this.audio.onerror = () => {
        if (this.audio) this.audio = null;
        if (this.generation !== myGen) return;
        this.lastPlayableUrl = null;
        options.onError?.(new Error('Audio replay failed'));
      };
      try {
        this.audio.currentTime = 0;
        await this.audio.play();
        if (this.generation !== myGen) return 'superseded';
        options.onStart?.();
        return 'playing';
      } catch (err) {
        const name = ((err as { name?: string })?.name || '').toLowerCase();
        if (name === 'notallowederror') {
          options.onAutoplayBlocked?.();
          return 'blocked';
        }
      }
    }

    if (!this.lastPlayableUrl) {
      return 'error';
    }

    return this.playUrl(this.lastPlayableUrl, {
      ...options,
      isBlobUrl: this.lastUrlIsBlob,
      retainForReplay: true,
    });
  }

  private revokeOwnedBlob(): void {
    if (this.ownedBlobUrl) {
      try {
        URL.revokeObjectURL(this.ownedBlobUrl);
      } catch {
        // ignore
      }
      this.ownedBlobUrl = null;
    }
  }

  dispose(): void {
    this.stop({ clearReplay: true });
    if (this.unlockContext) {
      try {
        if (this.unlockContext.state !== 'closed') {
          void this.unlockContext.close();
        }
      } catch {
        // ignore
      }
      this.unlockContext = null;
    }
  }
}

export function normalizeVoiceLanguage(language?: string | null): 'en' | 'ja' {
  const clean = (language || '').trim().toLowerCase();
  if (clean === 'ja' || clean === 'jp' || clean === 'japanese' || clean === 'ja-jp' || clean === '日本語') {
    return 'ja';
  }
  return 'en';
}
