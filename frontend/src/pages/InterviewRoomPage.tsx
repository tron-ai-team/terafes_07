import { interviewDifficultyLabel, interviewTypeLabel } from '../utils/interviewLabels';
import { Modal } from '../components/common/Modal';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useUsage } from '../components/usage/Usage';
import { TronLogo } from '../components/common/TronLogo';
import { HUDCircle } from '../components/common/HUDCircle';
import { GlassCard } from '../components/common/GlassCard';
import { tronApi } from '../services/api';
import {
  TronAudioRecorder,
  MicrophoneAccessError,
  classifyMicrophoneError,
} from '../utils/audioRecorder';
import { TronAudioPlayer, normalizeVoiceLanguage } from '../utils/voicePlayback';
import {
  isBrowserSpeechSupported,
  speakWithBrowserFallback,
  stopBrowserSpeechFallback,
} from '../utils/browserSpeechFallback';
import {
  AIInterviewerState,
  InterviewMode,
  InterviewQuestion,
  TranscriptMessage,
} from '../types/interview';
import {
  Mic,
  Square,
  Send,
  Volume2,
  VolumeX,
  Clock,
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  LogOut,
  Languages,
  Loader2,
  Radio,
  Hand,
  RotateCcw,
  SkipForward,
  AlertCircle,
} from 'lucide-react';

// Dynamic Baseline VAD Configuration
const VAD_SPEECH_MARGIN = 12;
const VAD_SILENCE_MARGIN = 5;
const VAD_BASELINE_FRAMES = 35;
const VAD_SILENCE_MS = 1800;
const VAD_MIN_SPEECH_MS = 800;
const VAD_MAX_UTTERANCE_MS = 50000;

export const InterviewRoomPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const resumeId = searchParams.get('interviewId') || searchParams.get('id');
  const { refreshUsage } = useUsage();
  const { interviewConfig, setInterviewConfig, setLastAnalysis, addToast, uiLanguage } = useApp();

  const [remainingSessions, setRemainingSessions] = useState<number | null>(null);
  const [voiceAnswersEnabled, setVoiceAnswersEnabled] = useState<boolean>(
    (interviewConfig.answerMode || 'voice') === 'voice'
  );
  const [interviewLang, setInterviewLang] = useState<'en' | 'ja'>(() =>
    normalizeVoiceLanguage(interviewConfig.language)
  );
  const [interviewMode, setInterviewMode] = useState<InterviewMode>(interviewConfig.mode || 'auto');

  // AI State
  const [aiState, setAiState] = useState<AIInterviewerState>('thinking');
  const [statusMessage, setStatusMessage] = useState(
    uiLanguage === 'ja' ? 'AI面接を準備しています...' : 'Preparing AI interview...'
  );
  const [isAutoplayBlocked, setIsAutoplayBlocked] = useState(false);
  const [hasReplayableAudio, setHasReplayableAudio] = useState(false);
  const [usingBrowserFallback, setUsingBrowserFallback] = useState(false);
  const [micError, setMicError] = useState<MicrophoneAccessError | null>(null);

  // Questions and Session State
  const [interviewId, setInterviewId] = useState('');
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [activeQuestionText, setActiveQuestionText] = useState('');
  const [transcript, setTranscript] = useState<TranscriptMessage[]>([]);
  const [showEnglishTranslation, setShowEnglishTranslation] = useState(false);
  const [showTranscriptPanel, setShowTranscriptPanel] = useState(true);

  // Audio & Microphone State
  const [isRecording, setIsRecording] = useState(false);
  const [isSpeechDetected, setIsSpeechDetected] = useState(false);
  const [silenceCountdown, setSilenceCountdown] = useState<number | null>(null);
  const [audioMeterLevels, setAudioMeterLevels] = useState<number[]>([15, 25, 40, 20, 30, 50, 25, 35]);
  const [userAnswerText, setUserAnswerText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [audioMuted, setAudioMuted] = useState(false);

  // Timer & Session Controls
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [showExitModal, setShowExitModal] = useState(false);

  // Refs
  const audioRecorderRef = useRef<TronAudioRecorder | null>(null);
  const playerRef = useRef<TronAudioPlayer | null>(null);
  if (!playerRef.current) {
    playerRef.current = new TronAudioPlayer();
  }
  const activeStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const transcriptScrollRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const maxUtteranceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Lifecycle & Session Refs
  const hasInitializedRef = useRef(false);
  const isMountedRef = useRef(true);
  const isSessionActiveRef = useRef(true);
  const isFinishedRef = useRef(false);
  const isPausedRef = useRef(false);
  const audioMutedRef = useRef(false);
  const voiceAnswersEnabledRef = useRef(voiceAnswersEnabled);
  const interviewLangRef = useRef<'en' | 'ja'>(interviewLang);
  const interviewIdRef = useRef('');
  const currentQIndexRef = useRef(0);
  const audioPlayGenRef = useRef(0);
  const micSessionGenRef = useRef(0);

  // VAD Refs
  const interviewModeRef = useRef<InterviewMode>(interviewMode);
  const isRecordingRef = useRef(false);
  const isSubmittingRef = useRef(false);
  const hasSpokenRef = useRef(false);
  const speechStartTimeRef = useRef(0);
  const silenceStartTimeRef = useRef<number | null>(null);
  const vadNoiseFloorRef = useRef(0);
  const vadBaselineReadyRef = useRef(false);
  const vadBaselineSamplesRef = useRef<number[]>([]);
  const vadSpeechThreshRef = useRef(VAD_SPEECH_MARGIN);
  const vadSilenceThreshRef = useRef(0);

  useEffect(() => {
    interviewModeRef.current = interviewMode;
  }, [interviewMode]);

  useEffect(() => {
    isRecordingRef.current = isRecording;
  }, [isRecording]);

  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  useEffect(() => {
    audioMutedRef.current = audioMuted;
  }, [audioMuted]);

  useEffect(() => {
    voiceAnswersEnabledRef.current = voiceAnswersEnabled;
  }, [voiceAnswersEnabled]);

  useEffect(() => {
    interviewLangRef.current = interviewLang;
  }, [interviewLang]);

  const isJaSession = interviewLang === 'ja';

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

  const teardownMeter = useCallback(() => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    analyserRef.current = null;
    if (audioContextRef.current) {
      const ctx = audioContextRef.current;
      audioContextRef.current = null;
      if (ctx.state !== 'closed') {
        void ctx.close().catch(() => {});
      }
    }
  }, []);

  // Forward declarations via refs so callbacks never retain stale closures
  const startAudioRecordingRef = useRef<() => Promise<void>>(async () => {});
  const handleAutoTriggerSubmitRef = useRef<() => Promise<void>>(async () => {});

  const stopAudioRecordingOnly = useCallback(async () => {
    micSessionGenRef.current += 1;
    teardownMeter();
    resetVad();

    if (audioRecorderRef.current) {
      audioRecorderRef.current.release();
      audioRecorderRef.current = null;
    }
    if (activeStreamRef.current) {
      activeStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      activeStreamRef.current = null;
    }
    setIsRecording(false);
    isRecordingRef.current = false;
  }, [resetVad, teardownMeter]);

  const cleanupAudioSession = useCallback(() => {
    micSessionGenRef.current += 1;
    audioPlayGenRef.current += 1;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    teardownMeter();
    resetVad();
    if (audioRecorderRef.current) {
      audioRecorderRef.current.release();
      audioRecorderRef.current = null;
    }
    if (activeStreamRef.current) {
      activeStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      activeStreamRef.current = null;
    }
    playerRef.current?.dispose();
    stopBrowserSpeechFallback();
    setIsRecording(false);
    isRecordingRef.current = false;
    setIsAutoplayBlocked(false);
  }, [resetVad, teardownMeter]);

  const afterQuestionSpeech = useCallback(() => {
    if (!isSessionActiveRef.current || isFinishedRef.current || isPausedRef.current) return;
    setAiState('idle');
    setStatusMessage(
      interviewLangRef.current === 'ja'
        ? '回答をお待ちしています...'
        : 'Waiting for your answer...'
    );
    if (voiceAnswersEnabledRef.current && interviewModeRef.current === 'auto') {
      void startAudioRecordingRef.current();
    }
  }, []);

  /**
   * Synthesize and play interviewer questions via backend TTS router (or browser fallback).
   */
  const playAiVoice = useCallback(
    async (text: string, _isInitialQuestion = false) => {
      if (isRecordingRef.current) {
        await stopAudioRecordingOnly();
      }

      const currentGen = ++audioPlayGenRef.current;
      const lang = interviewLangRef.current;
      setUsingBrowserFallback(false);

      if (audioMutedRef.current || !text.trim() || isPausedRef.current) {
        afterQuestionSpeech();
        return;
      }

      setAiState('thinking');
      setStatusMessage(
        lang === 'ja' ? '質問音声を準備しています...' : 'Preparing question audio...'
      );

      try {
        const controller = new AbortController();
        abortControllerRef.current = controller;
        const blobUrl = await tronApi.synthesizeSpeech(text, lang, controller.signal);
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }

        if (
          audioPlayGenRef.current !== currentGen ||
          !isSessionActiveRef.current ||
          isFinishedRef.current ||
          isPausedRef.current
        ) {
          URL.revokeObjectURL(blobUrl);
          return;
        }

        const player = playerRef.current!;
        await player.playUrl(blobUrl, {
          isBlobUrl: true,
          retainForReplay: true,
          onStart: () => {
            if (audioPlayGenRef.current !== currentGen) return;
            setIsAutoplayBlocked(false);
            setHasReplayableAudio(true);
            setAiState('speaking');
            setStatusMessage(
              lang === 'ja'
                ? 'AI面接官が質問を話しています...'
                : 'AI interviewer is speaking...'
            );
          },
          onEnded: () => {
            if (audioPlayGenRef.current !== currentGen) return;
            setHasReplayableAudio(player.hasReplayableAudio);
            afterQuestionSpeech();
          },
          onAutoplayBlocked: () => {
            if (audioPlayGenRef.current !== currentGen) return;
            setIsAutoplayBlocked(true);
            setHasReplayableAudio(true);
            setAiState('idle');
            setStatusMessage(
              lang === 'ja'
                ? '「音声を再生」をクリックして質問を聞いてください'
                : 'Click "Play Audio" to hear the question'
            );
            // Keep mic OFF while autoplay is blocked so user hears the question first
          },
          onError: async () => {
            if (audioPlayGenRef.current !== currentGen) return;
            setHasReplayableAudio(player.hasReplayableAudio);
            if (isBrowserSpeechSupported()) {
              setUsingBrowserFallback(true);
              setAiState('speaking');
              try {
                await speakWithBrowserFallback(text, lang);
              } catch {
                // ignore
              }
            }
            if (audioPlayGenRef.current === currentGen) {
              afterQuestionSpeech();
            }
          },
        });
      } catch {
        if (audioPlayGenRef.current !== currentGen) return;
        if (isBrowserSpeechSupported() && !audioMutedRef.current && !isPausedRef.current) {
          setUsingBrowserFallback(true);
          setAiState('speaking');
          setStatusMessage(
            lang === 'ja'
              ? 'ブラウザ音声で質問を読み上げています...'
              : 'Speaking question via browser fallback...'
          );
          try {
            await speakWithBrowserFallback(text, lang);
          } catch {
            // ignore
          }
          if (audioPlayGenRef.current === currentGen) {
            afterQuestionSpeech();
          }
          return;
        }

        setAiState('idle');
        setStatusMessage(
          lang === 'ja'
            ? '音声を再生できませんでした。テキストを読んで回答してください。'
            : 'Audio synthesis unavailable. You may speak or type your answer.'
        );
        if (voiceAnswersEnabledRef.current && interviewModeRef.current === 'auto') {
          void startAudioRecordingRef.current();
        }
      }
    },
    [afterQuestionSpeech, stopAudioRecordingOnly]
  );

  /**
   * Play backend-synthesized audio directly from returned `audio_url` (avoids duplicate TTS).
   */
  const playReturnedAudio = useCallback(
    async (
      audioUrl: string,
      fallbackText: string,
      options?: { browserSpeechFallback?: boolean }
    ) => {
      if (isRecordingRef.current) {
        await stopAudioRecordingOnly();
      }

      const currentGen = ++audioPlayGenRef.current;
      const lang = interviewLangRef.current;
      setUsingBrowserFallback(false);

      if (audioMutedRef.current || isPausedRef.current) {
        afterQuestionSpeech();
        return;
      }

      if (!audioUrl) {
        if (options?.browserSpeechFallback && fallbackText && isBrowserSpeechSupported()) {
          setUsingBrowserFallback(true);
          setAiState('speaking');
          setStatusMessage(
            lang === 'ja'
              ? 'ブラウザ音声で質問を読み上げています...'
              : 'Speaking question via browser fallback...'
          );
          try {
            await speakWithBrowserFallback(fallbackText, lang);
          } catch {
            // ignore
          }
          if (audioPlayGenRef.current === currentGen) {
            afterQuestionSpeech();
          }
          return;
        }
        afterQuestionSpeech();
        return;
      }

      setAiState('thinking');
      setStatusMessage(
        lang === 'ja' ? '次の質問音声を読み込んでいます...' : 'Loading next question audio...'
      );

      const resolvedUrl = tronApi.resolveAudioUrl(audioUrl);
      const player = playerRef.current!;

      await player.playUrl(resolvedUrl, {
        retainForReplay: true,
        onStart: () => {
          if (audioPlayGenRef.current !== currentGen) return;
          setIsAutoplayBlocked(false);
          setHasReplayableAudio(true);
          setAiState('speaking');
          setStatusMessage(
            lang === 'ja'
              ? 'AI面接官が質問を話しています...'
              : 'AI interviewer is speaking...'
          );
        },
        onEnded: () => {
          if (audioPlayGenRef.current !== currentGen) return;
          setHasReplayableAudio(player.hasReplayableAudio);
          afterQuestionSpeech();
        },
        onAutoplayBlocked: () => {
          if (audioPlayGenRef.current !== currentGen) return;
          setIsAutoplayBlocked(true);
          setHasReplayableAudio(true);
          setAiState('idle');
          setStatusMessage(
            lang === 'ja'
              ? '「音声を再生」をクリックして質問を聞いてください'
              : 'Click "Play Audio" to hear the question'
          );
        },
        onError: async () => {
          if (audioPlayGenRef.current !== currentGen) return;
          setHasReplayableAudio(player.hasReplayableAudio);
          if (fallbackText && isBrowserSpeechSupported()) {
            setUsingBrowserFallback(true);
            setAiState('speaking');
            try {
              await speakWithBrowserFallback(fallbackText, lang);
            } catch {
              // ignore
            }
          }
          if (audioPlayGenRef.current === currentGen) {
            afterQuestionSpeech();
          }
        },
      });
    },
    [afterQuestionSpeech, stopAudioRecordingOnly]
  );

  const handleStartOpeningAudio = async () => {
    playerRef.current?.unlockOnUserGesture();
    setIsAutoplayBlocked(false);
    const player = playerRef.current!;
    const currentGen = ++audioPlayGenRef.current;
    const lang = interviewLangRef.current;

    if (player.hasReplayableAudio) {
      setAiState('speaking');
      setStatusMessage(
        lang === 'ja' ? 'AI面接官が質問を話しています...' : 'AI interviewer is speaking...'
      );
      const outcome = await player.replayLast({
        onEnded: () => {
          if (audioPlayGenRef.current === currentGen) afterQuestionSpeech();
        },
        onAutoplayBlocked: () => {
          if (audioPlayGenRef.current === currentGen) {
            setIsAutoplayBlocked(true);
            setAiState('idle');
          }
        },
        onError: () => {
          if (audioPlayGenRef.current === currentGen) {
            const textToPlay = activeQuestionText || questions[currentQIndex]?.textJa || '';
            if (textToPlay) void playAiVoice(textToPlay, false);
            else afterQuestionSpeech();
          }
        },
      });
      if (outcome === 'playing' || outcome === 'blocked') return;
    }

    const textToPlay = activeQuestionText || questions[currentQIndex]?.textJa || '';
    if (textToPlay) {
      void playAiVoice(textToPlay, false);
    } else {
      afterQuestionSpeech();
    }
  };

  const handleReplayQuestionAudio = async () => {
    playerRef.current?.unlockOnUserGesture();
    if (isPausedRef.current || isSubmittingRef.current) return;
    if (isRecordingRef.current) {
      await stopAudioRecordingOnly();
    }

    setIsAutoplayBlocked(false);
    const player = playerRef.current!;
    const currentGen = ++audioPlayGenRef.current;
    const lang = interviewLangRef.current;

    if (player.hasReplayableAudio) {
      setAiState('speaking');
      setStatusMessage(
        lang === 'ja' ? '質問音声を再再生しています...' : 'Replaying question audio...'
      );
      const outcome = await player.replayLast({
        onEnded: () => {
          if (audioPlayGenRef.current === currentGen) afterQuestionSpeech();
        },
        onError: () => {
          if (audioPlayGenRef.current === currentGen) {
            setHasReplayableAudio(false);
            const fallback = activeQuestionText || questions[currentQIndex]?.textJa || '';
            if (fallback) void playAiVoice(fallback, false);
            else afterQuestionSpeech();
          }
        },
      });
      if (outcome === 'playing') return;
    }

    const fallback = activeQuestionText || questions[currentQIndex]?.textJa || '';
    if (fallback) {
      void playAiVoice(fallback, false);
    }
  };

  const handleSkipBlockedAudio = () => {
    playerRef.current?.unlockOnUserGesture();
    setIsAutoplayBlocked(false);
    playerRef.current?.stop({ clearReplay: false });
    afterQuestionSpeech();
  };

  // Resynchronize interview turn from server on HTTP 409 conflict
  const resyncFromServer = useCallback(async (id: string) => {
    if (!id) return;
    try {
      const detail = await tronApi.getInterviewDetail(id);
      if (!isMountedRef.current || interviewIdRef.current !== id) return;
      if (detail.finished) {
        isFinishedRef.current = true;
        const analysis = await tronApi.getInterviewAnalysis(id, interviewConfig, detail.transcript || []);
        setLastAnalysis(analysis);
        navigate('/career/interview/feedback');
        return;
      }
      if (Array.isArray(detail.transcript)) {
        setTranscript(detail.transcript);
        const lastAi = [...detail.transcript].reverse().find((m) => m.sender === 'ai');
        if (lastAi?.text) {
          setActiveQuestionText(lastAi.text);
        }
      }
      const nextIdx = (detail as { currentQuestionIndex?: number }).currentQuestionIndex;
      if (typeof nextIdx === 'number') {
        currentQIndexRef.current = nextIdx;
        setCurrentQIndex(nextIdx);
      }
    } catch {
      // Keep current room state if resync check fails
    }
  }, [interviewConfig, navigate, setLastAnalysis]);

  // Initialize Session
  useEffect(() => {
    isMountedRef.current = true;
    isSessionActiveRef.current = true;

    if (hasInitializedRef.current) return;
    hasInitializedRef.current = true;
    isFinishedRef.current = false;

    async function init() {
      try {
        setAiState('thinking');
        setStatusMessage(
          uiLanguage === 'ja' ? 'AI面接を初期化しています...' : 'Initializing AI interview...'
        );

        // Resume existing session by URL query param (?interviewId=...)
        if (resumeId) {
          const detail = await tronApi.resumeInterview(resumeId);
          if (!isMountedRef.current) return;
          if (detail.finished) {
            throw new Error(
              uiLanguage === 'ja'
                ? 'この面接はすでに終了しています。'
                : 'This interview has already ended.'
            );
          }

          const resolvedLang = normalizeVoiceLanguage(
            detail.language || detail.config?.language || interviewConfig.language
          );
          interviewLangRef.current = resolvedLang;
          setInterviewLang(resolvedLang);

          const resolvedMode: InterviewMode = detail.config?.mode || interviewConfig.mode || 'auto';
          interviewModeRef.current = resolvedMode;
          setInterviewMode(resolvedMode);

          const resolvedAnswerMode =
            detail.config?.answerMode || interviewConfig.answerMode || 'voice';
          const voiceEnabled = resolvedAnswerMode === 'voice';
          voiceAnswersEnabledRef.current = voiceEnabled;
          setVoiceAnswersEnabled(voiceEnabled);

          if (detail.config) {
            setInterviewConfig((prev) => ({
              ...prev,
              ...detail.config,
              language: resolvedLang === 'ja' ? 'japanese' : 'english',
            }));
          }

          const restoredTranscript = detail.transcript || [];
          const total = detail.questionCount || detail.config?.questionCount || 5;
          const aiMessages = restoredTranscript.filter((m) => m.sender === 'ai');
          const restoredQuestions: InterviewQuestion[] = Array.from({ length: total }, (_, i) => ({
            id: `q-${i + 1}`,
            questionNumber: i + 1,
            totalQuestions: total,
            textJa: aiMessages[i]?.text || '',
          }));
          const idx = Math.min(detail.currentQuestionIndex ?? Math.max(0, aiMessages.length - 1), total - 1);

          setInterviewId(detail.id);
          interviewIdRef.current = detail.id;
          setQuestions(restoredQuestions);
          setCurrentQIndex(Math.max(0, idx));
          currentQIndexRef.current = Math.max(0, idx);
          setTranscript(restoredTranscript);

          const lastAi = [...restoredTranscript].reverse().find((m) => m.sender === 'ai');
          const currentQText = lastAi?.text || restoredQuestions[Math.max(0, idx)]?.textJa || '';
          setActiveQuestionText(currentQText);

          addToast(
            resolvedLang === 'ja' ? '中断した面接を再開しました。' : 'Resumed your interview.',
            'success'
          );

          if (currentQText) {
            void playAiVoice(currentQText, false);
          } else {
            afterQuestionSpeech();
          }
          return;
        }

        const session = await tronApi.startInterview(interviewConfig);
        refreshUsage('interview');
        if (!isMountedRef.current) return;

        const resolvedLang = normalizeVoiceLanguage(
          session.config?.language || interviewConfig.language
        );
        interviewLangRef.current = resolvedLang;
        setInterviewLang(resolvedLang);

        const resolvedMode: InterviewMode = session.config?.mode || interviewConfig.mode || 'auto';
        interviewModeRef.current = resolvedMode;
        setInterviewMode(resolvedMode);

        const voiceEnabled = (session.config?.answerMode || interviewConfig.answerMode || 'voice') === 'voice';
        voiceAnswersEnabledRef.current = voiceEnabled;
        setVoiceAnswersEnabled(voiceEnabled);

        setInterviewId(session.interviewId);
        interviewIdRef.current = session.interviewId;
        // Persist interviewId in URL so browser refresh resumes instead of creating a duplicate session
        setSearchParams({ interviewId: session.interviewId }, { replace: true });

        if (typeof session.remainingSessions === 'number') {
          setRemainingSessions(session.remainingSessions);
        }

        setQuestions(session.questions);
        setCurrentQIndex(0);
        currentQIndexRef.current = 0;
        setTranscript(session.transcript);

        const initialQ = session.transcript[0]?.text || session.questions[0]?.textJa || '';
        setActiveQuestionText(initialQ);

        void playAiVoice(initialQ, true);
      } catch (err: unknown) {
        if (!isMountedRef.current) return;
        setAiState('error');
        const message = String((err as { message?: string })?.message || '');
        const quotaBlocked =
          message.toLowerCase().includes('interview limit') || message.includes('上限');
        setStatusMessage(
          quotaBlocked
            ? uiLanguage === 'ja'
              ? '本日の面接回数の上限に達しました。明日また挑戦してください。'
              : "You have reached today's interview limit. Please continue tomorrow."
            : message || 'AI Backend connection error'
        );
        addToast(
          quotaBlocked
            ? uiLanguage === 'ja'
              ? '本日の上限に達しました。履歴から過去の結果を確認できます。'
              : 'Daily limit reached. You can review past results in History.'
            : uiLanguage === 'ja'
            ? `面接の初期化に失敗しました: ${message || '接続エラー'}`
            : `Failed to initialize interview: ${message || 'Backend offline'}`,
          'error'
        );
      }
    }

    void init();

    return () => {
      isMountedRef.current = false;
      isSessionActiveRef.current = false;
      cleanupAudioSession();
      if (timerRef.current) clearInterval(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on room mount
  }, []);

  // Stop microphone safely when tab is backgrounded
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden' && isRecordingRef.current) {
        void stopAudioRecordingOnly();
        setAiState('idle');
        setStatusMessage(
          interviewLangRef.current === 'ja'
            ? 'タブが非表示になったため録音を停止しました。'
            : 'Recording paused because the tab moved to the background.'
        );
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [stopAudioRecordingOnly]);

  // Elapsed Time Counter
  useEffect(() => {
    if (!isPaused) {
      timerRef.current = setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPaused]);

  useEffect(() => {
    transcriptScrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript.length, isSubmitting]);

  const setupInterviewMeterAndVad = useCallback(
    (stream: MediaStream, micGen: number) => {
      try {
        teardownMeter();
        const AudioContextClass =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioContextClass) return;

        const audioCtx = new AudioContextClass();
        audioContextRef.current = audioCtx;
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
            !isRecordingRef.current ||
            micSessionGenRef.current !== micGen
          ) {
            return;
          }

          analyserRef.current.getByteFrequencyData(dataArray);
          const normalized = Array.from(dataArray.slice(0, 8)).map((v) =>
            Math.max(12, Math.min(100, Math.round((v / 255) * 100)))
          );
          setAudioMeterLevels(normalized);

          if (interviewModeRef.current !== 'auto' || isSubmittingRef.current) {
            animationFrameRef.current = requestAnimationFrame(updateMeterAndVad);
            return;
          }

          const voiceBins = dataArray.slice(1, 18);
          let sum = 0;
          for (let i = 0; i < voiceBins.length; i++) sum += voiceBins[i];
          const energy = sum / Math.max(1, voiceBins.length);
          const now = Date.now();

          if (!vadBaselineReadyRef.current) {
            vadBaselineSamplesRef.current.push(energy);
            if (vadBaselineSamplesRef.current.length >= VAD_BASELINE_FRAMES) {
              const sorted = [...vadBaselineSamplesRef.current].sort((a, b) => a - b);
              const median = sorted[Math.floor(sorted.length / 2)];
              vadNoiseFloorRef.current = median;
              vadSpeechThreshRef.current = median + VAD_SPEECH_MARGIN;
              vadSilenceThreshRef.current = median + VAD_SILENCE_MARGIN;
              vadBaselineReadyRef.current = true;
            }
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
                  void handleAutoTriggerSubmitRef.current();
                  return;
                }
              }
            }
          }

          animationFrameRef.current = requestAnimationFrame(updateMeterAndVad);
        };

        updateMeterAndVad();
      } catch {
        // ignore visualizer failure
      }
    },
    [resetVad, teardownMeter]
  );

  const startAudioRecording = useCallback(async () => {
    if (!isSessionActiveRef.current || isFinishedRef.current || isPausedRef.current) return;
    if (!voiceAnswersEnabledRef.current) return;
    if (isRecordingRef.current || isSubmittingRef.current) return;

    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }

    // Cancel any in-flight TTS fetch/playback on user barge-in or mic start
    audioPlayGenRef.current += 1;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    playerRef.current?.unlockOnUserGesture();
    playerRef.current?.stop({ clearReplay: false });
    stopBrowserSpeechFallback();

    const myMicGen = ++micSessionGenRef.current;
    resetVad();
    setMicError(null);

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
            micSessionGenRef.current === myMicGen &&
            isRecordingRef.current &&
            !isSubmittingRef.current
          ) {
            if (interviewModeRef.current === 'auto') {
              void handleAutoTriggerSubmitRef.current();
            } else {
              void stopAudioRecording();
            }
          }
        },
      });

      if (
        micSessionGenRef.current !== myMicGen ||
        !isSessionActiveRef.current ||
        isFinishedRef.current ||
        isPausedRef.current
      ) {
        recorder.release();
        if (audioRecorderRef.current === recorder) audioRecorderRef.current = null;
        return;
      }

      activeStreamRef.current = stream;
      setIsRecording(true);
      isRecordingRef.current = true;
      setAiState('listening');
      setStatusMessage(
        interviewLangRef.current === 'ja'
          ? '回答を聞いています...'
          : 'Listening for your answer...'
      );

      setupInterviewMeterAndVad(stream, myMicGen);

      if (interviewModeRef.current === 'manual') {
        addToast(
          interviewLangRef.current === 'ja'
            ? 'マイク録音中。回答を話してください。'
            : 'Microphone active. Speak your answer clearly.',
          'info'
        );
      }
    } catch (err) {
      recorder.release();
      if (audioRecorderRef.current === recorder) audioRecorderRef.current = null;
      if (micSessionGenRef.current !== myMicGen) return;

      const classified = classifyMicrophoneError(err);
      setMicError(classified);
      setIsRecording(false);
      isRecordingRef.current = false;
      setAiState('idle');
      setStatusMessage(
        interviewLangRef.current === 'ja'
          ? 'マイクが利用できません。下の入力欄からテキストで回答できます。'
          : 'Microphone unavailable. You can type your answer below.'
      );
      addToast(classified.message, 'warning');
    }
  }, [addToast, resetVad, setupInterviewMeterAndVad]);

  startAudioRecordingRef.current = startAudioRecording;

  /**
   * Manual Mode STT-only transcription: uses dedicated /voice-transcribe endpoint
   * with authoritative saved session language (ZERO standalone chat / TTS calls).
   */
  const stopAudioRecording = async (): Promise<string> => {
    micSessionGenRef.current += 1;
    teardownMeter();
    resetVad();

    if (!audioRecorderRef.current || !isRecordingRef.current) {
      setIsRecording(false);
      isRecordingRef.current = false;
      return '';
    }

    const lang = interviewLangRef.current;
    setIsRecording(false);
    isRecordingRef.current = false;
    setAudioMeterLevels([15, 25, 40, 20, 30, 50, 25, 35]);
    setStatusMessage(lang === 'ja' ? '音声を文字起こししています...' : 'Transcribing your answer...');
    setAiState('thinking');

    const recorder = audioRecorderRef.current;
    audioRecorderRef.current = null;
    activeStreamRef.current = null;

    try {
      const { blob } = await recorder.stop();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const transcribeRes = await tronApi.transcribeInterviewVoice(
        interviewIdRef.current,
        blob,
        currentQIndexRef.current,
        controller.signal
      );

      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }

      if (transcribeRes.transcript) {
        setUserAnswerText(transcribeRes.transcript);
        addToast(
          lang === 'ja'
            ? `音声認識完了: 「${transcribeRes.transcript.slice(0, 30)}」`
            : `Transcribed: "${transcribeRes.transcript.slice(0, 30)}"`,
          'success'
        );
        return transcribeRes.transcript;
      }
      return '';
    } catch (err: unknown) {
      if (err instanceof MicrophoneAccessError && err.code === 'empty_recording') {
        addToast(
          lang === 'ja'
            ? '音声が検出されませんでした。もう少しはっきりと話してください。'
            : 'Recording was empty. Please speak clearly or type your answer.',
          'warning'
        );
      } else {
        const status = (err as { status?: number })?.status;
        if (status === 409) {
          await resyncFromServer(interviewIdRef.current);
        }
        addToast(
          lang === 'ja'
            ? '音声を認識できませんでした。テキストで入力または再録音してください。'
            : 'Could not transcribe speech. Please type your answer or retry recording.',
          'warning'
        );
      }
      return '';
    } finally {
      setAiState('idle');
      setStatusMessage(lang === 'ja' ? '回答をお待ちしています...' : 'Waiting for your answer...');
    }
  };

  /**
   * Auto Mode: stop recording and submit audio once to /voice-answer.
   */
  const handleAutoTriggerSubmit = useCallback(async () => {
    if (isSubmittingRef.current || !isSessionActiveRef.current || isFinishedRef.current) return;
    isSubmittingRef.current = true;
    micSessionGenRef.current += 1;

    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    teardownMeter();
    resetVad();

    let audioBlob: Blob | null = null;
    if (audioRecorderRef.current) {
      try {
        const res = await audioRecorderRef.current.stop();
        audioBlob = res.blob;
      } catch (recErr) {
        if (recErr instanceof MicrophoneAccessError && recErr.code === 'empty_recording') {
          audioBlob = null;
        }
      }
      audioRecorderRef.current = null;
    }
    activeStreamRef.current = null;

    setIsRecording(false);
    isRecordingRef.current = false;
    setAudioMeterLevels([15, 25, 40, 20, 30, 50, 25, 35]);

    const lang = interviewLangRef.current;

    if (!audioBlob) {
      isSubmittingRef.current = false;
      if (
        interviewModeRef.current === 'auto' &&
        isSessionActiveRef.current &&
        !isFinishedRef.current &&
        !isPausedRef.current
      ) {
        void startAudioRecordingRef.current();
      }
      return;
    }

    setIsSubmitting(true);
    setAiState('thinking');
    setStatusMessage(
      lang === 'ja' ? 'TRON AIが音声回答を解析しています...' : 'TRON AI is processing your voice answer...'
    );

    const currentSessionId = interviewIdRef.current;
    const qIndex = currentQIndexRef.current;
    const timeLocale = lang === 'ja' ? 'ja-JP' : 'en-US';

    try {
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const response = await tronApi.submitInterviewVoiceAnswer(
        currentSessionId,
        audioBlob,
        qIndex,
        controller.signal
      );
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }

      if (!isMountedRef.current || !isSessionActiveRef.current || interviewIdRef.current !== currentSessionId) {
        return;
      }

      const userMsg: TranscriptMessage = {
        id: 'usr-' + Date.now(),
        sender: 'user',
        text: response.transcript || '(Speech recorded)',
        timestamp: new Date().toLocaleTimeString(timeLocale, { hour: '2-digit', minute: '2-digit' }),
      };

      if (response.isFinished) {
        isFinishedRef.current = true;
        setTranscript((prev) => [...prev, userMsg]);
        setIsSubmitting(false);
        isSubmittingRef.current = false;
        setAiState('speaking');
        setStatusMessage(
          lang === 'ja'
            ? '全質問が終了しました。評価を生成中...'
            : 'Interview completed! Retrieving evaluation...'
        );
        addToast(
          lang === 'ja'
            ? '全質問が終了しました！AI面接評価を取得しています...'
            : 'All questions answered! Preparing performance analysis...',
          'success'
        );

        try {
          const analysis = await tronApi.getInterviewAnalysis(
            currentSessionId,
            interviewConfig,
            [...transcript, userMsg]
          );
          setLastAnalysis(analysis);
          navigate('/career/interview/feedback');
        } catch (err: unknown) {
          const errMsg = (err as { message?: string })?.message || 'Unknown error';
          addToast(`Evaluation error: ${errMsg}`, 'error');
        }
      } else {
        const aiMsg: TranscriptMessage = {
          id: 'ai-' + Date.now(),
          sender: 'ai',
          text: response.nextQuestionText,
          timestamp: new Date().toLocaleTimeString(timeLocale, { hour: '2-digit', minute: '2-digit' }),
          isFollowUp: true,
        };
        setTranscript((prev) => [...prev, userMsg, aiMsg]);

        const nextIdx = response.nextQuestionIndex;
        currentQIndexRef.current = nextIdx;
        setCurrentQIndex(nextIdx);

        const nextText = response.nextQuestionText;
        setActiveQuestionText(nextText);
        setQuestions((prev) =>
          prev.map((q, idx) => (idx === nextIdx ? { ...q, textJa: nextText } : q))
        );

        setIsSubmitting(false);
        isSubmittingRef.current = false;

        if (response.audio_url) {
          void playReturnedAudio(response.audio_url, nextText, {
            browserSpeechFallback: response.browserSpeechFallback,
          });
        } else {
          void playReturnedAudio('', nextText, {
            browserSpeechFallback: response.browserSpeechFallback ?? true,
          });
        }
      }
    } catch (err: unknown) {
      setIsSubmitting(false);
      isSubmittingRef.current = false;

      const status = (err as { status?: number })?.status;
      const errMsg = (err as { message?: string })?.message || '';
      if (status === 409 || errMsg.includes('409')) {
        setAiState('idle');
        setStatusMessage(lang === 'ja' ? '質問ターンを同期しています...' : 'Synchronizing turn state...');
        addToast(
          lang === 'ja'
            ? '質問ターンを最新状態に同期しました。'
            : 'Synchronized with the current interview question.',
          'warning'
        );
        await resyncFromServer(currentSessionId);
        return;
      }

      if (status === 422 || errMsg.toLowerCase().includes('no speech') || errMsg.includes('No Japanese')) {
        setAiState('idle');
        addToast(
          lang === 'ja'
            ? '音声がはっきり認識できませんでした。もう一度話してください。'
            : 'No clear speech was detected. Please speak again.',
          'warning'
        );
      } else {
        setAiState('error');
        setStatusMessage(lang === 'ja' ? '送信エラー。再試行してください。' : 'Error submitting voice answer. Please retry.');
        addToast(errMsg || 'Connection error. Please try again.', 'error');
      }

      if (
        interviewModeRef.current === 'auto' &&
        isSessionActiveRef.current &&
        !isFinishedRef.current &&
        !isPausedRef.current
      ) {
        restartTimerRef.current = setTimeout(() => {
          if (
            interviewModeRef.current === 'auto' &&
            isSessionActiveRef.current &&
            !isFinishedRef.current &&
            !isPausedRef.current
          ) {
            void startAudioRecordingRef.current();
          }
        }, 1800);
      }
    }
  }, [
    addToast,
    interviewConfig,
    navigate,
    playReturnedAudio,
    resetVad,
    resyncFromServer,
    setLastAnalysis,
    teardownMeter,
    transcript,
  ]);

  handleAutoTriggerSubmitRef.current = handleAutoTriggerSubmit;

  const executeAnswerSubmission = async (textToSubmit: string) => {
    if (isSubmittingRef.current || !isSessionActiveRef.current || isFinishedRef.current) return;
    isSubmittingRef.current = true;

    const lang = interviewLangRef.current;
    setIsSubmitting(true);
    setAiState('thinking');
    setStatusMessage(
      lang === 'ja' ? 'TRON AIが回答を評価しています...' : 'TRON AI is evaluating your answer...'
    );

    const currentSessionId = interviewIdRef.current;
    const qIndex = currentQIndexRef.current;

    try {
      const response = await tronApi.submitAnswer(
        currentSessionId,
        qIndex,
        questions.length || 5,
        textToSubmit
      );

      if (!isMountedRef.current || !isSessionActiveRef.current || interviewIdRef.current !== currentSessionId) {
        isSubmittingRef.current = false;
        return;
      }

      // Clear draft ONLY after server confirms persistence
      setUserAnswerText('');
      setTranscript((prev) => [...prev, response.userMessage, response.aiFollowUpMessage]);
      setIsSubmitting(false);
      isSubmittingRef.current = false;

      if (response.isFinished) {
        isFinishedRef.current = true;
        setAiState('speaking');
        setStatusMessage(
          lang === 'ja'
            ? '全質問が終了しました。評価を生成中...'
            : 'Interview completed! Retrieving evaluation...'
        );
        addToast(
          lang === 'ja'
            ? '全質問が終了しました！AI面接評価を取得しています...'
            : 'All questions answered! Preparing performance analysis...',
          'success'
        );

        try {
          const analysis = await tronApi.getInterviewAnalysis(
            currentSessionId,
            interviewConfig,
            [...transcript, response.userMessage, response.aiFollowUpMessage]
          );
          setLastAnalysis(analysis);
          navigate('/career/interview/feedback');
        } catch (err: unknown) {
          const errMsg = (err as { message?: string })?.message || 'Unknown error';
          addToast(`Evaluation error: ${errMsg}`, 'error');
        }
      } else {
        const nextIdx = response.nextQuestionIndex;
        currentQIndexRef.current = nextIdx;
        setCurrentQIndex(nextIdx);

        const nextQuestionText = response.aiFollowUpMessage.text;
        setActiveQuestionText(nextQuestionText);

        setQuestions((prev) =>
          prev.map((q, idx) => (idx === nextIdx ? { ...q, textJa: nextQuestionText } : q))
        );

        void playAiVoice(nextQuestionText, false);
      }
    } catch (err: unknown) {
      setIsSubmitting(false);
      isSubmittingRef.current = false;
      const status = (err as { status?: number })?.status;
      const errMsg = (err as { message?: string })?.message || 'Connection error. Please try again.';
      if (status === 409 || errMsg.includes('409')) {
        await resyncFromServer(currentSessionId);
      }
      setAiState('error');
      setStatusMessage(
        lang === 'ja' ? '送信エラー。下の入力内容を保持しています。' : 'Submission failed — your draft is preserved.'
      );
      addToast(errMsg, 'error');
    }
  };

  const handleSubmitAnswer = async () => {
    playerRef.current?.unlockOnUserGesture();
    if (isRecording) {
      const transcribed = await stopAudioRecording();
      const textToSubmit = transcribed.trim() || userAnswerText.trim();
      if (!textToSubmit) {
        addToast(
          interviewLangRef.current === 'ja'
            ? '回答内容を入力するか、マイクで話してから送信してください。'
            : 'Please enter or speak your answer before submitting.',
          'warning'
        );
        return;
      }
      await executeAnswerSubmission(textToSubmit);
      return;
    }

    const textToSubmit = userAnswerText.trim();
    if (!textToSubmit) {
      addToast(
        interviewLangRef.current === 'ja'
          ? '回答内容を入力するか、マイクで話してから送信してください。'
          : 'Please enter or speak your answer before submitting.',
        'warning'
      );
      return;
    }

    await executeAnswerSubmission(textToSubmit);
  };

  const handleTogglePause = async () => {
    const nextPaused = !isPaused;
    setIsPaused(nextPaused);
    isPausedRef.current = nextPaused;

    if (nextPaused) {
      if (restartTimerRef.current) {
        clearTimeout(restartTimerRef.current);
        restartTimerRef.current = null;
      }
      if (isRecordingRef.current) {
        await stopAudioRecordingOnly();
      }
      playerRef.current?.stop({ clearReplay: false });
      stopBrowserSpeechFallback();
      setAiState('idle');
      setStatusMessage(isJaSession ? '面接を一時停止中...' : 'Interview paused');
    } else {
      setStatusMessage(isJaSession ? '面接を再開しました' : 'Interview resumed');
      if (voiceAnswersEnabledRef.current && interviewModeRef.current === 'auto') {
        void startAudioRecording();
      }
    }
  };

  const handleToggleMute = () => {
    const nextMuted = !audioMuted;
    setAudioMuted(nextMuted);
    audioMutedRef.current = nextMuted;
    playerRef.current?.setMuted(nextMuted);
    if (nextMuted && aiState === 'speaking') {
      afterQuestionSpeech();
    }
  };

  const handleFinishEarly = async () => {
    setShowExitModal(false);
    isSessionActiveRef.current = false;
    isFinishedRef.current = true;
    cleanupAudioSession();
    try {
      const analysis = await tronApi.getInterviewAnalysis(
        interviewIdRef.current,
        interviewConfig,
        transcript
      );
      setLastAnalysis(analysis);
      navigate('/career/interview/feedback');
    } catch {
      navigate('/career/interview/setup');
    }
  };

  const handleSwitchMode = (mode: InterviewMode) => {
    playerRef.current?.unlockOnUserGesture();
    setInterviewMode(mode);
    interviewModeRef.current = mode;
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (mode === 'manual' && isRecordingRef.current) {
      void stopAudioRecording();
    } else if (
      mode === 'auto' &&
      voiceAnswersEnabledRef.current &&
      !isRecordingRef.current &&
      aiState !== 'speaking' &&
      !isSubmittingRef.current &&
      !isPausedRef.current &&
      !isAutoplayBlocked
    ) {
      void startAudioRecording();
    }
    addToast(
      isJaSession
        ? mode === 'auto'
          ? '自動面接モード (ハンズフリー) に切り替えました'
          : '手動面接モードに切り替えました'
        : mode === 'auto'
        ? 'Switched to Auto Interview Mode (Hands-free)'
        : 'Switched to Manual Interview Mode',
      'info'
    );
  };

  const currentQ = questions[currentQIndex] || {
    questionNumber: 1,
    totalQuestions: 5,
    categoryJa: isJaSession ? '自己紹介' : 'Introduction',
    textJa: isJaSession
      ? '本日はお時間をいただきありがとうございます。まず簡単に自己紹介と、これまでのご経歴をお願いいたします。'
      : 'Thank you for your time today. To start, could you briefly introduce yourself and walk me through your background?',
    textEn:
      'Thank you for your time today. First, please introduce yourself briefly and tell us about your background.',
  };

  const displayQuestion = activeQuestionText || currentQ.textJa;

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  if (aiState === 'error' && !interviewId) {
    return (
      <div className="flex-1 flex items-center justify-center py-10 px-4">
        <GlassCard className="max-w-md w-full p-8 text-center space-y-4">
          <TronLogo size="lg" />
          <h1 className="text-xl font-extrabold text-tron-ink font-display">
            {uiLanguage === 'ja' ? '面接を開始できませんでした' : 'Could not start interview'}
          </h1>
          <p className="text-sm text-tron-muted">
            {statusMessage ||
              (uiLanguage === 'ja'
                ? 'TRON AIに接続できません。設定に戻ってやり直してください。'
                : 'TRON AI is temporarily unavailable. Return to setup and try again.')}
          </p>
          <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-2xl text-sm font-semibold text-tron-ink-accent bg-tron-selected border border-tron-line hover:bg-tron-selected"
            >
              {uiLanguage === 'ja' ? '再試行' : 'Retry'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/career/interview/setup')}
              className="px-5 py-2.5 rounded-2xl text-sm font-semibold text-white bg-gradient-to-r from-[#008CFF] to-[#0066FF] shadow-md"
            >
              {uiLanguage === 'ja' ? 'セットアップへ戻る' : 'Back to Setup'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/career/interview')}
              className="px-5 py-2.5 rounded-2xl text-sm font-semibold text-tron-ink bg-tron-surface border border-tron-line"
            >
              {uiLanguage === 'ja' ? 'ダッシュボードへ' : 'Interview Dashboard'}
            </button>
          </div>
        </GlassCard>
      </div>
    );
  }

  return (
    <div className="relative flex-1 flex flex-col justify-between max-w-6xl mx-auto w-full select-none py-1 px-1 sm:px-2 min-w-0 overflow-x-hidden">
      {/* Top Status Bar */}
      <GlassCard className="px-3 sm:px-5 py-2.5 sm:py-3 mb-3 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
        {/* Company & Role */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-blue-500/10 border border-tron-line text-tron-ink-accent flex items-center justify-center font-bold text-xs shrink-0">
            AI
          </div>
          <div className="min-w-0">
            <div className="font-bold text-xs sm:text-sm text-tron-ink flex flex-wrap items-center gap-1.5">
              <span className="truncate max-w-[160px] sm:max-w-none">{interviewConfig.companyName}</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-tron-selected text-tron-ink-accent">
                {interviewTypeLabel(interviewConfig.type, uiLanguage === 'ja')}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-tron-selected text-tron-ink-accent uppercase">
                {interviewDifficultyLabel(interviewConfig.difficulty, uiLanguage === 'ja')}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-tron-well text-tron-ink uppercase">
                {isJaSession ? 'JA' : 'EN'}
              </span>
            </div>
            <div className="text-xs text-tron-muted mt-0.5 truncate">{interviewConfig.jobPosition}</div>
          </div>
        </div>

        {/* Auto / Manual Mode Toggle */}
        {voiceAnswersEnabled && (
          <div className="flex items-center p-1 rounded-full bg-tron-well border border-tron-line shadow-2xs">
            <button
              type="button"
              data-testid="interview-mode-auto"
              onClick={() => handleSwitchMode('auto')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all min-h-[34px] ${
                interviewMode === 'auto'
                  ? 'bg-gradient-to-r from-[#00DFFF] to-[#008CFF] text-white shadow-xs'
                  : 'text-tron-muted hover:text-tron-ink'
              }`}
            >
              <Radio className="w-3 h-3" />
              <span>{isJaSession ? '自動' : 'Auto'}</span>
            </button>
            <button
              type="button"
              data-testid="interview-mode-manual"
              onClick={() => handleSwitchMode('manual')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all min-h-[34px] ${
                interviewMode === 'manual'
                  ? 'bg-gradient-to-r from-[#00DFFF] to-[#008CFF] text-white shadow-xs'
                  : 'text-tron-muted hover:text-tron-ink'
              }`}
            >
              <Hand className="w-3 h-3" />
              <span>{isJaSession ? '手動' : 'Manual'}</span>
            </button>
          </div>
        )}

        {/* Question Counter, Timer, AI Badge */}
        <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs font-semibold">
          <div className="flex items-center gap-1 text-tron-muted">
            <span className="text-tron-muted">Q:</span>
            <span className="text-tron-ink-accent font-extrabold text-sm">{currentQIndex + 1}</span>
            <span className="text-tron-muted">/ {questions.length || 5}</span>
          </div>

          <div className="flex items-center gap-1 text-tron-muted">
            <Clock className="w-3.5 h-3.5 text-tron-muted" />
            <span className="font-mono text-tron-ink">{formatTimer(elapsedSeconds)}</span>
          </div>

          {remainingSessions !== null && (
            <div className="flex items-center gap-1 text-tron-muted">
              <span className="text-tron-muted">{isJaSession ? '残り' : 'Left'}:</span>
              <span className="font-bold text-tron-ink-accent">{remainingSessions}</span>
            </div>
          )}

          {!voiceAnswersEnabled && (
            <span className="px-2 py-0.5 rounded-full bg-tron-well text-tron-muted text-[10px] font-bold uppercase">
              {uiLanguage === 'ja' ? 'テキストモード' : 'Text mode'}
            </span>
          )}

          <div className="flex items-center gap-1.5">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                aiState === 'listening'
                  ? 'bg-cyan-400 animate-ping'
                  : aiState === 'speaking'
                  ? 'bg-blue-500 animate-pulse'
                  : aiState === 'thinking'
                  ? 'bg-amber-400 animate-spin'
                  : 'bg-emerald-400'
              }`}
            />
            <span className="capitalize font-bold text-tron-ink" role="status">
              {uiLanguage === 'ja' ? ({ idle: '待機中', listening: '聞き取り中', thinking: '回答を生成中',
                speaking: '読み上げ中', error: 'エラー' }[aiState] ?? aiState) : 'AI · ' + aiState}
            </span>
          </div>
        </div>

        {/* Header Controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="interview-replay-btn"
            onClick={() => void handleReplayQuestionAudio()}
            disabled={!activeQuestionText || isSubmitting || isPaused}
            className="p-2 rounded-xl bg-tron-surface border border-tron-line text-tron-muted hover:text-tron-ink-accent disabled:opacity-40 transition-colors shadow-2xs min-w-[38px] min-h-[38px] flex items-center justify-center"
            title={isJaSession ? '質問をもう一度聞く' : 'Replay question audio'}
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            data-testid="interview-mute-btn"
            onClick={handleToggleMute}
            className="p-2 rounded-xl bg-tron-surface border border-tron-line text-tron-muted hover:text-tron-ink-accent transition-colors shadow-2xs min-w-[38px] min-h-[38px] flex items-center justify-center"
            title={audioMuted ? 'Unmute voice' : 'Mute voice'}
          >
            {audioMuted ? <VolumeX className="w-4 h-4 text-tron-warning" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            data-testid="interview-pause-btn"
            onClick={() => void handleTogglePause()}
            className="p-2 rounded-xl bg-tron-surface border border-tron-line text-tron-muted hover:text-tron-ink-accent transition-colors shadow-2xs min-w-[38px] min-h-[38px] flex items-center justify-center"
            title={isPaused ? 'Resume' : 'Pause'}
          >
            {isPaused ? <Play className="w-4 h-4 text-tron-ink-accent" /> : <Pause className="w-4 h-4" />}
          </button>

          <button
            type="button"
            data-testid="interview-end-btn"
            onClick={() => setShowExitModal(true)}
            className="px-3 py-1.5 rounded-xl bg-tron-danger-bg border border-red-200 text-tron-danger hover:bg-tron-danger-bg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs min-h-[38px]"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{isJaSession ? '終了' : 'End'}</span>
          </button>
        </div>
      </GlassCard>

      {/* Main Center Area */}
      <div className="relative flex flex-col items-center justify-center my-auto py-1">
        <div className="relative flex items-center justify-center">
          <HUDCircle
            size={180}
            animate={aiState === 'thinking' || aiState === 'listening'}
            className="w-[140px] h-[140px] sm:w-[165px] sm:h-[165px] md:w-[180px] md:h-[180px]"
          />
          <div className="absolute inset-0 flex items-center justify-center">
            <TronLogo size="lg" state={aiState} showGlow />
          </div>
        </div>

        <p
          data-testid="interview-status-message"
          className="mt-2 text-xs font-semibold font-mono tracking-wider text-tron-muted uppercase flex items-center gap-2 text-center px-2"
        >
          <span>●</span>
          <span>{statusMessage}</span>
          {usingBrowserFallback && (
            <span className="px-1.5 py-0.5 rounded bg-tron-warning-bg text-tron-warning text-[10px] font-bold">
              {isJaSession ? 'ブラウザ音声' : 'Browser TTS'}
            </span>
          )}
        </p>

        {(isRecording || aiState === 'speaking') && (
          <div className="flex items-center gap-1.5 mt-2 h-6">
            {audioMeterLevels.map((lvl, idx) => (
              <div
                key={idx}
                className={`w-1.5 rounded-full transition-all duration-100 ${
                  isSpeechDetected
                    ? 'bg-gradient-to-t from-emerald-500 to-cyan-400'
                    : 'bg-gradient-to-t from-[#008CFF] to-[#00DFFF]'
                }`}
                style={{ height: `${Math.max(4, lvl * 0.24)}px` }}
              />
            ))}
          </div>
        )}

        {interviewMode === 'auto' && isRecording && (
          <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-semibold border bg-tron-surface border-tron-line text-tron-muted shadow-2xs">
            {isSpeechDetected ? (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-tron-success font-bold">
                  {isJaSession ? '発話を検出中' : 'Answer Detected'}
                </span>
                {silenceCountdown !== null && (
                  <span className="text-tron-warning font-mono text-[10px]">
                    ({silenceCountdown}s)
                  </span>
                )}
              </>
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
                <span>
                  {isJaSession
                    ? 'ハンズフリー：回答を話してください...'
                    : 'Hands-free: Speak your answer...'}
                </span>
              </>
            )}
          </div>
        )}

        {/* Autoplay blocked recovery prompt */}
        {isAutoplayBlocked && (
          <div className="mt-2.5 mb-1 w-full max-w-md mx-auto p-3.5 rounded-2xl bg-tron-surface border border-tron-line shadow-md text-center space-y-2">
            <p className="text-xs font-semibold text-tron-ink">
              {isJaSession
                ? '質問の音声再生を許可するには下のボタンを押してください。'
                : 'Tap below to play the interviewer audio.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                id="start-opening-audio-btn"
                type="button"
                onClick={() => void handleStartOpeningAudio()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#00DFFF] to-[#008CFF] text-white font-bold text-xs shadow-md shadow-blue-500/25 hover:brightness-110 active:scale-95 transition-all cursor-pointer min-h-[40px]"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{isJaSession ? '音声を再生して開始' : 'Play Interview Audio'}</span>
              </button>
              <button
                type="button"
                data-testid="interview-skip-audio-btn"
                onClick={handleSkipBlockedAudio}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-tron-well text-tron-ink font-bold text-xs hover:bg-tron-well min-h-[40px]"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>{isJaSession ? 'スキップして回答' : 'Skip & Answer'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Microphone Error Notice */}
        {micError && (
          <div
            data-testid="interview-mic-error-banner"
            className="mt-2 w-full max-w-xl p-2.5 rounded-xl bg-tron-danger-bg border border-red-200 text-tron-danger text-xs flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-tron-danger shrink-0" />
              <span>{micError.message}</span>
            </div>
            <button
              type="button"
              onClick={() => void startAudioRecording()}
              className="px-3 py-1 rounded-lg bg-red-600 text-white font-bold text-[11px] shrink-0"
            >
              {isJaSession ? '再試行' : 'Retry'}
            </button>
          </div>
        )}

        {/* Current Question Panel */}
        <div className="w-full max-w-3xl mt-3">
          <GlassCard className="p-4 sm:p-5 md:p-6 text-center border-tron-line shadow-md shadow-blue-500/5 relative overflow-hidden">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-tron-selected text-tron-ink-accent">
                  {isJaSession ? currentQ.categoryJa || '面接質問' : currentQ.category || 'Interview Question'}
                </span>
                <span className="text-[11px] text-tron-muted font-medium">
                  Q{currentQIndex + 1}
                </span>
              </div>

              {isJaSession && currentQ.textEn && (
                <button
                  type="button"
                  onClick={() => setShowEnglishTranslation((prev) => !prev)}
                  className="flex items-center gap-1 text-[11px] text-tron-ink-accent hover:text-tron-ink-accent font-semibold bg-tron-selected px-2.5 py-1 rounded-lg border border-tron-line transition-colors"
                >
                  <Languages className="w-3.5 h-3.5" />
                  <span>{showEnglishTranslation ? '日本語のみ' : 'English Translation'}</span>
                </button>
              )}
            </div>

            <h2
              data-testid="interview-active-question"
              className="text-lg sm:text-xl md:text-2xl font-bold text-tron-ink leading-relaxed font-display"
            >
              {isJaSession ? `「${displayQuestion}」` : displayQuestion}
            </h2>

            {isJaSession && showEnglishTranslation && currentQ.textEn && (
              <p className="text-sm text-tron-muted mt-3 pt-3 border-t border-tron-line italic">
                "{currentQ.textEn}"
              </p>
            )}
          </GlassCard>
        </div>
      </div>

      {/* Bottom Controls Area */}
      <div className="w-full max-w-3xl mx-auto mt-3 space-y-3">
        <div className="p-2.5 sm:p-3 rounded-2xl bg-tron-surface border border-tron-line shadow-md flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          {voiceAnswersEnabled && (
            <button
              type="button"
              data-testid="interview-mic-btn"
              disabled={isSubmitting || isPaused}
              onClick={
                isRecording
                  ? () => {
                      if (interviewMode === 'auto') {
                        void handleAutoTriggerSubmit();
                      } else {
                        void stopAudioRecording();
                      }
                    }
                  : () => void startAudioRecording()
              }
              className={`
                flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs transition-all duration-200 shrink-0 min-h-[44px] disabled:opacity-50
                ${
                  isRecording
                    ? 'bg-red-500 text-white shadow-lg shadow-red-500/30 animate-pulse'
                    : 'bg-gradient-to-r from-[#008CFF] to-[#0066FF] text-white shadow-md shadow-blue-500/25 hover:brightness-105'
                }
              `}
            >
              {isRecording ? (
                <>
                  <Square className="w-4 h-4 fill-current" />
                  <span>
                    {interviewMode === 'auto'
                      ? isJaSession
                        ? '今すぐ送信'
                        : 'Send Voice Answer'
                      : isJaSession
                      ? '録音完了・文字起こし'
                      : 'Stop & Transcribe'}
                  </span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" />
                  <span>
                    {interviewMode === 'auto'
                      ? isJaSession
                        ? 'マイク再開'
                        : 'Resume Mic'
                      : isJaSession
                      ? '話す (録音)'
                      : 'Record Answer'}
                  </span>
                </>
              )}
            </button>
          )}

          <input
            id="interview-answer-input"
            type="text"
            value={userAnswerText}
            onChange={(e) => setUserAnswerText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !isSubmitting && void handleSubmitAnswer()}
            placeholder={
              !voiceAnswersEnabled
                ? isJaSession
                  ? 'テキストで回答を入力してください... (Enterで送信)'
                  : 'Type your answer... (press Enter to send)'
                : interviewMode === 'auto'
                ? isJaSession
                  ? '自動音声検知中... (マイクに向かって話すか、直接入力してEnter)'
                  : 'Hands-free listening active... (speak or type and press Enter)'
                : isJaSession
                ? 'マイクで録音するか、日本語で回答を入力してください... (Enterで送信)'
                : 'Record with mic or type your answer in English... (press Enter to submit)'
            }
            className="flex-1 bg-transparent border border-tron-line sm:border-none rounded-xl px-3 py-2.5 text-xs md:text-sm text-tron-ink placeholder:text-tron-muted outline-none min-h-[44px]"
          />

          <button
            id="interview-submit-btn"
            type="button"
            onClick={() => void handleSubmitAnswer()}
            disabled={isSubmitting || isPaused}
            className={`px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#008CFF] to-[#0066FF] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-md shadow-blue-500/20 hover:brightness-105 active:scale-95 transition-all shrink-0 min-h-[44px] disabled:opacity-60 ${
              !userAnswerText.trim() && !isRecording ? 'opacity-80' : ''
            }`}
          >
            {isSubmitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>{isJaSession ? '送信' : 'Submit'}</span>
          </button>
        </div>

        {/* Collapsible Transcript Viewer */}
        <div className="rounded-2xl bg-tron-surface border border-tron-line shadow-xs overflow-hidden">
          <button
            type="button"
            onClick={() => setShowTranscriptPanel((prev) => !prev)}
            className="w-full px-4 py-2 text-xs font-bold text-tron-muted flex items-center justify-between hover:bg-tron-well transition-colors"
          >
            <span>
              {isJaSession
                ? `ライブ文字起こし (${transcript.length} ターン)`
                : `Live Transcript (${transcript.length} turns)`}
            </span>
            {showTranscriptPanel ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showTranscriptPanel && (
            <div className="p-3 max-h-36 overflow-y-auto space-y-2 text-xs border-t border-tron-line">
              {transcript.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex gap-2 items-start ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      msg.sender === 'user'
                        ? 'bg-tron-selected text-tron-ink-accent'
                        : 'bg-tron-well text-tron-ink'
                    }`}
                  >
                    {msg.sender === 'user' ? (uiLanguage === 'ja' ? 'あなた' : 'You') : 'AI'}
                  </span>
                  <p
                    className={`p-2 rounded-xl max-w-[80%] ${
                      msg.sender === 'user'
                        ? 'bg-tron-selected text-tron-ink'
                        : 'bg-tron-surface border border-tron-line text-tron-ink'
                    }`}
                  >
                    {msg.text}
                  </p>
                </div>
              ))}
              <div ref={transcriptScrollRef} />
            </div>
          )}
        </div>
      </div>

      {/* Exit Early Confirmation Modal */}
      {showExitModal && (
        <Modal label={isJaSession ? '面接を終了しますか？' : 'End interview session?'}
          onClose={() => setShowExitModal(false)}>
          <div className="bg-tron-surface rounded-3xl p-6 w-full text-center space-y-4">
            <h3 className="font-extrabold text-base text-tron-ink font-display">
              {isJaSession ? '面接を終了しますか？' : 'End Interview Session?'}
            </h3>
            <p className="text-xs text-tron-muted leading-relaxed">
              {isJaSession
                ? 'これまでの回答に基づいてAI評価とフィードバックを生成します。'
                : 'Your evaluation and feedback will be generated based on answers submitted so far.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowExitModal(false)}
                className="px-4 py-2 rounded-xl bg-tron-well hover:bg-tron-well text-tron-ink text-xs font-bold transition-colors min-h-[40px]"
              >
                {isJaSession ? '面接を続ける' : 'Continue Interview'}
              </button>
              <button
                type="button"
                onClick={() => void handleFinishEarly()}
                className="px-4 py-2 rounded-xl bg-red-500 hover:bg-red-600 text-white text-xs font-bold shadow-md shadow-red-500/25 transition-colors min-h-[40px]"
              >
                {isJaSession ? '面接を終了して評価を見る' : 'End & View Evaluation'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
