import React, { useState, useRef, useEffect, useId } from 'react';
import { useApp } from '../../context/AppContext';
import { AI_POOLS, getAiPool, normalizeToPool } from '../../config/aiPools';
import { Zap, Brain, Rocket, ChevronDown, Check, Sparkles } from 'lucide-react';

interface GlobalAiModeSelectorProps {
  className?: string;
  compact?: boolean;
}

const poolIcon = (poolId: string, size = 'w-3.5 h-3.5') => {
  const accent = getAiPool(poolId).accent.icon;
  if (poolId === 'QUICK') return <Zap className={`${size} ${accent}`} aria-hidden="true" />;
  if (poolId === 'DEEP') return <Rocket className={`${size} ${accent}`} aria-hidden="true" />;
  return <Brain className={`${size} ${accent}`} aria-hidden="true" />;
};

/**
 * Top navigation AI experience selector. Shares the exact same pool state as the
 * chat composer selector, so choosing an experience in one place updates both.
 */
export const GlobalAiModeSelector: React.FC<GlobalAiModeSelectorProps> = ({
  className = '',
  compact = false,
}) => {
  const { selectedAiPool, setSelectedAiPool, uiLocale } = useApp();

  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownId = useId();

  const selectedPoolId = normalizeToPool(selectedAiPool);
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

  return (
    <div
      ref={containerRef}
      className={`relative inline-block text-left select-none ${className}`}
      style={{ isolation: 'isolate' }}
    >
      <button
        type="button"
        id="tron-global-ai-mode-selector-button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={dropdownId}
        aria-label={`Current AI experience: ${activeDef.displayName}. Click to change.`}
        className={`
          group inline-flex items-center gap-1.5 ${compact ? 'px-2 sm:px-2.5' : 'px-3'} py-1.5 rounded-2xl
          text-xs font-bold border-2 bg-white text-slate-900 shadow-sm transition-all duration-200
          hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008CFF]/50
          dark:bg-slate-900 dark:text-slate-100
          ${isOpen ? `${activeDef.accent.outline} ring-2` : activeDef.accent.pill}
        `}
      >
        <span className="shrink-0">{poolIcon(selectedPoolId)}</span>
        <span className={`truncate tracking-tight font-display ${compact ? 'hidden sm:inline max-w-[7rem]' : 'max-w-[9rem]'}`}>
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
          id={dropdownId}
          role="listbox"
          aria-label="TRON AI experiences"
          className="
            absolute right-0 top-full mt-2 z-[120] w-[19rem] max-w-[calc(100vw-1.5rem)] rounded-2xl
            border-2 border-slate-200 p-1.5 bg-white text-slate-900 shadow-2xl shadow-slate-900/25
            dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700 dark:shadow-black/60
            text-left animate-in fade-in-0 zoom-in-95 duration-150
          "
        >
          <div className="flex items-center justify-between px-2.5 py-1.5 mb-1 border-b border-slate-200 dark:border-slate-700">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 font-mono">
                TRON Intelligence
              </span>
              <h4 className="text-xs font-bold">
                {uiLocale === 'ja' ? 'AI体験を選択' : 'Select AI experience'}
              </h4>
            </div>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-500/40">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
              {uiLocale === 'ja' ? '全画面で同期' : 'Synced'}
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
                    setSelectedAiPool(pool.id);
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
                    <span className="mt-0.5 shrink-0 p-1.5 rounded-xl bg-slate-50 border border-slate-200 dark:bg-slate-800 dark:border-slate-700">
                      {poolIcon(pool.id, 'w-4 h-4')}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-extrabold font-display">{pool.displayName}</span>
                      <span className="block text-[11px] leading-snug mt-0.5 text-slate-600 dark:text-slate-300">
                        {uiLocale === 'ja' ? pool.descriptionJa : pool.description}
                      </span>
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

          <div className="mt-1.5 pt-1.5 px-2 border-t border-slate-200 dark:border-slate-700 text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Sparkles className="w-3 h-3" aria-hidden="true" />
            <span>{uiLocale === 'ja' ? 'チャットと音声に適用' : 'Applies to chat and voice'}</span>
          </div>
        </div>
      )}
    </div>
  );
};
