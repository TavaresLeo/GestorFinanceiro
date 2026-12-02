import { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { MonthProvider } from './hooks/useMonth';
import { OfflineSyncProvider } from './hooks/useOfflineSync';
import { ToastProvider } from './hooks/useToast';
import { AppShell, type AppView } from './components/layout/AppShell';
import { LockPage } from './pages/LockPage';
import { DashboardPage } from './pages/DashboardPage';
import { CardsPage } from './pages/CardsPage';
import { ReportPage } from './pages/ReportPage';
import { InvestmentsPage } from './pages/InvestmentsPage';
import { NewsPage } from './pages/NewsPage';

const VIEW_TO_PATH: Record<AppView, string> = {
  overview: '/',
  cards: '/cartoes',
  report: '/relatorio',
  investments: '/investimentos',
  news: '/noticias',
};

function resolveViewFromPath(pathname: string): AppView {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  switch (normalized) {
    case '/cartoes':
      return 'cards';
    case '/relatorio':
      return 'report';
    case '/investimentos':
      return 'investments';
    case '/noticias':
      return 'news';
    case '/visao-geral':
    case '/':
    default:
      return 'overview';
  }
}

/** Decide entre splash, tela de PIN e app desbloqueado. */
function Root() {
  const { status } = useAuth();
  const [view, setView] = useState<AppView>(() =>
    typeof window === 'undefined' ? 'overview' : resolveViewFromPath(window.location.pathname),
  );

  const handleViewChange = useCallback((nextView: AppView) => {
    setView(nextView);
    if (typeof window === 'undefined') return;
    const targetPath = VIEW_TO_PATH[nextView];
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ view: nextView }, '', targetPath);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      setView(resolveViewFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  if (status === 'checking') {
    return (
      <div className="flex min-h-full items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <span className="h-9 w-9 animate-spin rounded-full border border-[#FFBE5A]/20 border-t-[#E3D9CC]" />
          <p className="text-[11px] uppercase tracking-[0.22em] text-muted">Verificando sessão</p>
        </div>
      </div>
    );
  }

  if (status === 'locked') {
    return <LockPage />;
  }

  return (
    <AppShell view={view} onViewChange={handleViewChange}>
      {view === 'overview' ? <DashboardPage /> : null}
      {view === 'cards' ? <CardsPage /> : null}
      {view === 'report' ? <ReportPage /> : null}
      {view === 'investments' ? <InvestmentsPage /> : null}
      {view === 'news' ? <NewsPage /> : null}
    </AppShell>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <OfflineSyncProvider>
          <MonthProvider>
            <Root />
          </MonthProvider>
        </OfflineSyncProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
