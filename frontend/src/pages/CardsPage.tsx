import { useMemo, useState } from 'react';
import { useMonth } from '../hooks/useMonth';
import { useToast } from '../hooks/useToast';
import { useApiResource } from '../hooks/useApiResource';
import { useOfflineSync } from '../hooks/useOfflineSync';
import { errorMessage } from '../services/api';
import { cardsService, type CardPayload, type PurchasePayload } from '../services/cards.service';
import { budgetsService } from '../services/budgets.service';
import { outboxToOptimisticStatementItems } from '../lib/billing';
import { monthLabel } from '../lib/dates';
import { formatBRL } from '../lib/money';
import { CardTabs } from '../components/finance/CardTabs';
import { CardForm } from '../components/finance/CardForm';
import { PurchaseForm } from '../components/finance/PurchaseForm';
import { StatementList } from '../components/finance/StatementList';
import { CsvImportSheet } from '../components/finance/CsvImportSheet';
import { VirtualCard } from '../components/finance/VirtualCard';
import { Button } from '../components/ui/Button';
import { Sheet } from '../components/ui/Sheet';
import { Surface } from '../components/ui/Surface';
import { CheckIcon, PlusIcon, TrashIcon, UploadIcon } from '../components/ui/icons';
import type { Statement, StatementItem } from '../types/api';

/** Cartões: abas isoladas, cartão virtual, fatura do mês, pagamento e compra parcelada. */
export function CardsPage() {
  const { month } = useMonth();
  const { show } = useToast();
  const { pendingItems } = useOfflineSync();

  const cards = useApiResource((signal) => cardsService.list(signal), []);
  const cardList = cards.data?.items ?? [];
  const categorySuggestions = useApiResource((signal) => budgetsService.categories(signal), []);

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [cardFormOpen, setCardFormOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [paying, setPaying] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletingCard, setDeletingCard] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const activeId = selectedId ?? cardList[0]?.id ?? null;
  const activeCard = cardList.find((card) => card.id === activeId) ?? null;

  const statement = useApiResource(
    (signal) =>
      activeCard
        ? cardsService.statement(activeCard.id, month, signal)
        : Promise.resolve(null),
    [activeCard?.id, month],
  );

  const pendingStatementItems = useMemo(
    () =>
      activeCard
        ? outboxToOptimisticStatementItems(pendingItems, activeCard.id, month).reverse()
        : [],
    [pendingItems, activeCard, month],
  );

  const statementItems = useMemo(
    () => [...pendingStatementItems, ...(statement.data?.items ?? [])],
    [pendingStatementItems, statement.data?.items],
  );

  const totals = useMemo<Statement['totals'] | undefined>(() => {
    const baseTotals = statement.data?.totals;
    const pendingExtraCents = pendingStatementItems.reduce((sum, item) => sum + item.amountCents, 0);
    if (!baseTotals && pendingStatementItems.length === 0) return undefined;
    return {
      totalCents: (baseTotals?.totalCents ?? 0) + pendingExtraCents,
      paidCents: baseTotals?.paidCents ?? 0,
      pendingCents: (baseTotals?.pendingCents ?? 0) + pendingExtraCents,
      entries: (baseTotals?.entries ?? 0) + pendingStatementItems.length,
    };
  }, [statement.data?.totals, pendingStatementItems]);

  async function handleCreateCard(payload: CardPayload) {
    setSubmitting(true);
    try {
      const card = await cardsService.create(payload);
      show(`Cartão ${card.name} criado.`, 'success');
      setCardFormOpen(false);
      cards.reload();
      setSelectedId(card.id);
    } catch (error) {
      show(errorMessage(error), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreatePurchase(payload: PurchasePayload) {
    if (!activeCard) return;

    setSubmitting(true);
    try {
      const result = await cardsService.createPurchase(activeCard.id, payload, {
        closingDay: activeCard.closingDay,
        dueDay: activeCard.dueDay,
      });
      const target = monthLabel(result.billing.firstBillingMonth);

      if (result.pendingSync) {
        show(`Compra na fila offline · 1ª parcela prevista em ${target}.`, 'info');
        setPurchaseOpen(false);
      } else {
        const messages: Record<string, string> = {
          closing_day: `Compra após o fechamento (dia ${activeCard.closingDay}): 1ª parcela em ${target}.`,
          current_month: `Compra antes do fechamento: 1ª parcela em ${target}.`,
          manual_override: `Mês da 1ª fatura definido manualmente: ${target}.`,
        };

        show(messages[result.billing.reason] ?? `Compra lançada em ${target}.`, 'success');
        setPurchaseOpen(false);
        statement.reload();
      }
    } catch (error) {
      show(errorMessage(error), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  function handleImported(created: number, skipped: number) {
    setImportOpen(false);

    if (created === 0) {
      show(
        skipped === 1
          ? 'Nenhuma compra nova: 1 já estava importada.'
          : `Nenhuma compra nova: ${skipped} já estavam importadas.`,
        'success',
      );
    } else {
      show(
        `${created} compra${created === 1 ? '' : 's'} importada${created === 1 ? '' : 's'}${
          skipped > 0 ? ` · ${skipped} já existia${skipped === 1 ? '' : 'm'}` : ''
        }.`,
        'success',
      );
    }

    statement.reload();
  }

  async function handleToggleInstallment(item: StatementItem) {
    if (!activeCard || item.pendingSync) return;

    setBusyId(item.id);
    try {
      await cardsService.setInstallmentStatus(
        activeCard.id,
        item.purchaseId,
        item.id,
        item.status === 'paid' ? 'pending' : 'paid',
      );
      statement.reload();
    } catch (error) {
      show(errorMessage(error), 'error');
    } finally {
      setBusyId(null);
    }
  }

  const payablePending = useMemo(
    () =>
      (statement.data?.items ?? []).filter(
        (item) => !item.pendingSync && item.status === 'pending',
      ),
    [statement.data?.items],
  );

  async function handleDeleteCard() {
    if (!activeCard) return;
    setDeletingCard(true);
    try {
      await cardsService.remove(activeCard.id);
      setConfirmDelete(false);
      setSelectedId(null);
      cards.reload();
      show(`Cartão "${activeCard.name}" excluído.`, 'info');
    } catch (error) {
      show(errorMessage(error), 'error');
    } finally {
      setDeletingCard(false);
    }
  }

  async function handlePayInvoice() {
    if (!activeCard || payablePending.length === 0) return;

    setPaying(true);
    try {
      await Promise.all(
        payablePending.map((item) =>
          cardsService.setInstallmentStatus(activeCard.id, item.purchaseId, item.id, 'paid'),
        ),
      );
      show(
        payablePending.length === 1
          ? 'Parcela marcada como paga.'
          : `${payablePending.length} parcelas marcadas como pagas.`,
        'success',
      );
      statement.reload();
    } catch (error) {
      show(errorMessage(error), 'error');
    } finally {
      setPaying(false);
    }
  }

  const hasPending = payablePending.length > 0;

  return (
    <div className="space-y-4">
      <CardTabs
        cards={cardList}
        selectedId={activeId}
        onSelect={(id) => {
          setSelectedId(id);
          setConfirmDelete(false);
        }}
        onNewCard={() => setCardFormOpen(true)}
      />

      {cardList.length === 0 && !cards.loading ? (
        <Surface className="px-6 py-12 text-center">
          <span className="icon-halo mx-auto flex h-12 w-12 items-center justify-center rounded-2xl text-[var(--text-primary)]">
            <PlusIcon className="h-5 w-5" />
          </span>
          <p className="mt-4 text-sm font-semibold text-[var(--text-primary)]">Nenhum cartão cadastrado.</p>
          <p className="mt-1 text-xs text-muted">
            Cadastre um cartão para ter uma aba exclusiva com a fatura dele.
          </p>
          <Button className="mt-4" onClick={() => setCardFormOpen(true)}>
            <PlusIcon className="h-4 w-4" />
            Cadastrar cartão
          </Button>
        </Surface>
      ) : null}

      {activeCard ? (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
          <div className="space-y-4 xl:col-span-5">
            <VirtualCard card={activeCard} totals={totals} month={month} />

            <div className="grid grid-cols-2 gap-2">
              <Button onClick={() => setPurchaseOpen(true)}>
                <PlusIcon className="h-4 w-4" />
                Nova compra
              </Button>
              <Button variant="ghost" onClick={() => setImportOpen(true)}>
                <UploadIcon className="h-4 w-4" />
                Importar CSV
              </Button>
              <Button
                variant="ghost"
                className="col-span-2"
                onClick={() => void handlePayInvoice()}
                disabled={!hasPending || paying}
              >
                <CheckIcon className="h-4 w-4" />
                {paying ? 'Pagando…' : 'Pagar fatura'}
              </Button>
              {confirmDelete ? (
                <div className="col-span-2 flex items-center justify-between gap-2 rounded-xl border border-coral-400/30 bg-coral-500/10 p-2">
                  <span className="text-[11px] text-coral-200">
                    Excluir {activeCard.name} e suas faturas?
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => void handleDeleteCard()}
                      disabled={deletingCard}
                    >
                      {deletingCard ? 'Excluindo…' : 'Confirmar'}
                    </Button>
                    <Button
                      size="sm"
                      variant="quiet"
                      onClick={() => setConfirmDelete(false)}
                      disabled={deletingCard}
                    >
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  variant="danger"
                  className="col-span-2"
                  onClick={() => setConfirmDelete(true)}
                >
                  <TrashIcon className="h-4 w-4" />
                  Excluir cartão
                </Button>
              )}
            </div>
          </div>

          <Surface className="overflow-hidden xl:col-span-7">
            <div className="flex items-baseline justify-between gap-3 border-b border-[#E3D9CC]/35/[0.08] px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                  Itens da fatura
                </h2>
                <p className="text-[11px] text-muted">
                  {activeCard.name} · {monthLabel(month)}
                </p>
              </div>
              <div className="text-right">
                <p className="tabular text-sm font-semibold text-[var(--text-primary)]">
                  {formatBRL(totals?.totalCents ?? 0)}
                </p>
                <p className="text-[10px] text-muted">
                  {totals?.entries ?? 0} lançamento(s)
                </p>
              </div>
            </div>

            {statement.loading && !statement.data && pendingStatementItems.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted">Carregando fatura…</p>
            ) : statementItems.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <p className="text-sm text-[var(--text-primary)]">
                  Sem gastos de {activeCard.name} em {monthLabel(month)}.
                </p>
                <p className="mt-1 text-xs text-muted">
                  Cada cartão tem sua aba: gastos de outros cartões não aparecem aqui.
                </p>
              </div>
            ) : (
              <StatementList
                items={statementItems}
                busyId={busyId}
                onToggleStatus={(item) => void handleToggleInstallment(item)}
              />
            )}
          </Surface>
        </div>
      ) : null}

      <Sheet
        open={purchaseOpen}
        title="Nova compra"
        subtitle={activeCard ? `${activeCard.name} · ${monthLabel(month)}` : undefined}
        onClose={() => setPurchaseOpen(false)}
      >
        {activeCard ? (
          <PurchaseForm
            cardName={activeCard.name}
            closingDay={activeCard.closingDay}
            onSubmit={handleCreatePurchase}
            submitting={submitting}
          />
        ) : null}
      </Sheet>

      <Sheet
        open={importOpen}
        title="Importar fatura"
        subtitle={activeCard ? `${activeCard.name} · revise antes de importar` : undefined}
        onClose={() => setImportOpen(false)}
      >
        {activeCard ? (
          <CsvImportSheet
            cardId={activeCard.id}
            cardName={activeCard.name}
            categories={categorySuggestions.data ?? []}
            onImported={handleImported}
          />
        ) : null}
      </Sheet>

      <Sheet
        open={cardFormOpen}
        title="Novo cartão"
        subtitle="Cada cartão ganha uma aba exclusiva"
        onClose={() => setCardFormOpen(false)}
      >
        <CardForm onSubmit={handleCreateCard} submitting={submitting} />
      </Sheet>
    </div>
  );
}
