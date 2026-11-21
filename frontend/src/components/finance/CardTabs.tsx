import { cn } from '../../lib/cn';
import type { Card } from '../../types/api';
import { PlusIcon } from '../ui/icons';

type CardTabsProps = {
  cards: Card[];
  selectedId: number | null;
  onSelect: (cardId: number) => void;
  onNewCard: () => void;
};

/** Abas dinâmicas: uma por cartão, na cor do cartão. */
export function CardTabs({ cards, selectedId, onSelect, onNewCard }: CardTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Cartões de crédito"
      className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 pb-1"
    >
      {cards.map((card) => {
        const active = card.id === selectedId;
        return (
          <button
            key={card.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(card.id)}
            className={cn(
              'flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold tracking-tight transition duration-200',
              active
                ? 'border-emerald-400/40 bg-emerald-500/15 text-mint-50 shadow-[0_0_26px_-12px_rgba(52,211,153,0.9)]'
                : 'border-emerald-500/10 bg-white/[0.02] text-muted hover:border-emerald-500/25 hover:text-mint-100',
            )}
          >
            <span
              className="h-2.5 w-2.5 rounded-full ring-2 ring-white/10"
              style={{ backgroundColor: card.color }}
              aria-hidden="true"
            />
            {card.name}
          </button>
        );
      })}

      <button
        type="button"
        onClick={onNewCard}
        className="flex shrink-0 items-center gap-1.5 rounded-full border border-dashed border-emerald-500/25 px-4 py-2 text-xs font-semibold text-muted transition hover:border-emerald-400/50 hover:bg-emerald-500/5 hover:text-emerald-300"
      >
        <PlusIcon className="h-3.5 w-3.5" />
        Novo cartão
      </button>
    </div>
  );
}
