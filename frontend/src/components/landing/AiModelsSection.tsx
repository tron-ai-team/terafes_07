import React from 'react';
import { Cpu, Zap, Brain, Rocket, Shield } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { AI_POOLS } from '../../config/aiPools';

const poolStyles: Record<string, { card: string; icon: string; footer: string }> = {
  QUICK: {
    card: 'bg-cyan-50/40 border-cyan-200 hover:border-cyan-400',
    icon: 'bg-cyan-100 text-cyan-700',
    footer: 'border-cyan-200/80 text-cyan-800',
  },
  BALANCED: {
    card: 'bg-blue-50/40 border-blue-200 hover:border-blue-400',
    icon: 'bg-blue-100 text-blue-700',
    footer: 'border-blue-200/80 text-blue-800',
  },
  DEEP: {
    card: 'bg-gradient-to-b from-indigo-900 to-slate-900 text-white border-indigo-500/30',
    icon: 'bg-indigo-500/20 text-indigo-300',
    footer: 'border-white/10 text-indigo-300',
  },
};

const PoolIcon: React.FC<{ id: string }> = ({ id }) => {
  if (id === 'QUICK') return <Zap className="w-5 h-5" />;
  if (id === 'DEEP') return <Rocket className="w-5 h-5" />;
  return <Brain className="w-5 h-5" />;
};

export const AiModelsSection: React.FC = () => {
  const { t } = useTranslation();

  return (
    <section id="models" className="py-20 sm:py-28 relative bg-white" aria-label="TRON AI Experiences">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-16 space-y-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-xs font-bold text-blue-700 uppercase tracking-wider">
            <Cpu className="w-3.5 h-3.5 text-blue-600" />
            <span>{t.aiModels.badge}</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold font-heading text-slate-900 tracking-tight">
            {t.aiModels.title}
          </h2>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">{t.aiModels.desc}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {AI_POOLS.map((pool) => {
            const styles = poolStyles[pool.id];
            return (
              <div
                key={pool.id}
                className={`p-6 rounded-3xl border shadow-sm transition-all text-left flex flex-col justify-between ${styles.card}`}
              >
                <div className="space-y-3">
                  <div className={`w-10 h-10 rounded-2xl flex items-center justify-center ${styles.icon}`}>
                    <PoolIcon id={pool.id} />
                  </div>
                  <h3
                    className={`text-lg font-bold font-heading ${
                      pool.id === 'DEEP' ? 'text-white' : 'text-slate-900'
                    }`}
                  >
                    {pool.displayName}
                  </h3>
                  <p
                    className={`text-xs leading-relaxed ${
                      pool.id === 'DEEP' ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    {pool.description}
                  </p>
                  <p
                    className={`text-[11px] leading-relaxed ${
                      pool.id === 'DEEP' ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    {pool.descriptionJa}
                  </p>
                </div>
                <div
                  className={`mt-4 pt-3 border-t flex items-center justify-between text-[11px] font-mono ${styles.footer}`}
                >
                  <span>{pool.tagline}</span>
                  <span className="font-bold uppercase">{pool.id}</span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-10 rounded-3xl bg-slate-50 border border-slate-200 p-6 flex items-start gap-3 text-left">
          <Shield className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
          <p className="text-xs text-slate-600 leading-relaxed">
            TRON AI routes each experience through a private server-side gateway. Provider
            infrastructure and credentials are never exposed in the browser.
          </p>
        </div>
      </div>
    </section>
  );
};
