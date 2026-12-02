import type { ReactNode } from 'react';
import type { ComponentType, SVGProps } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { cn } from '../../lib/cn';
import {
  ChartIcon,
  CreditCardIcon,
  LockIcon,
  NewspaperIcon,
  TrendingUpIcon,
  WalletIcon,
} from '../ui/icons';
import { MonthSelector } from './MonthSelector';
import { SyncBanner } from './SyncBanner';
import { AureusChatDrawer } from '../copilot/AureusChatDrawer';

export type AppView = 'overview' | 'cards' | 'report' | 'investments' | 'news';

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
  { view: 'news', label: 'Notícias', Icon: NewspaperIcon },
];

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FFD580] via-[#FFB52E] to-[#F59E0B] text-[#0B0907] shadow-[0_6px_18px_-4px_rgba(255,181,46,0.4)]">
        <WalletIcon className="h-[18px] w-[18px]" />
      </span>
      <div>
        <p className="text-[9px] uppercase leading-none tracking-[0.28em] text-[#FFD580]/80">
          Private · Local
        </p>
        <p className="mt-1 text-sm font-bold leading-none tracking-tight text-[#F5F0E8]">
          Finanças
        </p>
      </div>
    </div>
  );
}

/** Navegação do desktop: vidro Âmbar Elegante com item ativo em âmbar. */
function SideNavButton({ item, active, onClick }: { item: NavItem; active: boolean; onClick: () => void }) {
  const { Icon } = item;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex items-center gap-2 rounded-full px-3.5 py-2 text-xs tracking-tight transition-all duration-200',
        active
          ? 'bg-gradient-to-r from-[#FFB52E] to-[#F59E0B] font-semibold text-[#0B0907] shadow-[0_4px_14px_rgba(255,181,46,0.3)]'
          : 'font-medium text-[#A9A198] hover:text-[#F5F0E8]',
      )}
    >
      <Icon className="h-4 w-4" />
      {item.label}
    </button>
  );
}

/** Navegação inferior flutuante (mobile): glassmorfismo escuro com destaque âmbar. */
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
        'group relative flex flex-1 flex-col items-center gap-1 rounded-2xl py-1.5 text-[10px] font-medium transition-all duration-200',
        active ? 'text-[#FFB52E]' : 'text-[#A9A198] active:text-[#F5F0E8]',
      )}
    >
      <span
        className={cn(
          'flex h-9 w-9 items-center justify-center rounded-xl transition duration-200',
          active
            ? 'bg-[#FFB52E]/18 text-[#FFB52E] ring-1 ring-[#FFB52E]/35 shadow-[0_4px_14px_-4px_rgba(255,181,46,0.45)]'
            : 'group-active:bg-[#FFB52E]/10',
        )}
      >
        <Icon className="h-5 w-5" />
      </span>
      {item.label}
      {active ? (
        <span className="absolute -top-[7px] h-[3px] w-7 rounded-full bg-[#FFB52E] shadow-[0_0_10px_rgba(255,181,46,0.75)]" />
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
      {/* Cabeçalho: seletor global de mês sempre acessível */}
      <header className="sticky top-0 z-20 border-b border-[#FFBE5A]/15 bg-[#0B0907]/75 backdrop-blur-xl">
        <div className="mx-auto w-full max-w-[1880px] px-4 pt-3 sm:px-6 lg:px-8 md:py-3">
          {/* Mobile */}
          <div className="flex items-center justify-between md:hidden">
            <Brand />
            <button
              type="button"
              onClick={() => void logout()}
              aria-label="Bloquear aplicativo"
              className="rounded-full border border-[#FFBE5A]/20 bg-[#2D2014]/75 p-2.5 text-[#A9A198] backdrop-blur-md transition-all duration-200 hover:border-[#FFB52E]/45 hover:bg-[#3A2919]/80 hover:text-[#FFD580]"
            >
              <LockIcon className="h-4 w-4" />
            </button>
          </div>

          {/* Desktop */}
          <div className="hidden items-center gap-4 md:flex">
            <Brand />

            <nav
              className="ml-3 flex items-center gap-1 rounded-full border border-[#FFBE5A]/20 bg-[#2D2014]/75 p-1 backdrop-blur-md"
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
              className="rounded-full border border-[#FFBE5A]/20 bg-[#2D2014]/75 p-2.5 text-[#A9A198] backdrop-blur-md transition-all duration-200 hover:border-[#FFB52E]/45 hover:bg-[#3A2919]/80 hover:text-[#FFD580]"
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
        <div className="flex items-stretch gap-1 rounded-[1.75rem] border border-[#FFBE5A]/20 bg-[#17120D]/85 p-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.05)] backdrop-blur-xl">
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

      <AureusChatDrawer />
    </div>
  );
}
