import type { ReactNode } from 'react';
import type { ComponentType, SVGProps } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { cn } from '../../lib/cn';
import { ChartIcon, CreditCardIcon, LockIcon, TrendingUpIcon, WalletIcon } from '../ui/icons';
import { MonthSelector } from './MonthSelector';
import { SyncBanner } from './SyncBanner';

export type AppView = 'overview' | 'cards' | 'report' | 'investments';

type NavItem = {
  view: AppView;
  label: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
};

const NAV_ITEMS: NavItem[] = [
  { view: 'overview', label: 'Visão geral', Icon: WalletIcon },
  { view: 'cards', label: 'Cartões', Icon: CreditCardIcon },
  { view: 'report', label: 'Relatório', Icon: ChartIcon },
  { view: 'investments', label: 'Investimentos', Icon: TrendingUpIcon },
];

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="icon-halo flex h-9 w-9 items-center justify-center rounded-2xl text-emerald-300">
        <WalletIcon className="h-[18px] w-[18px]" />
      </span>
      <div>
        <p className="text-[9px] uppercase leading-none tracking-[0.28em] text-emerald-400/70">
          Local · Privado
        </p>
        <p className="mt-1 text-sm font-bold leading-none tracking-tight text-mint-50">Finanças</p>
      </div>
    </div>
  );
}

/** Navegação do desktop: pílulas de vidro com o item ativo em verde-menta. */
function SideNavButton({ item, active, onClick }: { item: NavItem; active: boolean; onClick: () => void }) {
  const { Icon } = item;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold tracking-tight transition duration-200',
        active
          ? 'bg-emerald-500/15 text-emerald-300 shadow-[inset_0_0_0_1px_rgba(52,211,153,0.25),0_0_24px_-10px_rgba(52,211,153,0.8)]'
          : 'text-muted hover:text-mint-100',
      )}
    >
      <Icon className="h-4 w-4" />
      {item.label}
    </button>
  );
}

/** Navegação inferior flutuante (mobile): vidro fosco intenso. */
function BottomNavButton({
  item,
  active,
  onClick,
}: {
  item: NavItem;
  active: boolean;
  onClick: () => void;
}) {
  const { Icon } = item;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group relative flex flex-1 flex-col items-center gap-1 rounded-2xl py-1.5 text-[10px] font-medium transition duration-200',
        active ? 'text-emerald-300' : 'text-muted active:text-mint-100',
      )}
    >
      <span
        className={cn(
          'flex h-9 w-9 items-center justify-center rounded-xl transition duration-300',
          active
            ? 'bg-emerald-500/15 shadow-[0_0_22px_-6px_rgba(52,211,153,0.85)]'
            : 'group-active:bg-white/[0.04]',
        )}
      >
        <Icon className="h-5 w-5" />
      </span>
      {item.label}
      {active ? (
        <span className="absolute -top-[7px] h-[3px] w-7 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.9)]" />
      ) : null}
    </button>
  );
}

/** Shell responsivo: barra flutuante no mobile, header centralizado no desktop. */
export function AppShell({
  view,
  onViewChange,
  children,
}: {
  view: AppView;
  onViewChange: (view: AppView) => void;
  children: ReactNode;
}) {
  const { logout } = useAuth();

  return (
    <div className="relative min-h-full">
      {/* Plano de fundo atmosférico fixo (100% offline, SVG/CSS puro) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#050E0C]"
      >
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% -5%, rgba(52, 211, 153, 0.14), transparent 55%), radial-gradient(circle at 85% 15%, rgba(251, 191, 36, 0.06), transparent 45%), radial-gradient(circle at 50% 105%, rgba(16, 185, 129, 0.08), transparent 55%)',
          }}
        />
        <svg
          className="h-full w-full opacity-[0.07]"
          xmlns="http://www.w3.org/2000/svg"
          preserveAspectRatio="none"
        >
          <defs>
            <pattern id="market-grid" width="120" height="120" patternUnits="userSpaceOnUse">
              <path
                d="M 120 0 L 0 0 0 120"
                fill="none"
                stroke="#34D399"
                strokeWidth="0.5"
                strokeOpacity="0.35"
              />
              {/* Candlesticks minimalistas */}
              <line x1="24" y1="22" x2="24" y2="54" stroke="#34D399" strokeWidth="1" />
              <rect x="20" y="28" width="8" height="16" rx="1" fill="#34D399" fillOpacity="0.55" />
              <line x1="56" y1="42" x2="56" y2="78" stroke="#FB7185" strokeWidth="1" />
              <rect x="52" y="48" width="8" height="20" rx="1" fill="#FB7185" fillOpacity="0.45" />
              <line x1="88" y1="18" x2="88" y2="56" stroke="#34D399" strokeWidth="1" />
              <rect x="84" y="24" width="8" height="22" rx="1" fill="#34D399" fillOpacity="0.55" />
              <path
                d="M0 95 Q 30 78, 60 88 T 120 72"
                fill="none"
                stroke="#FBBF24"
                strokeWidth="1"
                strokeOpacity="0.45"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#market-grid)" />
        </svg>
      </div>

      {/* Cabeçalho: seletor global de mês sempre acessível */}
      <header className="sticky top-0 z-20 border-b border-emerald-500/10 bg-midnight/75 backdrop-blur-xl">
        <div className="mx-auto w-full max-w-[1880px] px-4 pt-3 sm:px-6 lg:px-8 md:py-3">
          {/* Mobile */}
          <div className="flex items-center justify-between md:hidden">
            <Brand />
            <button
              type="button"
              onClick={() => void logout()}
              aria-label="Bloquear aplicativo"
              className="rounded-full border border-white/10 bg-white/[0.03] p-2.5 text-muted transition hover:border-emerald-400/30 hover:text-mint-100"
            >
              <LockIcon className="h-4 w-4" />
            </button>
          </div>

          {/* Desktop */}
          <div className="hidden items-center gap-4 md:flex">
            <Brand />

            <nav
              className="ml-3 flex items-center gap-1 rounded-full border border-emerald-500/10 bg-white/[0.02] p-1"
              aria-label="Navegação principal"
            >
              {NAV_ITEMS.map((item) => (
                <SideNavButton
                  key={item.view}
                  item={item}
                  active={view === item.view}
                  onClick={() => onViewChange(item.view)}
                />
              ))}
            </nav>

            <div className="ml-auto w-64">
              <MonthSelector />
            </div>

            <button
              type="button"
              onClick={() => void logout()}
              aria-label="Bloquear aplicativo"
              className="rounded-full border border-white/10 bg-white/[0.03] p-2.5 text-muted transition hover:border-emerald-400/30 hover:text-mint-100"
            >
              <LockIcon className="h-4 w-4" />
            </button>
          </div>

          {/* Seletor de mês (mobile) */}
          <div className="mt-3 pb-2.5 md:hidden">
            <MonthSelector />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1880px] px-4 pb-32 pt-5 sm:px-6 lg:px-8 md:pb-12">
        <SyncBanner />
        {children}
      </main>

      {/* Barra inferior flutuante (mobile) */}
      <nav
        aria-label="Navegação principal"
        className="fixed inset-x-3 bottom-3 z-30 md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="flex items-stretch gap-1 rounded-[1.75rem] border border-emerald-500/15 bg-[#081411]/85 p-1.5 shadow-2xl shadow-black/60 backdrop-blur-xl">
          {NAV_ITEMS.map((item) => (
            <BottomNavButton
              key={item.view}
              item={item}
              active={view === item.view}
              onClick={() => onViewChange(item.view)}
            />
          ))}
        </div>
      </nav>
    </div>
  );
}
