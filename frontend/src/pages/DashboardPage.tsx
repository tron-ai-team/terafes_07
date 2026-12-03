import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { TronLogo } from '../components/common/TronLogo';
import { HUDCircle } from '../components/common/HUDCircle';
import { NeonButton } from '../components/common/NeonButton';
import { interviewUi } from '../locales/interviewUi';
import { ArrowRight } from 'lucide-react';

/**
 * Interview landing (LV-05): a single focused entry point.
 * Animated TRON AI logo, the practice heading, a short description, the five-step
 * guide and one Start Interview button. CV Builder and Interview History stay in
 * the shared sidebar; no promotional cards or chat composer live here.
 */
export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { uiLanguage } = useApp();
  const copy = interviewUi[uiLanguage];

  return (
    <div
      data-testid="interview-landing"
      className="flex-1 flex flex-col items-center justify-center w-full max-w-3xl mx-auto py-4 md:py-6 text-center select-none"
    >
      <div className="relative flex items-center justify-center">
        <HUDCircle size={220} className="w-[168px] h-[168px] md:w-[210px] md:h-[210px]" />
        <div className="absolute inset-0 flex items-center justify-center">
          <TronLogo size="hero" showGlow />
        </div>
      </div>

      <h1 className="mt-2 font-display text-2xl md:text-[2rem] font-extrabold tracking-tight text-slate-900">
        {copy.landing.title}
      </h1>

      <p className="mt-2 max-w-xl text-sm text-slate-500 leading-relaxed">
        {copy.landing.description}
      </p>

      <section className="w-full max-w-xl mt-6 text-left" aria-labelledby="interview-guide-title">
        <h2
          id="interview-guide-title"
          className="text-[11px] font-bold uppercase tracking-wider text-[#006FCC] font-mono"
        >
          {copy.landing.guideTitle}
        </h2>
        <ol className="mt-3 space-y-2">
          {copy.landing.steps.map((step, index) => (
            <li key={step} className="flex items-start gap-3">
              <span className="mt-0.5 w-5 h-5 rounded-full bg-blue-50 border border-blue-100 text-[10px] font-bold text-[#006FCC] flex items-center justify-center shrink-0">
                {index + 1}
              </span>
              <span className="text-sm text-slate-600 leading-snug">{step}</span>
            </li>
          ))}
        </ol>
      </section>

      <NeonButton
        size="lg"
        data-testid="interview-start-btn"
        onClick={() => navigate('/career/interview/setup')}
        className="mt-7 px-8 shadow-lg shadow-blue-500/25"
        icon={<ArrowRight className="w-4 h-4" />}
      >
        {copy.landing.start}
      </NeonButton>
    </div>
  );
};
