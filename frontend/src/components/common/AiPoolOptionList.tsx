import React from 'react';
import { Zap, Brain, Rocket, Check } from 'lucide-react';
import { AI_POOLS, AiPoolId, getAiPool } from '../../config/aiPools';

/** Shared TRON White & Blue panel shell for every AI experience dropdown. */
export const AI_POOL_PANEL_CLASS =
  'rounded-2xl border border-[#D6E6F7] bg-white text-[#071638] shadow-2xl shadow-blue-500/20 p-1.5';

/** QUICK = cyan, BALANCED = blue, DEEP = purple. */
export const aiPoolIcon = (poolId: string, className = 'w-3.5 h-3.5') => {
  const accent = getAiPool(poolId).accent.icon;
  if (poolId === 'QUICK') return <Zap className={`${className} ${accent}`} aria-hidden="true" />;
  if (poolId === 'DEEP') return <Rocket className={`${className} ${accent}`} aria-hidden="true" />;
  return <Brain className={`${className} ${accent}`} aria-hidden="true" />;
};

interface AiPoolOptionListProps {
  selectedPoolId: AiPoolId;
  onSelect: (pool: AiPoolId) => void;
  showDescriptions?: boolean;
  japanese?: boolean;
}

/**
 * Single list of public QUICK / BALANCED / DEEP options, shared by the header
 * selector and the Chat composer selector so both stay visually identical.
 */
export const AiPoolOptionList: React.FC<AiPoolOptionListProps> = ({
  selectedPoolId,
  onSelect,
  showDescriptions = true,
  japanese = false,
}) => (
  <div className="space-y-1 max-h-[min(60vh,20rem)] overflow-y-auto overscroll-contain pr-0.5">
    {AI_POOLS.map((pool) => {
      const isSelected = pool.id === selectedPoolId;
      return (
        <button
          key={pool.id}
          type="button"
          role="option"
          aria-selected={isSelected}
          onClick={() => onSelect(pool.id)}
          className={`
            w-full flex items-start justify-between gap-2 p-2.5 rounded-xl text-left transition-colors border
            ${
              isSelected
                ? 'bg-blue-50 border-blue-200'
                : 'border-transparent hover:bg-blue-50/60'
            }
          `}
        >
          <span className="flex items-start gap-2.5 min-w-0">
            <span className="mt-0.5 shrink-0">{aiPoolIcon(pool.id, 'w-4 h-4')}</span>
            <span className="min-w-0">
              <span className="block text-xs font-extrabold text-[#071638] truncate">
                {pool.displayName}
              </span>
              {showDescriptions && (
                <span className="block text-[11px] leading-snug mt-0.5 text-slate-500">
                  {japanese ? pool.descriptionJa : pool.description}
                </span>
              )}
            </span>
          </span>
          {isSelected && (
            <span className="mt-0.5 shrink-0 w-5 h-5 rounded-full bg-[#008CFF] text-white flex items-center justify-center">
              <Check className="w-3 h-3" aria-hidden="true" />
            </span>
          )}
        </button>
      );
    })}
  </div>
);
