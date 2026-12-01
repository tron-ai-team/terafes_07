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
    tagline: 'Fast everyday assistance',
    description: 'Fast everyday assistance.',
    descriptionJa: '毎日のやり取りに最適な高速応答。',
    legacyMode: 'FAST',
    icon: 'zap',
    accent: {
      pill: 'border-cyan-300 text-cyan-950 dark:border-cyan-500/60 dark:text-cyan-100',
      outline: 'ring-cyan-500/30 border-cyan-500',
      icon: 'text-cyan-500',
      selectedRow: 'bg-cyan-50 border-cyan-300 dark:bg-cyan-500/15 dark:border-cyan-500/60',
      check: 'bg-cyan-600',
    },
  },
  {
    id: 'BALANCED',
    displayName: 'Balanced',
    tagline: 'Balanced intelligence and response speed',
    description: 'Balanced intelligence and response speed.',
    descriptionJa: '知性と速度のバランスを取った応答。',
    legacyMode: 'SMART',
    icon: 'brain',
    accent: {
      pill: 'border-blue-300 text-blue-950 dark:border-blue-500/60 dark:text-blue-100',
      outline: 'ring-blue-500/30 border-blue-500',
      icon: 'text-blue-500',
      selectedRow: 'bg-blue-50 border-blue-300 dark:bg-blue-500/15 dark:border-blue-500/60',
      check: 'bg-blue-600',
    },
  },
  {
    id: 'DEEP',
    displayName: 'Deep',
    tagline: 'Advanced reasoning for complex tasks',
    description: 'Advanced reasoning for complex tasks.',
    descriptionJa: '複雑な課題に適した高度な推論。',
    legacyMode: 'ULTRA',
    icon: 'rocket',
    accent: {
      pill: 'border-indigo-300 text-indigo-950 dark:border-indigo-500/60 dark:text-indigo-100',
      outline: 'ring-indigo-500/30 border-indigo-500',
      icon: 'text-indigo-500',
      selectedRow: 'bg-indigo-50 border-indigo-300 dark:bg-indigo-500/15 dark:border-indigo-500/60',
      check: 'bg-indigo-600',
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
