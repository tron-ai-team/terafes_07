import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import { tronApi } from '../../services/api';
import { apiFetch } from '../../services/httpClient';
import type { InterviewQuota } from '../../types/interview';

interface ChatQuota {
  unlimited: boolean;
  limit?: number;
  used?: number;
  remaining?: number;
  resetsAt?: string;
  timezone?: string;
}

interface Usage {
  interview: InterviewQuota | null;
  chat: ChatQuota | null;
  loading: boolean;
  refreshUsage: (feature: 'chat' | 'interview') => void;
}

const UsageContext = createContext<Usage | null>(null);

export function UsageProvider({ children }: { children: ReactNode }) {
  const { user } = useApp();
  // Remount on an account change so no previous-account values survive the transition.
  return <AccountUsage key={user?.id ?? 'guest'} signedIn={!!user}>{children}</AccountUsage>;
}

function AccountUsage({ children, signedIn }: { children: ReactNode; signedIn: boolean }) {
  const [interview, setInterview] = useState<InterviewQuota | null>(null);
  const [chat, setChat] = useState<ChatQuota | null>(null);
  const [loading, setLoading] = useState(signedIn);
  const [interviewRequest, setInterviewRequest] = useState(0);
  const [chatRequest, setChatRequest] = useState(0);
  const refreshUsage = useCallback((feature: 'chat' | 'interview') => {
    const next = feature === 'interview' ? setInterviewRequest : setChatRequest;
    next((revision) => revision + 1);
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    let current = true;
    void tronApi.getInterviewQuota().then((value) => {
      if (current) setInterview(typeof value.remainingSessions === 'number' ? value : null);
    }).catch(() => { if (current) setInterview(null); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [signedIn, interviewRequest]);

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    void apiFetch('/api/v1/chat/usage', { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error('Usage request failed');
      const value: ChatQuota = await response.json();
      if (!controller.signal.aborted) setChat(typeof value.unlimited === 'boolean' ? value : null);
    }).catch(() => { if (!controller.signal.aborted) setChat(null); });
    return () => controller.abort();
  }, [signedIn, chatRequest]);

  useEffect(() => {
    const date = interview?.resetsAt;
    if (!date) return;
    const remaining = new Date(date).getTime() - Date.now();
    if (!Number.isFinite(remaining) || remaining <= 0) return;
    const timeout = window.setTimeout(() => refreshUsage('interview'), Math.min(remaining + 250, 604_800_000));
    return () => window.clearTimeout(timeout);
  }, [interview?.resetsAt, refreshUsage]);

  return (
    <UsageContext.Provider value={{ interview, chat, loading, refreshUsage }}>
      {children}
    </UsageContext.Provider>
  );
}

export function useUsage() {
  const usage = useContext(UsageContext);
  if (!usage) throw new Error('UsageProvider is required');
  return usage;
}

export function formatUsageReset(reset: string | undefined, timezone: string | undefined, ja: boolean) {
  if (!reset || !timezone || !Number.isFinite(Date.parse(reset))) return null;
  try {
    return new Intl.DateTimeFormat(ja ? 'ja-JP' : 'en-GB', {
      timeZone: timezone, month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'short',
    }).format(new Date(reset));
  } catch {
    return null;
  }
}

export function UsageSummary({ compact = false }: { compact?: boolean }) {
  const { user, uiLocale } = useApp();
  const { interview, chat, loading } = useUsage();
  const ja = uiLocale === 'ja';
  const unlimited = ja ? '無制限' : 'Unlimited';
  const unavailable = ja ? '取得できません' : 'Unavailable';
  const reset = formatUsageReset(interview?.resetsAt, interview?.timezone, ja);
  const chatReset = formatUsageReset(chat?.resetsAt, chat?.timezone, ja);

  if (!user) return <p className="text-sm text-tron-muted">{ja ? '利用状況の確認にはログインが必要です。' : 'Sign in to see your usage.'}</p>;

  return (
    <dl aria-live="polite" className={`grid gap-3 text-sm ${compact ? '' : 'sm:grid-cols-2'}`}>
      <div>
        <dt className="font-medium text-tron-muted">{ja ? '本日の面接' : 'Daily interview sessions'}</dt>
        <dd className="mt-0.5 font-semibold">
          {loading ? (ja ? '読み込み中…' : 'Loading…') : !interview ? unavailable : interview.unlimited ? unlimited
            : ja ? `残り ${interview.remainingSessions} / ${interview.dailyLimit} 回` : `${interview.remainingSessions} / ${interview.dailyLimit} left`}
        </dd>
        {interview && !interview.unlimited && <dd className="mt-0.5 text-tron-muted">
          {ja ? `${interview.used} 回利用済み` : `${interview.used} used`}
        </dd>}
        {reset && <dd className="mt-0.5 text-tron-muted">{ja ? `${reset} に更新` : `Resets ${reset}`}</dd>}
      </div>
      <div>
        <dt className="font-medium text-tron-muted">{ja ? 'チャットの1日上限' : 'Daily chat messages'}</dt>
        <dd className="mt-0.5 font-semibold">
          {!chat ? (loading ? (ja ? '読み込み中…' : 'Loading…') : unavailable)
            : chat.unlimited ? unlimited
            : typeof chat.remaining === 'number' && typeof chat.limit === 'number'
              ? (ja ? `残り ${chat.remaining} / ${chat.limit} 件` : `${chat.remaining} / ${chat.limit} left`) : unavailable}
        </dd>
        {chatReset && <dd className="mt-0.5 text-tron-muted">{ja ? `${chatReset} に更新` : `Resets ${chatReset}`}</dd>}
      </div>
    </dl>
  );
}
