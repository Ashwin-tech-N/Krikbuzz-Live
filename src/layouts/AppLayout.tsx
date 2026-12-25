import { Outlet } from 'react-router-dom';
import { Footer } from '../components/layout/Footer';
import { MobileBottomNav } from '../components/navigation/MobileBottomNav';
import { TopNav } from '../components/navigation/TopNav';
import { OfflineStatusBar } from '../components/pwa/OfflineStatusBar';

export function AppLayout() {
  return (
    <div className="min-h-dvh flex flex-col bg-kb-bg text-kb-text">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:bg-kb-accent focus:text-white focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>
      <TopNav />
      <OfflineStatusBar />
      <main id="main-content" className="flex-1 w-full pb-14 md:pb-0">
        <Outlet />
      </main>
      <Footer />
      <MobileBottomNav />
    </div>
  );
}
