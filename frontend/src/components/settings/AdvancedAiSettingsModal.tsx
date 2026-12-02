import React from 'react';
import { useApp } from '../../context/AppContext';
import { AI_POOLS } from '../../config/aiPools';
import { X, Cpu, ShieldCheck, Zap, Brain, Rocket, Check } from 'lucide-react';

const PoolIcon: React.FC<{ id: string; size?: string }> = ({ id, size = 'w-4 h-4' }) => {
  if (id === 'QUICK') return <Zap className={size} />;
  if (id === 'DEEP') return <Rocket className={size} />;
  return <Brain className={size} />;
};

export const AdvancedAiSettingsModal: React.FC = () => {
  const { isAdvancedAiModalOpen, setAdvancedAiModalOpen, uiLocale, selectedAiPool, setSelectedAiPool } = useApp();

  if (!isAdvancedAiModalOpen) return null;

  const ja = uiLocale === 'ja';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="advanced-ai-settings-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in-0 duration-200"
    >
      <div className="relative w-full max-w-xl max-h-[90vh] flex flex-col rounded-3xl bg-white border border-[#D6E6F7] shadow-2xl shadow-blue-500/10 overflow-hidden text-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700">
        <div className="p-6 bg-slate-50/80 border-b border-slate-200/80 flex items-center justify-between dark:bg-slate-800/60 dark:border-slate-700">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h2 id="advanced-ai-settings-title" className="text-lg font-extrabold text-slate-900 font-display dark:text-slate-100">
                {ja ? 'AI体験の設定' : 'AI Experience Settings'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {ja ? '速度と推論のバランスを選択してください。' : 'Choose the balance of speed and reasoning.'}
              </p>
            </div>
          </div>
          <button
            onClick={() => setAdvancedAiModalOpen(false)}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors cursor-pointer dark:hover:bg-slate-700"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-2.5 bg-emerald-50/90 border-b border-emerald-100 flex items-center gap-2 text-xs text-emerald-900 dark:bg-emerald-500/10 dark:border-emerald-500/30 dark:text-emerald-200">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-semibold">
            {ja
              ? '認証情報はすべてサーバー側で管理され、ブラウザには公開されません。'
              : 'All credentials stay on the TRON server gateway and are never exposed to the browser.'}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-2.5">
          {AI_POOLS.map((pool) => {
            const isSelected = pool.id === selectedAiPool;
            return (
              <button
                key={pool.id}
                type="button"
                onClick={() => setSelectedAiPool(pool.id)}
                className={`
                  w-full flex items-start justify-between gap-3 p-4 rounded-2xl border text-left transition-colors
                  ${
                    isSelected
                      ? `${pool.accent.selectedRow}`
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'
                  }
                `}
              >
                <span className="flex items-start gap-3 min-w-0">
                  <span className={`mt-0.5 shrink-0 ${pool.accent.icon}`}>
                    <PoolIcon id={pool.id} size="w-5 h-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-extrabold font-display">{pool.displayName}</span>
                    <span className="block text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      {ja ? pool.descriptionJa : pool.description}
                    </span>
                  </span>
                </span>
                {isSelected && (
                  <span className={`mt-0.5 shrink-0 w-5 h-5 rounded-full text-white flex items-center justify-center ${pool.accent.check}`}>
                    <Check className="w-3 h-3" />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between dark:bg-slate-800/60 dark:border-slate-700">
          <div className="text-[11px] text-slate-500 flex items-center gap-1.5 dark:text-slate-400">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>{ja ? 'サーバー側で検証済み' : 'Server-side routing active'}</span>
          </div>
          <button
            onClick={() => setAdvancedAiModalOpen(false)}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs transition-colors cursor-pointer dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            {ja ? '閉じる' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
