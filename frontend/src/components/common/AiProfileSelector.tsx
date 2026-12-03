import React, { useState, useRef, useEffect, useId } from 'react';
import { ChevronDown, Lock, Sparkles } from 'lucide-react';
import { AiProfile } from '../../types/aiProfile';
import { getAiPool, normalizeToPool, AiPoolId } from '../../config/aiPools';
import { AI_POOL_PANEL_CLASS, AiPoolOptionList, aiPoolIcon } from './AiPoolOptionList';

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
  /** Renders the panel copy and option descriptions in Japanese. */
  japanese?: boolean;
}

/**
 * Public AI selector for the Chat composer. Renders only QUICK / BALANCED / DEEP
 * on a solid white panel that matches the TRON White & Blue interface.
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
  japanese = false,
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
        className={`relative inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border bg-white text-[#071638] shadow-2xs select-none cursor-default ${activeDef.accent.pill} ${className}`}
        title={disabledTooltip}
        aria-label={`${activeDef.displayName} AI experience (locked: ${disabledTooltip})`}
      >
        {aiPoolIcon(selectedPoolId, 'w-3.5 h-3.5')}
        <span className="truncate max-w-[7rem]">{activeDef.displayName}</span>
        <Lock className="w-3 h-3 text-slate-400 ml-0.5 shrink-0" aria-hidden="true" />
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
          text-xs font-bold border bg-white text-[#071638] shadow-2xs transition-all duration-200
          hover:border-blue-300 hover:shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008CFF]/50
          ${isOpen ? `${activeDef.accent.outline} ring-2` : activeDef.accent.pill}
        `}
      >
        {aiPoolIcon(selectedPoolId)}
        <span className={`truncate ${compact ? 'max-w-[5.5rem] sm:max-w-[8rem]' : 'max-w-[9rem]'}`}>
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
          id={listboxId}
          role="listbox"
          aria-label="Available AI experiences"
          className={`
            absolute ${align === 'right' ? 'right-0' : 'left-0'} z-[120]
            w-[19rem] max-w-[calc(100vw-1.5rem)]
            ${AI_POOL_PANEL_CLASS}
            animate-in fade-in-0 zoom-in-95 duration-150
            ${placementClass}
          `}
        >
          <div className="flex items-center justify-between px-2.5 py-1.5 mb-1 border-b border-[#E2EEF8]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              {japanese ? 'AI体験' : 'AI Experience'}
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-600">
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              TRON AI
            </span>
          </div>

          <AiPoolOptionList
            selectedPoolId={selectedPoolId}
            showDescriptions={showDescriptions}
            japanese={japanese}
            onSelect={(pool: AiPoolId) => {
              onChange(pool as AiProfile);
              setIsOpen(false);
            }}
          />

          <div className="mt-1.5 pt-1.5 px-2 border-t border-[#E2EEF8] text-[10px] text-slate-400">
            {japanese ? '会話を開始するとロックされます' : 'Locked once a conversation starts'}
          </div>
        </div>
      )}
    </div>
  );
};

// Aliased export for compatibility with either naming convention
export const AiModelSelector = AiProfileSelector;
