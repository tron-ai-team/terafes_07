import { AiProfile } from '../types/aiProfile';

/**
 * Public AI experience pools. The browser only ever sees these three names —
 * provider names, model ids, API key names and GPU names stay server-side.
 */
export type AiPoolId = 'QUICK' | 'BALANCED' | 'DEEP';

export const AI_POOL_STORAGE_KEY = 'tron_selected_ai_pool';

export interface AiPoolDefinition {
  id: AiPoolId;
  displayName: string;
  tagline: string;
  description: string;
  descriptionJa: string;
  /** Legacy backend mode used for temperature, token budgets and stored sessions. */
  legacyMode: 'FAST' | 'SMART' | 'ULTRA';
  icon: 'zap' | 'brain' | 'rocket';
  accent: {
    pill: string;
    outline: string;
    icon: string;
    selectedRow: string;
    check: string;
  };
}

export const AI_POOLS: AiPoolDefinition[] = [
  {
    id: 'QUICK',
    displayName: 'Quick',
    tagline: 'Fast everyday responses',
    description: 'Fast responses for everyday conversations.',
    descriptionJa: '日常会話にすばやく応答します。',
    legacyMode: 'FAST',
    icon: 'zap',
    accent: {
      pill: 'border-cyan-300 text-cyan-950',
      outline: 'ring-cyan-500/30 border-cyan-500',
      icon: 'text-cyan-500',
      selectedRow: 'bg-cyan-50 border-cyan-300',
      check: 'bg-cyan-600',
    },
  },
  {
    id: 'BALANCED',
    displayName: 'Balanced',
    tagline: 'Balanced intelligence and speed',
    description: 'A balance of response speed and quality.',
    descriptionJa: '応答速度と品質のバランスを重視します。',
    legacyMode: 'SMART',
    icon: 'brain',
    accent: {
      pill: 'border-blue-300 text-blue-950',
      outline: 'ring-blue-500/30 border-blue-500',
      icon: 'text-blue-500',
      selectedRow: 'bg-blue-50 border-blue-300',
      check: 'bg-blue-600',
    },
  },
  {
    id: 'DEEP',
    displayName: 'Deep',
    tagline: 'Advanced reasoning',
    description: 'More advanced reasoning for complex questions.',
    descriptionJa: '複雑な質問により高度な推論で対応します。',
    legacyMode: 'ULTRA',
    icon: 'rocket',
    accent: {
      pill: 'border-purple-300 text-purple-950',
      outline: 'ring-purple-500/30 border-purple-500',
      icon: 'text-purple-500',
      selectedRow: 'bg-purple-50 border-purple-300',
      check: 'bg-purple-600',
    },
  },
];

export const AI_POOL_ORDER: AiPoolId[] = ['QUICK', 'BALANCED', 'DEEP'];

export function getAiPool(id: AiPoolId | string | null | undefined): AiPoolDefinition {
  return AI_POOLS.find((pool) => pool.id === normalizeToPool(id)) || AI_POOLS[1];
}

/** Normalizes any legacy mode value the browser may still hold into a pool id. */
export function normalizeToPool(value: AiPoolId | AiProfile | string | null | undefined): AiPoolId {
  const clean = (value ?? '').toString().trim().toUpperCase();
  if (clean === 'QUICK' || clean === 'FAST') return 'QUICK';
  if (clean === 'DEEP' || clean === 'ULTRA') return 'DEEP';
  return 'BALANCED';
}

export function poolToLegacyMode(pool: AiPoolId | string): 'FAST' | 'SMART' | 'ULTRA' {
  return getAiPool(pool).legacyMode;
}

/** Value sent to the backend so it can resolve the matching experience pool. */
export function poolToBackendProfile(pool: AiPoolId | string): AiPoolId {
  return normalizeToPool(pool);
}
