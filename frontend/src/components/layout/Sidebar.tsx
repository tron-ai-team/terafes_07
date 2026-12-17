import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { TronLogo } from '../common/TronLogo';
import {
  Plus,
  MessageCircle,
  Mic,
  Sparkles,
  FileText,
  History,
  Info,
  HelpCircle,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  Trash2,
  User,
  Radio,
  Briefcase,
  Compass,
  Shield,
  X,
} from 'lucide-react';

interface SidebarProps {
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
  mobileOpen?: boolean;
  setMobileOpen?: (open: boolean) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  setCollapsed,
  mobileOpen = false,
  setMobileOpen,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    user,
    isAuthenticated,
    logout,
    t,
    uiLanguage,
    chatSessions,
    activeChatId,
    createNewChat,
    selectChat,
    deleteChat,
    chatUsage,
  } = useApp();

  const handleNavClick = () => {
    if (setMobileOpen) {
      setMobileOpen(false);
    }
  };

  // Strict Mode Detection — core product surfaces only
  const isChatMode = location.pathname.startsWith('/chat');
  const isVoiceMode = location.pathname.startsWith('/voice');
  const isCareerMode =
    location.pathname.startsWith('/career') ||
    location.pathname.startsWith('/interview') ||
    location.pathname.startsWith('/cv') ||
    location.pathname.startsWith('/history');
  const isSupportMode = !isChatMode && !isVoiceMode && !isCareerMode;

  const handleStartNewChat = () => {
    handleNavClick();
    createNewChat();
    navigate('/chat');
  };

  const handleStartNewVoice = () => {
    handleNavClick();
    navigate('/voice');
  };

  const handleStartNewInterview = () => {
    handleNavClick();
    navigate('/career/interview/setup');
  };

  // ---- Daily Chat allowance (server-authoritative; never a client-side counter) ----
  const hasFiniteChatAllowance =
    chatUsage.status === 'ready' &&
    !chatUsage.unlimited &&
    chatUsage.remaining !== null &&
    (chatUsage.limit ?? 0) > 0;
  const hasExhaustedChatAllowance = hasFiniteChatAllowance && (chatUsage.remaining ?? 0) <= 0;

  const chatUsageLabel = (() => {
    if (hasFiniteChatAllowance) {
      const creditSuffix = chatUsage.credits && !chatUsage.credits.unlimited
        ? (uiLanguage === 'ja'
            ? ` · ${chatUsage.credits.remaining}cr`
            : ` · ${chatUsage.credits.remaining} cr`)
        : '';
      return (uiLanguage === 'ja'
        ? `本日の残り: ${chatUsage.remaining}/${chatUsage.limit}`
        : `Daily Limit: ${chatUsage.remaining}/${chatUsage.limit}`) + creditSuffix;
    }
    if (chatUsage.status === 'ready' && chatUsage.unlimited) {
      return uiLanguage === 'ja' ? '本日の残り: 無制限' : 'Daily Limit: Unlimited';
    }
    if (chatUsage.status === 'loading') {
      return uiLanguage === 'ja' ? '本日の残り: …' : 'Daily Limit: …';
    }
    return uiLanguage === 'ja' ? '本日の残り: —' : 'Daily Limit: —';
  })();

  const chatUsageTitle = (() => {
    if (chatUsage.status === 'loading') {
      return uiLanguage === 'ja' ? '利用状況を読み込み中' : 'Loading daily chat allowance…';
    }
    if (chatUsage.status === 'unavailable') {
      return uiLanguage === 'ja'
        ? '利用状況を取得できませんでした'
        : 'Daily chat allowance unavailable';
    }
    if (chatUsage.unlimited) {
      return uiLanguage === 'ja'
        ? '登録ユーザーのチャットは現在、1日の上限が設定されていません'
        : 'Registered chat has no enforced daily cap right now';
    }
    return uiLanguage === 'ja'
      ? `本日のチャット残り回数（1日の上限 ${chatUsage.limit}）`
      : `Remaining chat requests today (daily limit ${chatUsage.limit})`;
  })();

  return (
    <aside
      className={`
        fixed inset-y-0 left-0 z-50 flex flex-col
        bg-white/95 backdrop-blur-2xl border-r border-[#E2EEF8] shadow-xl md:shadow-sm
        transition-transform duration-300 ease-in-out select-none
        ${mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
        md:static md:translate-x-0 md:h-[100dvh] md:max-h-[100dvh] md:overflow-hidden
        ${collapsed ? 'md:w-20' : 'md:w-64'}
        w-72 max-w-[85vw]
      `}
    >
      {/* Fixed top block: TRON AI logo & collapse button */}
      <div className="shrink-0">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-blue-50/80 shrink-0">
          <Link
            to="/"
            onClick={handleNavClick}
            className="flex items-center gap-2.5 group hover:opacity-90 transition-opacity"
            title="Return to TRON AI Homepage"
          >
            <TronLogo size="sm" />
            {(!collapsed || mobileOpen) && (
              <div className="flex items-baseline gap-1 font-display tracking-tight font-extrabold text-lg">
                <span className="text-[#071638]">TRON</span>
                <span className="text-[#008CFF] drop-shadow-sm">AI</span>
              </div>
            )}
          </Link>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setMobileOpen?.(false)}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-blue-50/80 transition-colors md:hidden"
              title="Close sidebar"
            >
              <X className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-blue-50/80 transition-colors hidden md:block"
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
          </div>
        </div>

      </div>

      {/* Fixed primary action (New Chat etc.) */}
      <div className="p-3 shrink-0">
          {isChatMode && (
            <button
              onClick={handleStartNewChat}
              className={`
                w-full flex items-center justify-center gap-2 rounded-xl
                bg-gradient-to-r from-[#008CFF] to-[#0066FF] text-white font-semibold
                shadow-md shadow-blue-500/25 hover:shadow-lg hover:shadow-blue-500/40
                hover:brightness-105 active:scale-[0.98] transition-all duration-200
                ${collapsed ? 'p-2.5' : 'py-2 px-3.5 text-xs font-bold'}
              `}
            >
              <Plus className="w-4 h-4 shrink-0" />
              {!collapsed && <span>{uiLanguage === 'ja' ? '新規チャット' : 'New Chat'}</span>}
            </button>
          )}

          {isVoiceMode && (
            <button
              onClick={handleStartNewVoice}
              className={`
                w-full flex items-center justify-center gap-2 rounded-xl
                bg-gradient-to-r from-[#00DFFF] to-[#008CFF] text-slate-900 font-bold
                shadow-md shadow-cyan-500/25 hover:shadow-lg hover:shadow-cyan-500/40
                hover:brightness-105 active:scale-[0.98] transition-all duration-200
                ${collapsed ? 'p-2.5' : 'py-2 px-3.5 text-xs font-bold'}
              `}
            >
              <Radio className="w-4 h-4 shrink-0 animate-pulse" />
              {!collapsed && <span>{uiLanguage === 'ja' ? '音声セッション' : 'New Voice Session'}</span>}
            </button>
          )}

          {isSupportMode && (
            <button
              onClick={handleStartNewChat}
              className={`
                w-full flex items-center justify-center gap-2 rounded-xl
                bg-gradient-to-r from-[#008CFF] to-[#0066FF] text-white font-semibold
                shadow-md shadow-blue-500/25 hover:shadow-lg hover:shadow-blue-500/40
                hover:brightness-105 active:scale-[0.98] transition-all duration-200
                ${collapsed ? 'p-2.5' : 'py-2 px-3.5 text-xs font-bold'}
              `}
            >
              <Plus className="w-4 h-4 shrink-0" />
              {!collapsed && <span>{uiLanguage === 'ja' ? 'AIチャットへ' : 'Open AI Chat'}</span>}
            </button>
          )}

          {isCareerMode && (
            <button
              onClick={handleStartNewInterview}
              className={`
                w-full flex items-center justify-center gap-2 rounded-xl
                bg-gradient-to-r from-[#008CFF] to-[#0066FF] text-white font-semibold
                shadow-md shadow-blue-500/25 hover:shadow-lg hover:shadow-blue-500/40
                hover:brightness-105 active:scale-[0.98] transition-all duration-200
                ${collapsed ? 'p-2.5' : 'py-2 px-3.5 text-xs font-bold'}
              `}
            >
              <Plus className="w-4 h-4 shrink-0" />
              {!collapsed && <span>{uiLanguage === 'ja' ? '面接を開始' : 'Start Interview'}</span>}
            </button>
          )}
        </div>

      {/* Independently scrollable conversation / mode body */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-2.5 py-1 space-y-3.5">
          {/* ================= 1. CHAT MODE SIDEBAR ================= */}
          {isChatMode && (
            <div>
              {!collapsed && (
                <div className="px-2 pt-1 pb-1.5 text-[10px] font-bold font-mono tracking-wider text-slate-400 uppercase">
                  {uiLanguage === 'ja' ? 'チャット履歴' : 'Chat History'}
                </div>
              )}
              <div className="space-y-1">
                {chatSessions.length === 0 ? (
                  !collapsed && (
                    <p className="px-2.5 py-3 text-xs text-slate-400 italic">No chats yet.</p>
                  )
                ) : (
                  chatSessions.map((session) => (
                    <div
                      key={session.id}
                      className={`
                        group flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition-all
                        ${session.id === activeChatId
                          ? 'bg-blue-500/10 text-blue-700 font-semibold border border-blue-200/50'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                        }
                        ${collapsed ? 'justify-center px-0' : ''}
                      `}
                    >
                      <button
                        onClick={() => {
                          selectChat(session.id);
                          handleNavClick();
                        }}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left truncate"
                        title={session.title}
                      >
                        <MessageCircle className="w-3.5 h-3.5 shrink-0 text-slate-400 group-hover:text-blue-500" />
                        {!collapsed && <span className="truncate">{session.title}</span>}
                      </button>

                      {!collapsed && chatSessions.length > 1 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteChat(session.id);
                          }}
                          className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-red-500 rounded transition-opacity"
                          title="Delete Chat"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* ================= 2. VOICE MODE SIDEBAR ================= */}
          {isVoiceMode && (
            <div>
              {!collapsed && (
                <div className="px-2 pt-1 pb-2 text-[10px] font-bold font-mono tracking-wider text-slate-400 uppercase">
                  Voice Controls
                </div>
              )}
              <div className="space-y-2">
                <div className="p-3 rounded-2xl bg-cyan-50/50 border border-cyan-100/70 text-xs">
                  <div className="font-bold text-slate-800 flex items-center gap-1.5 mb-1">
                    <Radio className="w-3.5 h-3.5 text-cyan-600" />
                    {!collapsed && (
                      <span>{uiLanguage === 'ja' ? 'ターン制音声対話' : 'Turn-based Voice'}</span>
                    )}
                  </div>
                  {!collapsed && (
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      {uiLanguage === 'ja'
                        ? '英語または日本語で話すと、TRON AIが音声を聞き取り、文字起こしをしてから音声で回答します。'
                        : 'Speak in English or Japanese. TRON AI captures your speech, transcribes it, then replies with voice.'}
                    </p>
                  )}
                </div>

                {!collapsed && (
                  <div className="px-2.5 py-2 text-[11px] text-slate-400 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
                    <span>{uiLanguage === 'ja' ? 'マイク準備完了' : 'Microphone ready'}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= 3. SUPPORT / PROFILE SIDEBAR — core feature shortcuts ================= */}
          {isSupportMode && (
            <div className="space-y-4">
              <div>
                {!collapsed && (
                  <div className="px-2.5 pb-1.5 text-[10px] font-bold font-mono tracking-wider text-slate-400 uppercase">
                    {uiLanguage === 'ja' ? '主要機能' : 'Core Features'}
                  </div>
                )}
                <div className="space-y-0.5">
                  {[
                    {
                      title: uiLanguage === 'ja' ? 'AIチャット' : 'AI Chat',
                      path: '/chat',
                      icon: <MessageCircle className="w-4 h-4 text-blue-600" />,
                    },
                    {
                      title: uiLanguage === 'ja' ? 'AI音声' : 'AI Voice',
                      path: '/voice',
                      icon: <Mic className="w-4 h-4 text-cyan-600" />,
                    },
                    {
                      title: uiLanguage === 'ja' ? '面接練習' : 'Interview Practice',
                      path: '/career/interview',
                      icon: <Sparkles className="w-4 h-4 text-blue-500" />,
                    },
                    {
                      title: uiLanguage === 'ja' ? '履歴書ビルダー' : 'CV Builder',
                      path: '/career/cv-builder',
                      icon: <FileText className="w-4 h-4 text-purple-500" />,
                    },
                    {
                      title: uiLanguage === 'ja' ? 'プロフィール' : 'Profile',
                      path: '/profile',
                      icon: <User className="w-4 h-4 text-slate-500" />,
                    },
                  ].map((item) => {
                    const isActive = location.pathname.startsWith(item.path);

                    return (
                      <Link
                        key={item.path}
                        to={item.path}
                        onClick={handleNavClick}
                        className={`
                          flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all
                          ${isActive
                            ? 'bg-blue-500/10 text-blue-600 border border-blue-200/50 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-blue-50/40'
                          }
                          ${collapsed ? 'justify-center px-0' : ''}
                        `}
                        title={collapsed ? item.title : undefined}
                      >
                        <span className={isActive ? 'text-blue-600' : 'text-slate-400'}>
                          {item.icon}
                        </span>
                        {!collapsed && <span>{item.title}</span>}
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ================= 4. CAREER SIDEBAR — Interview / CV / Profile only ================= */}
          {isCareerMode && (
            <div>
              {!collapsed && (
                <div className="px-2.5 pb-1.5 text-[10px] font-bold font-mono tracking-wider text-slate-400 uppercase">
                  {uiLanguage === 'ja' ? '面接 & 履歴書' : 'Interview & CV'}
                </div>
              )}
              <div className="space-y-0.5">
                {[
                  {
                    title: uiLanguage === 'ja' ? '概要' : 'Overview',
                    path: '/career',
                    exact: true,
                    icon: <Briefcase className="w-4 h-4 text-blue-600" />,
                  },
                  {
                    title: uiLanguage === 'ja' ? '面接練習' : 'Interview Practice',
                    path: '/career/interview',
                    icon: <Sparkles className="w-4 h-4 text-blue-500" />,
                  },
                  {
                    title: uiLanguage === 'ja' ? '履歴書ビルダー' : 'CV Builder',
                    path: '/career/cv-builder',
                    icon: <FileText className="w-4 h-4 text-purple-500" />,
                  },
                  {
                    title: uiLanguage === 'ja' ? '候補者プロフィール' : 'Candidate Profile',
                    path: '/career/profile',
                    icon: <User className="w-4 h-4 text-sky-600" />,
                  },
                  {
                    title: uiLanguage === 'ja' ? '面接履歴' : 'Interview History',
                    path: '/career/history',
                    icon: <History className="w-4 h-4 text-slate-500" />,
                  },
                ].map((item) => {
                  const isActive = item.exact
                    ? location.pathname === item.path
                    : location.pathname.startsWith(item.path);

                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      onClick={handleNavClick}
                      className={`
                        flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all
                        ${isActive
                          ? 'bg-blue-500/10 text-blue-600 border border-blue-200/50 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-blue-50/40'
                        }
                        ${collapsed ? 'justify-center px-0' : ''}
                      `}
                      title={collapsed ? item.title : undefined}
                    >
                      <span className={isActive ? 'text-blue-600' : 'text-slate-400'}>
                        {item.icon}
                      </span>
                      {!collapsed && <span>{item.title}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

      </div>

      {/* Fixed navigation — always visible above the account area */}
      <nav
        aria-label={uiLanguage === 'ja' ? 'メインナビゲーション' : 'Main navigation'}
        className="shrink-0 border-t border-[#E2EEF8] px-2.5 py-2 space-y-0.5"
      >
        {[
          {
            title: t.nav.home,
            path: '/',
            icon: <Compass className="w-4 h-4" />,
          },
          {
            title: t.sidebar.about,
            path: '/about',
            icon: <Info className="w-4 h-4" />,
          },
          {
            title: t.sidebar.help,
            path: '/help',
            icon: <HelpCircle className="w-4 h-4" />,
          },
          {
            title: t.sidebar.settings,
            path: '/settings',
            icon: <Settings className="w-4 h-4" />,
          },
          ...((user?.role === 'ADMIN' || user?.role === 'OWNER')
            ? [
              {
                title: t.sidebar.admin,
                path: '/admin',
                icon: <Shield className="w-4 h-4" />,
              },
            ]
            : []),
        ].map((item) => {
          const isActive = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              onClick={handleNavClick}
              className={`
                flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all
                ${isActive
                  ? 'bg-blue-500/10 text-blue-600 font-semibold'
                  : 'text-slate-500 hover:text-blue-600 hover:bg-blue-50/60'
                }
                ${collapsed ? 'justify-center px-0' : ''}
              `}
              title={collapsed ? item.title : undefined}
            >
              <span className={isActive ? 'text-blue-600' : 'text-slate-400'}>{item.icon}</span>
              {!collapsed && <span>{item.title}</span>}
            </Link>
          );
        })}
      </nav>

      {/* Bottom Section: Auth or User Profile */}
      <div className="p-3.5 border-t border-blue-50/80 shrink-0">
        {isAuthenticated && user ? (
          <div className={`flex items-center ${collapsed ? 'justify-center' : 'justify-between gap-3'}`}>
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-cyan-400 to-blue-600 text-white flex items-center justify-center font-bold text-xs shadow-sm shrink-0">
                {user.name.charAt(0).toUpperCase()}
              </div>
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-slate-800 truncate">{user.name}</div>
                  <div
                    className={`text-[10px] font-medium truncate ${
                      hasExhaustedChatAllowance ? 'text-red-500' : 'text-blue-600'
                    }`}
                    title={chatUsageTitle}
                  >
                    {chatUsageLabel}
                  </div>
                  {hasFiniteChatAllowance && (
                    <div
                      className="mt-1 h-1 w-full rounded-full bg-slate-200 overflow-hidden"
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={chatUsage.limit ?? 0}
                      aria-valuenow={chatUsage.remaining ?? 0}
                      aria-label={chatUsageLabel}
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          hasExhaustedChatAllowance ? 'bg-red-400' : 'bg-[#008CFF]'
                        }`}
                        style={{
                          width: `${Math.round(
                            ((chatUsage.remaining ?? 0) / Math.max(1, chatUsage.limit ?? 1)) * 100
                          )}%`,
                        }}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
            {!collapsed && (
              <button
                onClick={logout}
                className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors"
                title={t.sidebar.logout}
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ) : (
          <div>
            {!collapsed ? (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  to="/auth?mode=signin"
                  onClick={handleNavClick}
                  className="px-2.5 py-1.5 text-center text-xs font-semibold rounded-xl bg-white border border-[#E2EEF8] text-slate-700 hover:bg-blue-50/60 hover:text-blue-600 shadow-2xs transition-all"
                >
                  {t.auth.signInBtn}
                </Link>
                <Link
                  to="/auth?mode=signup"
                  onClick={handleNavClick}
                  className="px-2.5 py-1.5 text-center text-xs font-semibold rounded-xl bg-gradient-to-r from-[#008CFF] to-[#0066FF] text-white hover:brightness-105 shadow-2xs shadow-blue-500/20 transition-all"
                >
                  {t.auth.signUpBtn}
                </Link>
              </div>
            ) : (
              <Link
                to="/auth?mode=signin"
                onClick={handleNavClick}
                className="flex items-center justify-center p-2 rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors"
                title={t.auth.signInBtn}
              >
                <User className="w-4 h-4" />
              </Link>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
