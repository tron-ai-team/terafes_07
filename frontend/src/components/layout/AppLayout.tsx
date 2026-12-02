import { Suspense, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { ToastContainer } from '../common/ToastContainer';
import { Modal } from '../common/Modal';
import { UltraLimitModal } from '../common/UltraLimitModal';
import { AdvancedAiSettingsModal } from '../settings/AdvancedAiSettingsModal';
import { UsageProvider } from '../usage/Usage';

export function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const shellRef = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  const { uiLocale } = useApp();
  const ja = uiLocale === 'ja';
  const chat = pathname === '/chat' || pathname.startsWith('/chat/');

  useEffect(() => { setMobileOpen(false); }, [pathname]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 768px)');
    const closeOnDesktop = () => { if (desktop.matches) setMobileOpen(false); };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  useEffect(() => {
    const shell = shellRef.current;
    const viewport = window.visualViewport;
    if (!chat || !shell || !viewport) return;
    const fit = () => {
      if (viewport.scale === 1) shell.style.setProperty('--tron-viewport-height', viewport.height + 'px');
    };
    fit();
    viewport.addEventListener('resize', fit);
    return () => {
      viewport.removeEventListener('resize', fit);
      shell.style.removeProperty('--tron-viewport-height');
    };
  }, [chat]);

  return (
    <UsageProvider>
      <div ref={shellRef} className="tron-shell flex">
        <a href="#main-content" className="tron-skip">{ja ? '本文へ移動' : 'Skip to content'}</a>
        <aside className={`hidden shrink-0 md:block ${collapsed ? 'w-[4.75rem]' : 'w-60 xl:w-64'}`}>
          <Sidebar collapsed={collapsed} onCollapse={() => setCollapsed(!collapsed)} />
        </aside>
        {mobileOpen && <Modal label={ja ? 'ナビゲーション' : 'Navigation'}
          className="tron-drawer" onClose={() => setMobileOpen(false)}>
          <Sidebar onClose={() => setMobileOpen(false)} />
        </Modal>}
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          <TopBar onToggleMobileSidebar={() => setMobileOpen(true)} mobileOpen={mobileOpen} />
          <main id="main-content" tabIndex={-1}
            className={`flex min-h-0 min-w-0 flex-1 flex-col px-3 sm:px-5 lg:px-8 ${chat ? 'tron-chat-main overflow-hidden' : 'overflow-y-auto'} tron-main`}>
            <Suspense fallback={<p role="status" className="p-4 text-sm text-tron-muted">{ja ? '読み込み中…' : 'Loading…'}</p>}>
              <Outlet />
            </Suspense>
          </main>
        </div>
        <UltraLimitModal />
        <AdvancedAiSettingsModal />
        <ToastContainer />
      </div>
    </UsageProvider>
  );
}
