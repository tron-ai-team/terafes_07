import React, { useState, useRef, useEffect, useId } from 'react';
import { Zap, Brain, Rocket, ChevronDown, Check, Lock, Sparkles } from 'lucide-react';
import { AiProfile } from '../../types/aiProfile';
import { AI_POOLS, getAiPool, normalizeToPool } from '../../config/aiPools';

export interface AiProfileSelectorProps {
  selectedProfile: AiProfile;
  onChange: (profile: AiProfile) => void;
  locked?: boolean;
  /** Legacy prop kept for call compatibility. Provider/model catalogues are never rendered. */
  availableProfiles?: unknown;
  compact?: boolean;
  showDescriptions?: boolean;
  placement?: 'top' | 'bottom' | 'auto';
  align?: 'left' | 'right';
  className?: string;
  label?: string;
  disabledTooltip?: string;
}

const poolIcon = (poolId: string, className = 'w-3.5 h-3.5') => {
  const accent = getAiPool(poolId).accent.icon;
  if (poolId === 'QUICK') return <Zap className={`${className} ${accent}`} aria-hidden="true" />;
  if (poolId === 'DEEP') return <Rocket className={`${className} ${accent}`} aria-hidden="true" />;
  return <Brain className={`${className} ${accent}`} aria-hidden="true" />;
};

/**
 * Public AI selector. Renders only QUICK / BALANCED / DEEP with an opaque,
 * high-contrast panel so page content can never show through the menu.
 */
export const AiProfileSelector: React.FC<AiProfileSelectorProps> = ({
  selectedProfile,
  onChange,
  locked = false,
  compact = false,
  showDescriptions = true,
  placement = 'auto',
  align = 'left',
  className = '',
  disabledTooltip = 'Start a new session to choose another AI experience.',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const selectedPoolId = normalizeToPool(selectedProfile);
  const activeDef = getAiPool(selectedPoolId);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  const placementClass =
    placement === 'top'
      ? 'bottom-full mb-2'
      : placement === 'bottom'
        ? 'top-full mt-2'
        : 'top-full mt-2 sm:top-full sm:mt-2';

  if (locked) {
    return (
      <div
        className={`relative inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border bg-white text-slate-800 shadow-sm select-none cursor-default dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700 ${activeDef.accent.pill} ${className}`}
        title={disabledTooltip}
        aria-label={`${activeDef.displayName} AI experience (locked: ${disabledTooltip})`}
      >
        {poolIcon(selectedPoolId, 'w-3.5 h-3.5')}
        <span className="truncate max-w-[7rem]">{activeDef.displayName}</span>
        <Lock className="w-3 h-3 text-slate-400 dark:text-slate-500 ml-0.5 shrink-0" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`relative inline-block text-left select-none ${className}`}
      style={{ isolation: 'isolate' }}
    >
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-label={`Select AI experience. Currently selected: ${activeDef.displayName}`}
        className={`
          group inline-flex items-center gap-1.5 ${compact ? 'px-2 sm:px-2.5' : 'px-3'} py-1.5 rounded-full
          text-xs font-bold border-2 bg-white text-slate-900 shadow-sm transition-all duration-200
          hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008CFF]/50
          dark:bg-slate-900 dark:text-slate-100
          ${isOpen ? `${activeDef.accent.outline} ring-2` : activeDef.accent.pill}
        `}
      >
        {poolIcon(selectedPoolId)}
        <span className={`truncate ${compact ? 'max-w-[5.5rem] sm:max-w-[8rem]' : 'max-w-[9rem]'}`}>
          {activeDef.displayName}
        </span>
        <ChevronDown
          className={`w-3 h-3 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-[#008CFF]' : 'text-slate-500 dark:text-slate-400'
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Available AI experiences"
          className={`
            absolute ${align === 'right' ? 'right-0' : 'left-0'} z-[120]
            w-[19rem] max-w-[calc(100vw-1.5rem)] rounded-2xl border-2 border-slate-200 p-1.5
            bg-white text-slate-900 shadow-2xl shadow-slate-900/25
            dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700 dark:shadow-black/60
            animate-in fade-in-0 zoom-in-95 duration-150
            ${placementClass}
          `}
        >
          <div className="flex items-center justify-between px-2.5 py-1.5 mb-1 border-b border-slate-200 dark:border-slate-700">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              AI Experience
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              TRON AI
            </span>
          </div>

          <div className="space-y-1 max-h-[min(60vh,20rem)] overflow-y-auto overscroll-contain pr-0.5">
            {AI_POOLS.map((pool) => {
              const isSelected = pool.id === selectedPoolId;
              return (
                <button
                  key={pool.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(pool.id as AiProfile);
                    setIsOpen(false);
                  }}
                  className={`
                    w-full flex items-start justify-between gap-2 p-2.5 rounded-xl text-left transition-colors
                    ${
                      isSelected
                        ? `border ${pool.accent.selectedRow}`
                        : 'border border-transparent hover:bg-slate-100 dark:hover:bg-slate-800'
                    }
                  `}
                >
                  <span className="flex items-start gap-2.5 min-w-0">
                    <span className="mt-0.5 shrink-0">{poolIcon(pool.id, 'w-4 h-4')}</span>
                    <span className="min-w-0">
                      <span className="block text-xs font-extrabold truncate">{pool.displayName}</span>
                      {showDescriptions && (
                        <span className="block text-[11px] leading-snug mt-0.5 text-slate-600 dark:text-slate-300">
                          {pool.description}
                        </span>
                      )}
                    </span>
                  </span>
                  {isSelected && (
                    <span
                      className={`mt-0.5 shrink-0 w-5 h-5 rounded-full text-white flex items-center justify-center ${pool.accent.check}`}
                    >
                      <Check className="w-3 h-3" aria-hidden="true" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-1.5 pt-1.5 px-2 border-t border-slate-200 dark:border-slate-700 text-[10px] text-slate-500 dark:text-slate-400">
            Locked once a conversation starts
          </div>
        </div>
      )}
    </div>
  );
};

// Aliased export for compatibility with either naming convention
export const AiModelSelector = AiProfileSelector;
