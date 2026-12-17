import React from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useApp, AppMode } from '../../context/AppContext';
import { TronLogo } from '../common/TronLogo';
import { LanguageSegmentedControl } from '../common/LanguageSegmentedControl';
import {
  MessageCircle,
  Mic,
  FileText,
  Sparkles,
  User,
  Wifi,
  WifiOff,
  Menu,
} from 'lucide-react';
import { GlobalAiModeSelector } from '../common/GlobalAiModeSelector';

interface TopBarProps {
  onToggleMobileSidebar?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({ onToggleMobileSidebar }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    user,
    isAuthenticated,
    t,
    uiLocale,
    activeMode,
    setActiveMode,
    backendStatus,
    backendMessage,
  } = useApp();

  // Core product modes only (Workspace / unfinished career tools hidden from public nav)
  type CoreNavMode = 'chat' | 'voice' | 'interview' | 'cv';

  const getCurrentMode = (): CoreNavMode => {
    if (location.pathname.startsWith('/chat')) return 'chat';
    if (location.pathname.startsWith('/voice')) return 'voice';
    if (
      location.pathname.startsWith('/career/cv') ||
      location.pathname === '/cv' ||
      location.pathname.startsWith('/career/profile')
    ) {
      return 'cv';
    }
    if (
      location.pathname.startsWith('/career') ||
      location.pathname.startsWith('/interview') ||
      location.pathname.startsWith('/history')
    ) {
      return 'interview';
    }
    if (activeMode === 'voice') return 'voice';
    if (activeMode === 'interview' || activeMode === 'career') return 'interview';
    return 'chat';
  };

  const currentMode = getCurrentMode();

  const handleModeSwitch = (mode: CoreNavMode) => {
    if (location.pathname.includes('/interview/room')) {
      const confirmLeave = window.confirm(
        'An interview session is currently active. Are you sure you want to switch modes? Your completed answers are saved in your session.'
      );
      if (!confirmLeave) return;
    }

    const mapped: AppMode =
      mode === 'interview' ? 'interview' : mode === 'cv' ? 'career' : mode;
    setActiveMode(mapped);
    switch (mode) {
      case 'chat':
        navigate('/chat');
        break;
      case 'voice':
        navigate('/voice');
        break;
      case 'interview':
        navigate('/career/interview');
        break;
      case 'cv':
        navigate('/career/cv-builder');
        break;
    }
  };

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between px-3 md:px-6 py-2.5 md:py-3 bg-white/70 backdrop-blur-xl border-b border-blue-50/80">
      {/* Left: Mobile hamburger & Logo (on mobile), Backend Status pill badge (on desktop) */}
      <div className="flex-1 flex items-center min-w-0">
        {/* Mobile controls */}
        <div className="flex items-center gap-1 min-[380px]:gap-1.5 md:hidden min-w-0">
          <button
            type="button"
            onClick={onToggleMobileSidebar}
            className="p-2 -ml-1 text-slate-600 hover:text-slate-900 hover:bg-blue-50/80 rounded-xl transition-colors cursor-pointer shrink-0"
            aria-label="Toggle navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <Link
            to="/"
            className="flex items-center gap-1.5 group focus:outline-hidden shrink-0"
            title="Return to TRON AI Homepage"
          >
            <TronLogo size="xs" showGlow={false} />
            <span className="hidden min-[380px]:inline font-display font-black text-sm tracking-tight text-[#071638] group-hover:text-blue-600 transition-colors">
              TRON<span className="text-[#008CFF]">AI</span>
            </span>
          </Link>
        </div>

        {/* Desktop status pill — checking ≠ offline (avoids false OFFLINE after login) */}
        <div
          className={`hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold border transition-all ${
            backendStatus === 'connected'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : backendStatus === 'checking'
                ? 'bg-slate-50 text-slate-600 border-slate-200'
                : 'bg-amber-50/80 text-amber-700 border-amber-200/80'
          }`}
          title={backendMessage}
        >
          {backendStatus === 'connected' ? (
            <Wifi className="w-3 h-3 text-emerald-500" />
          ) : backendStatus === 'checking' ? (
            <Wifi className="w-3 h-3 text-slate-400 animate-pulse" />
          ) : (
            <WifiOff className="w-3 h-3 text-amber-500" />
          )}
          <span>
            {backendStatus === 'connected'
              ? 'TRON Core Online'
              : backendStatus === 'checking'
                ? 'Connecting…'
                : 'TRON Core Offline (Client Mode)'}
          </span>
        </div>
      </div>

      {/* Center: four core features — Chat | Voice | Interview | CV */}
      <div className="flex items-center justify-center gap-1.5 sm:gap-2.5 md:gap-3.5 shrink-0">
        <div className="flex items-center p-0.5 sm:p-1 rounded-xl sm:rounded-2xl bg-white/95 backdrop-blur-2xl border border-[#D6E6F7] shadow-md shadow-blue-500/5">
          <button
            type="button"
            onClick={() => handleModeSwitch('chat')}
            className={`
              flex items-center gap-1 sm:gap-1.5 md:gap-2 px-2 sm:px-3 md:px-4 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer
              ${currentMode === 'chat'
                ? 'bg-gradient-to-r from-[#008CFF] to-[#0066FF] text-white shadow-md shadow-blue-500/25 scale-[1.02]'
                : 'text-slate-600 hover:text-slate-900 hover:bg-blue-50/60'
              }
            `}
            title={t.topbar.chat}
          >
            <MessageCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="hidden sm:inline whitespace-nowrap">
              {t.topbar.chat}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleModeSwitch('voice')}
            className={`
              flex items-center gap-1 sm:gap-1.5 md:gap-2 px-2 sm:px-3 md:px-4 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer
              ${currentMode === 'voice'
                ? 'bg-gradient-to-r from-[#008CFF] to-[#0066FF] text-white shadow-md shadow-blue-500/25 scale-[1.02]'
                : 'text-slate-600 hover:text-slate-900 hover:bg-blue-50/60'
              }
            `}
            title={t.topbar.voice}
          >
            <Mic className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="hidden sm:inline whitespace-nowrap">
              {t.topbar.voice}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleModeSwitch('interview')}
            className={`
              flex items-center gap-1 sm:gap-1.5 md:gap-2 px-2 sm:px-3 md:px-4 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer
              ${currentMode === 'interview'
                ? 'bg-gradient-to-r from-[#008CFF] to-[#0066FF] text-white shadow-md shadow-blue-500/25 scale-[1.02]'
                : 'text-slate-600 hover:text-slate-900 hover:bg-blue-50/60'
              }
            `}
            title={uiLocale === 'ja' ? '面接練習' : 'Interview Practice'}
          >
            <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="hidden sm:inline whitespace-nowrap">
              {uiLocale === 'ja' ? '面接' : 'Interview'}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => handleModeSwitch('cv')}
          className={`
            flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-1.5 sm:py-2.5 rounded-xl sm:rounded-2xl text-xs font-bold transition-all duration-200 shadow-md cursor-pointer
            ${currentMode === 'cv'
              ? 'bg-gradient-to-r from-[#008CFF] to-[#0066FF] text-white shadow-blue-500/25 ring-2 ring-blue-400/40 scale-[1.02]'
              : 'bg-white/95 backdrop-blur-2xl border border-[#D6E6F7] text-slate-700 hover:text-blue-600 hover:border-blue-300 shadow-blue-500/5 hover:bg-blue-50/40'
            }
          `}
          title={uiLocale === 'ja' ? 'AI履歴書ビルダー' : 'AI CV Builder'}
        >
          <FileText className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${currentMode === 'cv' ? 'text-white' : 'text-blue-600'}`} />
          <span className="hidden md:inline whitespace-nowrap font-display tracking-tight">
            {uiLocale === 'ja' ? '履歴書' : 'CV Builder'}
          </span>
          <span className="md:hidden hidden sm:inline whitespace-nowrap font-display tracking-tight">
            CV
          </span>
        </button>
      </div>

      {/* Right Controls: Centralized Global AI Mode Selector, Single Experience Language Selector & User Profile */}
      <div className="flex-1 flex items-center justify-end gap-1 sm:gap-2.5 min-w-0">
        {/* Global AI Mode Selector (AUTO | FAST | SMART | ULTRA PRO MAX) */}
        <GlobalAiModeSelector compact />

        {/* Experience language: same [A] [あ] segmented control as the Home Page */}
        <LanguageSegmentedControl id="tron-global-language-switcher" />

        {/* Profile Avatar Button */}
        <button
          onClick={() => navigate(isAuthenticated ? '/profile' : '/auth')}
          className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-full bg-white/90 border border-[#E2EEF8] flex items-center justify-center text-slate-600 hover:text-blue-600 hover:border-blue-300 shadow-2xs transition-all"
          title={isAuthenticated ? user?.name : 'Account'}
        >
          {isAuthenticated && user ? (
            <span className="font-bold text-xs text-blue-600">{user.name.charAt(0).toUpperCase()}</span>
          ) : (
            <User className="w-4 h-4 text-slate-500" />
          )}
        </button>
      </div>
    </header>
  );
};
