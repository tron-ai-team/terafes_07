import React from "react";
import { useNavigate } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { CinematicFeatureCardsColumn } from "./CinematicFeatureCard";
import { useTranslation } from "../../hooks/useTranslation";

interface HeroSectionProps {
  onStartForFree?: () => void;
  onOpenDemos?: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const handleNavigation = (route: string) => {
    navigate(route);
  };

  return (
    <section
      id="hero"
      className="relative w-full flex-1 flex flex-col justify-center lg:justify-start pt-20 sm:pt-24 lg:pt-24 xl:pt-28 2xl:pt-32 pb-4 sm:pb-6 lg:pb-8 overflow-x-hidden min-w-0 bg-transparent"
      aria-label="TRON AI Master Hero"
    >
      <div className="relative z-10 max-w-[1780px] mx-auto px-4 sm:px-6 lg:px-10 w-full flex items-start min-w-0">
        <div className="w-full flex flex-col lg:flex-row items-center lg:items-start justify-between gap-6 lg:gap-8 min-w-0">
          {/* ── LEFT COLUMN: HERO COPY + 2x2 CORE FEATURE CARDS ── */}
          <div className="w-full lg:w-[450px] xl:w-[505px] 2xl:w-[545px] shrink-0 text-center lg:text-left space-y-3 sm:space-y-3.5 xl:space-y-4 z-20 min-w-0">
            {/* Pill Badge: ★ ALL-IN-ONE AI ASSISTANT */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full tron-liquid-pill text-[11px] sm:text-xs font-bold text-slate-800 tracking-wide shadow-2xs">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-500" />
              </span>
              <Sparkles className="w-3.5 h-3.5 text-cyan-500" />
              <span>{t.hero.badge}</span>
            </div>

            {/* Main Japanese / English Headline */}
            <h1 className="text-2xl sm:text-3xl lg:text-[29px] xl:text-[34px] 2xl:text-[38px] font-black font-heading text-slate-950 tracking-tight leading-[1.16] max-w-xl mx-auto lg:mx-0">
              <span className="block">{t.hero.titlePart1}</span>
              <span className="block bg-gradient-to-r from-blue-700 via-blue-600 to-cyan-500 bg-clip-text text-transparent mt-0.5">
                {t.hero.titleHighlight1}
              </span>
            </h1>

            {/* Supporting Description */}
            <p className="text-xs sm:text-[13px] xl:text-[13.5px] text-slate-700 leading-relaxed font-normal max-w-md lg:max-w-none mx-auto lg:mx-0">
              {t.hero.description}
            </p>

            {/* 2x2 Grid of Four Core Feature Cards Directly Beneath Description */}
            <div className="pt-2 sm:pt-2.5 max-w-xl mx-auto lg:mx-0">
              <CinematicFeatureCardsColumn onNavigate={handleNavigation} />
            </div>
          </div>

          {/* ── RIGHT CANVAS: CLEAN OPEN SPACE FOR ORIGINAL ROBOT & GLOBE ARTWORK ── */}
          <div
            className="hidden lg:block flex-1 min-h-[420px] pointer-events-none"
            aria-hidden="true"
          />
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
