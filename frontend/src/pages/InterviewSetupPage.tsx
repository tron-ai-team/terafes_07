import { interviewDifficultyLabel, interviewTypeLabel, normalizeInterviewDifficulty } from '../utils/interviewLabels';
import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useUsage } from '../components/usage/Usage';
import { GlassCard } from '../components/common/GlassCard';
import { FuturisticInput } from '../components/common/FuturisticInput';
import { NeonButton } from '../components/common/NeonButton';
import {
  Building2,
  Briefcase,
  Layers,
  Globe2,
  Mic,
  Cpu,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  FileText,
  Clock,
  Zap,
  Upload,
} from 'lucide-react';
import {
  InterviewType,
  InterviewDifficulty,
  InterviewMode,
  InterviewLanguage,
  InterviewAnswerMode,
} from '../types/interview';
import { resolveInterviewLanguage } from '../utils/languageResolver';
import { authApi } from '../services/httpClient';
import { tronApi } from '../services/api';
import { careerCenterClient } from '../services/careerCenterClient';
import type { CompanyAnalysis } from '../types/careerCenter';

export const InterviewSetupPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    interviewConfig,
    setInterviewConfig,
    selectedLanguage,
    uiLocale,
    uiLanguage,
    addToast,
    user,
  } = useApp();

  const [companyName, setCompanyName] = useState(interviewConfig.companyName || 'LINEヤフー株式会社 (LY Corporation)');
  const [jobPosition, setJobPosition] = useState(interviewConfig.jobPosition || 'Software Engineer (Backend)');
  const [industry, setIndustry] = useState(interviewConfig.industry || 'IT / Webサービス');
  const [jobDescription, setJobDescription] = useState(
    interviewConfig.jobDescription || 'Java / Go / 分散システム開発およびAPI設計'
  );
  const [interviewType, setInterviewType] = useState<InterviewType>(interviewConfig.type || 'technical');
  const [difficulty, setDifficulty] = useState<InterviewDifficulty>(() =>
    normalizeInterviewDifficulty(interviewConfig.difficulty)
  );
  const [mode, setMode] = useState<InterviewMode>(interviewConfig.mode || 'manual');
  const [answerMode, setAnswerMode] = useState<InterviewAnswerMode>(
    interviewConfig.answerMode || 'voice'
  );
  const [language, setLanguage] = useState<InterviewLanguage>(
    interviewConfig.language || resolveInterviewLanguage(selectedLanguage)
  );
  const [questionCount, setQuestionCount] = useState<number>(interviewConfig.questionCount || 5);
  const { interview: quota } = useUsage();

  // CV Documents state
  const [userCvs, setUserCvs] = useState<any[]>([]);
  const [selectedCvId, setSelectedCvId] = useState<string>('default');
  const [loadingCvs, setLoadingCvs] = useState(false);
  const [companyAnalyses, setCompanyAnalyses] = useState<CompanyAnalysis[]>([]);
  const [selectedAnalysisId, setSelectedAnalysisId] = useState<string>(
    interviewConfig.companyAnalysisId || ''
  );

  useEffect(() => {
    let isMounted = true;
    async function fetchUserCvs() {
      setLoadingCvs(true);
      try {
        const docs = await authApi.getCvDocuments();
        if (isMounted && Array.isArray(docs)) {
          setUserCvs(docs);
          if (interviewConfig.cvDocumentId) {
            setSelectedCvId(String(interviewConfig.cvDocumentId));
          } else if (docs.length > 0 && !interviewConfig.cvFileName) {
            setSelectedCvId(String(docs[0].id));
          } else if (interviewConfig.cvFileName) {
            const found = docs.find((d: any) => d.filename === interviewConfig.cvFileName);
            if (found) {
              setSelectedCvId(String(found.id));
            }
          }
        }
      } catch {
        // Fallback to default candidate profile gracefully
      } finally {
        if (isMounted) setLoadingCvs(false);
      }
    }
    async function fetchAnalyses() {
      try {
        const list = await careerCenterClient.listCompanyAnalyses();
        if (isMounted) setCompanyAnalyses(Array.isArray(list) ? list : []);
      } catch {
        // optional
      }
    }
    void fetchUserCvs();
    void fetchAnalyses();
    return () => {
      isMounted = false;
    };
  }, [interviewConfig.cvFileName, interviewConfig.cvDocumentId]);

  const getEstimatedDuration = (count: number) => {
    if (count === 5) return '~10 min';
    if (count === 10) return '~20 min';
    return '~30 min';
  };

  const getSelectedCvLabel = () => {
    if (selectedCvId === 'default') {
      return user?.cvFileName ? `${user.cvFileName} (Active Profile)` : 'Standard Candidate Profile (Java / Spring)';
    }
    const found = userCvs.find((c) => String(c.id) === selectedCvId);
    return found ? found.filename : (interviewConfig.cvFileName || 'Default Profile');
  };

  const handleStart = () => {
    if (quota && !quota.unlimited && quota.remainingSessions <= 0) {
      addToast(
        uiLanguage === 'ja'
          ? '本日の面接回数の上限に達しました。明日また挑戦してください。'
          : "You have reached today's interview limit. Please continue tomorrow.",
        'warning'
      );
      return;
    }
    if (!companyName.trim()) {
      addToast(uiLanguage === 'ja' ? '会社名を入力してください。' : 'Please enter a company name.', 'warning');
      return;
    }
    if (!jobPosition.trim()) {
      addToast(uiLanguage === 'ja' ? '希望職種を入力してください。' : 'Please enter a job position.', 'warning');
      return;
    }

    const resolvedLang: InterviewLanguage =
      language === 'english' || language === 'en' ? 'english' : 'japanese';
    const chosenCv = userCvs.find((c) => String(c.id) === selectedCvId);
    const cvName = chosenCv ? chosenCv.filename : (user?.cvFileName || interviewConfig.cvFileName || 'Default_Candidate_Profile.pdf');
    const cvDocumentId =
      selectedCvId !== 'default' && Number.isFinite(Number(selectedCvId))
        ? Number(selectedCvId)
        : undefined;
    const analysis = companyAnalyses.find((a) => a.id === selectedAnalysisId);

    setInterviewConfig((prev) => ({
      ...prev,
      companyName: analysis?.companyName || companyName,
      jobPosition,
      industry,
      jobDescription,
      type: selectedAnalysisId ? 'company-specific' : interviewType,
      difficulty,
      mode,
      answerMode,
      language: resolvedLang,
      questionCount,
      aiProfile: 'SMART',
      cvFileName: cvName,
      cvDocumentId,
      companyAnalysisId: selectedAnalysisId || undefined,
      jobId: prev.jobId,
    }));

    addToast(
      uiLocale === 'ja' ? 'AI面接ルームを初期化中...' : 'Initializing AI Interview Room...',
      'info'
    );

    navigate('/career/interview/room');
  };

  return (
    <div className="max-w-5xl mx-auto w-full space-y-6 select-none py-2">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-tron-ink font-display tracking-tight">
            {uiLanguage === 'ja' ? '面接シミュレーター設定' : 'AI Interview Setup'}
          </h1>
          <p className="text-sm text-tron-muted mt-1">
            {uiLanguage === 'ja'
              ? '志望先企業と職種、難易度や面接形式をカスタマイズして、本番さながらのAI模擬面接を開始します。'
              : 'Customize company details, difficulty, mode, and questions for realistic interview practice.'}
          </p>
        </div>

        <NeonButton
          size="lg"
          onClick={handleStart}
          icon={<ArrowRight className="w-4 h-4" />}
        >
          {uiLanguage === 'ja' ? '面接を開始する' : 'START INTERVIEW'}
        </NeonButton>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Form options */}
        <div className="lg:col-span-2 space-y-6">
          {/* Phase 6: Company Information Card */}
          <GlassCard className="p-6 md:p-7 space-y-4">
            <div className="flex items-center gap-2.5 pb-2 border-b border-tron-line">
              <Building2 className="w-5 h-5 text-tron-ink-accent" />
              <h2 className="text-base font-bold text-tron-ink">
                {uiLanguage === 'ja' ? '1. 企業情報・志望ポジション' : '1. Company & Role Target'}
              </h2>
            </div>

            {(companyAnalyses.length > 0 || selectedAnalysisId) && <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-tron-muted">
                {uiLanguage === 'ja' ? '企業分析（任意）' : 'Company analysis (optional)'}
              </span>
              <select
                className="w-full rounded-xl border border-tron-line bg-tron-surface px-3 py-2.5 text-sm"
                value={selectedAnalysisId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedAnalysisId(id);
                  const found = companyAnalyses.find((a) => a.id === id);
                  if (found?.companyName) setCompanyName(found.companyName);
                  if (id) setInterviewType('company-specific');
                }}
              >
                <option value="">
                  {uiLanguage === 'ja' ? 'なし（通常面接）' : 'None (standard interview)'}
                </option>
                {companyAnalyses.map((a) => (
                  <option key={a.id} value={a.id}>
                    {(a.companyName || a.id) + (a.status ? ` · ${a.status}` : '')}
                  </option>
                ))}
              </select>
            </label>}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FuturisticInput
                label={uiLanguage === 'ja' ? '会社名 / 企業名' : 'Company Name'}
                placeholder="e.g. LINEヤフー株式会社, Mercari, Sony"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                icon={<Building2 className="w-4 h-4" />}
              />

              <FuturisticInput
                label={uiLanguage === 'ja' ? '希望職種 / ポジション' : 'Job Position'}
                placeholder="e.g. Backend Engineer, Frontend Dev"
                value={jobPosition}
                onChange={(e) => setJobPosition(e.target.value)}
                icon={<Briefcase className="w-4 h-4" />}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FuturisticInput
                label={uiLanguage === 'ja' ? '業界 / カテゴリ' : 'Industry'}
                placeholder="e.g. IT / Web, FinTech, E-Commerce"
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                icon={<Layers className="w-4 h-4" />}
              />

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-tron-muted font-mono mb-1.5">
                  {uiLocale === 'ja' ? '面接言語' : 'Interview Language'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'japanese' as InterviewLanguage, label: '日本語', en: 'Japanese' },
                    { id: 'english' as InterviewLanguage, label: 'English', en: '英語' },
                  ].map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setLanguage(option.id)}
                      className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs font-bold transition-all ${language === option.id
                          ? 'bg-blue-500/10 border-blue-500 text-tron-ink-accent'
                          : 'bg-tron-surface border-tron-line text-tron-muted hover:bg-tron-well'
                        }`}
                    >
                      <Globe2 className="w-3.5 h-3.5" />
                      <span>{option.label}</span>
                    </button>
                  ))}
                  <p className="col-span-2 text-[10px] text-tron-muted">
                    {uiLocale === 'ja'
                      ? '面接は日本語と英語のみ対応しています。'
                      : 'Interview Practice supports Japanese and English only.'}
                  </p>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-tron-muted font-mono mb-1.5">
                {uiLanguage === 'ja' ? '募集要項 / 主な業務内容' : 'Job Description / Tech Stack'}
              </label>
              <textarea
                rows={2}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="e.g. Java 17, Spring Boot, PostgreSQL, AWS, High-concurrency transaction design"
                className="w-full rounded-xl bg-tron-surface border border-tron-line p-3 text-xs text-tron-ink placeholder:text-tron-muted focus:border-[#008CFF] focus:ring-2 focus:ring-[#008CFF]/20 outline-none transition-all"
              />
            </div>
          </GlassCard>

          {/* Phase 7: Interview Configuration Card */}
          <GlassCard className="p-6 md:p-7 space-y-5">
            <div className="flex items-center gap-2.5 pb-2 border-b border-tron-line">
              <Cpu className="w-5 h-5 text-tron-ink-accent" />
              <h2 className="text-base font-bold text-tron-ink">
                {uiLanguage === 'ja' ? '2. 面接形式・難易度・モード' : '2. Format, Difficulty & Mode'}
              </h2>
            </div>

            {/* Interview Type Selector */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-tron-muted font-mono mb-2">
                {uiLanguage === 'ja' ? '面接タイプ' : 'Interview Type'}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { id: 'general', title: '一般面接', en: 'General' },
                  { id: 'technical', title: '技術面接', en: 'Technical' },
                  { id: 'company-specific', title: '企業特化', en: 'Company-specific' },
                  { id: 'hr', title: '人事面接', en: 'HR / Culture' },
                  { id: 'behavioral', title: '行動面接', en: 'Behavioral' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setInterviewType(t.id as InterviewType)}
                    className={`p-3 rounded-2xl text-left border transition-all ${
                      interviewType === t.id
                        ? 'bg-blue-500/10 border-blue-500 text-tron-ink-accent shadow-sm'
                        : 'bg-tron-surface border-tron-line text-tron-muted hover:border-tron-line'
                    }`}
                  >
                    <div className="text-xs font-bold">{t.title}</div>
                    <div className="text-[10px] text-tron-muted mt-0.5">{t.en}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Difficulty & Mode */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Difficulty */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-tron-muted font-mono mb-2">
                  {uiLanguage === 'ja' ? '難易度' : 'Difficulty Level'}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'FRIENDLY', label: 'Friendly', ja: 'やさしい', en: 'Hints & support' },
                    { id: 'PROFESSIONAL', label: 'Pro', ja: '実践的', en: 'Realistic' },
                    { id: 'BOSS_BATTLE', label: 'Boss', ja: '上級', en: 'Challenging' },
                  ].map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDifficulty(d.id as InterviewDifficulty)}
                      className={`py-2 px-2 rounded-xl text-center border transition-all ${
                        difficulty === d.id
                          ? 'bg-blue-500/10 border-blue-500 text-tron-ink-accent font-bold shadow-2xs'
                          : 'bg-tron-surface border-tron-line text-tron-muted hover:bg-tron-well'
                      }`}
                    >
                      <div className="text-xs">{uiLanguage === 'ja' ? d.ja : d.label}</div>
                      <div className="text-[9px] text-tron-muted">{uiLanguage === 'ja' ? d.label : d.en}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Mode */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-tron-muted font-mono mb-2">
                  {uiLanguage === 'ja' ? '面接モード' : 'Interview Mode'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setMode('manual')}
                    className={`p-2.5 rounded-xl text-left border transition-all ${
                      mode === 'manual'
                        ? 'bg-cyan-500/10 border-cyan-500 text-tron-ink-accent shadow-2xs'
                        : 'bg-tron-surface border-tron-line text-tron-muted hover:bg-tron-well'
                    }`}
                  >
                    <div className="text-xs font-bold">Manual Mode</div>
                    <div className="text-[10px] text-tron-muted">マニュアル録音</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMode('auto')}
                    className={`p-2.5 rounded-xl text-left border transition-all ${
                      mode === 'auto'
                        ? 'bg-cyan-500/10 border-cyan-500 text-tron-ink-accent shadow-2xs'
                        : 'bg-tron-surface border-tron-line text-tron-muted hover:bg-tron-well'
                    }`}
                  >
                    <div className="text-xs font-bold">Auto Mode</div>
                    <div className="text-[10px] text-tron-muted">音声自動検知</div>
                  </button>
                </div>
              </div>
            </div>

            {/* Answer method: text or voice (voice falls back to text) */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-tron-muted font-mono mb-2">
                {uiLanguage === 'ja' ? '回答方法' : 'Answer Method'}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAnswerMode('text')}
                  className={`p-2.5 rounded-xl text-left border transition-all ${answerMode === 'text'
                      ? 'bg-blue-500/10 border-blue-500 text-tron-ink-accent shadow-2xs'
                      : 'bg-tron-surface border-tron-line text-tron-muted hover:bg-tron-well'
                    }`}
                >
                  <div className="text-xs font-bold">Text</div>
                  <div className="text-[10px] text-tron-muted">
                    {uiLanguage === 'ja' ? 'キーボードで回答' : 'Type your answer'}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setAnswerMode('voice')}
                  className={`p-2.5 rounded-xl text-left border transition-all ${answerMode === 'voice'
                      ? 'bg-cyan-500/10 border-cyan-500 text-tron-ink-accent shadow-2xs'
                      : 'bg-tron-surface border-tron-line text-tron-muted hover:bg-tron-well'
                    }`}
                >
                  <div className="text-xs font-bold">Voice</div>
                  <div className="text-[10px] text-tron-muted">
                    {uiLanguage === 'ja' ? 'マイクで回答（失敗時はテキスト）' : 'Microphone (text fallback)'}
                  </div>
                </button>
              </div>
            </div>

            {/* Question count selector with explicit duration breakdown */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-tron-muted font-mono">
                  {uiLanguage === 'ja' ? '質問数 & 想定所要時間' : 'Question Count & Duration Breakdown'}
                </label>
                <span className="flex items-center gap-1 text-[11px] font-semibold text-tron-ink-accent">
                  <Clock className="w-3.5 h-3.5" />
                  {uiLanguage === 'ja' ? `目安: ${getEstimatedDuration(questionCount)}` : `Est: ${getEstimatedDuration(questionCount)}`}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { cnt: 5, time: '~10m', labelJa: 'スピード演習', labelEn: 'Quick Drill' },
                  { cnt: 10, time: '~20m', labelJa: '標準模擬面接', labelEn: 'Standard Round' },
                  { cnt: 15, time: '~30m', labelJa: '徹底本番演習', labelEn: 'In-Depth Full' },
                ].map((item) => (
                  <button
                    key={item.cnt}
                    type="button"
                    onClick={() => setQuestionCount(item.cnt)}
                    className={`py-3 px-3 rounded-2xl text-left border transition-all ${
                      questionCount === item.cnt
                        ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-500/25'
                        : 'bg-tron-surface border-tron-line text-tron-ink hover:bg-tron-selected'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">{uiLanguage === 'ja' ? item.cnt + '問' : item.cnt + ' questions'}</span>
                      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${questionCount === item.cnt ? 'bg-white/15 text-white' : 'bg-tron-selected text-tron-ink-accent'}`}>
                        {item.time}
                      </span>
                    </div>
                    <div className={`text-[10px] mt-1 ${questionCount === item.cnt ? 'text-blue-100' : 'text-tron-muted'}`}>
                      {uiLanguage === 'ja' ? item.labelJa : item.labelEn}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </GlassCard>

          {/* CV Selection Card */}
          <GlassCard className="p-6 md:p-7 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-tron-line">
              <div className="flex items-center gap-2.5">
                <FileText className="w-5 h-5 text-tron-ink-accent" />
                <h2 className="text-base font-bold text-tron-ink">
                  {uiLanguage === 'ja' ? '3. 連携CV / 職務経歴書' : '3. Linked Candidate CV Profile'}
                </h2>
              </div>
              <Link
                to="/career/cv"
                className="text-xs font-semibold text-tron-ink-accent hover:text-tron-ink-accent flex items-center gap-1 transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{uiLanguage === 'ja' ? '履歴書を管理' : 'Manage CVs'}</span>
              </Link>
            </div>

            <div className="space-y-3">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-tron-muted font-mono">
                {uiLanguage === 'ja' ? '面接に連携する履歴書を選択' : 'Select CV for Question Personalization'}
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Default candidate profile option */}
                <button
                  type="button"
                  aria-pressed={selectedCvId === 'default'}
                  onClick={() => setSelectedCvId('default')}
                  className={`p-3.5 rounded-2xl border text-left transition-all ${
                    selectedCvId === 'default'
                      ? 'border-indigo-500 bg-tron-selected shadow-xs'
                      : 'border-tron-line bg-tron-surface hover:border-tron-line'
                  }`}
                >
                  <span className="flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-tron-ink-accent" />
                      <span className="text-xs font-bold text-tron-ink">
                        {user?.cvFileName || (uiLanguage === 'ja' ? '標準の候補者プロフィール' : 'Standard candidate profile')}
                      </span>
                    </span>
                    {selectedCvId === 'default' && (
                      <CheckCircle2 className="w-4 h-4 text-tron-ink-accent" />
                    )}
                  </span>
                </button>

                {/* Uploaded CV documents */}
                {userCvs.map((cvDoc) => (
                  <button
                    key={cvDoc.id}
                    type="button"
                    aria-pressed={selectedCvId === String(cvDoc.id)}
                    onClick={() => setSelectedCvId(String(cvDoc.id))}
                    className={`p-3.5 rounded-2xl border text-left transition-all ${
                      selectedCvId === String(cvDoc.id)
                        ? 'border-indigo-500 bg-tron-selected shadow-xs'
                        : 'border-tron-line bg-tron-surface hover:border-tron-line'
                    }`}
                  >
                    <span className="flex items-center justify-between">
                      <span className="flex min-w-0 items-center gap-2">
                        <FileText className="w-4 h-4 text-tron-ink-accent shrink-0" />
                        <span className="text-xs font-bold text-tron-ink truncate">
                          {cvDoc.filename}
                        </span>
                      </span>
                      {selectedCvId === String(cvDoc.id) && (
                        <CheckCircle2 className="w-4 h-4 text-tron-ink-accent shrink-0" />
                      )}
                    </span>
                    <span className="mt-1 block text-[11px] text-tron-muted">
                      {cvDoc.sizeBytes ? `${(cvDoc.sizeBytes / 1024 / 1024).toFixed(2)} MB • ` : ''}
                      {cvDoc.status || 'Verified'}
                    </span>
                  </button>
                ))}
              </div>

              {loadingCvs && (
                <div className="text-xs text-tron-muted flex items-center gap-2">
                  <div className="w-3 h-3 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                  <span>{uiLanguage === 'ja' ? '履歴書を読み込み中…' : 'Loading CVs…'}</span>
                </div>
              )}
            </div>
          </GlassCard>
        </div>

        {/* Right Col: Summary Card & Session Readiness */}
        <div className="space-y-6">
          <GlassCard className="p-6 space-y-5">
            <h3 className="font-display font-bold text-base text-tron-ink border-b border-tron-line pb-3 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-tron-ink-accent" />
              {uiLanguage === 'ja' ? 'セッション構成サマリー' : 'Interview Summary'}
            </h3>

            <div className="space-y-3 text-xs">
              <div className="flex justify-between py-1.5 border-b border-tron-line">
                <span className="text-tron-muted">Target Company:</span>
                <span className="font-semibold text-tron-ink text-right truncate max-w-[150px]">
                  {companyName}
                </span>
              </div>

              <div className="flex justify-between py-1.5 border-b border-tron-line">
                <span className="text-tron-muted">Target Role:</span>
                <span className="font-semibold text-tron-ink text-right truncate max-w-[150px]">
                  {jobPosition}
                </span>
              </div>

              <div className="flex justify-between py-1.5 border-b border-tron-line">
                <span className="text-tron-muted">{uiLanguage === 'ja' ? '面接形式' : 'Interview Type'}</span>
                <span className="font-semibold text-tron-ink-accent uppercase tracking-wide">
                  {interviewTypeLabel(interviewType, uiLanguage === 'ja')}
                </span>
              </div>

              <div className="flex justify-between py-1.5 border-b border-tron-line">
                <span className="text-tron-muted">{uiLanguage === 'ja' ? '難易度' : 'Difficulty'}</span>
                <span className="font-semibold text-tron-ink capitalize">
                  {interviewDifficultyLabel(difficulty, uiLanguage === 'ja')}
                </span>
              </div>

              <div className="flex justify-between py-1.5 border-b border-tron-line">
                <span className="text-tron-muted">{uiLanguage === 'ja' ? '質問数と時間' : 'Questions & Time'}</span>
                <span className="font-bold text-tron-ink">
                  {uiLanguage === 'ja' ? questionCount + ' 問' : questionCount + ' questions'} ({getEstimatedDuration(questionCount)})
                </span>
              </div>

              <div className="flex justify-between py-1.5 border-b border-tron-line">
                <span className="text-tron-muted">{uiLanguage === 'ja' ? '操作モード' : 'Control Mode'}</span>
                <span className="font-semibold text-tron-ink-accent uppercase">
                  {mode === 'auto' ? (uiLanguage === 'ja' ? '自動' : 'Auto') : (uiLanguage === 'ja' ? '手動' : 'Manual')}
                </span>
              </div>

              <div className="flex justify-between py-1.5 border-b border-tron-line">
                <span className="text-tron-muted">{uiLanguage === 'ja' ? '使用する履歴書' : 'Active CV'}</span>
                <span className="font-semibold text-tron-success flex items-center gap-1 truncate max-w-[150px]" title={getSelectedCvLabel()}>
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{getSelectedCvLabel()}</span>
                </span>
              </div>
            </div>

            {/* Difficulty owns AI depth; internal providers/models are never shown. */}
            <div className="pt-3 pb-1 border-t border-tron-line flex items-center justify-between">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-tron-muted font-mono">
                  {uiLanguage === 'ja' ? 'AI面接の深さ' : 'AI Interview Depth'}
                </label>
                <div className="text-[10px] text-tron-muted">
                  {difficulty === 'BOSS_BATTLE'
                    ? (uiLanguage === 'ja' ? '高難度の深掘り' : 'Advanced deep follow-ups')
                    : difficulty === 'FRIENDLY'
                      ? (uiLanguage === 'ja' ? 'ヒント付きのやさしい進行' : 'Supportive with hints')
                      : (uiLanguage === 'ja' ? '実践的なバランス進行' : 'Balanced, realistic pace')}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-bold uppercase tracking-wider text-tron-muted">
                  {uiLanguage === 'ja' ? '本日の残り' : "Today's remaining"}
                </div>
                <div className={`text-sm font-black ${quota && !quota.unlimited && quota.remainingSessions <= 0 ? 'text-tron-danger' : 'text-tron-ink-accent'}`}>
                  {quota ? `${quota.remainingSessions} / ${quota.dailyLimit}` : '—'}
                </div>
              </div>
            </div>

            {/* Launch CTA */}
            <NeonButton
              size="lg"
              onClick={handleStart}
              className="w-full shadow-lg shadow-blue-500/30"
              icon={<ArrowRight className="w-4 h-4" />}
            >
              {quota && !quota.unlimited && quota.remainingSessions <= 0
                ? (uiLanguage === 'ja' ? '本日の上限に達しました' : 'DAILY LIMIT REACHED')
                : (uiLanguage === 'ja' ? '面接を開始する' : 'START INTERVIEW')}
            </NeonButton>
          </GlassCard>

          {/* Tips card */}
          <div className="p-4 rounded-2xl bg-tron-selected border border-tron-line text-tron-muted text-xs space-y-2">
            <div className="font-bold text-tron-ink-accent flex items-center gap-1.5">
              <span>💡</span>
              <span>{uiLanguage === 'ja' ? '日本語面接のヒント' : 'Japanese interview tip'}</span>
            </div>
            <p className="leading-relaxed">
              {uiLanguage === 'ja' ? 'まず結論を伝え、理由と具体的な成果を補足しましょう。' : 'State your conclusion first, then explain your reasoning and the outcome.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

