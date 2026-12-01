import { AiProfile } from './aiProfile';

export type AIInterviewerState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'error';

export type InterviewType = 'general' | 'technical' | 'hr' | 'behavioral' | 'company-specific';
/** Three official modes. Legacy labels remain readable for stored history. */
export type InterviewDifficulty =
  | 'FRIENDLY'
  | 'PROFESSIONAL'
  | 'BOSS_BATTLE'
  | 'beginner'
  | 'intermediate'
  | 'advanced';
export type InterviewMode = 'manual' | 'auto';
/** Interview Practice officially supports Japanese and English only. */
export type InterviewLanguage = 'japanese' | 'english' | 'ja' | 'en';
export type InterviewAnswerMode = 'text' | 'voice';

export interface InterviewQuota {
  dailyLimit: number;
  used: number;
  remainingSessions: number;
  resetAt: string;
  resetsAt?: string;
  timezone?: string;
  unlimited?: boolean;
}

export interface InterviewConfig {
  companyName: string;
  companyNameJa?: string;
  jobPosition: string;
  jobPositionJa?: string;
  jobDescription?: string;
  industry?: string;
  language: InterviewLanguage;
  type: InterviewType;
  difficulty: InterviewDifficulty;
  mode: InterviewMode;
  questionCount: number;
  /** Text-only answers or microphone answers. Voice always falls back to text. */
  answerMode?: InterviewAnswerMode;
  cvFileName?: string;
  cvFileData?: string;
  aiProfile?: AiProfile;
  /** Legacy / uploaded CV document id from /api/v1/cv */
  cvDocumentId?: number;
  /** Career Center company analysis id */
  companyAnalysisId?: string;
  /** Career job id when starting from Job Finder */
  jobId?: string;
}

export interface InterviewQuestion {
  id: string;
  questionNumber: number;
  totalQuestions?: number;
  category?: string;
  categoryJa?: string;
  textJa: string;
  textEn?: string;
  expectedKeypoints?: string[];
  suggestedFollowUp?: string;
  difficulty?: string;
}

export interface TranscriptMessage {
  id: string;
  sender: 'ai' | 'user';
  text: string;
  textEn?: string;
  timestamp: string;
  audioDuration?: string;
  isFollowUp?: boolean;
}

export interface StarMethodFeedback {
  situation: string;
  task: string;
  action: string;
  result: string;
}

export interface MetricBreakdown {
  category: string;
  categoryJa: string;
  score: number; // 0 - 100
  benchmark: number;
  feedback: string;
}

export interface InterviewAnalysisResult {
  interviewId: string;
  companyName: string;
  jobPosition: string;
  interviewType: string;
  difficulty: string;
  overallScore: number;
  communicationScore: number;
  japaneseScore: number;
  technicalScore: number;
  confidenceScore: number;
  radarData: {
    metric: string;
    metricJa: string;
    score: number;
    benchmark: number;
  }[];
  strongPoints: string[];
  weakPoints: string[];
  aiOverallFeedback: string;
  starSuggestion: StarMethodFeedback;
  durationMinutes: number;
  completionDate: string;
  transcript: TranscriptMessage[];
  categoryAssessments?: CategoryAssessment[];
}

export interface CategoryAssessment {
  category: string;
  categoryJa: string;
  level: string;
  score?: number | null;
  evidence?: string;
}

export interface InterviewHistoryItem {
  id: string;
  date: string;
  companyName: string;
  jobPosition: string;
  interviewType: string;
  difficulty: string;
  score: number;
  durationMinutes: number;
  status: 'completed' | 'in-progress' | 'cancelled';
}

export type InterviewTurnAction =
  | 'FOLLOW_UP'
  | 'CLARIFY'
  | 'NEXT_TOPIC'
  | 'REDIRECT'
  | 'CLOSE'
  | string;

export type InterviewAnswerQuality =
  | 'STRONG'
  | 'ADEQUATE'
  | 'VAGUE'
  | 'INCORRECT'
  | 'IRRELEVANT'
  | string;

export interface InterviewAnswerSubmissionResult {
  userMessage: TranscriptMessage;
  aiFollowUpMessage: TranscriptMessage;
  nextQuestionIndex: number;
  isFinished: boolean;
  nextAction?: InterviewTurnAction;
  answerQuality?: InterviewAnswerQuality;
  aiUnavailable?: boolean;
  provider?: string;
  modelId?: string;
}

