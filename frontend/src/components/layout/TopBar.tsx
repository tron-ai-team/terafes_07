import { Check, ChevronDown, Globe, Menu } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { SUPPORTED_LANGUAGES } from '../../utils/languageResolver';
import { GlobalAiModeSelector } from '../common/GlobalAiModeSelector';
import { Popover } from '../common/Popover';

export function TopBar({ onToggleMobileSidebar, mobileOpen }: {
  onToggleMobileSidebar: () => void;
  mobileOpen: boolean;
}) {
  const { t, uiLocale, selectedLanguage, setSelectedLanguage } = useApp();
  const { pathname } = useLocation();
  const ja = uiLocale === 'ja';
  const langLabel = ja ? '表示言語' : 'Language';
  const title = [
    ['/chat', ja ? 'チャット' : 'Chat'], ['/voice', ja ? '音声' : 'Voice'],
    ['/career/cv', ja ? '履歴書ビルダー' : 'CV Builder'],
    ['/career/interview', ja ? '面接練習' : 'Interview'],
    ['/interview', ja ? '面接練習' : 'Interview'],
    ['/career/history', ja ? '面接履歴' : 'Interview history'],
    ['/career/profile', ja ? '候補者プロフィール' : 'Candidate profile'],
    ['/settings', t.sidebar.settings], ['/profile', ja ? 'プロフィール' : 'Profile'],
    ['/about', t.sidebar.about], ['/help', t.sidebar.help],
  ].find(([route]) => pathname === route || pathname.startsWith(route + '/'))?.[1];

  return (
    <header className="tron-topbar flex min-w-0 items-center justify-between gap-2 px-3 sm:px-5">
      <div className="flex min-w-0 items-center gap-2">
        <button type="button" className="tron-control inline-flex px-2 md:hidden"
          onClick={onToggleMobileSidebar} aria-expanded={mobileOpen}
          aria-haspopup="dialog" aria-label={ja ? 'ナビゲーションを開く' : 'Open navigation'}>
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        <span className="truncate text-sm font-semibold text-tron-ink">{title}</span>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <GlobalAiModeSelector id="tron-global-ai-mode-selector-button" compact />
        <Popover label={langLabel} role="listbox" panelClassName="w-44" placement="bottom"
          buttonLabel={`${langLabel} · ${selectedLanguage === 'ja' ? '日本語 (JA)' : 'English (EN)'}`}
          triggerClassName="tron-control inline-flex gap-1.5 px-2"
          trigger={<><Globe className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{selectedLanguage === 'ja' ? '日本語' : 'English'}</span>
            <span className="sm:hidden">{selectedLanguage === 'ja' ? 'JA' : 'EN'}</span>
            <ChevronDown className="hidden h-3.5 w-3.5 sm:block" aria-hidden="true" /></>}>
          {(close) => SUPPORTED_LANGUAGES.map((language) => (
            <button key={language.code} type="button" role="option" lang={language.code}
              aria-selected={language.code === selectedLanguage}
              onClick={() => { setSelectedLanguage(language.code); close(); }}
              className="tron-option flex w-full items-center justify-between gap-2">
              {language.nativeName}
              {language.code === selectedLanguage && <Check className="h-4 w-4 text-tron-ink-accent" aria-hidden="true" />}
            </button>
          ))}
        </Popover>
      </div>
    </header>
  );
}
