import { X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Modal } from '../common/Modal';
import { AiProfileSelector } from '../common/AiProfileSelector';

export function AdvancedAiSettingsModal() {
  const { isAdvancedAiModalOpen, setAdvancedAiModalOpen, uiLocale, selectedAiPool, setSelectedAiPool } = useApp();
  if (!isAdvancedAiModalOpen) return null;
  const ja = uiLocale === 'ja';
  const title = ja ? 'AI体験の設定' : 'AI experience settings';
  const close = () => setAdvancedAiModalOpen(false);
  return (
    <Modal label={title} onClose={close}>
      <div className="space-y-4 p-4 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-xl font-semibold">{title}</h2>
          <button type="button" className="tron-control px-2" onClick={close} aria-label={ja ? '閉じる' : 'Close'}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <AiProfileSelector selectedProfile={selectedAiPool} onChange={setSelectedAiPool} />
      </div>
    </Modal>
  );
}
