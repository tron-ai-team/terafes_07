import { Link } from 'react-router-dom';
import { Check, Globe } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SUPPORTED_LANGUAGES } from '../../utils/languageResolver';
import { Popover } from '../common/Popover';
import { TronLogo } from '../common/TronLogo';

export function LandingNavbar({ onSignIn, onGetStarted }: { onSignIn: () => void; onGetStarted: () => void }) {
  const { selectedLanguage, setSelectedLanguage, isAuthenticated } = useApp();
  const ja = selectedLanguage === 'ja';
  const language = ja ? '表示言語' : 'Language';

  return (
    <header className="relative z-20 mx-auto w-full max-w-[104rem] px-3 pt-3 sm:px-6 sm:pt-5">
      <div className="tron-panel flex min-w-0 items-center justify-between gap-2 px-2.5 py-2 sm:px-4">
        <Link to="/" aria-label="TRON AI" className="flex min-w-0 items-center gap-2">
          <TronLogo size="sm" />
          <span className="truncate font-display text-base font-bold sm:text-lg">TRON AI</span>
        </Link>
        <nav className="hidden gap-2 sm:flex" aria-label={ja ? 'サイト案内' : 'Site navigation'}>
          <Link className="tron-nav-link" to="/about">{ja ? 'TRON AI について' : 'About'}</Link>
          <Link className="tron-nav-link" to="/help">{ja ? 'ヘルプ' : 'Help'}</Link>
        </nav>
        <div className="flex shrink-0 gap-1.5 sm:gap-2">
          <Popover id="tron-landing-language-button" label={language} role="listbox" panelClassName="w-44"
            triggerClassName="tron-control flex gap-1.5" buttonLabel={`${language} · ${ja ? '日本語' : 'English'}`}
            trigger={<><Globe size={16} aria-hidden="true" /><span className="hidden sm:inline">{ja ? '日本語' : 'English'}</span></>}>
            {(close) => SUPPORTED_LANGUAGES.map((option) => <button key={option.code} type="button" role="option"
              aria-selected={option.code === selectedLanguage} lang={option.code}
              className="tron-option flex w-full items-center justify-between gap-2"
              onClick={() => { setSelectedLanguage(option.code); close(); }}>
              {option.nativeName}{option.code === selectedLanguage && <Check size={16} aria-hidden="true" />}
            </button>)}
          </Popover>
          <button type="button" className="tron-control" onClick={isAuthenticated ? onGetStarted : onSignIn}>
            {isAuthenticated ? (ja ? 'チャットを開く' : 'Open chat') : (ja ? 'ログイン' : 'Sign in')}
          </button>
        </div>
      </div>
    </header>
  );
}
