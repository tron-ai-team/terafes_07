/**
 * Shared TRON AI Microphone & Audio Recording Engine.
 *
 * Cross-browser support:
 * - Chrome / Edge Desktop & Android Chrome: audio/webm;codecs=opus -> audio/webm
 * - iPhone / iPad Safari: audio/mp4;codecs=mp4a.40.2 -> audio/mp4
 * - Firefox / fallback: audio/ogg;codecs=opus -> audio/wav (resampled PCM)
 *
 * Guarantees:
 * - Awaits MediaRecorder `onstop` + final `ondataavailable` BEFORE stopping MediaStream tracks
 * - Consistent MIME type and file extension for multipart uploads
 * - Empty recording & upload size (>10MB) validation
 * - Deterministic cleanup of streams, timers, AudioContext, and event handlers
 */

export const MAX_RECORDING_BYTES = 10 * 1024 * 1024; // 10MB backend limit
export const MIN_RECORDING_BYTES = 64; // empty/header-only guard
export const TARGET_WAV_SAMPLE_RATE = 16000;
const STOP_FINALIZE_TIMEOUT_MS = 2500;

export type MicrophoneErrorCode =
  | 'not_supported'
  | 'insecure_context'
  | 'permission_denied'
  | 'not_found'
  | 'device_busy'
  | 'already_recording'
  | 'empty_recording'
  | 'recording_too_large'
  | 'unknown';

export class MicrophoneAccessError extends Error {
  readonly code: MicrophoneErrorCode;

  constructor(code: MicrophoneErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = 'MicrophoneAccessError';
    this.code = code;
    if (cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = cause;
    }
  }
}

export interface AudioFormatInfo {
  mimeType: string;
  normalizedMime: string;
  extension: string;
}

export interface AudioRecordingResult {
  blob: Blob;
  mimeType: string;
  extension: string;
  durationSeconds: number;
}

const MIME_CANDIDATES: ReadonlyArray<AudioFormatInfo> = [
  { mimeType: 'audio/webm;codecs=opus', normalizedMime: 'audio/webm', extension: 'webm' },
  { mimeType: 'audio/webm', normalizedMime: 'audio/webm', extension: 'webm' },
  { mimeType: 'audio/mp4;codecs=mp4a.40.2', normalizedMime: 'audio/mp4', extension: 'mp4' },
  { mimeType: 'audio/mp4', normalizedMime: 'audio/mp4', extension: 'mp4' },
  { mimeType: 'audio/ogg;codecs=opus', normalizedMime: 'audio/ogg', extension: 'ogg' },
  { mimeType: 'audio/ogg', normalizedMime: 'audio/ogg', extension: 'ogg' },
  { mimeType: 'audio/wav', normalizedMime: 'audio/wav', extension: 'wav' },
];

export function normalizeAudioMimeType(mimeType?: string | null): string {
  const raw = (mimeType || '').trim().toLowerCase();
  if (!raw) return 'audio/webm';
  const semi = raw.indexOf(';');
  return (semi >= 0 ? raw.slice(0, semi) : raw).trim() || 'audio/webm';
}

export function getAudioExtensionForMimeType(mimeType?: string | null): string {
  const normalized = normalizeAudioMimeType(mimeType);
  if (normalized.includes('mp4') || normalized.includes('m4a') || normalized.includes('aac')) {
    return 'mp4';
  }
  if (normalized.includes('ogg') || normalized.includes('opus')) {
    return 'ogg';
  }
  if (normalized.includes('wav')) {
    return 'wav';
  }
  if (normalized.includes('mpeg') || normalized.includes('mp3')) {
    return 'mp3';
  }
  if (normalized.includes('flac')) {
    return 'flac';
  }
  return 'webm';
}

export function getSupportedAudioFormat(): AudioFormatInfo | null {
  if (typeof MediaRecorder === 'undefined') {
    return null;
  }
  const hasIsTypeSupported = typeof MediaRecorder.isTypeSupported === 'function';
  if (!hasIsTypeSupported) {
    return { mimeType: '', normalizedMime: 'audio/webm', extension: 'webm' };
  }
  for (const candidate of MIME_CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
        return candidate;
      }
    } catch {
      // Safari/older engines may throw on specific codec query strings
    }
  }
  return { mimeType: '', normalizedMime: 'audio/webm', extension: 'webm' };
}

export function isMicrophoneSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices) &&
    typeof navigator.mediaDevices.getUserMedia === 'function'
  );
}

export function classifyMicrophoneError(err: unknown): MicrophoneAccessError {
  if (err instanceof MicrophoneAccessError) {
    return err;
  }
  const e = err as { name?: string; message?: string } | undefined;
  const name = (e?.name || '').toLowerCase();
  const msg = (e?.message || '').toLowerCase();

  if (
    name === 'notallowederror' ||
    name === 'permissiondeniederror' ||
    name === 'securityerror' ||
    msg.includes('permission') ||
    msg.includes('denied')
  ) {
    return new MicrophoneAccessError(
      'permission_denied',
      'Microphone permission was denied. Please allow microphone access in browser settings or type your message.',
      err
    );
  }
  if (
    name === 'notfounderror' ||
    name === 'devicesnotfounderror' ||
    msg.includes('requested device not found')
  ) {
    return new MicrophoneAccessError(
      'not_found',
      'No microphone was detected on this device. Connect a microphone or type your message.',
      err
    );
  }
  if (
    name === 'notreadableerror' ||
    name === 'trackstarterror' ||
    name === 'aborterror'
  ) {
    return new MicrophoneAccessError(
      'device_busy',
      'Microphone is busy or unavailable in another app. Close other audio apps and retry.',
      err
    );
  }
  if (name === 'notsupportederror' || name === 'typeerror') {
    return new MicrophoneAccessError(
      'not_supported',
      'Voice recording is not supported in this browser.',
      err
    );
  }
  return new MicrophoneAccessError(
    'unknown',
    e?.message || 'Unable to access microphone.',
    err
  );
}

export class TronAudioRecorder {
  private mediaStream: MediaStream | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private chosenFormat: AudioFormatInfo | null = null;
  private audioChunks: Blob[] = [];
  private audioContext: AudioContext | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private inputNode: MediaStreamAudioSourceNode | null = null;
  private pcmSamples: Float32Array[] = [];
  private actualPcmSampleRate = TARGET_WAV_SAMPLE_RATE;
  private startTime = 0;
  private isRecording = false;
  private isReleased = false;
  private stopPromise: Promise<AudioRecordingResult> | null = null;
  private maxDurationTimer: ReturnType<typeof setTimeout> | null = null;

  get active(): boolean {
    return this.isRecording;
  }

  getMimeType(): string {
    if (this.mediaRecorder?.mimeType) {
      return normalizeAudioMimeType(this.mediaRecorder.mimeType);
    }
    if (this.chosenFormat?.normalizedMime) {
      return this.chosenFormat.normalizedMime;
    }
    return 'audio/wav';
  }

  async start(options?: {
    maxDurationMs?: number;
    onMaxDuration?: () => void;
    onError?: (err: MicrophoneAccessError) => void;
  }): Promise<MediaStream> {
    if (this.isRecording || this.mediaStream) {
      throw new MicrophoneAccessError('already_recording', 'Recording is already in progress.');
    }
    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      throw new MicrophoneAccessError(
        'insecure_context',
        'Microphone access requires an HTTPS secure context.'
      );
    }
    if (!isMicrophoneSupported()) {
      throw new MicrophoneAccessError(
        'not_supported',
        'Voice recording is unavailable in this browser.'
      );
    }

    this.isReleased = false;
    this.pcmSamples = [];
    this.audioChunks = [];
    this.stopPromise = null;
    this.startTime = Date.now();

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      throw classifyMicrophoneError(err);
    }

    // If release() was called while awaiting getUserMedia(), stop tracks immediately
    if (this.isReleased) {
      stream.getTracks().forEach((t) => t.stop());
      throw new MicrophoneAccessError('unknown', 'Recording session was cancelled before microphone opened.');
    }

    this.mediaStream = stream;
    this.isRecording = true;

    const format = getSupportedAudioFormat();
    this.chosenFormat = format;

    let mediaRecorderStarted = false;
    if (typeof MediaRecorder !== 'undefined') {
      try {
        const recorder =
          format && format.mimeType
            ? new MediaRecorder(stream, { mimeType: format.mimeType })
            : new MediaRecorder(stream);

        this.mediaRecorder = recorder;
        recorder.ondataavailable = (event: BlobEvent) => {
          if (event.data && event.data.size > 0) {
            this.audioChunks.push(event.data);
          }
        };
        recorder.onerror = (event: Event) => {
          const recErr = (event as unknown as { error?: unknown })?.error;
          options?.onError?.(classifyMicrophoneError(recErr));
        };
        recorder.start(250);
        mediaRecorderStarted = true;
      } catch {
        this.mediaRecorder = null;
      }
    }

    // Only fall back to AudioContext PCM capture when MediaRecorder could not start
    if (!mediaRecorderStarted) {
      try {
        await this.startPcmCapture(stream);
      } catch (pcmErr) {
        this.release();
        throw classifyMicrophoneError(pcmErr);
      }
    }

    if (options?.maxDurationMs && options.maxDurationMs > 0 && options.onMaxDuration) {
      this.clearMaxDurationTimer();
      this.maxDurationTimer = setTimeout(() => {
        if (this.isRecording) {
          options.onMaxDuration?.();
        }
      }, options.maxDurationMs);
    }

    return stream;
  }

  private async startPcmCapture(stream: MediaStream): Promise<void> {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      throw new MicrophoneAccessError('not_supported', 'AudioContext is unavailable in this browser.');
    }
    const ctx = new AudioCtx();
    this.audioContext = ctx;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    this.actualPcmSampleRate = ctx.sampleRate || TARGET_WAV_SAMPLE_RATE;

    const source = ctx.createMediaStreamSource(stream);
    this.inputNode = source;
    const processor = ctx.createScriptProcessor(4096, 1, 1);
    this.processorNode = processor;

    processor.onaudioprocess = (event: AudioProcessingEvent) => {
      if (!this.isRecording) return;
      const inputData = event.inputBuffer.getChannelData(0);
      this.pcmSamples.push(new Float32Array(inputData));
    };

    source.connect(processor);
    processor.connect(ctx.destination);
  }

  async stop(): Promise<AudioRecordingResult> {
    if (this.stopPromise) {
      return this.stopPromise;
    }
    this.stopPromise = this.performStop();
    return this.stopPromise;
  }

  private async performStop(): Promise<AudioRecordingResult> {
    this.isRecording = false;
    this.clearMaxDurationTimer();
    const durationSeconds = Math.max(0.05, (Date.now() - this.startTime) / 1000);

    try {
      // 1. Await MediaRecorder onstop + final chunk flush BEFORE stopping MediaStream tracks
      const recorder = this.mediaRecorder;
      if (recorder) {
        if (recorder.state !== 'inactive') {
          await new Promise<void>((resolve) => {
            let settled = false;
            const finish = () => {
              if (settled) return;
              settled = true;
              clearTimeout(safetyTimer);
              resolve();
            };

            const safetyTimer = setTimeout(finish, STOP_FINALIZE_TIMEOUT_MS);
            const prevOnStop = recorder.onstop;
            const prevOnError = recorder.onerror;

            recorder.onstop = (ev: Event) => {
              try {
                prevOnStop?.call(recorder, ev);
              } finally {
                finish();
              }
            };
            recorder.onerror = (ev: Event) => {
              try {
                prevOnError?.call(recorder, ev as ErrorEvent);
              } finally {
                finish();
              }
            };

            try {
              if (recorder.state === 'recording' && typeof recorder.requestData === 'function') {
                try {
                  recorder.requestData();
                } catch {
                  // Safari can throw InvalidStateError on requestData right before stop
                }
              }
              recorder.stop();
            } catch {
              finish();
            }
          });
        }
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.onerror = null;
      }

      // 2. Teardown PCM fallback nodes if used
      await this.teardownPcmNodes();

      // 3. Stop MediaStream tracks only after recording finalization completed
      this.stopMediaStream();

      // 4. Construct consistent Blob + MIME + extension
      if (this.audioChunks.length > 0) {
        const rawType =
          recorder?.mimeType ||
          this.audioChunks[0]?.type ||
          this.chosenFormat?.mimeType ||
          'audio/webm';
        const normalizedMime = normalizeAudioMimeType(rawType);
        const extension = getAudioExtensionForMimeType(normalizedMime);
        const blob = new Blob(this.audioChunks, { type: normalizedMime });
        this.audioChunks = [];
        this.mediaRecorder = null;

        this.validateResultBlob(blob);
        return { blob, mimeType: normalizedMime, extension, durationSeconds };
      }

      if (this.pcmSamples.length > 0) {
        const wavBlob = this.buildResampledWavBlob();
        this.pcmSamples = [];
        this.mediaRecorder = null;
        this.validateResultBlob(wavBlob);
        return {
          blob: wavBlob,
          mimeType: 'audio/wav',
          extension: 'wav',
          durationSeconds,
        };
      }

      this.mediaRecorder = null;
      throw new MicrophoneAccessError(
        'empty_recording',
        'No audio data was captured. Please check your microphone and speak clearly.'
      );
    } catch (err) {
      this.stopMediaStream();
      this.audioChunks = [];
      this.pcmSamples = [];
      this.mediaRecorder = null;
      throw err instanceof MicrophoneAccessError ? err : classifyMicrophoneError(err);
    }
  }

  private validateResultBlob(blob: Blob): void {
    if (!blob || blob.size < MIN_RECORDING_BYTES) {
      throw new MicrophoneAccessError(
        'empty_recording',
        'Recorded audio was empty. Please speak into the microphone and try again.'
      );
    }
    if (blob.size > MAX_RECORDING_BYTES) {
      throw new MicrophoneAccessError(
        'recording_too_large',
        'Recording exceeded the 10MB upload limit. Please keep answers concise.'
      );
    }
  }

  private buildResampledWavBlob(): Blob {
    const totalLength = this.pcmSamples.reduce((acc, curr) => acc + curr.length, 0);
    const merged = new Float32Array(totalLength);
    let offset = 0;
    for (const chunk of this.pcmSamples) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }
    const resampled = resampleLinear(merged, this.actualPcmSampleRate, TARGET_WAV_SAMPLE_RATE);
    return encodePcmToWav(resampled, TARGET_WAV_SAMPLE_RATE);
  }

  private async teardownPcmNodes(): Promise<void> {
    if (this.processorNode) {
      this.processorNode.onaudioprocess = null;
      try {
        this.processorNode.disconnect();
      } catch {
        // ignore
      }
      this.processorNode = null;
    }
    if (this.inputNode) {
      try {
        this.inputNode.disconnect();
      } catch {
        // ignore
      }
      this.inputNode = null;
    }
    if (this.audioContext) {
      try {
        if (this.audioContext.state !== 'closed') {
          await this.audioContext.close();
        }
      } catch {
        // ignore
      }
      this.audioContext = null;
    }
  }

  private stopMediaStream(): void {
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      this.mediaStream = null;
    }
  }

  private clearMaxDurationTimer(): void {
    if (this.maxDurationTimer !== null) {
      clearTimeout(this.maxDurationTimer);
      this.maxDurationTimer = null;
    }
  }

  release(): void {
    this.isReleased = true;
    this.isRecording = false;
    this.clearMaxDurationTimer();
    if (this.mediaRecorder) {
      this.mediaRecorder.ondataavailable = null;
      this.mediaRecorder.onstop = null;
      this.mediaRecorder.onerror = null;
      try {
        if (this.mediaRecorder.state !== 'inactive') {
          this.mediaRecorder.stop();
        }
      } catch {
        // ignore
      }
      this.mediaRecorder = null;
    }
    void this.teardownPcmNodes();
    this.stopMediaStream();
    this.audioChunks = [];
    this.pcmSamples = [];
  }
}

export function resampleLinear(
  samples: Float32Array,
  sourceRate: number,
  targetRate: number
): Float32Array {
  if (!sourceRate || !targetRate || sourceRate === targetRate || samples.length === 0) {
    return samples;
  }
  const ratio = sourceRate / targetRate;
  const targetLength = Math.max(1, Math.round(samples.length / ratio));
  const result = new Float32Array(targetLength);
  for (let i = 0; i < targetLength; i++) {
    const srcIdx = i * ratio;
    const low = Math.floor(srcIdx);
    const high = Math.min(samples.length - 1, low + 1);
    const frac = srcIdx - low;
    result[i] = samples[low] * (1 - frac) + samples[high] * frac;
  }
  return result;
}

/**
 * Encodes 32-bit float audio samples into a standard 16-bit PCM RIFF WAV blob.
 */
export function encodePcmToWav(samples: Float32Array, sampleRate = TARGET_WAV_SAMPLE_RATE): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) {
      view.setUint8(offset + i, value.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let index = 44;
  for (let i = 0; i < samples.length; i++, index += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(index, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}
