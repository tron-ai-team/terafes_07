import { useApp } from '../../context/AppContext';
import { TronLogo } from '../common/TronLogo';

export function AboutHero() {
  const { uiLocale } = useApp();
  const ja = uiLocale === 'ja';
  return (
    <section className="tron-panel relative overflow-hidden p-5 sm:p-8 lg:p-10">
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-tron-selected to-transparent" aria-hidden="true" />
      <div className="relative max-w-2xl">
        <TronLogo size="lg" className="mb-4" />
        <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-5xl">{ja ? 'TRON AI について' : 'About TRON AI'}</h1>
        <p className="mt-4 text-base leading-relaxed text-tron-muted sm:text-lg">
          {ja ? 'TRON AI は、就職・転職に向けた準備を支援するサービスです。英語と日本語でチャットや音声会話、模擬面接ができ、履歴書の作成にも取り組めます。'
            : 'TRON AI helps people prepare for job interviews and build career documents. It brings together chat, voice conversations, interview practice, and a CV builder, with an English and Japanese interface.'}
        </p>
      </div>
    </section>
  );
}
