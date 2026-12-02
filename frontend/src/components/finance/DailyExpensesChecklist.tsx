import { useCallback, useEffect, useState } from 'react';
import { useApiResource } from '../../hooks/useApiResource';
import { useToast } from '../../hooks/useToast';
import { cn } from '../../lib/cn';
import { formatBRL } from '../../lib/money';
import { errorMessage } from '../../services/api';
import { cardsService } from '../../services/cards.service';
import { dailyExpensesService } from '../../services/daily-expenses.service';
import type {
  Card,
  DailyExpenseItem,
  DailyExpensesTodayResponse,
  DailyPaymentMethod,
} from '../../types/api';
import { Button } from '../ui/Button';
import { MoneyInput } from '../ui/MoneyInput';
import { Surface } from '../ui/Surface';
import { CheckIcon, PlusIcon, TrashIcon } from '../ui/icons';

const METHOD_LABELS: Record<DailyPaymentMethod, string> = {
  pix: 'Pix',
  dinheiro: 'Dinheiro',
  debito: 'Débito',
  credito: 'Crédito',
};

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function formatPaymentBadge(item: DailyExpenseItem): string {
  const base = METHOD_LABELS[item.paymentMethod];
  if ((item.paymentMethod === 'credito' || item.paymentMethod === 'debito') && item.cardName) {
    return `${base} • ${item.cardName}`;
  }
  return base;
}

export function DailyExpensesChecklist({
  onConsolidated,
}: {
  onConsolidated: () => void;
}) {
  const { show } = useToast();

  const loadToday = useCallback((signal: AbortSignal) => dailyExpensesService.getToday(signal), []);
  const { data, loading, reload } = useApiResource<DailyExpensesTodayResponse>(loadToday, []);

  const [cards, setCards] = useState<Card[]>([]);
  const [description, setDescription] = useState('');
  const [amountCents, setAmountCents] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<DailyPaymentMethod>('pix');
  const [cardId, setCardId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [consolidating, setConsolidating] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    cardsService
      .list(controller.signal)
      .then((res) => {
        setCards(res.items);
        if (res.items.length > 0) {
          setCardId((prev) => prev || String(res.items[0]!.id));
        }
      })
      .catch(() => {
        // Cartões opcionais caso offline.
      });
    return () => controller.abort();
  }, []);

  const needsCard = paymentMethod === 'credito' || paymentMethod === 'debito';

  async function handleAdd(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = description.trim();
    if (!trimmed) {
      show('Informe a descrição do gasto.', 'error');
      return;
    }
    if (amountCents <= 0) {
      show('Informe um valor maior que zero.', 'error');
      return;
    }
    if (paymentMethod === 'credito' && !cardId) {
      show('Selecione o cartão de crédito utilizado.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await dailyExpensesService.create({
        description: trimmed,
        amountCents,
        paymentMethod,
        cardId: needsCard && cardId ? cardId : null,
      });
      setDescription('');
      setAmountCents(0);
      reload();
      show('Gasto adicionado ao checklist do dia.', 'success');
    } catch (error) {
      show(errorMessage(error), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggle(item: DailyExpenseItem) {
    try {
      await dailyExpensesService.toggle(item.id);
      reload();
    } catch (error) {
      show(errorMessage(error), 'error');
    }
  }

  async function handleDelete(item: DailyExpenseItem) {
    try {
      await dailyExpensesService.remove(item.id);
      reload();
      show('Item removido do checklist.', 'info');
    } catch (error) {
      show(errorMessage(error), 'error');
    }
  }

  async function handleConsolidate() {
    setConsolidating(true);
    try {
      const res = await dailyExpensesService.consolidateNow();
      setConfirmClose(false);
      reload();
      onConsolidated();
      show(
        res.consolidatedCount === 1
          ? '1 gasto consolidado em Despesas/Cartões.'
          : `${res.consolidatedCount} gastos consolidados em Despesas/Cartões.`,
        'success',
      );
    } catch (error) {
      show(errorMessage(error), 'error');
    } finally {
      setConsolidating(false);
    }
  }

  const items = data?.items ?? [];
  const totalTodayCents = data?.totalTodayCents ?? 0;

  return (
    <Surface interactive className="p-4">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
              Gastos Diários (Checklist)
            </h2>
            <span className="badge border border-[#FFBE5A]/25 bg-[#FFB52E]/10 text-[#FFD580] tabular">
              {data?.today ?? 'Hoje'} · 00:01 – 23:59
            </span>
          </div>
          <p className="mt-1.5 text-lg font-bold text-[var(--text-primary)] tabular">
            {formatBRL(totalTodayCents)}
            <span className="ml-1.5 text-[11px] font-normal text-[var(--text-muted)]">
              acumulado hoje
            </span>
          </p>
        </div>

        {items.length > 0 ? (
          confirmClose ? (
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                onClick={() => void handleConsolidate()}
                disabled={consolidating}
              >
                {consolidating ? 'Enviando…' : 'Confirmar'}
              </Button>
              <Button
                size="sm"
                variant="quiet"
                onClick={() => setConfirmClose(false)}
                disabled={consolidating}
              >
                Cancelar
              </Button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClose(true)}
              className="rounded-xl border border-[#FFBE5A]/20 bg-[#2D2014]/75 px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-primary)] transition hover:bg-[#3A2919]/80"
            >
              Encerrar dia ↗
            </button>
          )
        ) : null}
      </div>

      {/* Formulário Compacto */}
      <form onSubmit={(e) => void handleAdd(e)} className="mt-3 space-y-2">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ex.: Almoço, Uber, Mercado..."
            className="input py-2 text-xs sm:col-span-7"
          />
          <MoneyInput
            value={amountCents}
            onChange={setAmountCents}
            className="py-2 text-sm sm:col-span-5"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Forma de pagamento"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as DailyPaymentMethod)}
            className="input flex-1 py-2 text-xs"
          >
            <option value="pix">Pix</option>
            <option value="dinheiro">Dinheiro</option>
            <option value="debito">Débito</option>
            <option value="credito">Crédito</option>
          </select>

          {needsCard ? (
            <select
              aria-label="Cartão utilizado"
              value={cardId}
              onChange={(e) => setCardId(e.target.value)}
              className="input flex-1 py-2 text-xs"
            >
              {cards.length === 0 ? (
                <option value="">Nenhum cartão cadastrado</option>
              ) : (
                cards.map((card) => (
                  <option key={card.id} value={String(card.id)}>
                    {card.name}
                  </option>
                ))
              )}
            </select>
          ) : null}

          <Button type="submit" size="sm" disabled={submitting} className="shrink-0">
            <PlusIcon className="h-3.5 w-3.5" />
            Adicionar
          </Button>
        </div>
      </form>

      {/* Lista To-Do */}
      <div className="mt-3 max-h-[260px] divide-y divide-[#E3D9CC]/15 overflow-y-auto pr-0.5">
        {loading && !data ? (
          <p className="py-4 text-center text-xs text-[var(--text-muted)]">Carregando checklist...</p>
        ) : items.length === 0 ? (
          <p className="py-4 text-center text-xs text-[var(--text-muted)]">
            Nenhum gasto rápido registrado hoje.
          </p>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2 py-2"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleToggle(item)}
                  aria-label={item.checked ? 'Desmarcar gasto' : 'Marcar gasto como conferido'}
                  className={cn(
                    'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition',
                    item.checked
                      ? 'border-white bg-gradient-to-r from-[#FFB52E] to-[#F59E0B] text-[#0B0907]'
                      : 'border-[#E3D9CC]/35 bg-transparent text-transparent hover:border-white',
                  )}
                >
                  <CheckIcon className="h-3.5 w-3.5" strokeWidth={2.4} />
                </button>

                <div className="min-w-0">
                  <p
                    className={cn(
                      'truncate text-xs font-medium',
                      item.checked ? 'text-[var(--text-muted)] line-through' : 'text-[var(--text-primary)]',
                    )}
                  >
                    {item.description}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                    <span className="badge border border-[#FFBE5A]/20 bg-[#17120D]/80 px-1.5 py-0 text-[9px] text-[var(--text-primary)]">
                      {formatPaymentBadge(item)}
                    </span>
                    <span className="tabular">{formatTime(item.createdAt)}</span>
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span className="text-xs font-semibold text-[var(--text-primary)] tabular">
                  {formatBRL(item.amountCents)}
                </span>
                <button
                  type="button"
                  onClick={() => void handleDelete(item)}
                  aria-label="Excluir gasto"
                  className="rounded-lg p-1 text-[var(--text-muted)] transition hover:bg-coral-500/15 hover:text-[#F47791]"
                >
                  <TrashIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <p className="mt-3 border-t border-[#FFBE5A]/20 pt-2.5 text-[10px] leading-relaxed text-[var(--text-muted)]">
        Às 00:00 os itens são enviados automaticamente para Despesas e para a fatura do cartão vinculado.
      </p>
    </Surface>
  );
}
