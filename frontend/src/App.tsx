import { useState } from 'react';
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

/** Decide entre splash, tela de PIN e app desbloqueado. */
function Root() {
  const { status } = useAuth();
  const [view, setView] = useState<AppView>('overview');

  if (status === 'checking') {
    return (
      <div className="flex min-h-full items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <span className="h-9 w-9 animate-spin rounded-full border border-emerald-500/20 border-t-emerald-400" />
          <p className="text-[11px] uppercase tracking-[0.22em] text-muted">Verificando sessão</p>
        </div>
      </div>
    );
  }

  if (status === 'locked') {
    return <LockPage />;
  }

  return (
    <AppShell view={view} onViewChange={setView}>
      {view === 'overview' ? <DashboardPage /> : null}
      {view === 'cards' ? <CardsPage /> : null}
      {view === 'report' ? <ReportPage /> : null}
      {view === 'investments' ? <InvestmentsPage /> : null}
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
