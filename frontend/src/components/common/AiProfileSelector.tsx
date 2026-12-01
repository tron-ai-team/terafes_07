import { Brain, Check, ChevronDown, Lock, Rocket, Zap } from 'lucide-react';
import { AI_POOLS, getAiPool, type AiPoolId } from '../../config/aiPools';
import { useApp } from '../../context/AppContext';
import { Popover } from './Popover';

const icons = { QUICK: Zap, BALANCED: Brain, DEEP: Rocket };

interface AiProfileSelectorProps {
  selectedProfile: string;
  onChange: (pool: AiPoolId) => void;
  locked?: boolean;
  compact?: boolean;
  showDescriptions?: boolean;
  availableProfiles?: import('../../types/aiProfile').AiProfileDefinition[];
  placement?: 'auto' | 'top' | 'bottom';
  align?: 'left' | 'right';
  className?: string;
  disabledTooltip?: string;
  id?: string;
}

export function AiProfileSelector({
  selectedProfile, onChange, locked = false, compact = false, showDescriptions = true,
  placement = 'auto', align = 'left', className = '', disabledTooltip, id,
}: AiProfileSelectorProps) {
  const { uiLocale } = useApp();
  const ja = uiLocale === 'ja';
  const active = getAiPool(selectedProfile);
  const Icon = icons[active.id];
  const label = ja ? 'AI体験' : 'AI experience';
  const lockMessage = disabledTooltip ?? (ja
    ? '変更するには新しい会話を始めてください。' : 'Start a new conversation to change the AI experience.');

  if (locked) {
    return (
      <span className={`tron-control inline-flex gap-1.5 ${className}`} title={lockMessage}
        aria-label={`${label} · ${active.displayName}. ${lockMessage}`}>
        <Icon className="h-4 w-4 text-tron-ink-accent" aria-hidden="true" />
        {active.displayName}
        <Lock className="h-3 w-3 text-tron-muted" aria-hidden="true" />
      </span>
    );
  }

  return (
    <Popover id={id} role="listbox" label={label} buttonLabel={`${label} · ${active.displayName}`}
      className={className} align={align} placement={placement}
      triggerClassName={`tron-control inline-flex gap-1.5 ${compact ? 'px-2' : ''}`}
      panelClassName="w-72"
      trigger={<><Icon className="h-4 w-4 shrink-0 text-tron-ink-accent" aria-hidden="true" />
        <span>{active.displayName}</span><ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /></>}>
      {(close) => AI_POOLS.map((pool) => {
        const PoolIcon = icons[pool.id];
        const selected = pool.id === active.id;
        return (
          <button key={pool.id} type="button" role="option" aria-selected={selected}
            className="tron-option flex w-full items-start gap-3"
            onClick={() => { onChange(pool.id); close(); }}>
            <PoolIcon className="mt-0.5 h-4 w-4 shrink-0 text-tron-ink-accent" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{pool.displayName}</span>
              {showDescriptions && <span className="mt-0.5 block text-sm text-tron-muted">{ja ? pool.descriptionJa : pool.description}</span>}
            </span>
            {selected && <Check className="mt-0.5 h-4 w-4 shrink-0 text-tron-ink-accent" aria-hidden="true" />}
          </button>
        );
      })}
    </Popover>
  );
}
