import { Modal } from '../common/Modal';
import React from 'react';
import { Trash2, AlertTriangle, X } from 'lucide-react';
import { NeonButton } from '../common/NeonButton';

interface CvDeleteModalProps {
  isOpen: boolean;
  draftLabel: string;
  isBusy: boolean;
  onClose: () => void;
  onConfirm: () => void;
  ja: boolean;
}

export const CvDeleteModal: React.FC<CvDeleteModalProps> = ({
  isOpen,
  draftLabel,
  isBusy,
  onClose,
  onConfirm,
  ja,
}) => {
  if (!isOpen) return null;

  return (
    <Modal label={ja ? '履歴書の下書きを削除' : 'Delete CV draft'} onClose={onClose} dismissible={!isBusy}>
      <div className="w-full rounded-2xl bg-tron-surface border border-tron-line shadow-2xl p-6 space-y-5">
        <div className="flex items-start justify-between">
          <div className="w-12 h-12 rounded-2xl bg-tron-danger-bg text-tron-danger flex items-center justify-center">
            <Trash2 className="w-6 h-6" />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={ja ? '閉じる' : 'Close'}
            disabled={isBusy}
            className="text-tron-muted hover:text-tron-muted p-1 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2">
          <h3 className="text-lg font-bold text-tron-ink">
            {ja ? '履歴書下書きを削除しますか？' : 'Delete CV Draft?'}
          </h3>
          <p className="text-sm text-tron-muted leading-relaxed">
            {ja ? (
              <>
                「<span className="font-semibold text-tron-ink">{draftLabel}</span>」を削除します。
                マスターの候補者プロフィールや保存されたテンプレート設定は保持されます。
              </>
            ) : (
              <>
                Are you sure you want to delete &ldquo;
                <span className="font-semibold text-tron-ink">{draftLabel}</span>
                &rdquo;? Your master candidate profile remains safe and unchanged.
              </>
            )}
          </p>
        </div>

        <div className="rounded-xl bg-tron-warning-bg border border-amber-200 p-3 flex items-start gap-2.5 text-xs text-tron-warning">
          <AlertTriangle className="w-4 h-4 text-tron-warning shrink-0 mt-0.5" />
          <span>
            {ja
              ? '削除した下書きは復元できません。必要な場合は事前にバージョン保存を行ってください。'
              : 'Deleted drafts cannot be restored. Make sure you have exported your PDF or saved a snapshot if needed.'}
          </span>
        </div>

        <div className="flex justify-end items-center gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="px-4 py-2.5 rounded-xl text-sm font-semibold text-tron-ink bg-tron-well hover:bg-tron-well transition"
          >
            {ja ? 'キャンセル' : 'Cancel'}
          </button>
          <NeonButton
            variant="danger"
            isLoading={isBusy}
            onClick={onConfirm}
            icon={<Trash2 className="w-4 h-4" />}
          >
            {ja ? '完全に削除' : 'Delete Draft'}
          </NeonButton>
        </div>
      </div>
    </Modal>
  );
};

