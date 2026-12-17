import React from 'react';
import { useApp } from '../../context/AppContext';
import { AlertCircle, Clock } from 'lucide-react';

interface FeatureQuotaBannerProps {
  feature: 'VOICE' | 'INTERVIEW' | 'CV_AI' | 'PDF_EXPORT' | 'CHAT';
  className?: string;
}

export const FeatureQuotaBanner: React.FC<FeatureQuotaBannerProps> = ({ feature, className = '' }) => {
  const { chatUsage, uiLanguage } = useApp();
  const ja = uiLanguage === 'ja';

  if (chatUsage.status !== 'ready') {
    return null;
  }

  if (chatUsage.emergencyShutdown) {
    return (
      <div className={`rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 flex items-center gap-2 ${className}`}>
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>
          {ja
            ? '現在、管理者によりAI機能が一時停止されています。'
            : 'AI services are temporarily paused by an administrator.'}
        </span>
      </div>
    );
  }

  if (chatUsage.restricted) {
    return (
      <div className={`rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 flex items-center gap-2 ${className}`}>
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>
          {ja
            ? `このアカウントは現在制限されています${chatUsage.restrictionReason ? `: ${chatUsage.restrictionReason}` : '。'}`
            : `Your account is currently restricted${chatUsage.restrictionReason ? `: ${chatUsage.restrictionReason}` : '.'}`}
        </span>
      </div>
    );
  }

  if (chatUsage.unlimited) {
    return null;
  }

  const snap = chatUsage.features?.[feature];
  if (!snap || snap.unlimited || snap.limit <= 0) {
    return null;
  }

  const exhausted = snap.remaining <= 0;
  const label = (() => {
    switch (feature) {
      case 'VOICE':
        return ja ? '本日の音声残り' : 'Daily Voice turns';
      case 'INTERVIEW':
        return ja ? '本日の面接残り' : 'Daily Interviews';
      case 'CV_AI':
        return ja ? '本日のAI履歴書生成' : 'Daily CV AI';
      case 'PDF_EXPORT':
        return ja ? '本日のPDF出力' : 'Daily PDF exports';
      default:
        return ja ? '本日のチャット残り' : 'Daily Chats';
    }
  })();

  const resetLabel = snap.resetAt
    ? new Date(snap.resetAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tokyo' })
    : '00:00';

  return (
    <div
      className={`rounded-xl border px-3 py-1.5 text-[11px] flex flex-wrap items-center justify-between gap-2 ${
        exhausted
          ? 'border-rose-200 bg-rose-50 text-rose-800'
          : 'border-blue-100 bg-white/80 text-slate-600'
      } ${className}`}
    >
      <span className="font-semibold">
        {label}: {snap.remaining}/{snap.limit}
      </span>
      <span className="inline-flex items-center gap-1 text-[10px] opacity-80">
        <Clock className="w-3 h-3" />
        {ja ? `リセット ${resetLabel} JST` : `Resets ${resetLabel} JST`}
      </span>
    </div>
  );
};
