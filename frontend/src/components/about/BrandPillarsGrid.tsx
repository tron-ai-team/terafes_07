import React, { useState } from 'react';
import { Target, Rocket, Quote } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const BrandPillarsGrid: React.FC = () => {
  const { t, uiLocale } = useApp();
  const about = t.about;
  const tronInfo = about.meaningOfTron;
  const mission = about.mission;
  const vision = about.vision;

  const [activeLetter, setActiveLetter] = useState<'t' | 'r' | 'o' | 'n'>('t');

  const letterData = [
    {
      key: 't' as const,
      letter: tronInfo.letters.t.letter,
      name: 'Thushan',
      fullName: tronInfo.letters.t.name,
      role: tronInfo.letters.t.role,
      strength: tronInfo.letters.t.strength,
      color: 'from-blue-600 to-cyan-500',
      activeBorder: 'border-blue-500 shadow-blue-500/20',
      bgGlow: 'bg-blue-500/10 text-tron-ink-accent',
    },
    {
      key: 'r' as const,
      letter: tronInfo.letters.r.letter,
      name: 'Rakib',
      fullName: tronInfo.letters.r.name,
      role: tronInfo.letters.r.role,
      strength: tronInfo.letters.r.strength,
      color: 'from-indigo-600 to-blue-500',
      activeBorder: 'border-indigo-500 shadow-indigo-500/20',
      bgGlow: 'bg-indigo-500/10 text-tron-ink-accent',
    },
    {
      key: 'o' as const,
      letter: tronInfo.letters.o.letter,
      name: 'Opu',
      fullName: tronInfo.letters.o.name,
      role: tronInfo.letters.o.role,
      strength: tronInfo.letters.o.strength,
      color: 'from-fuchsia-600 to-pink-500',
      activeBorder: 'border-fuchsia-500 shadow-fuchsia-500/20',
      bgGlow: 'bg-fuchsia-500/10 text-fuchsia-600',
    },
    {
      key: 'n' as const,
      letter: tronInfo.letters.n.letter,
      name: 'Nayam',
      fullName: tronInfo.letters.n.name,
      role: tronInfo.letters.n.role,
      strength: tronInfo.letters.n.strength,
      color: 'from-amber-600 to-orange-500',
      activeBorder: 'border-amber-500 shadow-amber-500/20',
      bgGlow: 'bg-amber-500/10 text-tron-warning',
    },
  ];

  const currentMember = letterData.find((l) => l.key === activeLetter)!;

  return (
    <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {/* ─── CARD 1: THE MEANING OF TRON ─── */}
      <div className="tron-panel flex flex-col justify-between p-5 md:p-6">
        <div className="space-y-4">
          {/* Header */}
          <div className="flex items-center gap-3">
            <span className="text-xl font-black font-display tracking-tight bg-gradient-to-r from-blue-700 to-cyan-500 bg-clip-text text-transparent">
              TRON
            </span>
            <span className="text-slate-300 font-light">|</span>
            <h2 className="text-sm font-bold text-tron-ink tracking-tight">
              {tronInfo.title}
            </h2>
          </div>

          <p className="text-sm text-tron-muted leading-relaxed">
            {tronInfo.description}
          </p>

          {/* 4 Interactive Letter Identity Display */}
          <div className="pt-2">
            <div className="grid grid-cols-4 gap-2.5">
              {letterData.map((item) => {
                const isActive = activeLetter === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setActiveLetter(item.key)}
                    onMouseEnter={() => setActiveLetter(item.key)}
                    className={`flex flex-col items-center justify-center py-3 px-1 rounded-2xl border transition-all duration-200 cursor-pointer ${
                      isActive
                        ? `bg-tron-selected ${item.activeBorder} shadow-md -translate-y-0.5`
                        : 'bg-tron-well border-tron-line hover:bg-tron-surface hover:border-blue-300/60'
                    }`}
                  >
                    <span
                      className={`text-2xl font-black font-display ${
                        isActive
                          ? `bg-gradient-to-br ${item.color} bg-clip-text text-transparent`
                          : 'text-tron-ink'
                      }`}
                    >
                      {item.letter}
                    </span>
                    <span className="text-[11px] font-semibold text-tron-muted mt-0.5 truncate max-w-full">
                      {item.name}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Dynamic Active Letter Preview Callout */}
            <div className="mt-3.5 p-3 rounded-2xl bg-gradient-to-br from-tron-selected to-tron-selected border border-tron-line text-xs">
              <div className="flex items-center gap-2 mb-1">
                <span className={`px-1.5 py-0.5 rounded-md font-mono font-bold text-[10px] ${currentMember.bgGlow}`}>
                  {currentMember.letter}
                </span>
                <span className="font-bold text-tron-ink truncate">
                  {currentMember.fullName}
                </span>
              </div>
              <div className="text-[11px] font-medium text-tron-ink-accent mb-0.5">
                {currentMember.role}
              </div>
              <div className="text-[11px] text-tron-muted leading-snug">
                {currentMember.strength}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-tron-line flex items-center justify-between text-[11px] text-tron-muted">
          <span>{tronInfo.motto}</span>
          <span className="font-mono text-tron-ink-accent font-semibold">T • R • O • N</span>
        </div>
      </div>

      {/* ─── CARD 2: OUR MISSION ─── */}
      <div className="tron-panel p-5 md:p-6">
        <div className="space-y-4">
          {/* Header */}
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500/15 to-cyan-500/20 text-tron-ink-accent flex items-center justify-center border border-tron-line shadow-xs">
              <Target className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-tron-ink tracking-tight font-display">
                {mission.title}
              </h2>
              <p className="text-[11px] font-medium text-tron-ink-accent">
                {mission.heading}
              </p>
            </div>
          </div>

          {/* Main Mission Text */}
          <p className="text-sm text-tron-muted leading-relaxed">
            {mission.description}
          </p>

          {/* Highlight Callout Quote */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-r from-blue-500/10 via-cyan-500/10 to-transparent border-l-4 border-blue-500 text-xs font-semibold text-tron-ink italic">
            &ldquo;{mission.quote}&rdquo;
          </div>

          {/* Core Principles Chips */}
          <div className="pt-1">
            <div className="text-[11px] font-semibold text-tron-muted uppercase tracking-wider mb-2">
              {uiLocale === 'ja' ? '基本方針' : 'Core principles'}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {mission.principles.map((principle, idx) => (
                <span
                  key={idx}
                  className="px-2.5 py-1 rounded-lg bg-tron-well border border-tron-line text-[11px] text-tron-ink font-medium hover:bg-tron-selected hover:border-tron-line transition-colors"
                >
                  {principle}
                </span>
              ))}
            </div>
          </div>
        </div>

      </div>

      {/* ─── CARD 3: OUR VISION ─── */}
      <div className="tron-panel p-5 md:col-span-2 md:p-6 lg:col-span-1">
        <div className="space-y-4">
          {/* Header */}
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500/15 to-blue-500/20 text-tron-ink-accent flex items-center justify-center border border-cyan-200/60 shadow-xs">
              <Rocket className="w-5 h-5 text-tron-ink-accent" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-tron-ink tracking-tight font-display">
                {vision.title}
              </h2>
            </div>
          </div>

          {/* Primary Statement in Bold Quote */}
          <div className="rounded-2xl bg-tron-selected p-3.5 text-tron-ink-accent">
            <div className="flex items-start gap-2">
              <Quote className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="font-extrabold text-sm sm:text-base leading-snug tracking-tight font-display">
                {vision.quote}
              </div>
            </div>
          </div>

          {/* Vision Story */}
          <p className="text-sm text-tron-muted leading-relaxed">
            {vision.story}
          </p>

          {/* Vision Commitments */}
          <div className="pt-1">
            <div className="grid grid-cols-2 gap-1.5">
              {vision.principles.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-tron-line bg-tron-well px-2.5 py-1.5 text-xs font-medium text-tron-ink"
                >
                  • {item}
                </div>
              ))}
            </div>
          </div>
        </div>

      </div>
    </section>
  );
};
