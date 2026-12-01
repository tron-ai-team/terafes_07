import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { Modal } from './Modal';

export function UltraLimitModal() {
  const { isUltraLimitModalOpen, setUltraLimitModalOpen, uiLocale } = useApp();
  if (!isUltraLimitModalOpen) return null;
  const ja = uiLocale === 'ja';
  const title = ja ? '利用上限に達しました' : 'Usage limit reached';
  const close = () => setUltraLimitModalOpen(false);
  return (
    <Modal label={title} onClose={close}>
      <div className="space-y-4 p-4 sm:p-6">
        <h2 className="font-display text-xl font-semibold">{title}</h2>
        <div className="flex flex-wrap gap-2">
          <Link to="/settings" onClick={close} className="tron-primary">{ja ? '利用状況を確認' : 'View usage'}</Link>
          <button type="button" className="tron-control" onClick={close}>{ja ? '閉じる' : 'Close'}</button>
        </div>
      </div>
    </Modal>
  );
}
