import {
  InterviewConfig,
  InterviewQuestion,
  InterviewAnalysisResult,
  TranscriptMessage,
  InterviewHistoryItem,
  InterviewAnswerSubmissionResult,
  InterviewQuota,
} from '../types/interview';

import { LEGACY_API_URL, CORE_API_URL } from '../config/api';
import { apiFetch, parseErrorDetail } from './httpClient';
import { getAudioExtensionForMimeType } from '../utils/audioRecorder';

export const BACKEND_BASE_URL = CORE_API_URL;
export { LEGACY_API_URL, CORE_API_URL };

export interface V1VoiceTurnResponse {
  sessionId: string;
  transcript: string;
  reply: string;
  content: string;
  audio_url: string;
  audioContentType: string;
  language?: string;
  speechSupported?: boolean;
  speechDetail?: string;
  /** When true, play reply via browser Web Speech API (server TTS unavailable). */
  browserSpeechFallback?: boolean;
  aiProfile?: string;
  /** Logical profile model id (tron-fast / tron-quality). */
  model?: string;
  /** Actual engine model when known — never invent on the client. */
  engineModel?: string;
  /** Actual LLM provider when known (LOCAL / CLOUD / GROQ / …). */
  provider?: string;
  /** TTS engine that produced audio (elevenlabs / groq-orpheus / voicevox / browser). */
  ttsProvider?: string;
  locked?: boolean;
  latency_ms: {
    stt: number;
    llm: number;
    tts: number;
    total: number;
  };
}

export interface V1InterviewVoiceAnswerResponse {
  interviewId: string;
  transcript: string;
  nextQuestionText: string;
  nextQuestionIndex: number;
  isFinished: boolean;
  audio_url: string;
  audioContentType: string;
  speechSupported?: boolean;
  speechDetail?: string;
  browserSpeechFallback?: boolean;
  ttsProvider?: string;
  latency_ms: {
    stt: number;
    llm: number;
    tts: number;
    total: number;
  };
}

export interface V1InterviewTranscribeResponse {
  interviewId: string;
  transcript: string;
  language: string;
  latency_ms: {
    stt: number;
    llm: number;
    tts: number;
    total: number;
  };
}

function createTimedAbortSignal(timeoutMs: number, externalSignal?: AbortSignal): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Request timed out')), timeoutMs);
  const onExternalAbort = () => controller.abort(externalSignal?.reason);
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    },
  };
}

// Local storage keys
const STORAGE_HISTORY_KEY = 'tron_ai_interview_history';

export const tronApi = {
  /**
   * Helper to resolve backend-relative audio paths to full URLs
   */
  resolveAudioUrl(path: string): string {
    if (!path) return '';
    if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('blob:')) {
      return path;
    }
    return `${BACKEND_BASE_URL}${path.startsWith('/') ? '' : '/'}${path}`;
  },

  /**
   * Start a new interview session using the Spring backend (/api/v1/interviews/start)
   */
  async startInterview(config: Partial<InterviewConfig>): Promise<{
    interviewId: string;
    config: InterviewConfig;
    questions: InterviewQuestion[];
    currentQuestionIndex: number;
    transcript: TranscriptMessage[];
    aiProfile?: string;
    dailyLimit?: number;
    remainingSessions?: number;
    quotaResetAt?: string;
  }> {
    const fullConfig: InterviewConfig = {
      companyName: config.companyName || 'LINEヤフー株式会社 (LY Corporation)',
      companyNameJa: config.companyNameJa || config.companyName || 'LINEヤフー株式会社',
      jobPosition: config.jobPosition || 'Software Engineer (Backend)',
      jobPositionJa: config.jobPositionJa || config.jobPosition || 'ソフトウェアエンジニア (バックエンド)',
      jobDescription: config.jobDescription || 'Java / Go / 分散システム開発およびAPI設計',
      industry: config.industry || 'IT / Webサービス',
      language: config.language || 'japanese',
      type: config.type || 'technical',
      difficulty: config.difficulty || 'intermediate',
      mode: config.mode || 'manual',
      answerMode: config.answerMode || 'voice',
      questionCount: Math.min(15, Math.max(1, config.questionCount || 5)),
      cvFileName: config.cvFileName,
      aiProfile: config.aiProfile || 'SMART',
      cvDocumentId: config.cvDocumentId,
      companyAnalysisId: config.companyAnalysisId,
      jobId: config.jobId,
    };

    const payload: Record<string, unknown> = { ...fullConfig };
    if (payload.cvDocumentId == null) delete payload.cvDocumentId;
    if (!payload.companyAnalysisId) delete payload.companyAnalysisId;
    if (!payload.jobId) delete payload.jobId;

    const res = await apiFetch('/api/v1/interviews/start', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const detail = await parseErrorDetail(res);
      throw new Error(detail || `Interview start failed with status ${res.status}`);
    }

    return await res.json();
  },

  /**
   * Submit interview answer to backend (/api/v1/interviews/{interviewId}/answers)
   */
  async submitAnswer(
    interviewId: string,
    questionIndex: number,
    _totalQuestions: number,
    answerText: string
  ): Promise<InterviewAnswerSubmissionResult> {
    const res = await apiFetch(`/api/v1/interviews/${interviewId}/answers`, {
      method: 'POST',
      body: JSON.stringify({ questionIndex, answerText }),
    });

    if (!res.ok) {
      const detail = await parseErrorDetail(res);
      throw new Error(detail || `Answer submission failed with status ${res.status}`);
    }

    return await res.json();
  },

  /**
   * Download interview PDF report (/api/v1/interviews/{interviewId}/report.pdf)
   */
  async downloadInterviewReport(interviewId: string): Promise<Blob> {
    const res = await apiFetch(`/api/v1/interviews/${interviewId}/report.pdf`);
    if (!res.ok) {
      const detail = await parseErrorDetail(res);
      throw new Error(detail || `Report download failed with status ${res.status}`);
    }
    return await res.blob();
  },

  /**
   * Fetch interview session detail from server (/api/v1/interviews/{interviewId})
   */
  async getInterviewDetail(interviewId: string): Promise<{
    id: string;
    config?: InterviewConfig;
    transcript?: TranscriptMessage[];
    analysis?: InterviewAnalysisResult;
    finished?: boolean;
  }> {
    const res = await apiFetch(`/api/v1/interviews/${interviewId}`);
    if (!res.ok) {
      const detail = await parseErrorDetail(res);
      throw new Error(detail || `Interview detail failed with status ${res.status}`);
    }
    return await res.json();
  },

  /**
   * Fetch interview analysis results from backend (/api/v1/interviews/{interviewId}/analysis)
   */
  async getInterviewAnalysis(
    interviewId: string,
    config?: InterviewConfig,
    _transcript: TranscriptMessage[] = []
  ): Promise<InterviewAnalysisResult> {
    const res = await apiFetch(`/api/v1/interviews/${interviewId}/analysis`);

    if (!res.ok) {
      const detail = await parseErrorDetail(res);
      throw new Error(detail || `Analysis generation failed with status ${res.status}`);
    }

    const result: InterviewAnalysisResult = await res.json();

    // MySQL is authoritative for registered users; localStorage is not duplicated here.
    // Any previously cached entry for this session is pruned so deletions stay deleted.
    tronApi.removeHistoryItem(interviewId);

    return result;
  },

  /** Server-authoritative remaining daily interview sessions. */
  async getInterviewQuota(): Promise<InterviewQuota> {
    const res = await apiFetch('/api/v1/interviews/quota');
    if (!res.ok) {
      const detail = await parseErrorDetail(res);
      throw new Error(detail || `Quota lookup failed with status ${res.status}`);
    }
    return await res.json();
  },

  /** Resume an unfinished interview owned by the signed-in user. */
  async resumeInterview(interviewId: string): Promise<{
    id: string;
    config?: InterviewConfig;
    language?: string;
    transcript?: TranscriptMessage[];
    currentQuestionIndex?: number;
    questionCount?: number;
    finished?: boolean;
  }> {
    const res = await apiFetch(`/api/v1/interviews/${interviewId}/resume`);
    if (!res.ok) {
      const detail = await parseErrorDetail(res);
      throw new Error(detail || `Resume failed with status ${res.status}`);
    }
    return await res.json();
  },

  /** Delete an interview owned by the signed-in user (MySQL + local cache). */
  async deleteInterview(interviewId: string): Promise<void> {
    const res = await apiFetch(`/api/v1/interviews/${interviewId}`, { method: 'DELETE' });
    if (!res.ok) {
      const detail = await parseErrorDetail(res);
      throw new Error(detail || `Delete failed with status ${res.status}`);
    }
    tronApi.removeHistoryItem(interviewId);
  },

  /**
   * Transcribe interview candidate speech ONLY (no standalone chat/TTS, no turn advance).
   * POST /api/v1/interviews/{interview_id}/voice-transcribe
   */
  async transcribeInterviewVoice(
    interviewId: string,
    audioBlob: Blob,
    questionIndex?: number,
    externalSignal?: AbortSignal
  ): Promise<V1InterviewTranscribeResponse> {
    const formData = new FormData();
    const ext = getAudioExtensionForMimeType(audioBlob.type);
    formData.append('file', audioBlob, `answer.${ext}`);
    if (typeof questionIndex === 'number') {
      formData.append('question_index', questionIndex.toString());
    }

    const { signal, cleanup } = createTimedAbortSignal(45_000, externalSignal);
    try {
      const res = await apiFetch(`/api/v1/interviews/${interviewId}/voice-transcribe`, {
        method: 'POST',
        body: formData,
        signal,
      });

      if (!res.ok) {
        const detail = await parseErrorDetail(res);
        const error: Error & { status?: number } = new Error(
          detail || `Interview transcription failed with status ${res.status}`
        );
        error.status = res.status;
        throw error;
      }

      return await res.json();
    } finally {
      cleanup();
    }
  },

  /**
   * Submit interview voice answer audio to dedicated backend route
   * POST /api/v1/interviews/{interview_id}/voice-answer
   */
  async submitInterviewVoiceAnswer(
    interviewId: string,
    audioBlob: Blob,
    questionIndex: number,
    externalSignal?: AbortSignal
  ): Promise<V1InterviewVoiceAnswerResponse> {
    const formData = new FormData();
    const ext = getAudioExtensionForMimeType(audioBlob.type);
    formData.append('file', audioBlob, `answer.${ext}`);
    formData.append('question_index', questionIndex.toString());

    const { signal, cleanup } = createTimedAbortSignal(65_000, externalSignal);
    try {
      const res = await apiFetch(`/api/v1/interviews/${interviewId}/voice-answer`, {
        method: 'POST',
        body: formData,
        signal,
      });

      if (!res.ok) {
        const detail = await parseErrorDetail(res);
        const error: Error & { status?: number } = new Error(
          detail || `Interview voice answer failed with status ${res.status}`
        );
        error.status = res.status;
        throw error;
      }

      return await res.json();
    } finally {
      cleanup();
    }
  },

  /**
   * Submit voice turn audio to backend (/api/v1/voice/turn)
   */
  async submitVoiceTurn(
    audioBlob: Blob,
    sessionId?: string,
    language?: string,
    aiProfile?: string,
    externalSignal?: AbortSignal
  ): Promise<V1VoiceTurnResponse> {
    const formData = new FormData();
    const ext = getAudioExtensionForMimeType(audioBlob.type);
    formData.append('file', audioBlob, `mic.${ext}`);
    if (sessionId) {
      formData.append('session_id', sessionId);
    }
    if (language) {
      formData.append('language', language);
    }
    if (aiProfile) {
      formData.append('aiProfile', aiProfile);
    }

    const { signal, cleanup } = createTimedAbortSignal(65_000, externalSignal);
    try {
      const res = await apiFetch('/api/v1/voice/turn', {
        method: 'POST',
        body: formData,
        signal,
      });

      if (!res.ok) {
        const detail = await parseErrorDetail(res);
        const error: Error & { status?: number } = new Error(
          detail || `Voice processing failed with status ${res.status}`
        );
        error.status = res.status;
        throw error;
      }

      return await res.json();
    } finally {
      cleanup();
    }
  },

  /**
   * Synthesize speech via shared SpeechSynthesisRouter (Gemini Algenib primary).
   * POST /demo/voice/speak — same router as interview voice-answer TTS.
   */
  async synthesizeSpeech(
    text: string,
    language?: string,
    externalSignal?: AbortSignal
  ): Promise<string> {
    const cleanText = text.replace(/\s+/g, ' ').trim().slice(0, 1150);
    const body: { text: string; language?: string } = { text: cleanText };
    if (language && language.trim()) {
      body.language = language.trim();
    }

    const { signal, cleanup } = createTimedAbortSignal(45_000, externalSignal);
    try {
      const res = await apiFetch('/demo/voice/speak', {
        method: 'POST',
        body: JSON.stringify(body),
        signal,
      });

      if (!res.ok) {
        const detail = await parseErrorDetail(res);
        throw new Error(detail || `TTS synthesis failed with status ${res.status}`);
      }

      const blob = await res.blob();
      return URL.createObjectURL(blob);
    } finally {
      cleanup();
    }
  },

  /**
   * Upload and extract real CV metadata using Spring Boot backend (/demo/cv/upload)
   */
  async uploadCV(file: File): Promise<{
    cvId?: string;
    fileName: string;
    fileSize: number;
    skills: string[];
    experienceYears: number;
    education: string;
    certifications: string[];
    rawSummary?: string;
  }> {
    const formData = new FormData();
    formData.append('file', file, file.name);

    const res = await apiFetch('/demo/cv/upload', {
      method: 'POST',
      body: formData,
    });

    if (!res.ok) {
      const detailMsg = await parseErrorDetail(res);
      throw new Error(detailMsg);
    }

    const data = await res.json();
    const educationStr =
      Array.isArray(data.education) && data.education.length > 0
        ? data.education.map((e: any) => e.school || e.detail).filter(Boolean).join(', ')
        : 'Information Technology / Computer Science';
    const experienceYears = Array.isArray(data.work_experience) ? Math.max(1, data.work_experience.length) : 2;
    const skills =
      Array.isArray(data.skills) && data.skills.length > 0
        ? data.skills
        : ['Software Engineering', 'System Architecture', 'API Design'];

    const summaryNotes = [
      `Skills: ${skills.join(', ')}`,
      `Education: ${educationStr}`,
      `Experience: ${experienceYears} year(s)`,
    ].join(' | ');

    return {
      fileName: data.filename || file.name,
      fileSize: file.size,
      skills,
      experienceYears,
      education: educationStr,
      certifications: Array.isArray(data.extraction_notes) ? data.extraction_notes : [],
      rawSummary: summaryNotes,
    };
  },

  /**
   * Get past interview history from local storage
   */
  getInterviewHistory(): InterviewHistoryItem[] {
    try {
      const saved = localStorage.getItem(STORAGE_HISTORY_KEY);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch {
      // fallback
    }

    // No seeded fake interviews — empty until the user has real local or server history.
    return [];
  },

  /**
   * Save interview history item
   */
  saveHistoryItem(item: InterviewHistoryItem) {
    try {
      const history = tronApi.getInterviewHistory();
      const updated = [item, ...history.filter((h) => h.id !== item.id)];
      localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
  },

  /** Remove one cached history entry so a deleted interview cannot reappear. */
  removeHistoryItem(interviewId: string) {
    try {
      const history = tronApi.getInterviewHistory().filter((h) => h.id !== interviewId);
      localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(history));
    } catch {
      // ignore
    }
  },

  /** Clear the legacy localStorage mirror once MySQL history is available. */
  clearLocalInterviewHistory() {
    try {
      localStorage.removeItem(STORAGE_HISTORY_KEY);
    } catch {
      // ignore
    }
  },
};
