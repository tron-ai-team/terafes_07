import { Link, NavLink, useLocation } from 'react-router-dom';
import { BookOpen, ChevronDown, ChevronsLeft, ChevronsRight, CircleHelp, FileText, History, House,
  Info, LogOut, MessageCircle, Mic, Plus, Settings, Shield, Trash2, User, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Popover } from '../common/Popover';
import { TronLogo } from '../common/TronLogo';
import { UsageSummary, useUsage } from '../usage/Usage';

export function Sidebar({ collapsed = false, onCollapse, onClose }: {
  collapsed?: boolean;
  onCollapse?: () => void;
  onClose?: () => void;
}) {
  const { t, user, logout, uiLocale, isLoadingAuth, chatSessions, activeChatId, createNewChat, selectChat, deleteChat } = useApp();
  const { interview, loading } = useUsage();
  const { pathname } = useLocation();
  const ja = uiLocale === 'ja';
  const inChat = pathname.startsWith('/chat');
  const profile = ja ? 'プロフィール' : 'Profile';
  const primary = [
    { to: '/chat', label: ja ? 'チャット' : 'Chat', icon: MessageCircle },
    { to: '/voice', label: ja ? '音声' : 'Voice', icon: Mic },
    { to: '/career/interview', label: ja ? '面接練習' : 'Interview', icon: BookOpen },
    { to: '/career/cv-builder', label: ja ? '履歴書ビルダー' : 'CV Builder', icon: FileText },
  ];
  const support = [
    { to: '/', label: t.nav.home, icon: House },
    { to: '/help', label: t.sidebar.help, icon: CircleHelp },
    { to: '/about', label: t.sidebar.about, icon: Info },
    { to: '/settings', label: t.sidebar.settings, icon: Settings },
    ...(user?.role === 'ADMIN' || user?.role === 'OWNER' ? [{ to: '/admin', label: t.sidebar.admin, icon: Shield }] : []),
  ];

  const leaveRoom = () => !pathname.includes('/interview/room') || window.confirm(ja
    ? '面接を中断しますか？送信済みの回答は保存されています。'
    : 'Leave this interview? Your submitted answers are saved.');
  const followLink = (event: React.MouseEvent) => {
    if (!leaveRoom()) event.preventDefault();
    else onClose?.();
  };
  const routeLink = ({ to, label, icon: Icon }: (typeof primary)[number]) => (
    <NavLink to={to} end={to === '/'} key={to} onClick={followLink} aria-label={label}
      title={collapsed ? label : undefined} className={`tron-nav-link ${collapsed ? 'justify-center' : ''}`}>
      <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
      {!collapsed && <span>{label}</span>}
    </NavLink>
  );

  const usageLabel = loading ? (ja ? '利用状況を確認中…' : 'Checking usage…')
    : !interview ? (ja ? '利用状況を取得できません' : 'Usage unavailable')
    : interview.unlimited ? (ja ? '面接 · 無制限' : 'Interviews · Unlimited')
    : ja ? `面接 · 残り ${interview.remainingSessions} / ${interview.dailyLimit} 回`
    : `Interviews · ${interview.remainingSessions} / ${interview.dailyLimit} left`;

  return (
    <div className="tron-sidebar flex h-full min-h-0 flex-col">
      <div className={`flex shrink-0 items-center gap-2 border-b border-tron-line p-3 ${collapsed ? 'flex-col' : 'justify-between'}`}>
        <Link to="/" onClick={followLink} className="flex min-w-0 items-center gap-2.5" aria-label="TRON AI">
          <TronLogo size="sm" />
          {!collapsed && <span className="truncate font-display text-lg font-bold tracking-tight">TRON AI</span>}
        </Link>
        {onCollapse && <button type="button" onClick={onCollapse} aria-expanded={!collapsed}
          className="tron-control px-2" aria-label={collapsed ? (ja ? 'サイドバーを展開' : 'Expand sidebar') : (ja ? 'サイドバーを折りたたむ' : 'Collapse sidebar')}>
          {collapsed ? <ChevronsRight size={17} aria-hidden="true" /> : <ChevronsLeft size={17} aria-hidden="true" />}
        </button>}
        {onClose && <button type="button" onClick={onClose} className="tron-control px-2"
          aria-label={ja ? 'ナビゲーションを閉じる' : 'Close navigation'}><X size={18} aria-hidden="true" /></button>}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2.5">
        <nav aria-label={ja ? 'メインナビゲーション' : 'Main navigation'} className="space-y-1">{primary.map(routeLink)}</nav>

        {user && pathname.startsWith('/career') && (
          <nav aria-label={ja ? 'キャリア' : 'Career'} className="mt-3 space-y-1 border-t border-tron-line pt-3">
            {routeLink({ to: '/career/history', label: ja ? '面接履歴' : 'Interview history', icon: History })}
            {routeLink({ to: '/career/profile', label: ja ? '候補者プロフィール' : 'Candidate profile', icon: User })}
          </nav>
        )}

        {user && inChat && (
          <section aria-label={ja ? 'チャット履歴' : 'Chat history'} className="mt-3 border-t border-tron-line pt-3">
            <button type="button" className={`tron-nav-link w-full font-semibold ${collapsed ? 'justify-center' : ''}`}
              onClick={() => { createNewChat(); onClose?.(); }} aria-label={ja ? '新規チャット' : 'New chat'}
              title={collapsed ? (ja ? '新規チャット' : 'New chat') : undefined}>
              <Plus size={18} aria-hidden="true" />{!collapsed && (ja ? '新規チャット' : 'New chat')}
            </button>
            {!collapsed && <ul className="mt-2 space-y-0.5">
              {chatSessions.filter((session) => session.messages.length > 0 || session.locked).map((session) => (
                <li key={session.id} className="flex items-center gap-1">
                  <button type="button" onClick={() => { selectChat(session.id); onClose?.(); }}
                    aria-current={activeChatId === session.id ? 'true' : undefined}
                    className="tron-nav-link min-w-0 flex-1 text-left" title={session.title}>
                    <span className="truncate">{session.title}</span>
                  </button>
                  <button type="button" className="tron-control shrink-0 px-2 text-tron-muted"
                    onClick={() => {
                      if (window.confirm(ja ? 'このチャットを削除しますか？' : 'Delete this chat?')) deleteChat(session.id);
                    }} aria-label={ja ? `${session.title} を削除` : `Delete ${session.title}`}>
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>}
          </section>
        )}
      </div>

      <nav aria-label={ja ? 'サポート' : 'Support'} className="space-y-0.5 border-t border-tron-line p-2.5">{support.map(routeLink)}</nav>
      <div className="shrink-0 border-t border-tron-line p-2.5">
        {user ? (
          <Popover label={ja ? 'アカウントメニュー' : 'Account menu'} buttonLabel={null}
            className="w-full" triggerClassName={`tron-nav-link w-full text-left ${collapsed ? 'justify-center' : ''}`}
            panelClassName="w-72" placement="top" align="left"
            trigger={<>
              <span className="sr-only">{ja ? 'アカウントメニュー' : 'Account menu'} · {collapsed ? user.name : ''}</span>
              <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-tron-selected font-semibold text-tron-ink-accent">
                {user.name.charAt(0).toUpperCase()}
              </span>
              {!collapsed && <><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{user.name}</span>
                <span className="block text-xs text-tron-muted">{usageLabel}</span></span>
                <ChevronDown size={15} className="shrink-0" aria-hidden="true" /></>}
            </>}>
            {(close) => <>
              <div className="border-b border-tron-line p-2.5">
                <p className="break-words font-semibold">{user.name}</p>
                <p className="break-all text-sm text-tron-muted">{user.email}</p>
              </div>
              <div className="border-b border-tron-line p-2.5"><UsageSummary compact /></div>
              <Link to="/profile" className="tron-option block" onClick={(event) => { close(); followLink(event); }}>{profile}</Link>
              <Link to="/settings" className="tron-option block" onClick={(event) => { close(); followLink(event); }}>{t.sidebar.settings}</Link>
              <button type="button" className="tron-option flex w-full items-center gap-2" onClick={() => { close(); onClose?.(); void logout(); }}>
                <LogOut size={16} aria-hidden="true" />{t.sidebar.logout}
              </button>
            </>}
          </Popover>
        ) : !isLoadingAuth && (
          <Link to="/auth?mode=signin" className={`tron-nav-link ${collapsed ? 'justify-center' : ''}`}
            onClick={followLink} aria-label={t.auth.signInBtn}>
            <User size={18} aria-hidden="true" />{!collapsed && t.auth.signInBtn}
          </Link>
        )}
      </div>
    </div>
  );
}
