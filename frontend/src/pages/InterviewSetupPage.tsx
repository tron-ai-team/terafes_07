import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { FuturisticInput } from '../components/common/FuturisticInput';
import { NeonButton } from '../components/common/NeonButton';
import { FeatureQuotaBanner } from '../components/common/FeatureQuotaBanner';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Globe2,
  Layers,
  Loader2,
  Mic,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  InterviewType,
  InterviewDifficulty,
  InterviewMode,
  InterviewLanguage,
  InterviewAnswerMode,
  InterviewQuota,
} from '../types/interview';
import { resolveInterviewLanguage } from '../utils/languageResolver';
import { authApi } from '../services/httpClient';
import { tronApi } from '../services/api';
import { interviewUi } from '../locales/interviewUi';
import {
  CUSTOM_POSITION_ID,
  INTERVIEW_INDUSTRIES,
  OTHER_INDUSTRY_ID,
  findIndustry,
  findIndustryByLabel,
  findOccupationByLabel,
  labelFor,
  occupationsFor,
} from '../config/interviewCatalog';

const TOTAL_STEPS = 5;
const MAX_INSTRUCTIONS = 2000;

const INTERVIEW_TYPES: InterviewType[] = [
  'general',
  'technical',
  'company-specific',
  'hr',
  'behavioral',
];

const DIFFICULTIES: InterviewDifficulty[] = ['FRIENDLY', 'PROFESSIONAL', 'BOSS_BATTLE'];

const normalizeDifficulty = (value?: InterviewDifficulty): InterviewDifficulty => {
  switch ((value || '').toUpperCase()) {
    case 'FRIENDLY':
    case 'BEGINNER':
      return 'FRIENDLY';
    case 'BOSS_BATTLE':
    case 'ADVANCED':
      return 'BOSS_BATTLE';
    default:
      return 'PROFESSIONAL';
  }
};

const toInterviewLanguage = (value?: string): InterviewLanguage =>
  value === 'english' || value === 'en' ? 'english' : 'japanese';

const isInterviewType = (value: unknown): value is InterviewType =>
  INTERVIEW_TYPES.includes(value as InterviewType);

interface OptionCardProps {
  selected: boolean;
  title: string;
  desc: string;
  onClick: () => void;
  testId: string;
  tone?: 'blue' | 'emerald' | 'amber';
}

const OptionCard: React.FC<OptionCardProps> = ({
  selected,
  title,
  desc,
  onClick,
  testId,
  tone = 'blue',
}) => {
  const selectedTone =
    tone === 'emerald'
      ? 'border-emerald-400 bg-emerald-50/60'
      : tone === 'amber'
        ? 'border-amber-400 bg-amber-50/50'
        : 'border-[#008CFF] bg-blue-50/60';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      data-testid={testId}
      className={`relative text-left rounded-xl border px-3.5 py-3 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008CFF] focus-visible:ring-offset-1 ${
        selected ? `${selectedTone} shadow-2xs` : 'border-[#E2EEF8] bg-white hover:border-blue-200'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className={`text-sm font-bold ${selected ? 'text-slate-900' : 'text-slate-700'}`}>
          {title}
        </span>
        {selected && (
          <CheckCircle2 className="w-4 h-4 text-[#008CFF] shrink-0" aria-hidden />
        )}
      </div>
      <p className="mt-1 text-[11px] leading-snug text-slate-500">{desc}</p>
    </button>
  );
};

const FieldLabel: React.FC<{ children: React.ReactNode; htmlFor?: string }> = ({
  children,
  htmlFor,
}) => (
  <label
    htmlFor={htmlFor}
    className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 font-mono mb-1.5"
  >
    {children}
  </label>
);

const selectClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition-all focus:border-[#008CFF] focus:ring-2 focus:ring-[#008CFF]/20';

/**
 * Interview setup wizard (LV-05).
 *
 * Five steps replace the former single-page form. Form values live in this component
 * so they survive forward/back navigation, and no interview session is created until
 * the final Start action navigates to the Interview Room.
 */
export const InterviewSetupPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    interviewConfig,
    setInterviewConfig,
    selectedLanguage,
    uiLanguage,
    addToast,
  } = useApp();
  const copy = interviewUi[uiLanguage].wizard;
  const uiLocale = uiLanguage === 'ja' ? 'ja' : 'en';

  // ---- Restore any previously chosen configuration -------------------------------
  const restoredIndustry = findIndustryByLabel(interviewConfig.industry);
  const restoredIndustryId = restoredIndustry
    ? restoredIndustry.id
    : interviewConfig.industry && interviewConfig.industry.trim()
      ? OTHER_INDUSTRY_ID
      : '';
  const restoredOccupation = findOccupationByLabel(
    restoredIndustry?.id ?? '',
    interviewConfig.jobPosition || ''
  );

  const [step, setStep] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const [industryId, setIndustryId] = useState(restoredIndustryId);
  const [customIndustry, setCustomIndustry] = useState(
    restoredIndustry ? '' : interviewConfig.industry || ''
  );
  const [positionId, setPositionId] = useState(
    restoredOccupation
      ? restoredOccupation.en
      : interviewConfig.jobPosition && interviewConfig.jobPosition.trim()
        ? CUSTOM_POSITION_ID
        : ''
  );
  const [customPosition, setCustomPosition] = useState(
    restoredOccupation ? '' : interviewConfig.jobPosition || ''
  );
  const [companyName, setCompanyName] = useState(interviewConfig.companyName || '');

  const [instructions, setInstructions] = useState(interviewConfig.jobDescription || '');

  const [language, setLanguage] = useState<InterviewLanguage>(() =>
    toInterviewLanguage(
      interviewConfig.language || resolveInterviewLanguage(selectedLanguage)
    )
  );
  const [interviewType, setInterviewType] = useState<InterviewType>(() =>
    isInterviewType(interviewConfig.type) ? interviewConfig.type : 'general'
  );
  const [difficulty, setDifficulty] = useState<InterviewDifficulty>(() =>
    normalizeDifficulty(interviewConfig.difficulty)
  );

  const [answerMode, setAnswerMode] = useState<InterviewAnswerMode>(
    interviewConfig.answerMode || 'voice'
  );
  const [controlMode, setControlMode] = useState<InterviewMode>(
    interviewConfig.mode || 'manual'
  );
  const [questionCount, setQuestionCount] = useState<number>(
    [5, 10, 15].includes(interviewConfig.questionCount) ? interviewConfig.questionCount : 5
  );

  // ---- Candidate CVs (existing endpoint, unchanged contract) ---------------------
  const [userCvs, setUserCvs] = useState<
    Array<{ id: number | string; filename: string; sizeBytes?: number; status?: string }>
  >([]);
  const [loadingCvs, setLoadingCvs] = useState(true);
  const [cvError, setCvError] = useState(false);
  const [selectedCvId, setSelectedCvId] = useState<string>(() =>
    interviewConfig.cvDocumentId ? String(interviewConfig.cvDocumentId) : 'none'
  );

  // ---- Daily interview quota (server authoritative) -----------------------------
  const [quota, setQuota] = useState<InterviewQuota | null>(null);
  const [quotaState, setQuotaState] = useState<'loading' | 'ready' | 'unavailable'>(
    'loading'
  );

  useEffect(() => {
    let mounted = true;
    tronApi
      .getInterviewQuota()
      .then((result) => {
        if (!mounted) return;
        setQuota(result);
        setQuotaState('ready');
      })
      .catch(() => {
        if (!mounted) return;
        setQuota(null);
        setQuotaState('unavailable');
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    setLoadingCvs(true);
    authApi
      .getCvDocuments()
      .then((docs) => {
        if (!mounted) return;
        setUserCvs(Array.isArray(docs) ? docs : []);
        setCvError(false);
      })
      .catch(() => {
        if (!mounted) return;
        setUserCvs([]);
        setCvError(true);
      })
      .finally(() => {
        if (mounted) setLoadingCvs(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  // ---- Derived values -----------------------------------------------------------
  const selectedIndustry = findIndustry(industryId);
  const occupations = occupationsFor(industryId);
  const isOtherIndustry = industryId === OTHER_INDUSTRY_ID;
  const interviewLocale = language === 'english' ? 'en' : 'ja';

  const selectedOccupation = findOccupationByLabel(industryId, positionId);

  const resolvedIndustry =
    isOtherIndustry || !selectedIndustry
      ? customIndustry.trim()
      : labelFor(selectedIndustry, interviewLocale);
  const resolvedPosition = isOtherIndustry
    ? customPosition.trim()
    : positionId === CUSTOM_POSITION_ID || !selectedOccupation
      ? customPosition.trim()
      : labelFor(selectedOccupation, interviewLocale);

  const industryDisplay =
    isOtherIndustry || !selectedIndustry
      ? customIndustry.trim()
      : labelFor(selectedIndustry, uiLocale);
  const positionDisplay = isOtherIndustry
    ? customPosition.trim()
    : !selectedOccupation
      ? customPosition.trim()
      : labelFor(selectedOccupation, uiLocale);

  const selectedCv = userCvs.find((cv) => String(cv.id) === selectedCvId);
  const cvDisplay = selectedCv ? selectedCv.filename : copy.noneCv;

  const estimatedMinutes = questionCount === 15 ? 30 : questionCount === 10 ? 20 : 10;

  const quotaExhausted = quotaState === 'ready' && !!quota && quota.remainingSessions <= 0;

  const quotaDisplay = (() => {
    if (quotaState === 'loading') return copy.quotaLoading;
    if (quotaState === 'unavailable' || !quota) return copy.quotaUnavailable;
    return `${quota.remainingSessions}/${quota.dailyLimit}`;
  })();

  // ---- Navigation & validation ---------------------------------------------------
  const validateStepOne = (): string | null => {
    if (!industryId) return copy.industryRequired;
    if (isOtherIndustry) {
      if (!customIndustry.trim()) return copy.customIndustryRequired;
      if (!customPosition.trim()) return copy.customPositionRequired;
      return null;
    }
    if (!positionId) return copy.positionRequired;
    if (positionId === CUSTOM_POSITION_ID && !customPosition.trim()) {
      return copy.customPositionRequired;
    }
    return null;
  };

  const handleNext = () => {
    const validationMessage = step === 1 ? validateStepOne() : null;
    if (validationMessage) {
      setError(validationMessage);
      return;
    }
    setError(null);
    setStep((current) => Math.min(TOTAL_STEPS, current + 1));
  };

  const handleBack = () => {
    setError(null);
    if (step === 1) {
      navigate('/career/interview');
      return;
    }
    setStep((current) => Math.max(1, current - 1));
  };

  const goToStep = (target: number) => {
    if (target >= step) return;
    setError(null);
    setStep(target);
  };

  const submittingRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);

  const handleStart = () => {
    if (submittingRef.current) return;
    const validationMessage = validateStepOne();
    if (validationMessage) {
      setError(validationMessage);
      setStep(1);
      return;
    }
    if (quotaExhausted) {
      addToast(copy.toasts.quotaReached, 'warning');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);

    const cvDocumentId =
      selectedCvId !== 'none' && Number.isFinite(Number(selectedCvId))
        ? Number(selectedCvId)
        : undefined;
    const cvFileName = selectedCv?.filename;

    setInterviewConfig((prev) => ({
      ...prev,
      companyName: companyName.trim(),
      companyNameJa: companyName.trim(),
      jobPosition: resolvedPosition,
      jobPositionJa: resolvedPosition,
      industry: resolvedIndustry,
      jobDescription: instructions.trim().slice(0, MAX_INSTRUCTIONS),
      type: interviewType,
      difficulty,
      mode: controlMode,
      answerMode,
      language,
      questionCount,
      aiProfile: 'SMART',
      cvFileName,
      cvDocumentId,
      // Company analysis is no longer part of the setup flow; existing records stay intact.
      companyAnalysisId: undefined,
      jobId: prev.jobId,
    }));

    addToast(copy.toasts.sessionStarting, 'info');
    navigate('/career/interview/room');
  };

  const headerTitle = copy.title;

  return (
    <div
      data-testid="interview-wizard"
      className="max-w-3xl mx-auto w-full py-2 select-none space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <h1 className="text-xl md:text-2xl font-extrabold text-slate-900 font-display tracking-tight">
            {headerTitle}
          </h1>
          <p className="text-xs md:text-sm text-slate-500 mt-1">{copy.subtitle}</p>
        </div>
        <div className="text-[11px] font-semibold text-slate-400 font-mono">
          {copy.stepWord} {step} / {TOTAL_STEPS}
        </div>
      </div>

      <FeatureQuotaBanner feature="INTERVIEW" />

      {/* Step progress — earlier steps stay reachable, future steps are locked. */}
      <ol aria-label={copy.progressLabel} className="grid grid-cols-5 gap-1.5">
        {copy.stepShort.map((shortTitle, index) => {
          const target = index + 1;
          const isCurrent = target === step;
          const isDone = target < step;
          return (
            <li key={shortTitle}>
              <button
                type="button"
                onClick={() => goToStep(target)}
                disabled={!isDone}
                aria-current={isCurrent ? 'step' : undefined}
                data-testid={`wizard-step-tab-${target}`}
                className={`w-full rounded-xl border px-1.5 py-2 text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008CFF] focus-visible:ring-offset-1 ${
                  isCurrent
                    ? 'border-[#008CFF] bg-blue-50/70 text-[#0059A8]'
                    : isDone
                      ? 'border-blue-100 bg-white text-slate-600 hover:border-blue-300'
                      : 'border-[#E9F1F9] bg-white/70 text-slate-400'
                }`}
              >
                <span className="flex items-center justify-center gap-1">
                  <span
                    className={`inline-flex w-4 h-4 items-center justify-center rounded-full text-[9px] font-bold ${
                      isCurrent
                        ? 'bg-[#008CFF] text-white'
                        : isDone
                          ? 'bg-blue-100 text-[#0059A8]'
                          : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {isDone ? <Check className="w-2.5 h-2.5" aria-hidden /> : target}
                  </span>
                  <span className="text-[10px] font-semibold truncate">{shortTitle}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <section
        aria-labelledby="wizard-step-heading"
        className="rounded-2xl bg-white border border-[#E2EEF8] shadow-sm p-5 md:p-6"
      >
        <h2
          id="wizard-step-heading"
          className="text-sm font-bold text-slate-800 pb-3 mb-4 border-b border-blue-50"
        >
          {step}. {copy.stepTitles[step - 1]}
        </h2>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800"
          >
            {error}
          </div>
        )}

        {/* ------------------------------ STEP 1 ------------------------------ */}
        {step === 1 && (
          <div className="space-y-4" data-testid="wizard-step-1">
            <div>
              <FieldLabel htmlFor="industry-select">{copy.industryLabel}</FieldLabel>
              <select
                id="industry-select"
                data-testid="industry-select"
                className={selectClass}
                value={industryId}
                aria-invalid={!!error && !industryId}
                onChange={(event) => {
                  setIndustryId(event.target.value);
                  setPositionId('');
                  setCustomPosition('');
                  setError(null);
                }}
              >
                <option value="">{copy.industryPlaceholder}</option>
                {INTERVIEW_INDUSTRIES.map((industry) => (
                  <option key={industry.id} value={industry.id}>
                    {labelFor(industry, uiLocale)}
                  </option>
                ))}
              </select>
            </div>

            {isOtherIndustry && (
              <FuturisticInput
                label={copy.customIndustryLabel}
                placeholder={copy.customIndustryPlaceholder}
                value={customIndustry}
                data-testid="custom-industry-input"
                icon={<Layers className="w-4 h-4" />}
                onChange={(event) => {
                  setCustomIndustry(event.target.value);
                  setError(null);
                }}
              />
            )}

            {!isOtherIndustry ? (
              <div>
                <FieldLabel htmlFor="position-select">{copy.positionLabel}</FieldLabel>
                <select
                  id="position-select"
                  data-testid="position-select"
                  className={selectClass}
                  value={positionId}
                  disabled={!industryId}
                  aria-invalid={!!error && !positionId}
                  onChange={(event) => {
                    setPositionId(event.target.value);
                    setCustomPosition('');
                    setError(null);
                  }}
                >
                  <option value="">
                    {industryId ? copy.positionPlaceholder : copy.positionPlaceholderNoIndustry}
                  </option>
                  {occupations.map((occupation) => (
                    <option key={occupation.en} value={occupation.en}>
                      {labelFor(occupation, uiLocale)}
                    </option>
                  ))}
                  {industryId && (
                    <option value={CUSTOM_POSITION_ID}>{copy.customPositionOption}</option>
                  )}
                </select>
              </div>
            ) : (
              <div>
                <FieldLabel htmlFor="custom-position-input">{copy.customPositionLabel}</FieldLabel>
                <FuturisticInput
                  id="custom-position-input"
                  placeholder={copy.customPositionPlaceholder}
                  value={customPosition}
                  data-testid="custom-position-input"
                  icon={<Briefcase className="w-4 h-4" />}
                  onChange={(event) => {
                    setCustomPosition(event.target.value);
                    setError(null);
                  }}
                />
              </div>
            )}

            {!isOtherIndustry && positionId === CUSTOM_POSITION_ID && (
              <div>
                <FieldLabel htmlFor="custom-position-select-input">
                  {copy.customPositionLabel}
                </FieldLabel>
                <FuturisticInput
                  id="custom-position-select-input"
                  placeholder={copy.customPositionPlaceholder}
                  value={customPosition}
                  data-testid="custom-position-input"
                  icon={<Briefcase className="w-4 h-4" />}
                  onChange={(event) => {
                    setCustomPosition(event.target.value);
                    setError(null);
                  }}
                />
              </div>
            )}

            <div>
              <FieldLabel htmlFor="company-name-input">{copy.companyLabel}</FieldLabel>
              <FuturisticInput
                id="company-name-input"
                placeholder={copy.companyPlaceholder}
                value={companyName}
                data-testid="company-name-input"
                icon={<Building2 className="w-4 h-4" />}
                onChange={(event) => setCompanyName(event.target.value)}
              />
              <p className="mt-1.5 text-[11px] text-slate-400">{copy.companyHelp}</p>
            </div>
          </div>
        )}

        {/* ------------------------------ STEP 2 ------------------------------ */}
        {step === 2 && (
          <div className="space-y-5" data-testid="wizard-step-2">
            <div>
              <FieldLabel htmlFor="instructions-input">{copy.instructionsLabel}</FieldLabel>
              <p className="text-xs text-slate-500 mb-2">{copy.instructionsHelp}</p>
              <textarea
                id="instructions-input"
                data-testid="instructions-input"
                rows={4}
                maxLength={MAX_INSTRUCTIONS}
                value={instructions}
                onChange={(event) => setInstructions(event.target.value)}
                placeholder={copy.instructionsPlaceholder}
                className="w-full rounded-xl bg-white border border-[#E2EEF8] p-3 text-xs text-slate-800 placeholder:text-slate-400 outline-none transition-all focus:border-[#008CFF] focus:ring-2 focus:ring-[#008CFF]/20 resize-y"
              />
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-slate-400">{copy.instructionsNote}</p>
                <span className="text-[10px] font-mono text-slate-400">
                  {instructions.length}/{MAX_INSTRUCTIONS}
                </span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <FieldLabel>{copy.cvLabel}</FieldLabel>
                <Link
                  to="/career/cv"
                  className="text-xs font-semibold text-[#006FCC] hover:underline flex items-center gap-1"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {copy.cvManage}
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" role="radiogroup" aria-label={copy.cvLabel}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={selectedCvId === 'none'}
                  data-testid="cv-none-option"
                  onClick={() => setSelectedCvId('none')}
                  className={`rounded-xl border px-3.5 py-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008CFF] focus-visible:ring-offset-1 ${
                    selectedCvId === 'none'
                      ? 'border-[#008CFF] bg-blue-50/60'
                      : 'border-[#E2EEF8] bg-white hover:border-blue-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-bold text-slate-800">
                      <FileText className="w-4 h-4 text-slate-400" />
                      {copy.cvNoneTitle}
                    </span>
                    {selectedCvId === 'none' && (
                      <CheckCircle2 className="w-4 h-4 text-[#008CFF] shrink-0" aria-hidden />
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">{copy.cvNoneDesc}</p>
                </button>

                {userCvs.map((cv) => (
                  <button
                    key={cv.id}
                    type="button"
                    role="radio"
                    aria-checked={selectedCvId === String(cv.id)}
                    data-testid={`cv-option-${cv.id}`}
                    onClick={() => setSelectedCvId(String(cv.id))}
                    className={`rounded-xl border px-3.5 py-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008CFF] focus-visible:ring-offset-1 ${
                      selectedCvId === String(cv.id)
                        ? 'border-[#008CFF] bg-blue-50/60'
                        : 'border-[#E2EEF8] bg-white hover:border-blue-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-xs font-bold text-slate-800 min-w-0">
                        <FileText className="w-4 h-4 text-[#006FCC] shrink-0" />
                        <span className="truncate">{cv.filename}</span>
                      </span>
                      {selectedCvId === String(cv.id) && (
                        <CheckCircle2 className="w-4 h-4 text-[#008CFF] shrink-0" aria-hidden />
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {cv.sizeBytes ? `${(cv.sizeBytes / 1024 / 1024).toFixed(2)} MB · ` : ''}
                      {cv.status || 'PDF'}
                    </p>
                  </button>
                ))}
              </div>

              {loadingCvs && (
                <p className="mt-2 flex items-center gap-2 text-[11px] text-slate-400">
                  <Loader2 className="w-3 h-3 animate-spin" aria-hidden />
                  {copy.cvLoading}
                </p>
              )}
              {!loadingCvs && cvError && (
                <p className="mt-2 text-[11px] text-slate-400">{copy.cvUnavailable}</p>
              )}
            </div>
          </div>
        )}

        {/* ------------------------------ STEP 3 ------------------------------ */}
        {step === 3 && (
          <div className="space-y-5" data-testid="wizard-step-3">
            <div>
              <FieldLabel>{copy.languageLabel}</FieldLabel>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { value: 'english' as InterviewLanguage, name: copy.english, testId: 'language-en' },
                  { value: 'japanese' as InterviewLanguage, name: copy.japanese, testId: 'language-ja' },
                ].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setLanguage(option.value)}
                    aria-pressed={language === option.value}
                    data-testid={option.testId}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008CFF] focus-visible:ring-offset-1 ${
                      language === option.value
                        ? 'border-[#008CFF] bg-blue-50/70 text-[#0059A8]'
                        : 'border-[#E2EEF8] bg-white text-slate-600 hover:border-blue-200'
                    }`}
                  >
                    <Globe2 className="w-4 h-4" aria-hidden />
                    {option.name}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-slate-400">{copy.languageHelp}</p>
            </div>

            <div>
              <FieldLabel>{copy.typeLabel}</FieldLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {copy.types.map((type, index) => (
                  <OptionCard
                    key={type.title}
                    selected={interviewType === INTERVIEW_TYPES[index]}
                    title={type.title}
                    desc={type.desc}
                    testId={`interview-type-${INTERVIEW_TYPES[index]}`}
                    onClick={() => setInterviewType(INTERVIEW_TYPES[index])}
                  />
                ))}
              </div>
              {interviewType === 'company-specific' && (
                <p className="mt-2 text-[11px] text-slate-400">{copy.companySpecificNote}</p>
              )}
            </div>

            <div>
              <FieldLabel>{copy.difficultyLabel}</FieldLabel>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {copy.difficulties.map((item, index) => (
                  <OptionCard
                    key={item.title}
                    selected={difficulty === DIFFICULTIES[index]}
                    title={item.title}
                    desc={item.desc}
                    testId={`difficulty-${DIFFICULTIES[index]}`}
                    tone={index === 0 ? 'emerald' : index === 2 ? 'amber' : 'blue'}
                    onClick={() => setDifficulty(DIFFICULTIES[index])}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ------------------------------ STEP 4 ------------------------------ */}
        {step === 4 && (
          <div className="space-y-5" data-testid="wizard-step-4">
            <div>
              <FieldLabel>{copy.methodLabel}</FieldLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <OptionCard
                  selected={answerMode === 'text'}
                  title={copy.textTitle}
                  desc={copy.textDesc}
                  testId="answer-mode-text"
                  onClick={() => setAnswerMode('text')}
                />
                <OptionCard
                  selected={answerMode === 'voice'}
                  title={copy.voiceTitle}
                  desc={copy.voiceDesc}
                  testId="answer-mode-voice"
                  onClick={() => setAnswerMode('voice')}
                />
              </div>
            </div>

            {answerMode === 'voice' && (
              <div data-testid="voice-control-modes">
                <FieldLabel>{copy.controlLabel}</FieldLabel>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <OptionCard
                    selected={controlMode === 'auto'}
                    title={copy.autoTitle}
                    desc={copy.autoDesc}
                    testId="voice-control-auto"
                    onClick={() => setControlMode('auto')}
                  />
                  <OptionCard
                    selected={controlMode === 'manual'}
                    title={copy.manualTitle}
                    desc={copy.manualDesc}
                    testId="voice-control-manual"
                    onClick={() => setControlMode('manual')}
                  />
                </div>
                <p className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-400">
                  <Mic className="w-3.5 h-3.5" aria-hidden />
                  {answerMode === 'voice' ? copy.voiceDesc : copy.textDesc}
                </p>
              </div>
            )}

            <div>
              <FieldLabel>{copy.lengthLabel}</FieldLabel>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {copy.lengths.map((length) => (
                  <button
                    key={length.count}
                    type="button"
                    onClick={() => setQuestionCount(length.count)}
                    aria-pressed={questionCount === length.count}
                    data-testid={`question-count-${length.count}`}
                    className={`rounded-xl border px-3 py-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008CFF] focus-visible:ring-offset-1 ${
                      questionCount === length.count
                        ? 'border-[#008CFF] bg-blue-50/60'
                        : 'border-[#E2EEF8] bg-white hover:border-blue-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-800">
                        {length.count} {copy.questionWord}
                      </span>
                      {questionCount === length.count && (
                        <CheckCircle2 className="w-4 h-4 text-[#008CFF]" aria-hidden />
                      )}
                    </div>
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                      <Clock className="w-3 h-3" aria-hidden />
                      {length.desc}
                      <span className="text-slate-400">({copy.estimate})</span>
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ------------------------------ STEP 5 ------------------------------ */}
        {step === 5 && (
          <div className="space-y-4" data-testid="wizard-step-5">
            <dl className="divide-y divide-slate-100 text-xs">
              {[
                { label: copy.summaryIndustry, value: industryDisplay || copy.notProvided, testId: 'summary-industry' },
                { label: copy.summaryPosition, value: positionDisplay || copy.notProvided, testId: 'summary-position' },
                { label: copy.summaryCompany, value: companyName.trim() || copy.notProvided, testId: 'summary-company' },
                { label: copy.summaryInstructions, value: instructions.trim() || copy.notProvided, testId: 'summary-instructions' },
                { label: copy.summaryCv, value: cvDisplay, testId: 'summary-cv' },
                {
                  label: copy.summaryLanguage,
                  value: language === 'english' ? copy.english : copy.japanese,
                  testId: 'summary-language',
                },
                { label: copy.summaryType, value: copy.types[INTERVIEW_TYPES.indexOf(interviewType)].title, testId: 'summary-type' },
                { label: copy.summaryDifficulty, value: copy.difficulties[DIFFICULTIES.indexOf(difficulty)].title, testId: 'summary-difficulty' },
                {
                  label: copy.summaryMethod,
                  value: answerMode === 'voice' ? copy.voiceTitle : copy.textTitle,
                  testId: 'summary-method',
                },
                ...(answerMode === 'voice'
                  ? [
                      {
                        label: copy.summaryControl,
                        value: controlMode === 'auto' ? copy.autoTitle : copy.manualTitle,
                        testId: 'summary-control',
                      },
                    ]
                  : []),
                {
                  label: copy.summaryQuestions,
                  value: `${questionCount} ${copy.questionWord}`,
                  testId: 'summary-questions',
                },
                {
                  label: copy.summaryDuration,
                  value: `${estimatedMinutes} ${copy.minutes} (${copy.estimate})`,
                  testId: 'summary-duration',
                },
                { label: copy.summaryRemaining, value: quotaDisplay, testId: 'summary-quota' },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex items-start justify-between gap-4 py-2"
                  data-testid={row.testId}
                >
                  <dt className="text-slate-500 shrink-0">{row.label}</dt>
                  <dd
                    className={`font-semibold text-right ${
                      row.testId === 'summary-quota' && quotaExhausted
                        ? 'text-amber-600'
                        : 'text-slate-800'
                    } ${row.testId === 'summary-instructions' ? 'whitespace-pre-wrap break-words' : ''}`}
                  >
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>

            {quotaExhausted && (
              <p role="status" className="text-xs font-medium text-amber-700">
                {copy.quotaExhausted}
              </p>
            )}
            {quotaState === 'unavailable' && (
              <p role="status" className="text-xs text-slate-500">
                {copy.quotaUnavailable}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Wizard navigation */}
      <div className="flex items-center justify-between gap-3">
        <NeonButton
          variant="secondary"
          size="md"
          data-testid="wizard-back-btn"
          onClick={handleBack}
          icon={<ArrowLeft className="w-4 h-4" />}
        >
          {copy.back}
        </NeonButton>

        {step < TOTAL_STEPS ? (
          <NeonButton
            size="md"
            data-testid="wizard-next-btn"
            onClick={handleNext}
            icon={<ArrowRight className="w-4 h-4" />}
          >
            {copy.next}
          </NeonButton>
        ) : (
          <NeonButton
            size="md"
            data-testid="wizard-start-btn"
            onClick={handleStart}
            disabled={submitting || quotaExhausted}
            isLoading={submitting}
            className="px-6 shadow-md shadow-blue-500/25"
            icon={<Sparkles className="w-4 h-4" />}
          >
            {quotaExhausted ? copy.startBlocked : copy.start}
          </NeonButton>
        )}
      </div>
    </div>
  );
};
