import { useApp } from '../../context/AppContext';
import { AiProfileSelector } from './AiProfileSelector';

export function GlobalAiModeSelector({ className, compact, id }: { className?: string; compact?: boolean; id?: string }) {
  const { selectedAiPool, setSelectedAiPool } = useApp();
  return <AiProfileSelector id={id} selectedProfile={selectedAiPool}
    onChange={setSelectedAiPool} align="right" placement="bottom" className={className} compact={compact} />;
}
