import type { InterviewDifficulty } from '../types/interview';

type CurrentDifficulty = 'FRIENDLY' | 'PROFESSIONAL' | 'BOSS_BATTLE';

export function normalizeInterviewDifficulty(value?: InterviewDifficulty): CurrentDifficulty {
  switch (value?.toUpperCase()) {
    case 'BEGINNER':
    case 'FRIENDLY':
      return 'FRIENDLY';
    case 'ADVANCED':
    case 'BOSS_BATTLE':
      return 'BOSS_BATTLE';
    default:
      return 'PROFESSIONAL';
  }
}

const difficultyLabels: Record<CurrentDifficulty, [string, string]> = {
  FRIENDLY: ['Friendly', 'フレンドリー'],
  PROFESSIONAL: ['Professional', 'プロフェッショナル'],
  BOSS_BATTLE: ['Boss Battle', 'ボスバトル'],
};

const typeLabels: Record<string, [string, string]> = {
  general: ['General', '一般'],
  technical: ['Technical', '技術'],
  hr: ['HR', '人事'],
  behavioral: ['Behavioural', '行動面接'],
  'company-specific': ['Company-specific', '企業別'],
};

export function interviewDifficultyLabel(value: InterviewDifficulty | undefined, ja: boolean) {
  return difficultyLabels[normalizeInterviewDifficulty(value)][ja ? 1 : 0];
}

export function interviewTypeLabel(value: string, ja: boolean) {
  return typeLabels[value.toLowerCase()]?.[ja ? 1 : 0] ?? value;
}
