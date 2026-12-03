import React, { useState, useRef, useEffect, useId } from 'react';
import { useApp } from '../../context/AppContext';
import { getAiPool, normalizeToPool, AiPoolId } from '../../config/aiPools';
import { ChevronDown, Sparkles } from 'lucide-react';
import { AI_POOL_PANEL_CLASS, AiPoolOptionList, aiPoolIcon } from './AiPoolOptionList';

interface GlobalAiModeSelectorProps {
  className?: string;
  compact?: boolean;
}

/**
 * Top navigation AI experience selector. Shares the exact same pool state as the
 * chat composer selector, so choosing an experience in one place updates both.
 * Rendered on a solid white panel to match the TRON White & Blue interface.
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
          text-xs font-bold border bg-white text-[#071638] shadow-2xs transition-all duration-200
          hover:border-blue-300 hover:shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008CFF]/50
          ${isOpen ? `${activeDef.accent.outline} ring-2` : activeDef.accent.pill}
        `}
      >
        <span className="shrink-0">{aiPoolIcon(selectedPoolId)}</span>
        <span className={`truncate tracking-tight font-display ${compact ? 'hidden sm:inline max-w-[7rem]' : 'max-w-[9rem]'}`}>
          {activeDef.displayName}
        </span>
        <ChevronDown
          className={`w-3 h-3 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-[#008CFF]' : 'text-slate-400'
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          id={dropdownId}
          role="listbox"
          aria-label="TRON AI experiences"
          className={`
            absolute right-0 top-full mt-2 z-[120] w-[19rem] max-w-[calc(100vw-1.5rem)]
            ${AI_POOL_PANEL_CLASS}
            text-left animate-in fade-in-0 zoom-in-95 duration-150
          `}
        >
          <div className="flex items-center justify-between px-2.5 py-1.5 mb-1 border-b border-[#E2EEF8]">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 font-mono">
                TRON Intelligence
              </span>
              <h4 className="text-xs font-bold text-[#071638]">
                {uiLocale === 'ja' ? 'AI体験を選択' : 'Select AI experience'}
              </h4>
            </div>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">
              <span className="w-1.5 h-1.5 rounded-full bg-[#008CFF]" aria-hidden="true" />
              {uiLocale === 'ja' ? '全画面で同期' : 'Synced'}
            </span>
          </div>

          <AiPoolOptionList
            selectedPoolId={selectedPoolId}
            japanese={uiLocale === 'ja'}
            onSelect={(pool: AiPoolId) => {
              setSelectedAiPool(pool);
              setIsOpen(false);
            }}
          />

          <div className="mt-1.5 pt-1.5 px-2 border-t border-[#E2EEF8] text-[10px] text-slate-400 flex items-center gap-1.5">
            <Sparkles className="w-3 h-3 text-blue-500" aria-hidden="true" />
            <span>{uiLocale === 'ja' ? 'チャットと音声に適用' : 'Applies to chat and voice'}</span>
          </div>
        </div>
      )}
    </div>
  );
};
