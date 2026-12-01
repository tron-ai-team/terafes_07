import { Link } from 'react-router-dom';
import { BookOpen, FileText, MessageCircle, Mic } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export function HeroSection({ onStartForFree }: { onStartForFree: () => void }) {
  const { uiLocale, isAuthenticated } = useApp();
  const ja = uiLocale === 'ja';
  const features = [
    { to: '/chat', icon: MessageCircle, title: ja ? 'AI チャット' : 'AI Chat',
      detail: ja ? '質問し、考えを整理する。' : 'Ask a question or work through an idea.' },
    { to: '/voice', icon: Mic, title: ja ? 'AI 音声' : 'AI Voice',
      detail: ja ? '英語と日本語で話す。' : 'Talk in English or Japanese.' },
    { to: '/career/interview', icon: BookOpen, title: ja ? '面接練習' : 'Interview Practice',
      detail: ja ? '模擬面接を受け、回答への講評を読む。' : 'Practise an interview and review your feedback.' },
    { to: '/career/cv-builder', icon: FileText, title: ja ? '履歴書作成' : 'Create CV',
      detail: ja ? '履歴書や職務経歴書を作成する。' : 'Build a CV or a Japanese résumé.' },
  ];

  return (
    <section id="hero" className="mx-auto grid w-full max-w-[104rem] flex-1 items-center gap-8 px-4 py-8 sm:px-7 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,24rem)] lg:gap-12 lg:py-16">
      <div className="landing-copy min-w-0 max-w-xl p-4 sm:p-7">
        <h1 className="font-display text-[clamp(2rem,4.2vw,4rem)] font-bold leading-[1.12] tracking-tight">
          {ja ? '英語と日本語で' : 'Chat and voice'}
          <span className="mt-1 block text-tron-ink-accent">{ja ? '会話と面接練習' : 'for interview practice'}</span>
        </h1>
        <p className="mt-4 max-w-md text-base leading-relaxed text-tron-muted sm:text-lg">
          {ja ? '英語と日本語でチャットや音声会話ができます。面接を練習し、応募に必要な書類を整えましょう。'
            : 'Work in English or Japanese, get feedback on practice interviews, and create a CV.'}
        </p>
        <button type="button" id="tron-launch-cta-button" onClick={onStartForFree} className="tron-primary mt-5">
          {isAuthenticated ? (ja ? 'チャットを開く' : 'Open chat') : (ja ? 'アカウントを作成' : 'Create an account')}
        </button>
      </div>
      <div id="features" className="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
        {features.map(({ to, icon: Icon, title, detail }) => (
          <Link key={to} to={to} className="tron-panel flex min-w-0 items-start gap-3 p-3.5 transition-colors hover:bg-tron-raised sm:p-4">
            <Icon className="mt-0.5 h-5 w-5 shrink-0 text-tron-ink-accent" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold">{title}</h2>
              <p className="mt-0.5 text-sm text-tron-muted">{detail}</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
