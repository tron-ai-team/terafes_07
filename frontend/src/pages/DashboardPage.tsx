import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, History, Play } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { authApi } from '../services/httpClient';
import { useUsage, formatUsageReset } from '../components/usage/Usage';

interface InterviewSummary {
  id: string;
  companyName?: string;
  jobPosition?: string;
  finished: boolean;
  startedAt?: string;
  currentQuestionIndex?: number;
  questionCount?: number;
}

export function DashboardPage() {
  const { uiLocale } = useApp();
  const { interview: quota, loading } = useUsage();
  const ja = uiLocale === 'ja';
  const [sessions, setSessions] = useState<InterviewSummary[] | null>(null);
  const [historyError, setHistoryError] = useState(false);
  useEffect(() => {
    let mounted = true;
    void authApi.getInterviews().then((items) => {
      if (mounted) setSessions([...items].sort((a, b) => (b.startedAt ?? '').localeCompare(a.startedAt ?? '')));
    }).catch(() => { if (mounted) setHistoryError(true); });
    return () => { mounted = false; };
  }, []);

  const resume = sessions?.find((item) => !item.finished);
  const exhausted = quota && !quota.unlimited && quota.remainingSessions === 0;
  const reset = formatUsageReset(quota?.resetsAt, quota?.timezone, ja);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5">
      <header>
        <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{ja ? '面接練習' : 'Interview practice'}</h1>
        <p className="mt-2 text-tron-muted">{ja ? 'テキストまたは音声で回答し、終了後にフィードバックを確認できます。'
          : 'Practise by text or voice, then review feedback on your answers.'}</p>
      </header>
      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <section className="tron-panel p-4 sm:p-6">
          <BookOpen className="mb-3 h-6 w-6 text-tron-ink-accent" aria-hidden="true" />
          <h2 className="font-display text-xl font-semibold">{ja ? '新しい面接' : 'New interview'}</h2>
          <p className="mt-1 text-sm text-tron-muted">{ja ? '英語または日本語で、難易度と回答方法を選べます。'
            : 'Choose English or Japanese, a difficulty, and how you want to answer.'}</p>
          {exhausted ? <p className="mt-4 rounded-lg bg-tron-warning-bg p-3 text-sm text-tron-warning">
            {ja ? '本日の面接回数の上限に達しました。' : 'You have used all of today’s interview sessions.'}
          </p> : <Link to="/career/interview/setup" className="tron-primary mt-4">
            <Play size={17} aria-hidden="true" />{ja ? '面接を始める' : 'Start interview'}
          </Link>}
        </section>
        <section className="tron-panel p-4 sm:p-6" aria-live="polite">
          <h2 className="text-sm font-semibold text-tron-muted">{ja ? '本日の面接残り回数' : 'Daily sessions remaining'}</h2>
          <p className="mt-2 font-display text-3xl font-semibold tabular-nums">
            {loading ? '…' : !quota ? '—' : quota.unlimited ? (ja ? '無制限' : 'Unlimited') : `${quota.remainingSessions} / ${quota.dailyLimit}`}
          </p>
          {!loading && !quota && <p className="mt-1 text-sm text-tron-muted">{ja ? '利用状況を取得できません。' : 'Usage is unavailable.'}</p>}
          {reset && <p className="mt-2 text-sm text-tron-muted">{ja ? `${reset} に更新` : `Resets ${reset}`}</p>}
        </section>
      </div>
      <section className="tron-panel p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-semibold">{ja ? '最近の面接' : 'Recent interviews'}</h2>
          <Link to="/career/history" className="tron-control inline-flex gap-2"><History size={16} aria-hidden="true" />
            {ja ? '面接履歴' : 'Interview history'}
          </Link>
        </div>
        {resume && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-tron-line bg-tron-well p-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold">{ja ? '進行中の面接' : 'Interview in progress'}</p>
            <p className="break-words text-sm text-tron-muted">{[resume.jobPosition, resume.companyName].filter(Boolean).join(' · ')}</p>
          </div>
          <Link to={`/career/interview/room?interviewId=${encodeURIComponent(resume.id)}`}
            className="tron-control inline-flex">{ja ? '面接を再開' : 'Resume interview'}</Link>
        </div>}
        {sessions?.filter((item) => item.finished).slice(0, 3).map((item) => (
          <div key={item.id} className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-tron-line pt-3 text-sm">
            <span className="min-w-0 break-words">{[item.jobPosition, item.companyName].filter(Boolean).join(' · ')}</span>
            <Link to={`/career/interview/feedback?interviewId=${encodeURIComponent(item.id)}`} className="tron-control inline-flex">
              {ja ? '結果を見る' : 'View results'}
            </Link>
          </div>
        ))}
        {!sessions?.length && <p role="status" className="mt-3 text-sm text-tron-muted">
          {historyError ? (ja ? '面接履歴を取得できません。' : 'Interview history is unavailable.')
            : sessions ? (ja ? '面接履歴はまだありません。' : 'Your interviews will appear here.')
              : (ja ? '面接履歴を読み込み中…' : 'Loading interview history…')}
        </p>}
      </section>
    </div>
  );
}
