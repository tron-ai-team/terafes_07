import { Modal } from '../common/Modal';
import React, { useState } from 'react';
import { Sparkles, Check, X, Info } from 'lucide-react';
import { NeonButton } from '../common/NeonButton';
import type { CvSuggestion } from '../../types/careerCenter';

interface CvSingleFieldAiModalProps {
  isOpen: boolean;
  fieldKey: string;
  fieldLabel: string;
  currentValue: string;
  isBusy: boolean;
  onClose: () => void;
  onApply: (suggestion: CvSuggestion) => void;
  onReject: (suggestion: CvSuggestion) => void;
  onRequestAssist: (fieldKey: string, instruction: string) => Promise<CvSuggestion | null>;
  ja: boolean;
}

export const CvSingleFieldAiModal: React.FC<CvSingleFieldAiModalProps> = ({
  isOpen,
  fieldKey,
  fieldLabel,
  currentValue,
  isBusy,
  onClose,
  onApply,
  onReject,
  onRequestAssist,
  ja,
}) => {
  const [instruction, setInstruction] = useState('');
  const [suggestion, setSuggestion] = useState<CvSuggestion | null>(null);

  if (!isOpen) return null;

  const handleRequest = async () => {
    const s = await onRequestAssist(fieldKey, instruction);
    if (s) {
      setSuggestion(s);
    }
  };

  const handleAccept = () => {
    if (suggestion) {
      onApply(suggestion);
      setSuggestion(null);
      setInstruction('');
      onClose();
    }
  };

  const handleReject = () => {
    if (suggestion) {
      onReject(suggestion);
    }
    setSuggestion(null);
    setInstruction('');
    onClose();
  };

  const handleClose = () => {
    if (suggestion) {
      onReject(suggestion);
    }
    setSuggestion(null);
    setInstruction('');
    onClose();
  };

  return (
    <Modal label={ja ? 'AI で項目を編集' : 'Edit CV field with AI'} onClose={handleClose} dismissible={true}>
      <div className="w-full rounded-3xl bg-tron-surface border border-tron-line shadow-2xl p-6 space-y-5">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-tron-selected text-tron-ink-accent flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-tron-ink flex items-center gap-2">
                <span>{fieldLabel}のAI添削</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-tron-selected text-tron-ink-accent">
                  Cloud SMART
                </span>
              </h3>
              <p className="text-xs text-tron-muted">
                {ja
                  ? '指定した指示に基づいて、日本のビジネス慣習に沿った洗練された表現を提案します'
                  : 'Tailor expressions to Japanese business standards with custom prompts'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isBusy}
            className="text-tron-muted hover:text-tron-muted p-1 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-tron-ink">
            {ja ? 'AIへの指示・希望するニュアンス（任意）' : 'Instruction or Desired Tone (Optional)'}
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder={
                ja
                  ? '例: 丁寧に、エンジニア視点で、協調性を強調して'
                  : 'e.g. Polite, highlight technical leadership, concise'
              }
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              disabled={isBusy}
              className="flex-1 rounded-xl border border-tron-line px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
            />
            <NeonButton
              size="sm"
              isLoading={isBusy}
              onClick={() => void handleRequest()}
              icon={<Sparkles className="w-3.5 h-3.5" />}
            >
              {ja ? '添削を生成' : 'Generate'}
            </NeonButton>
          </div>
        </div>

        {suggestion ? (
          <div className="space-y-3 rounded-2xl bg-tron-well border border-tron-line p-4 text-xs animate-in fade-in">
            <div className="space-y-1">
              <div className="text-[10px] font-bold uppercase text-tron-muted">{ja ? '現在の入力' : 'Current'}</div>
              <p className="text-tron-muted whitespace-pre-wrap leading-relaxed max-h-24 overflow-y-auto">
                {currentValue || <span className="italic text-tron-muted">{ja ? '（未入力）' : '(Empty)'}</span>}
              </p>
            </div>

            <div className="space-y-1 pt-2 border-t border-tron-line">
              <div className="text-[10px] font-bold uppercase text-tron-success flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> {ja ? 'AI改善提案' : 'AI Suggestion'}
              </div>
              <p className="text-tron-ink font-medium whitespace-pre-wrap leading-relaxed max-h-36 overflow-y-auto">
                {suggestion.proposedText}
              </p>
            </div>

            {suggestion.reason && (
              <div className="text-[11px] text-tron-muted bg-tron-surface rounded-lg p-2 border border-tron-line flex items-start gap-1.5">
                <Info className="w-3 h-3 text-tron-muted shrink-0 mt-0.5" />
                <span>{suggestion.reason}</span>
              </div>
            )}

            <div className="flex justify-end items-center gap-2 pt-2">
              <button
                type="button"
                onClick={handleReject}
                className="px-3 py-1.5 rounded-lg border border-tron-line text-tron-muted hover:bg-tron-well transition"
              >
                {ja ? '却下' : 'Reject'}
              </button>
              <NeonButton size="sm" onClick={handleAccept} icon={<Check className="w-3.5 h-3.5" />}>
                {ja ? '反映する' : 'Accept & Apply'}
              </NeonButton>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-tron-line p-4 text-center text-xs text-tron-muted">
            {ja
              ? '「添削を生成」を押すと、現在の文章をより魅力的な表現に書き換えた提案を表示します。'
              : 'Click "Generate" above to receive an improved rewrite.'}
          </div>
        )}
      </div>
    </Modal>
  );
};
