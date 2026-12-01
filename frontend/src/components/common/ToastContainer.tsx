import React from 'react';
import { useApp } from '../../context/AppContext';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useApp();

  if (toasts.length === 0) return null;

  const iconMap = {
    success: <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />,
    error: <AlertCircle className="w-4 h-4 text-tron-danger shrink-0" />,
    warning: <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />,
    info: <Info className="w-4 h-4 text-tron-ink-accent shrink-0" />,
  };

  const borderMap = {
    success: 'border-emerald-200 bg-tron-success-bg text-tron-success',
    error: 'border-red-200 bg-tron-danger-bg text-tron-danger',
    warning: 'border-amber-200 bg-tron-warning-bg text-tron-warning',
    info: 'border-tron-line bg-tron-surface text-tron-ink shadow-blue-500/10',
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border shadow-lg transition-all duration-300 animate-slide-up ${borderMap[toast.type]}`}
        >
          <div className="flex items-center gap-2.5 text-xs font-medium">
            {iconMap[toast.type]}
            <span>{toast.message}</span>
          </div>
          <button
            onClick={() => removeToast(toast.id)}
            className="text-tron-muted hover:text-tron-muted p-0.5 rounded-lg transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
