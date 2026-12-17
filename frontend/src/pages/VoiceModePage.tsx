import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { TronLogo } from '../components/common/TronLogo';
import { HUDCircle } from '../components/common/HUDCircle';
import { AiProfileSelector } from '../components/common/AiProfileSelector';
import { FeatureQuotaBanner } from '../components/common/FeatureQuotaBanner';
import { aiPoolIcon } from '../components/common/AiPoolOptionList';
import { AI_POOL_ORDER, getAiPool } from '../config/aiPools';
import { AiProfile } from '../types/aiProfile';
import { tronApi } from '../services/api';
import { requestAssistantReply } from '../services/chatClient';
import {
  TronAudioRecorder,
  MicrophoneAccessError,
  MicrophoneErrorCode,
  classifyMicrophoneError,
} from '../utils/audioRecorder';
import { TronAudioPlayer, normalizeVoiceLanguage } from '../utils/voicePlayback';
import {
  browserSpeechFallbackLabel,
  isBrowserSpeechSupported,
  speakWithBrowserFallback,
  stopBrowserSpeechFallback,
} from '../utils/browserSpeechFallback';
import {
  Mic,
  MicOff,
  Square,
  MessageSquare,
  Send,
  Loader2,
  Volume2,
  Radio,
  Hand,
  RotateCcw,
  Play,
  SkipForward,
  AlertCircle,
  Globe2,
  Keyboard,
  Sparkles,
} from 'lucide-react';

type VoiceStage = 'idle' | 'calibrating' | 'listening' | 'transcribing' | 'thinking' | 'speaking' | 'ready' | 'error';
type VoiceInteractionMode = 'auto' | 'manual';
type VoiceLang = 'en' | 'ja';

// Dynamic Baseline VAD Configuration
const VAD_SPEECH_MARGIN = 12;
const VAD_SILENCE_MARGIN = 5;
const VAD_BASELINE_FRAMES = 40;
const VAD_SILENCE_MS = 1800;
const VAD_MIN_SPEECH_MS = 800;
const VAD_MAX_UTTERANCE_MS = 55000;

interface VoiceCaptionItem {
  id: string;
  speaker: 'ai' | 'user' | 'system';
  text: string;
}

export const VoiceModePage: React.FC = () => {
  const { uiLanguage, selectedLanguage, addToast, aiProfiles, selectedAiPool } = useApp();

  // The interface language drives every control/status label. It is independent from the
  // voice conversation language (STT/TTS), which is chosen separately on this page.
  const jaUi = uiLanguage === 'ja';

  // Official Voice Mode supports English (en) and Japanese (ja) only
  const [voiceLanguage, setVoiceLanguage] = useState<VoiceLang>(() =>
    normalizeVoiceLanguage(selectedLanguage)
  );
  const [selectedProfile, setSelectedProfile] = useState<AiProfile>(
    (selectedAiPool as AiProfile) || 'BALANCED'
  );
  const [hasStartedSession, setHasStartedSession] = useState(false);

  const [voiceMode, setVoiceMode] = useState<VoiceInteractionMode>('auto');
  const [voiceStage, setVoiceStage] = useState<VoiceStage>('idle');
  const [isActive, setIsActive] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeechDetected, setIsSpeechDetected] = useState(false);
  const [silenceCountdown, setSilenceCountdown] = useState<number | null>(null);
  const [audioMeterLevels, setAudioMeterLevels] = useState<number[]>([15, 25, 45, 30, 20, 50, 35, 25]);
  const [captions, setCaptions] = useState<VoiceCaptionItem[]>([]);
  const [showCaptions, setShowCaptions] = useState(true);
  const [processingStatus, setProcessingStatus] = useState<string | null>(null);
  const [speakingStatus, setSpeakingStatus] = useState<string | null>(null);
  const [micError, setMicError] = useState<MicrophoneAccessError | null>(null);
  const [isAutoplayBlocked, setIsAutoplayBlocked] = useState(false);
  const [hasReplayableAudio, setHasReplayableAudio] = useState(false);
  const [showTextFallback, setShowTextFallback] = useState(false);
  const [fallbackInput, setFallbackInput] = useState('');
  const [isSendingFallbackText, setIsSendingFallbackText] = useState(false);

  // Sync pre-session pool & language with global settings until session starts
  useEffect(() => {
    if (!hasStartedSession && selectedAiPool) {
      setSelectedProfile(selectedAiPool as AiProfile);
    }
  }, [selectedAiPool, hasStartedSession]);

  useEffect(() => {
    if (!hasStartedSession) {
      setVoiceLanguage(normalizeVoiceLanguage(selectedLanguage));
    }
  }, [selectedLanguage, hasStartedSession]);

  // Audio & Lifecycle Refs
  const audioRecorderRef = useRef<TronAudioRecorder | null>(null);
  const playerRef = useRef<TronAudioPlayer | null>(null);
  if (!playerRef.current) {
    playerRef.current = new TronAudioPlayer();
  }
  const sessionIdRef = useRef<string>('voice-' + Date.now());
  const sessionGenerationRef = useRef<number>(0);
  const turnAbortControllerRef = useRef<AbortController | null>(null);

  const activeStreamRef = useRef<MediaStream | null>(null);
  const analyserCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const maxUtteranceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Mutable state mirrors for async callbacks
  const isActiveRef = useRef(false);
  const isMutedRef = useRef(false);
  const voiceModeRef = useRef<VoiceInteractionMode>('auto');
  const voiceStageRef = useRef<VoiceStage>('idle');
  const voiceLanguageRef = useRef<VoiceLang>(voiceLanguage);
  const selectedProfileRef = useRef<AiProfile>(selectedProfile);
  const isSubmittingTurnRef = useRef(false);
  const jaUiRef = useRef(jaUi);

  // VAD refs
  const hasSpokenRef = useRef(false);
  const speechStartTimeRef = useRef(0);
  const silenceStartTimeRef = useRef<number | null>(null);
  const vadNoiseFloorRef = useRef(0);
  const vadBaselineReadyRef = useRef(false);
  const vadBaselineSamplesRef = useRef<number[]>([]);
  const vadSpeechThreshRef = useRef(VAD_SPEECH_MARGIN);
  const vadSilenceThreshRef = useRef(0);

  const setStage = useCallback((stage: VoiceStage) => {
    voiceStageRef.current = stage;
    setVoiceStage(stage);
  }, []);

  useEffect(() => {
    isActiveRef.current = isActive;
  }, [isActive]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    voiceModeRef.current = voiceMode;
  }, [voiceMode]);

  useEffect(() => {
    voiceLanguageRef.current = voiceLanguage;
  }, [voiceLanguage]);

  useEffect(() => {
    selectedProfileRef.current = selectedProfile;
  }, [selectedProfile]);

  useEffect(() => {
    jaUiRef.current = jaUi;
  }, [jaUi]);

  const clearTimers = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (maxUtteranceTimerRef.current) {
      clearTimeout(maxUtteranceTimerRef.current);
      maxUtteranceTimerRef.current = null;
    }
  }, []);

  const teardownAnalyser = useCallback(() => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    analyserRef.current = null;
    if (analyserCtxRef.current) {
      const ctx = analyserCtxRef.current;
      analyserCtxRef.current = null;
      if (ctx.state !== 'closed') {
        void ctx.close().catch(() => {});
      }
    }
  }, []);

  const resetVad = useCallback(() => {
    hasSpokenRef.current = false;
    speechStartTimeRef.current = 0;
    silenceStartTimeRef.current = null;
    setIsSpeechDetected(false);
    setSilenceCountdown(null);
    vadNoiseFloorRef.current = 0;
    vadBaselineReadyRef.current = false;
    vadBaselineSamplesRef.current = [];
    vadSpeechThreshRef.current = VAD_SPEECH_MARGIN;
    vadSilenceThreshRef.current = 0;
    if (maxUtteranceTimerRef.current) {
      clearTimeout(maxUtteranceTimerRef.current);
      maxUtteranceTimerRef.current = null;
    }
  }, []);

  const stopVoiceSession = useCallback(() => {
    sessionGenerationRef.current += 1;
    isActiveRef.current = false;
    isSubmittingTurnRef.current = false;

    if (turnAbortControllerRef.current) {
      turnAbortControllerRef.current.abort();
      turnAbortControllerRef.current = null;
    }

    clearTimers();
    resetVad();
    teardownAnalyser();

    if (audioRecorderRef.current) {
      audioRecorderRef.current.release();
      audioRecorderRef.current = null;
    }
    if (activeStreamRef.current) {
      activeStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      activeStreamRef.current = null;
    }

    playerRef.current?.stop({ clearReplay: true });
    stopBrowserSpeechFallback();

    setIsActive(false);
    setHasStartedSession(false);
    setIsAutoplayBlocked(false);
    setHasReplayableAudio(false);
    setProcessingStatus(null);
    setSpeakingStatus(null);
    setStage('idle');
    setAudioMeterLevels([15, 25, 45, 30, 20, 50, 35, 25]);
  }, [clearTimers, resetVad, setStage, teardownAnalyser]);

  // Cleanup on unmount and when browser tab is backgrounded
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden' && isActiveRef.current) {
        stopVoiceSession();
        addToast(
          jaUiRef.current
            ? 'タブが非表示になったため音声セッションを停止しました。'
            : 'Voice session stopped because the browser tab was backgrounded.',
          'info'
        );
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      stopVoiceSession();
      playerRef.current?.dispose();
    };
  }, [addToast, stopVoiceSession]);

  const appendCaption = useCallback((speaker: 'ai' | 'user' | 'system', text: string) => {
    const clean = (text || '').trim();
    if (!clean) return;
    setCaptions((prev) => [
      ...prev.slice(-30),
      { id: `${speaker}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, speaker, text: clean },
    ]);
  }, []);

  // Forward declaration via ref so VAD loop & turn handler never hold stale closures
  const finishUtteranceRef = useRef<(reason?: 'vad' | 'manual' | 'timeout') => Promise<void>>(
    async () => {}
  );
  const startRecordingTurnRef = useRef<() => Promise<boolean>>(async () => false);

  const setupWaveformMeterAndVad = useCallback(
    (stream: MediaStream, captureGen: number) => {
      try {
        teardownAnalyser();
        const AudioContextClass =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioContextClass) {
          if (voiceModeRef.current === 'auto') {
            setStage('listening');
          }
          return;
        }
        const audioCtx = new AudioContextClass();
        analyserCtxRef.current = audioCtx;
        if (audioCtx.state === 'suspended') {
          void audioCtx.resume().catch(() => {});
        }
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        analyserRef.current = analyser;

        const bufferLength = analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);

        const updateMeterAndVad = () => {
          if (
            !analyserRef.current ||
            !isActiveRef.current ||
            sessionGenerationRef.current !== captureGen
          ) {
            return;
          }

          analyserRef.current.getByteFrequencyData(dataArray);
          const normalized = Array.from(dataArray.slice(0, 12)).map((v) =>
            Math.max(10, Math.min(100, Math.round((v / 255) * 100)))
          );
          setAudioMeterLevels(normalized);

          if (voiceModeRef.current !== 'auto' || isSubmittingTurnRef.current) {
            animationFrameRef.current = requestAnimationFrame(updateMeterAndVad);
            return;
          }

          const voiceBins = dataArray.slice(1, 20);
          let sum = 0;
          for (let i = 0; i < voiceBins.length; i++) sum += voiceBins[i];
          const energy = sum / Math.max(1, voiceBins.length);
          const now = Date.now();

          // Phase 1: Ambient baseline calibration
          if (!vadBaselineReadyRef.current) {
            vadBaselineSamplesRef.current.push(energy);
            if (vadBaselineSamplesRef.current.length >= VAD_BASELINE_FRAMES) {
              const sorted = [...vadBaselineSamplesRef.current].sort((a, b) => a - b);
              const median = sorted[Math.floor(sorted.length / 2)];
              vadNoiseFloorRef.current = median;
              vadSpeechThreshRef.current = median + VAD_SPEECH_MARGIN;
              vadSilenceThreshRef.current = median + VAD_SILENCE_MARGIN;
              vadBaselineReadyRef.current = true;
              setStage('listening');
            }
            animationFrameRef.current = requestAnimationFrame(updateMeterAndVad);
            return;
          }

          // Phase 2: Detection
          if (voiceStageRef.current !== 'listening') {
            animationFrameRef.current = requestAnimationFrame(updateMeterAndVad);
            return;
          }

          const isSpeech = energy >= vadSpeechThreshRef.current;
          const isSilence = energy < vadSilenceThreshRef.current;

          if (isSpeech) {
            if (!hasSpokenRef.current) {
              hasSpokenRef.current = true;
              speechStartTimeRef.current = now;
              setIsSpeechDetected(true);
            }
            silenceStartTimeRef.current = null;
            setSilenceCountdown(null);
          } else if (hasSpokenRef.current) {
            const speechDuration = now - speechStartTimeRef.current;
            if (speechDuration >= VAD_MIN_SPEECH_MS) {
              if (isSilence || silenceStartTimeRef.current !== null) {
                if (silenceStartTimeRef.current === null) {
                  silenceStartTimeRef.current = now;
                }
                const silenceElapsed = now - silenceStartTimeRef.current;
                const remainingSec = Math.max(0, Math.ceil((VAD_SILENCE_MS - silenceElapsed) / 1000));
                setSilenceCountdown(remainingSec);
                if (silenceElapsed >= VAD_SILENCE_MS) {
                  resetVad();
                  void finishUtteranceRef.current('vad');
                  return;
                }
              }
            }
          }

          animationFrameRef.current = requestAnimationFrame(updateMeterAndVad);
        };

        updateMeterAndVad();
      } catch {
        if (voiceModeRef.current === 'auto') {
          setStage('listening');
        }
      }
    },
    [resetVad, setStage, teardownAnalyser]
  );

  const resumeAfterSpeech = useCallback(
    async (gen: number) => {
      if (sessionGenerationRef.current !== gen || !isActiveRef.current) return;
      setProcessingStatus(null);
      setSpeakingStatus(null);
      setIsAutoplayBlocked(false);

      if (voiceModeRef.current === 'auto') {
        await startRecordingTurnRef.current();
      } else {
        setStage('ready');
      }
    },
    [setStage]
  );

  const startRecordingTurn = useCallback(async (): Promise<boolean> => {
    const gen = sessionGenerationRef.current;
    if (!isActiveRef.current) return false;

    clearTimers();
    resetVad();
    teardownAnalyser();
    isSubmittingTurnRef.current = false;
    setMicError(null);
    setIsAutoplayBlocked(false);

    // Ensure no AI playback overlaps microphone activation
    playerRef.current?.stop({ clearReplay: false });
    stopBrowserSpeechFallback();

    if (audioRecorderRef.current) {
      audioRecorderRef.current.release();
      audioRecorderRef.current = null;
    }

    const recorder = new TronAudioRecorder();
    audioRecorderRef.current = recorder;

    try {
      const stream = await recorder.start({
        maxDurationMs: VAD_MAX_UTTERANCE_MS,
        onMaxDuration: () => {
          if (
            sessionGenerationRef.current === gen &&
            isActiveRef.current &&
            !isSubmittingTurnRef.current
          ) {
            addToast(
              jaUiRef.current
                ? '最大録音時間に達したため送信します。'
                : 'Maximum recording duration reached. Sending audio now.',
              'info'
            );
            void finishUtteranceRef.current('timeout');
          }
        },
      });

      if (sessionGenerationRef.current !== gen || !isActiveRef.current) {
        recorder.release();
        if (audioRecorderRef.current === recorder) audioRecorderRef.current = null;
        return false;
      }

      // Preserve user's mute state across consecutive turns
      stream.getAudioTracks().forEach((track) => {
        track.enabled = !isMutedRef.current;
      });
      activeStreamRef.current = stream;

      if (voiceModeRef.current === 'auto') {
        setStage('calibrating');
      } else {
        setStage('listening');
      }
      setupWaveformMeterAndVad(stream, gen);
      return true;
    } catch (err) {
      recorder.release();
      if (audioRecorderRef.current === recorder) audioRecorderRef.current = null;
      if (sessionGenerationRef.current !== gen) return false;

      const micErr = classifyMicrophoneError(err);
      setMicError(micErr);
      setShowTextFallback(true);
      setStage('ready');
      addToast(localizeMicrophoneError(micErr, jaUiRef.current), 'warning');
      return false;
    }
  }, [addToast, clearTimers, resetVad, setStage, setupWaveformMeterAndVad, teardownAnalyser]);

  startRecordingTurnRef.current = startRecordingTurn;

  const playReplyAudio = useCallback(
    async (params: {
      audioUrl?: string;
      isBlobUrl?: boolean;
      replyText: string;
      language: VoiceLang;
      ttsProvider?: string | null;
      browserFallbackAllowed?: boolean;
      speakingLabel?: string;
      gen: number;
    }) => {
      const { audioUrl, isBlobUrl, replyText, language, browserFallbackAllowed, speakingLabel, gen } =
        params;
      if (sessionGenerationRef.current !== gen || !isActiveRef.current) return;

      const player = playerRef.current!;
      if (audioUrl) {
        const resolvedUrl = isBlobUrl ? audioUrl : tronApi.resolveAudioUrl(audioUrl);
        setSpeakingStatus(speakingLabel || null);
        setStage('speaking');

        const outcome = await player.playUrl(resolvedUrl, {
          isBlobUrl,
          retainForReplay: true,
          onStart: () => {
            if (sessionGenerationRef.current !== gen) return;
            setIsAutoplayBlocked(false);
            setHasReplayableAudio(true);
          },
          onEnded: () => {
            if (sessionGenerationRef.current !== gen) return;
            setHasReplayableAudio(player.hasReplayableAudio);
            void resumeAfterSpeech(gen);
          },
          onAutoplayBlocked: () => {
            if (sessionGenerationRef.current !== gen) return;
            setIsAutoplayBlocked(true);
            setHasReplayableAudio(true);
            setStage('ready');
          },
          onError: async () => {
            if (sessionGenerationRef.current !== gen) return;
            setHasReplayableAudio(player.hasReplayableAudio);
            // Server audio URL failed/expired -> gracefully try browser speech fallback
            if (browserFallbackAllowed !== false && replyText && isBrowserSpeechSupported()) {
              setSpeakingStatus(
                language === 'ja'
                  ? 'ブラウザ音声で読み上げ中...'
                  : 'Speaking with browser speech (fallback)...'
              );
              try {
                await speakWithBrowserFallback(replyText, language);
              } catch {
                // ignore
              }
            }
            await resumeAfterSpeech(gen);
          },
        });

        if (outcome === 'playing') {
          setHasReplayableAudio(true);
        }
        return;
      }

      if (browserFallbackAllowed !== false && replyText && isBrowserSpeechSupported()) {
        appendCaption('system', browserSpeechFallbackLabel(jaUiRef.current ? 'ja' : 'en'));
        setSpeakingStatus(
          language === 'ja'
            ? 'ブラウザ音声で話しています（フォールバック）...'
            : 'Speaking with browser speech (fallback)...'
        );
        setStage('speaking');
        try {
          await speakWithBrowserFallback(replyText, language);
        } catch {
          // ignore
        }
        await resumeAfterSpeech(gen);
        return;
      }

      if (replyText) {
        appendCaption('system', browserSpeechFallbackLabel(jaUiRef.current ? 'ja' : 'en'));
      }
      if (voiceModeRef.current === 'auto') {
        restartTimerRef.current = setTimeout(() => {
          if (sessionGenerationRef.current === gen && isActiveRef.current) {
            void startRecordingTurnRef.current();
          }
        }, 900);
      } else {
        setStage('ready');
      }
      setProcessingStatus(null);
      setSpeakingStatus(null);
    },
    [appendCaption, resumeAfterSpeech, setStage]
  );

  const handleFinishUtterance = useCallback(
    async (_reason: 'vad' | 'manual' | 'timeout' = 'manual') => {
      if (isSubmittingTurnRef.current) return;
      if (!audioRecorderRef.current) return;
      const stage = voiceStageRef.current;
      if (stage !== 'listening' && stage !== 'calibrating') return;

      const gen = sessionGenerationRef.current;
      isSubmittingTurnRef.current = true;
      clearTimers();
      teardownAnalyser();
      resetVad();

      setStage('transcribing');
      setProcessingStatus(
        jaUiRef.current
          ? '音声を書き起こしています...'
          : 'Transcribing your voice...'
      );
      setSpeakingStatus(null);

      try {
        const recorder = audioRecorderRef.current;
        audioRecorderRef.current = null;
        const { blob } = await recorder.stop();
        activeStreamRef.current = null;

        if (sessionGenerationRef.current !== gen || !isActiveRef.current) return;

        setStage('thinking');
        setProcessingStatus(
          jaUiRef.current
            ? 'TRON AI が応答を生成しています...'
            : 'TRON AI is thinking...'
        );

        const controller = new AbortController();
        turnAbortControllerRef.current = controller;

        const lang = voiceLanguageRef.current;
        const response = await tronApi.submitVoiceTurn(
          blob,
          sessionIdRef.current,
          lang,
          selectedProfileRef.current,
          controller.signal
        );

        if (turnAbortControllerRef.current === controller) {
          turnAbortControllerRef.current = null;
        }
        if (sessionGenerationRef.current !== gen || !isActiveRef.current) return;

        if (response.sessionId) {
          sessionIdRef.current = response.sessionId;
        }

        const replyLang = normalizeVoiceLanguage(response.language || lang);
        setProcessingStatus(formatProcessingStatus(response, jaUiRef.current ? 'ja' : 'en'));
        const speakLabel = formatSpeakingStatus(response, jaUiRef.current ? 'ja' : 'en');

        if (response.transcript) {
          appendCaption('user', response.transcript);
        }
        if (response.reply) {
          appendCaption('ai', response.reply);
        }

        await playReplyAudio({
          audioUrl: response.audio_url || undefined,
          replyText: response.reply || '',
          language: replyLang,
          ttsProvider: response.ttsProvider,
          browserFallbackAllowed:
            response.browserSpeechFallback !== false || response.speechSupported === false,
          speakingLabel: speakLabel,
          gen,
        });
      } catch (err: unknown) {
        if (sessionGenerationRef.current !== gen || !isActiveRef.current) return;

        if (err instanceof MicrophoneAccessError && err.code === 'empty_recording') {
          addToast(
            jaUiRef.current
              ? '音声が検出されませんでした。もう少しはっきりと話してください。'
              : 'Recorded audio was empty. Please speak clearly into your microphone.',
            'warning'
          );
        } else {
          const msg = (err as { message?: string })?.message || 'Voice turn failed';
          const status = (err as { status?: number })?.status;
          if (status === 422 || msg.includes('No Japanese speech') || msg.includes('No speech')) {
            addToast(
              jaUiRef.current
                ? '音声を十分に認識できませんでした。もう一度お試しください。'
                : 'No clear speech was detected. Please speak closer to your microphone.',
              'warning'
            );
          } else if (!msg.toLowerCase().includes('abort')) {
            addToast(
              jaUiRef.current
                ? `音声エラー: ${msg}`
                : `Voice turn error: ${msg}`,
              'error'
            );
          }
        }

        setProcessingStatus(null);
        setSpeakingStatus(null);

        if (voiceModeRef.current === 'auto') {
          restartTimerRef.current = setTimeout(() => {
            if (sessionGenerationRef.current === gen && isActiveRef.current) {
              void startRecordingTurnRef.current();
            }
          }, 900);
        } else {
          setStage('ready');
        }
      } finally {
        isSubmittingTurnRef.current = false;
      }
    },
    [addToast, appendCaption, clearTimers, playReplyAudio, resetVad, setStage, teardownAnalyser]
  );

  finishUtteranceRef.current = handleFinishUtterance;

  const startVoiceSession = async () => {
    playerRef.current?.unlockOnUserGesture();
    stopBrowserSpeechFallback();
    playerRef.current?.stop({ clearReplay: true });

    sessionGenerationRef.current += 1;
    sessionIdRef.current = 'voice-' + Date.now();
    setHasStartedSession(true);
    setIsActive(true);
    isActiveRef.current = true;
    setMicError(null);
    setHasReplayableAudio(false);

    const opened = await startRecordingTurn();
    if (!opened) return;

    const lang = voiceLanguageRef.current;
    addToast(
      jaUiRef.current
        ? voiceModeRef.current === 'auto'
          ? 'ハンズフリー自動音声通話を開始しました。'
          : '手動音声通話を開始しました。話し終わったら「話し終わった」を押してください。'
        : voiceModeRef.current === 'auto'
        ? 'Hands-free Auto Voice started. Calibrating microphone...'
        : 'Manual Voice started. Speak now and tap "Finish Speaking" when done.',
      'info'
    );

    appendCaption(
      'ai',
      lang === 'ja'
        ? '聞いています。日本語でお話しください。'
        : 'I am listening. Please speak in English.'
    );
  };

  const handleManualRecordNextTurn = async () => {
    playerRef.current?.unlockOnUserGesture();
    if (!isActiveRef.current || isSubmittingTurnRef.current) return;
    await startRecordingTurn();
  };

  const handleRetryAutoplayAudio = async () => {
    playerRef.current?.unlockOnUserGesture();
    const gen = sessionGenerationRef.current;
    setIsAutoplayBlocked(false);
    const player = playerRef.current!;
    setStage('speaking');
    const outcome = await player.replayLast({
      onStart: () => {
        if (sessionGenerationRef.current === gen) {
          setIsAutoplayBlocked(false);
        }
      },
      onEnded: () => {
        if (sessionGenerationRef.current === gen) {
          void resumeAfterSpeech(gen);
        }
      },
      onAutoplayBlocked: () => {
        if (sessionGenerationRef.current === gen) {
          setIsAutoplayBlocked(true);
          setStage('ready');
        }
      },
      onError: () => {
        if (sessionGenerationRef.current === gen) {
          void resumeAfterSpeech(gen);
        }
      },
    });
    if (outcome === 'error') {
      await resumeAfterSpeech(gen);
    }
  };

  const handleReplayLastResponse = async () => {
    playerRef.current?.unlockOnUserGesture();
    const player = playerRef.current!;
    if (!player.hasReplayableAudio || isSubmittingTurnRef.current) return;

    // Pause active recording before replaying so mic does not self-transcribe
    if (audioRecorderRef.current) {
      audioRecorderRef.current.release();
      audioRecorderRef.current = null;
    }
    teardownAnalyser();
    clearTimers();
    resetVad();

    const gen = sessionGenerationRef.current;
    setIsAutoplayBlocked(false);
    setStage('speaking');
    const outcome = await player.replayLast({
      onEnded: () => {
        if (sessionGenerationRef.current === gen) {
          void resumeAfterSpeech(gen);
        }
      },
      onError: () => {
        if (sessionGenerationRef.current === gen) {
          setHasReplayableAudio(false);
          addToast(
            jaUiRef.current
              ? '音声クリップの期限が切れたため再生できません。'
              : 'Audio clip expired and is no longer available for replay.',
            'info'
          );
          void resumeAfterSpeech(gen);
        }
      },
    });
    if (outcome === 'error') {
      await resumeAfterSpeech(gen);
    }
  };

  const handleStopSpeaking = async () => {
    const gen = sessionGenerationRef.current;
    playerRef.current?.stop({ clearReplay: false });
    stopBrowserSpeechFallback();
    await resumeAfterSpeech(gen);
  };

  const handleSendTextFallback = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = fallbackInput.trim();
    if (!text || isSendingFallbackText) return;

    playerRef.current?.unlockOnUserGesture();
    setFallbackInput('');
    setIsSendingFallbackText(true);

    if (!isActiveRef.current) {
      sessionGenerationRef.current += 1;
      sessionIdRef.current = 'voice-text-' + Date.now();
      setHasStartedSession(true);
      setIsActive(true);
      isActiveRef.current = true;
    }

    const gen = sessionGenerationRef.current;
    const lang = voiceLanguageRef.current;
    setStage('thinking');
    setProcessingStatus(lang === 'ja' ? 'TRON AI が考えています...' : 'TRON AI is thinking...');
    appendCaption('user', text);

    try {
      const historyMessages = captions
        .filter((c) => c.speaker === 'user' || c.speaker === 'ai')
        .filter((c) => c.id !== 'welcome')
        .slice(-10)
        .map((c) => ({
          id: c.id,
          role: (c.speaker === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
          content: c.text,
          createdAt: new Date().toISOString(),
        }));
      const chatRes = await requestAssistantReply({
        sessionId: sessionIdRef.current,
        messages: [
          ...historyMessages,
          {
            id: `fallback-${Date.now()}`,
            role: 'user',
            content: text,
            createdAt: new Date().toISOString(),
          },
        ],
        language: lang,
        aiProfile: selectedProfileRef.current,
      });

      if (sessionGenerationRef.current !== gen || !isActiveRef.current) return;
      if (chatRes.status !== 'idle') {
        throw new Error(chatRes.detail || chatRes.label);
      }
      const reply = chatRes.detail;
      appendCaption('ai', reply);

      setStage('thinking');
      setProcessingStatus(lang === 'ja' ? '音声を生成中...' : 'Synthesizing voice...');
      try {
        const blobUrl = await tronApi.synthesizeSpeech(reply, lang);
        if (sessionGenerationRef.current !== gen || !isActiveRef.current) {
          URL.revokeObjectURL(blobUrl);
          return;
        }
        await playReplyAudio({
          audioUrl: blobUrl,
          isBlobUrl: true,
          replyText: reply,
          language: lang,
          browserFallbackAllowed: true,
          speakingLabel:
            jaUiRef.current ? 'TRON AI が音声で回答中...' : 'TRON AI is speaking...',
          gen,
        });
      } catch {
        await playReplyAudio({
          replyText: reply,
          language: lang,
          browserFallbackAllowed: true,
          gen,
        });
      }
    } catch (err: unknown) {
      const msg = (err as { message?: string })?.message || 'Chat request failed';
      addToast(msg, 'error');
      setStage('ready');
    } finally {
      setProcessingStatus(null);
      setIsSendingFallbackText(false);
    }
  };

  const handleModeSwitch = (nextMode: VoiceInteractionMode) => {
    if (voiceMode === nextMode) return;
    setVoiceMode(nextMode);
    voiceModeRef.current = nextMode;
    addToast(
      jaUiRef.current
        ? nextMode === 'auto'
          ? '自動モードに切り替えました（ハンズフリー）'
          : '手動モードに切り替えました'
        : nextMode === 'auto'
        ? 'Switched to Auto Mode (Hands-free)'
        : 'Switched to Manual Mode',
      'info'
    );

    if (isActiveRef.current && nextMode === 'auto' && voiceStageRef.current === 'ready') {
      void startRecordingTurn();
    }
  };

  const toggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    isMutedRef.current = nextMuted;
    if (activeStreamRef.current) {
      activeStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
    }
    addToast(
      jaUiRef.current
        ? nextMuted
          ? 'マイクをミュートしました'
          : 'マイクのミュートを解除しました'
        : nextMuted
        ? 'Microphone muted'
        : 'Microphone unmuted',
      'info'
    );
  };

  const getStatusText = () => {
    const ja = jaUi;
    switch (voiceStage) {
      case 'calibrating':
        return ja ? 'マイクを調整中... しばらくお待ちください' : 'Calibrating microphone...';
      case 'listening':
        if (isMuted) return ja ? 'マイクはミュート中です' : 'Microphone Muted';
        if (voiceMode === 'auto') {
          if (isSpeechDetected) {
            return silenceCountdown !== null
              ? ja
                ? `無音を検出... ${silenceCountdown}秒後に送信`
                : `Silence detected... Sending in ${silenceCountdown}s`
              : ja
              ? '音声を検出中... 続けて話してください'
              : 'Speaking detected... Keep speaking';
          }
          return ja ? '自動待機中：話しかけてください' : 'Hands-free: Listening for your voice...';
        }
        return ja
          ? '録音中... 話し終わったら「話し終わった」を押してください'
          : 'Recording... Speak and tap Finish Speaking';
      case 'transcribing':
      case 'thinking':
        return processingStatus || (ja ? 'TRON AI が考えています...' : 'TRON AI is thinking...');
      case 'speaking':
        return speakingStatus || (ja ? 'TRON AI が話しています...' : 'TRON AI is speaking...');
      case 'ready':
        if (isAutoplayBlocked) {
          return ja
            ? '下のボタンをタップして音声を再生してください'
            : 'Tap Play Reply to hear the response';
        }
        if (micError) {
          return ja
            ? 'マイクを利用できません。再試行またはテキスト入力をご利用ください'
            : 'Microphone unavailable. Retry mic or type below';
        }
        return ja
          ? '準備完了：「次のターンを録音」を押して話してください'
          : 'Ready: Tap Record Next Turn to continue';
      case 'error':
        return ja ? 'エラーが発生しました。再試行してください。' : 'Error occurred. Please retry.';
      case 'idle':
      default:
        return ja
          ? '準備完了。下のボタンをタップして開始してください。'
          : 'Ready to connect. Tap below to start.';
    }
  };

  const showFinishButton =
    isActive && (voiceStage === 'listening' || voiceStage === 'calibrating');
  const showManualNextRecordButton =
    isActive &&
    voiceMode === 'manual' &&
    voiceStage === 'ready' &&
    !isAutoplayBlocked &&
    !isSubmittingTurnRef.current;

  const hudState: 'idle' | 'listening' | 'thinking' | 'speaking' | 'error' =
    voiceStage === 'calibrating' || voiceStage === 'transcribing' || voiceStage === 'thinking'
      ? 'thinking'
      : voiceStage === 'listening'
      ? 'listening'
      : voiceStage === 'speaking'
      ? 'speaking'
      : voiceStage === 'error'
      ? 'error'
      : 'idle';

  const showGuide = !isActive && !hasStartedSession;
  const guideSteps = jaUi
    ? [
        { icon: <Radio className="w-3 h-3 text-[#008CFF]" aria-hidden="true" />, text: '自動または手動モードを選択します。' },
        { icon: <Globe2 className="w-3 h-3 text-[#008CFF]" aria-hidden="true" />, text: '会話する言語を選択します。' },
        { icon: <Sparkles className="w-3 h-3 text-[#008CFF]" aria-hidden="true" />, text: 'Quick、Balanced、DeepからAIモードを選択します。' },
        { icon: <Mic className="w-3 h-3 text-[#008CFF]" aria-hidden="true" />, text: '音声会話を開始します。' },
      ]
    : [
        { icon: <Radio className="w-3 h-3 text-[#008CFF]" aria-hidden="true" />, text: 'Choose Auto or Manual mode.' },
        { icon: <Globe2 className="w-3 h-3 text-[#008CFF]" aria-hidden="true" />, text: 'Select your conversation language.' },
        { icon: <Sparkles className="w-3 h-3 text-[#008CFF]" aria-hidden="true" />, text: 'Choose Quick, Balanced or Deep.' },
        { icon: <Mic className="w-3 h-3 text-[#008CFF]" aria-hidden="true" />, text: 'Start speaking.' },
      ];

  return (
    <div className="relative flex-1 flex flex-col justify-between items-center max-w-4xl mx-auto w-full min-h-[calc(100dvh-5.25rem)] md:h-[calc(100dvh-6rem)] select-none py-3 sm:py-4 px-2 sm:px-4 text-center overflow-x-hidden">
      <FeatureQuotaBanner feature="VOICE" className="w-full max-w-xl mb-2" />
      {/* Top Bar: Mode Toggle + Language Selector (EN / JA) + Status Pill */}
      <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 w-full">
        {/* Auto / Manual Segmented Toggle */}
        <div className="flex items-center p-1 rounded-full bg-white/90 border border-[#E2EEF8] shadow-2xs">
          <button
            type="button"
            data-testid="voice-mode-auto"
            onClick={() => handleModeSwitch('auto')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold transition-all min-h-[36px] ${
              voiceMode === 'auto'
                ? 'bg-gradient-to-r from-[#00DFFF] to-[#008CFF] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>{jaUi ? '自動' : 'Auto'}</span>
          </button>
          <button
            type="button"
            data-testid="voice-mode-manual"
            onClick={() => handleModeSwitch('manual')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold transition-all min-h-[36px] ${
              voiceMode === 'manual'
                ? 'bg-gradient-to-r from-[#00DFFF] to-[#008CFF] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Hand className="w-3.5 h-3.5" />
            <span>{jaUi ? '手動' : 'Manual'}</span>
          </button>
        </div>

        {/* Conversation language — separate from the interface language */}
        <div
          className="flex items-center gap-1 p-1 rounded-full bg-white/90 border border-[#E2EEF8] shadow-2xs"
          title={
            hasStartedSession
              ? jaUi
                ? '会話中は言語が固定されます。変更するにはセッションを終了してください。'
                : 'Conversation language is locked during a voice session. End the session to switch.'
              : jaUi
                ? '会話の言語です。画面の表示言語とは別に設定できます。'
                : 'Conversation language. It is separate from the interface language.'
          }
        >
          <span className="flex items-center gap-1 pl-2 pr-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <Globe2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{jaUi ? '会話' : 'Conversation'}</span>
          </span>
          {(['en', 'ja'] as const).map((lang) => (
            <button
              key={lang}
              type="button"
              data-testid={`voice-lang-${lang}`}
              aria-pressed={voiceLanguage === lang}
              disabled={hasStartedSession || isActive}
              onClick={() => setVoiceLanguage(lang)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all min-h-[34px] ${
                voiceLanguage === lang
                  ? 'bg-gradient-to-r from-[#008CFF] to-[#0066FF] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#071638] hover:bg-blue-50 disabled:opacity-40'
              }`}
            >
              {lang === 'en' ? 'English' : '日本語'}
            </button>
          ))}
        </div>

        {/* Live Audio Stream Status Indicator */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/80 border border-[#E2EEF8] text-xs font-semibold text-slate-600 shadow-2xs">
          <span
            className={`w-2 h-2 rounded-full ${
              isActive && (voiceStage === 'listening' || voiceStage === 'calibrating')
                ? 'bg-cyan-400 animate-ping'
                : isActive
                ? 'bg-blue-500'
                : 'bg-slate-300'
            }`}
          />
          <span>
            {isActive
              ? voiceStage === 'calibrating'
                ? jaUi
                  ? '調整中'
                  : 'Calibrating'
                : voiceMode === 'auto'
                ? jaUi
                  ? '自動VAD稼働中'
                  : 'Auto VAD Active'
                : jaUi
                ? '手動セッション中'
                : 'Manual Session'
              : jaUi
              ? '待機中'
              : 'Standby'}
          </span>
        </div>
      </div>

      {/* Mode explanation — follows the selected voice mode */}
      <p
        data-testid="voice-mode-explanation"
        className="mt-1.5 max-w-2xl px-2 text-[11px] leading-snug text-slate-500"
      >
        <span className="font-bold text-blue-600">
          {jaUi ? (voiceMode === 'auto' ? '自動モード：' : '手動モード：') : voiceMode === 'auto' ? 'Auto mode: ' : 'Manual mode: '}
        </span>
        {voiceMode === 'auto'
          ? jaUi
            ? '自然に話してください。話し終えると、TRON AIが自動的に音声を処理して回答します。'
            : 'Speak naturally. When you pause, TRON AI automatically processes your speech and responds.'
          : jaUi
            ? '録音を開始し、話し終わったら録音を停止してください。'
            : 'Start recording, speak, and stop recording when you finish.'}
      </p>

      {/* Centerpiece: Glowing TRON AI Logo inside animated concentric HUD circles */}
      <div className="relative flex flex-col items-center justify-center my-auto py-1 sm:py-2">
        <div className="relative flex items-center justify-center">
          <HUDCircle
            size={300}
            animate={isActive && voiceStage !== 'ready'}
            className={
              showGuide
                ? 'w-[160px] h-[160px] sm:w-[210px] sm:h-[210px] md:w-[250px] md:h-[250px]'
                : 'w-[190px] h-[190px] sm:w-[250px] sm:h-[250px] md:w-[300px] md:h-[300px]'
            }
          />
          <div className="absolute inset-0 flex items-center justify-center">
            <TronLogo size="hero" state={hudState} showGlow />
          </div>
        </div>

        <h2
          data-testid="voice-status-heading"
          className="mt-4 text-lg sm:text-xl md:text-2xl font-black font-display tracking-tight text-slate-900 px-2"
        >
          {getStatusText()}
        </h2>

        {/* Audio Reactive Waveform Bars */}
        {isActive && !isMuted && (voiceStage === 'listening' || voiceStage === 'calibrating') && (
          <div className="flex items-center gap-1.5 mt-3 h-10">
            {audioMeterLevels.map((lvl, idx) => (
              <div
                key={idx}
                className={`w-2 rounded-full transition-all duration-75 ${
                  isSpeechDetected
                    ? 'bg-gradient-to-t from-emerald-500 to-cyan-400'
                    : voiceStage === 'calibrating'
                    ? 'bg-gradient-to-t from-amber-400 to-yellow-300'
                    : 'bg-gradient-to-t from-[#008CFF] to-[#00DFFF]'
                }`}
                style={{ height: `${Math.max(6, lvl * 0.38)}px` }}
              />
            ))}
          </div>
        )}

        {/* VAD Status Pill in Auto Mode */}
        {isActive && voiceMode === 'auto' && (voiceStage === 'calibrating' || voiceStage === 'listening') && (
          <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold border transition-all bg-white/90 border-[#D6E6F7] text-slate-600">
            {voiceStage === 'calibrating' ? (
              <>
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                <span className="text-amber-700 font-bold">
                  {jaUi ? 'マイク調整中...' : 'Calibrating microphone...'}
                </span>
              </>
            ) : isSpeechDetected ? (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-emerald-700 font-bold">
                  {jaUi ? '音声検出中' : 'Speech Detected'}
                </span>
                {silenceCountdown !== null && (
                  <span className="text-amber-600 font-mono text-[10px]">
                    ({silenceCountdown}s)
                  </span>
                )}
              </>
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-cyan-400" />
                <span>
                  {jaUi ? '発話を待っています...' : 'Listening for speech...'}
                </span>
              </>
            )}
          </div>
        )}

        {/* Autoplay blocked recovery banner */}
        {isAutoplayBlocked && (
          <div className="mt-3 p-3 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-center gap-2 max-w-md">
            <button
              type="button"
              data-testid="voice-play-blocked-btn"
              onClick={() => void handleRetryAutoplayAudio()}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#00DFFF] to-[#008CFF] text-white font-bold text-xs flex items-center gap-1.5 shadow-sm min-h-[40px]"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{jaUi ? '応答音声を再生' : 'Play AI Reply'}</span>
            </button>
            <button
              type="button"
              data-testid="voice-skip-audio-btn"
              onClick={() => void handleStopSpeaking()}
              className="px-3.5 py-2 rounded-xl bg-white border border-amber-300 text-amber-800 font-bold text-xs flex items-center gap-1.5 min-h-[40px]"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>{jaUi ? 'スキップして続ける' : 'Skip & Continue'}</span>
            </button>
          </div>
        )}

        {/* Microphone error recovery banner */}
        {micError && (
          <div
            data-testid="voice-mic-error-banner"
            className="mt-3 p-3 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs max-w-lg w-full flex flex-col sm:flex-row items-center justify-between gap-2 text-left"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{localizeMicrophoneError(micError, jaUi)}</span>
            </div>
            <button
              type="button"
              onClick={() => void startRecordingTurn()}
              className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold text-xs shrink-0 min-h-[36px]"
            >
              {jaUi ? 'マイク再試行' : 'Retry Mic'}
            </button>
          </div>
        )}
      </div>

      {/* Idle-only four-step guide — hidden as soon as a voice session starts */}
      {showGuide && (
        <section
          data-testid="voice-guide"
          aria-labelledby="voice-guide-title"
          className="mt-2 w-full max-w-3xl rounded-2xl border border-[#E2EEF8] bg-white/90 px-4 py-3 text-left shadow-sm backdrop-blur-xl"
        >
          <h2
            id="voice-guide-title"
            className="flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-[#071638]"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#008CFF]" aria-hidden="true" />
            {jaUi ? 'TRON AI Voiceの使い方' : 'How to use TRON AI Voice'}
          </h2>

          <ol className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 lg:grid-cols-4">
            {guideSteps.map((step, index) => (
              <li key={step.text} className="flex items-start gap-1.5">
                <span className="mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-blue-50 text-[9px] font-extrabold text-[#008CFF]">
                  {index + 1}
                </span>
                <span className="flex items-start gap-1 text-[11px] leading-snug text-slate-600">
                  <span className="mt-0.5 shrink-0">{step.icon}</span>
                  <span>{step.text}</span>
                </span>
              </li>
            ))}
          </ol>

          <div className="mt-2.5 space-y-1.5 border-t border-[#E2EEF8] pt-2.5">
            <p data-testid="voice-language-guidance" className="text-[11px] leading-snug text-slate-600">
              <span className="font-bold text-blue-600">{jaUi ? '会話の言語：' : 'Conversation language: '}</span>
              {voiceLanguage === 'en'
                ? jaUi
                  ? '英語で話してください。TRON AIは英語で聞き取り、英語で回答します。'
                  : 'Speak English — TRON AI listens and replies in English.'
                : jaUi
                  ? '日本語で話してください。TRON AIは日本語で聞き取り、日本語で回答します。'
                  : 'Speak Japanese — TRON AI listens and replies in Japanese.'}
            </p>

            <div data-testid="voice-experience-guide" className="grid gap-1 sm:grid-cols-3">
              {AI_POOL_ORDER.map((poolId) => {
                const pool = getAiPool(poolId);
                return (
                  <div key={poolId} className="flex items-start gap-1.5 text-[10.5px] leading-snug text-slate-500">
                    <span className="mt-0.5 shrink-0">{aiPoolIcon(poolId, 'w-3.5 h-3.5')}</span>
                    <span>
                      <span className="font-extrabold text-[#071638]">{pool.displayName}</span>
                      {' — '}
                      {jaUi ? pool.descriptionJa : pool.description}
                    </span>
                  </div>
                );
              })}
            </div>

            <p className="text-[10px] leading-snug text-slate-400">
              {jaUi
                ? '画面の表示言語は、ヘッダーの [A][あ] で別に切り替えられます。'
                : 'The interface language is set separately by the [A][あ] control in the header.'}
            </p>
          </div>
        </section>
      )}

      {/* Live Captions & Optional Text Fallback */}
      <div className="w-full max-w-xl mx-auto space-y-3">
        {hasStartedSession && showCaptions && (
          <div
            data-testid="voice-captions"
            className="p-3.5 sm:p-4 rounded-2xl bg-white/90 backdrop-blur-xl border border-[#E2EEF8] shadow-sm max-h-36 overflow-y-auto text-xs text-left space-y-2"
          >
            {captions.slice(-6).map((c) => (
              <div key={c.id} className="flex gap-2 items-start">
                <span
                  className={`font-bold uppercase text-[10px] shrink-0 mt-0.5 ${
                    c.speaker === 'ai'
                      ? 'text-blue-600'
                      : c.speaker === 'user'
                      ? 'text-emerald-600'
                      : 'text-amber-600'
                  }`}
                >
                  {c.speaker === 'ai'
                    ? 'TRON AI:'
                    : c.speaker === 'user'
                    ? jaUi
                      ? 'あなた:'
                      : 'YOU:'
                    : jaUi
                    ? 'お知らせ:'
                    : 'NOTICE:'}
                </span>
                <span className="text-slate-700 leading-relaxed">{c.text}</span>
              </div>
            ))}
          </div>
        )}

        {showTextFallback && (
          <form onSubmit={(e) => void handleSendTextFallback(e)} className="flex gap-2 items-center">
            <input
              type="text"
              data-testid="voice-text-fallback-input"
              value={fallbackInput}
              onChange={(e) => setFallbackInput(e.target.value)}
              placeholder={
                jaUi
                  ? 'テキストで質問を入力...'
                  : 'Type your message instead of using microphone...'
              }
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-white border border-[#D6E6F7] text-xs text-slate-800 outline-none focus:border-blue-500 min-h-[44px]"
            />
            <button
              type="submit"
              disabled={!fallbackInput.trim() || isSendingFallbackText}
              className="px-4 py-2.5 rounded-xl bg-blue-600 text-white font-bold text-xs flex items-center gap-1.5 disabled:opacity-50 min-h-[44px]"
            >
              {isSendingFallbackText ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>{jaUi ? '送信' : 'Send'}</span>
            </button>
          </form>
        )}

        {/* Voice Controls Bar */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
          {isActive ? (
            <>
              <AiProfileSelector
                selectedProfile={selectedProfile}
                onChange={() => {}}
                locked={true}
                availableProfiles={aiProfiles}
                placement="top"
                japanese={jaUi}
                disabledTooltip={
                  jaUi
                    ? 'セッションを終了すると変更できます。'
                    : 'End the session to choose another AI experience.'
                }
                className="shrink-0"
              />

              {/* Mute/Unmute */}
              <button
                type="button"
                data-testid="voice-mute-btn"
                onClick={toggleMute}
                className={`p-3 rounded-full border transition-all min-w-[44px] min-h-[44px] flex items-center justify-center ${
                  isMuted
                    ? 'bg-amber-500 text-white border-amber-600 shadow-md'
                    : 'bg-white text-slate-700 border-[#E2EEF8] hover:bg-slate-50'
                }`}
                title={
                  isMuted
                    ? jaUi
                      ? 'マイクのミュートを解除'
                      : 'Unmute microphone'
                    : jaUi
                    ? 'マイクをミュート'
                    : 'Mute microphone'
                }
              >
                {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              {/* Active recording -> Finish Speaking / Send Now */}
              {showFinishButton && (
                <button
                  type="button"
                  data-testid="voice-finish-btn"
                  onClick={() => void handleFinishUtterance('manual')}
                  className="px-6 py-3 rounded-full bg-gradient-to-r from-[#00DFFF] to-[#008CFF] hover:brightness-105 text-white font-extrabold text-sm shadow-lg shadow-blue-500/25 flex items-center gap-2 transition-all active:scale-95 min-h-[44px]"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {jaUi
                      ? voiceMode === 'auto'
                        ? '今すぐ送信'
                        : '話し終わった (送信)'
                      : voiceMode === 'auto'
                      ? 'Send Now'
                      : 'Finish Speaking'}
                  </span>
                </button>
              )}

              {/* Manual Mode after Turn 1 -> Record Next Turn */}
              {showManualNextRecordButton && (
                <button
                  type="button"
                  data-testid="voice-next-turn-btn"
                  onClick={() => void handleManualRecordNextTurn()}
                  className="px-6 py-3 rounded-full bg-gradient-to-r from-[#00DFFF] to-[#008CFF] hover:brightness-105 text-white font-extrabold text-sm shadow-lg shadow-blue-500/25 flex items-center gap-2 transition-all active:scale-95 min-h-[44px]"
                >
                  <Mic className="w-4 h-4" />
                  <span>{jaUi ? '次のターンを録音' : 'Record Next Turn'}</span>
                </button>
              )}

              {(voiceStage === 'thinking' || voiceStage === 'transcribing') && (
                <div className="px-5 py-3 rounded-full bg-blue-50 border border-blue-200 text-blue-700 font-bold text-xs flex items-center gap-2 min-h-[44px]">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                  <span>
                    {voiceStage === 'transcribing'
                      ? jaUi
                        ? '音声認識中...'
                        : 'Transcribing...'
                      : jaUi
                      ? 'AI応答を生成中...'
                      : 'Thinking...'}
                  </span>
                </div>
              )}

              {voiceStage === 'speaking' && (
                <button
                  type="button"
                  data-testid="voice-stop-speaking-btn"
                  onClick={() => void handleStopSpeaking()}
                  className="px-5 py-3 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-xs flex items-center gap-2 min-h-[44px] hover:bg-emerald-100"
                >
                  <Volume2 className="w-4 h-4 text-emerald-600 animate-pulse" />
                  <span>              <span>{jaUi ? '読み上げを停止' : 'Stop Speaking'}</span></span>
                </button>
              )}

              {/* Replay cached last AI audio clip without regenerating TTS */}
              {hasReplayableAudio && voiceStage !== 'speaking' && voiceStage !== 'thinking' && voiceStage !== 'transcribing' && (
                <button
                  type="button"
                  data-testid="voice-replay-btn"
                  onClick={() => void handleReplayLastResponse()}
                  className="p-3 rounded-full border bg-white text-slate-700 border-[#E2EEF8] hover:bg-slate-50 min-w-[44px] min-h-[44px] flex items-center justify-center"
                  title={jaUi ? '直前の応答を再生' : 'Replay last AI response'}
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}

              {/* End Conversation Button */}
              <button
                type="button"
                data-testid="voice-end-btn"
                onClick={stopVoiceSession}
                className="px-5 py-3 rounded-full bg-red-500 hover:bg-red-600 text-white font-bold text-xs shadow-md shadow-red-500/25 flex items-center gap-1.5 transition-all active:scale-95 min-h-[44px]"
              >
                <Square className="w-4 h-4 fill-current" />
                <span>                  {jaUi ? 'セッション終了' : 'End Session'}</span>
              </button>

              {/* Captions Toggle */}
              <button
                type="button"
                onClick={() => setShowCaptions((prev) => !prev)}
                className={`p-3 rounded-full border transition-all min-w-[44px] min-h-[44px] flex items-center justify-center ${
                  showCaptions
                    ? 'bg-blue-50 text-blue-600 border-blue-200'
                    : 'bg-white text-slate-400 border-[#E2EEF8]'
                }`}
                title={jaUi ? '字幕の表示切替' : 'Toggle captions'}
              >
                <MessageSquare className="w-4 h-4" />
              </button>

              {/* Keyboard text fallback toggle */}
              <button
                type="button"
                onClick={() => setShowTextFallback((prev) => !prev)}
                className={`p-3 rounded-full border transition-all min-w-[44px] min-h-[44px] flex items-center justify-center ${
                  showTextFallback
                    ? 'bg-blue-50 text-blue-600 border-blue-200'
                    : 'bg-white text-slate-500 border-[#E2EEF8]'
                }`}
                title={jaUi ? 'テキスト入力切替' : 'Toggle text fallback'}
              >
                <Keyboard className="w-4 h-4" />
              </button>
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <AiProfileSelector
                selectedProfile={selectedProfile}
                onChange={(p) => {
                  if (hasStartedSession || isActive) {
                    addToast(
                      uiLanguage === 'ja'
                        ? '会話中はAIプロファイルがロックされています。'
                        : 'AI profile is locked for this voice session. End the session to switch.',
                      'warning'
                    );
                    return;
                  }
                  setSelectedProfile(p);
                }}
                locked={hasStartedSession || isActive}
                availableProfiles={aiProfiles}
                placement="top"
                japanese={jaUi}
                compact
              />
              <button
                type="button"
                data-testid="voice-start-btn"
                onClick={() => void startVoiceSession()}
                className="px-7 py-3.5 rounded-full bg-gradient-to-r from-[#00DFFF] via-[#008CFF] to-[#0066FF] text-white font-extrabold text-sm md:text-base shadow-xl shadow-blue-500/30 hover:brightness-105 active:scale-95 transition-all flex items-center gap-2.5 min-h-[48px]"
              >
                <Mic className="w-5 h-5" />
                <span>
                  {jaUi
                    ? voiceMode === 'auto'
                      ? '自動音声通話を開始'
                      : '手動音声通話を開始'
                    : voiceMode === 'auto'
                    ? 'Start Auto Voice'
                    : 'Start Voice Conversation'}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

function formatProcessingStatus(
  _response: {
    engineModel?: string;
    provider?: string;
    aiProfile?: string;
  },
  lang: VoiceLang
): string {
  // Provider and internal model identifiers never reach the interface.
  return lang === 'ja' ? 'TRON AI が応答を作成しています...' : 'TRON AI is preparing a response...';
}

function formatSpeakingStatus(
  response: { ttsProvider?: string; browserSpeechFallback?: boolean },
  lang: VoiceLang
): string {
  const tts = (response.ttsProvider || '').trim().toLowerCase();
  if (tts === 'gemini-algenib') {
    return lang === 'ja'
      ? 'TRON AI が音声で話しています...'
      : 'TRON AI is speaking...';
  }
  if (tts === 'browser' || response.browserSpeechFallback) {
    return lang === 'ja'
      ? 'ブラウザ音声で話しています（フォールバック）...'
      : 'Speaking with browser speech (fallback)...';
  }
  return lang === 'ja' ? 'TRON AI が話しています...' : 'TRON AI is speaking...';
}

const MICROPHONE_ERROR_TEXT: Record<MicrophoneErrorCode, { en: string; ja: string }> = {
  permission_denied: {
    en: 'Microphone permission was denied. Allow microphone access in your browser settings, or type your message instead.',
    ja: 'マイクの使用が許可されていません。ブラウザ設定でマイクを許可するか、テキスト入力をご利用ください。',
  },
  not_found: {
    en: 'No microphone was detected. Connect a microphone or type your message instead.',
    ja: 'マイクが見つかりません。マイクを接続するか、テキスト入力をご利用ください。',
  },
  device_busy: {
    en: 'The microphone is busy in another app. Close other audio apps and retry.',
    ja: 'マイクが他のアプリで使用中です。他の音声アプリを閉じて再試行してください。',
  },
  not_supported: {
    en: 'Voice recording is not supported in this browser.',
    ja: 'このブラウザでは音声録音を利用できません。',
  },
  insecure_context: {
    en: 'Microphone access requires an HTTPS connection.',
    ja: 'マイクの使用にはHTTPS接続が必要です。',
  },
  already_recording: {
    en: 'Recording is already in progress.',
    ja: 'すでに録音中です。',
  },
  empty_recording: {
    en: 'No audio was captured. Please speak clearly and try again.',
    ja: '音声が検出されませんでした。はっきりと話して、もう一度お試しください。',
  },
  recording_too_large: {
    en: 'Recording exceeded the upload limit. Please keep your answer shorter.',
    ja: '録音が上限を超えました。短く話してください。',
  },
  unknown: {
    en: 'Unable to access the microphone.',
    ja: 'マイクにアクセスできません。',
  },
};

function localizeMicrophoneError(error: MicrophoneAccessError, japanese: boolean): string {
  if (error.code === 'unknown' && error.message) {
    return error.message;
  }
  const entry = MICROPHONE_ERROR_TEXT[error.code];
  return japanese ? entry.ja : entry.en;
}
