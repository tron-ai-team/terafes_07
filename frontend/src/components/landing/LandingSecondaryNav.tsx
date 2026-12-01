import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';

export function LandingSecondaryNav() {
  const { uiLocale, isAuthenticated } = useApp();
  const ja = uiLocale === 'ja';
  return (
    <footer className="relative z-10 mx-auto flex w-full max-w-[104rem] flex-wrap items-center justify-between gap-2 px-4 pb-4 sm:px-7">
      <span className="text-sm text-tron-muted">TRON AI</span>
      <nav className="flex flex-wrap gap-1" aria-label={ja ? 'サポート' : 'Support'}>
        <Link className="tron-nav-link" to="/about">{ja ? '概要' : 'About'}</Link>
        <Link className="tron-nav-link" to="/help">{ja ? 'ヘルプ' : 'Help'}</Link>
        {isAuthenticated && <Link className="tron-nav-link" to="/settings">{ja ? '設定' : 'Settings'}</Link>}
      </nav>
    </footer>
  );
}
