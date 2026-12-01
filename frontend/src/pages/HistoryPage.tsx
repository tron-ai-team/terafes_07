import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { GlassCard } from '../components/common/GlassCard';
import { NeonButton } from '../components/common/NeonButton';
import { tronApi } from '../services/api';
import { authApi } from '../services/httpClient';
import { InterviewHistoryItem } from '../types/interview';
import {
  History,
  Search,
  Filter,
  ArrowRight,
  RotateCcw,
  Calendar,
  Building2,
  Briefcase,
  Award,
  ChevronRight,
  Sparkles,
  Play,
  Trash2,
} from 'lucide-react';

export const HistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const { uiLanguage, setInterviewConfig, addToast } = useApp();

  const ja = uiLanguage === 'ja';
  const types: Record<string, [string, string]> = {
    general: ['一般', 'General'], technical: ['技術', 'Technical'], hr: ['人事', 'HR'],
    behavioral: ['行動面接', 'Behavioural'], 'company-specific': ['企業別', 'Company-specific'],
  };
  const [historyItems, setHistoryItems] = useState<InterviewHistoryItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('all');

  useEffect(() => {
    let isMounted = true;
    async function loadInterviews() {
      try {
        const remote = await authApi.getInterviews();
        if (isMounted && Array.isArray(remote)) {
          const mapped: InterviewHistoryItem[] = remote.map((r: any) => ({
            id: r.id,
            date: r.completedAt || r.startedAt || '',
            companyName: r.companyName || 'LINEヤフー株式会社',
            jobPosition: r.jobPosition || 'Software Engineer',
            interviewType: r.interviewType || 'technical',
            difficulty: r.difficulty || 'PROFESSIONAL',
            score: r.overallScore || 0,
            durationMinutes: r.completedAt && r.startedAt
              ? Math.max(0, Math.round((Date.parse(r.completedAt) - Date.parse(r.startedAt)) / 60_000)) : 0,
            status: r.finished ? 'completed' : 'in-progress',
          }));
          // MySQL is authoritative: the legacy localStorage mirror is discarded so
          // duplicates and deleted sessions cannot reappear after refresh.
          tronApi.clearLocalInterviewHistory();
          setHistoryItems(mapped);
          return;
        }
      } catch {
        // Offline fallback only; never merge cached rows into server history.
      }
      if (isMounted) setHistoryItems(tronApi.getInterviewHistory());
    }
    void loadInterviews();
    return () => {
      isMounted = false;
    };
  }, []);

  const filteredItems = historyItems.filter((item) => {
    const matchSearch =
      item.companyName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.jobPosition.toLowerCase().includes(searchQuery.toLowerCase());
    const matchFilter =
      filterType === 'all' || item.interviewType.toLowerCase().includes(filterType.toLowerCase());
    return matchSearch && matchFilter;
  });

  const handleDeleteInterview = async (item: InterviewHistoryItem) => {
    if (!window.confirm(uiLanguage === 'ja' ? 'この面接履歴を削除しますか？' : 'Delete this interview record?')) {
      return;
    }
    try {
      await tronApi.deleteInterview(item.id);
      setHistoryItems((prev) => prev.filter((h) => h.id !== item.id));
      addToast(uiLanguage === 'ja' ? '面接履歴を削除しました。' : 'Interview deleted.', 'success');
    } catch (err: any) {
      addToast(err?.message || 'Delete failed', 'error');
    }
  };

  const handleRepeatInterview = (item: InterviewHistoryItem) => {
    setInterviewConfig((prev) => ({
      ...prev,
      companyName: item.companyName,
      jobPosition: item.jobPosition,
    }));
    navigate('/career/interview/setup');
  };

  return (
    <div className="max-w-5xl mx-auto w-full space-y-6 select-none py-2">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-tron-ink font-display tracking-tight">
            {uiLanguage === 'ja' ? '面接履歴・過去セッション' : 'Interview History & Logs'}
          </h1>
          <p className="text-sm text-tron-muted mt-1">
            {uiLanguage === 'ja'
              ? '過去のAI模擬面接セッションのスコア推移、回答内容、および評価結果を確認できます。'
              : 'Review your past AI mock interview sessions, scores, and track your progress over time.'}
          </p>
        </div>

        <NeonButton
          onClick={() => navigate('/career/interview/setup')}
          icon={<Sparkles className="w-4 h-4" />}
        >
          {uiLanguage === 'ja' ? '新しい面接を始める' : 'Start New Session'}
        </NeonButton>
      </div>

      {/* Search and Filters Bar */}
      <GlassCard className="p-4 flex flex-col md:flex-row items-center justify-between gap-4">
        {/* Search Input */}
        <div className="relative flex-1 w-full flex items-center">
          <Search className="w-4 h-4 text-tron-muted absolute left-3.5" />
          <input
            type="search"
            aria-label={ja ? '面接履歴を検索' : 'Search interviews'}
            placeholder={
              uiLanguage === 'ja'
                ? '企業名や職種で検索...'
                : 'Search by company or job position...'
            }
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-xs rounded-xl bg-tron-well border border-tron-line focus:bg-tron-surface focus:border-blue-500 outline-none transition-all"
          />
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-1.5 w-full flex-wrap md:w-auto">
          {[
            { id: 'all', label: ja ? 'すべて' : 'All' },
            { id: 'technical', label: types.technical[ja ? 0 : 1] },
            { id: 'general', label: types.general[ja ? 0 : 1] },
          ].map((f) => (
            <button
              key={f.id}
              aria-pressed={filterType === f.id}
              onClick={() => setFilterType(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                filterType === f.id
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-tron-surface border border-tron-line text-tron-muted hover:bg-tron-well'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </GlassCard>

      {/* History Items List */}
      <div className="space-y-3">
        {filteredItems.length === 0 ? (
          <GlassCard className="p-12 text-center text-tron-muted">
            <History className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-semibold">{ja ? '面接履歴が見つかりません' : 'No interviews found'}</p>
            <p className="text-xs text-tron-muted mt-1">
              {ja ? '面接を始めると、ここに履歴が表示されます。' : 'Your practice sessions will appear here.'}
            </p>
          </GlassCard>
        ) : (
          filteredItems.map((item) => (
            <GlassCard
              key={item.id}
              hoverEffect
              className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="flex items-start md:items-center gap-4">
                {/* Score badge */}
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-cyan-500/15 to-blue-500/20 border border-tron-line flex flex-col items-center justify-center shrink-0">
                  <span className="text-lg font-black text-tron-ink-accent font-display">
                    {item.status === 'completed' ? item.score : '—'}
                  </span>
                  <span className="text-[9px] font-bold text-tron-muted -mt-1">{ja ? 'スコア' : 'Score'}</span>
                </div>

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-base text-tron-ink">{item.companyName}</h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-tron-selected text-tron-ink-accent border border-tron-line">
                      {types[item.interviewType.toLowerCase()]?.[ja ? 0 : 1] ?? item.interviewType}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-tron-muted mt-1">
                    <span className="flex items-center gap-1">
                      <Briefcase className="w-3.5 h-3.5 text-tron-muted" />
                      {item.jobPosition}
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-tron-muted" />
                      {Number.isFinite(Date.parse(item.date)) ? new Date(item.date).toLocaleDateString(ja ? 'ja-JP' : 'en-GB') : item.date}
                    </span>
                    {item.durationMinutes > 0 && <span>{item.durationMinutes} {ja ? '分' : 'min'}</span>}
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-2.5 self-end md:self-center">
                {item.status === 'in-progress' && (
                  <button
                    onClick={() => navigate(`/career/interview/room?interviewId=${encodeURIComponent(item.id)}`)}
                    className="px-3 py-1.5 rounded-xl bg-tron-success-bg border border-emerald-200 text-xs font-semibold text-tron-success hover:bg-tron-success-bg transition-colors flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{uiLanguage === 'ja' ? '再開' : 'Resume'}</span>
                  </button>
                )}
                <button
                  onClick={() => handleDeleteInterview(item)}
                  className="px-2.5 py-1.5 rounded-xl bg-tron-surface border border-red-200 text-xs font-semibold text-tron-danger hover:bg-tron-danger-bg transition-colors"
                  title={uiLanguage === 'ja' ? '削除' : 'Delete'}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => handleRepeatInterview(item)}
                  className="px-3 py-1.5 rounded-xl bg-tron-surface border border-tron-line text-xs font-semibold text-tron-ink hover:text-tron-ink-accent hover:border-tron-line transition-colors shadow-2xs flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-tron-ink-accent" />
                  <span>{ja ? '再練習' : 'Repeat'}</span>
                </button>

                {item.status === 'completed' && <button type="button"
                  onClick={() => navigate('/career/interview/feedback?interviewId=' + encodeURIComponent(item.id))}
                  className="tron-primary text-sm">
                  {ja ? '結果を見る' : 'View feedback'}
                </button>}
              </div>
            </GlassCard>
          ))
        )}
      </div>
    </div>
  );
};
