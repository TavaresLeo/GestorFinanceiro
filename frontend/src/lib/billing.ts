/**
 * Regras locais de faturamento e construção de itens otimistas para o modo offline.
 * Espelha exatamente as regras do backend (`splitCents`, virada de fechamento e vencimento).
 */

import { addMonths } from './dates';
import type { OutboxItem } from '../services/offline-queue';
import type { CreateTransactionPayload } from '../services/transactions.service';
import type { PurchasePayload } from '../services/cards.service';
import type {
  BillingReason,
  CreatePurchaseResponse,
  Installment,
  MonthlyReport,
  StatementItem,
  Transaction,
} from '../types/api';

let tempSeq = 0;

/** Gera um ID negativo único (mesmo após recarregar o app offline). */
export function allocateTempId(): number {
  tempSeq = (tempSeq + 1) % 1000;
  return -(Date.now() * 1000 + tempSeq);
}

/** Divide centavos igualmente jogando o resto na 1ª parcela. */
export function splitCents(totalCents: number, parts: number): number[] {
  const safeParts = Math.max(1, parts);
  const base = Math.floor(totalCents / safeParts);
  const remainder = totalCents - base * safeParts;
  return Array.from({ length: safeParts }, (_, index) => (index === 0 ? base + remainder : base));
}

export function resolveBillingDecision(
  purchasedOn: string,
  closingDay: number,
  firstBillingMonth?: string | null,
): { firstBillingMonth: string; automatic: boolean; reason: BillingReason } {
  if (firstBillingMonth) {
    return { firstBillingMonth, automatic: false, reason: 'manual_override' };
  }

  const purchaseMonth = purchasedOn.slice(0, 7);
  const day = Number(purchasedOn.slice(8, 10));
  const automaticMonth = day >= closingDay ? addMonths(purchaseMonth, 1) : purchaseMonth;
  return {
    firstBillingMonth: automaticMonth,
    automatic: true,
    reason: automaticMonth === purchaseMonth ? 'current_month' : 'closing_day',
  };
}

export function resolveDueDate(billingMonth: string, dueDay: number, closingDay: number): string {
  const targetMonth = dueDay > closingDay ? billingMonth : addMonths(billingMonth, 1);
  const [yearPart, monthPart] = targetMonth.split('-');
  const year = Number(yearPart);
  const month = Number(monthPart);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const safeDay = Math.min(Math.max(dueDay, 1), lastDay);
  return `${targetMonth}-${String(safeDay).padStart(2, '0')}`;
}

export function isTransactionOutbox(item: OutboxItem): boolean {
  return item.meta?.kind === 'transaction' || item.url === '/api/transactions';
}

export function isCardPurchaseOutbox(item: OutboxItem): boolean {
  return item.meta?.kind === 'card_purchase' || /^\/api\/cards\/\d+\/purchases$/.test(item.url);
}

function parseCardIdFromItem(item: OutboxItem): number {
  if (item.meta?.cardId !== undefined) return item.meta.cardId;
  const match = /^\/api\/cards\/(\d+)\/purchases$/.exec(item.url);
  return match?.[1] ? Number(match[1]) : 0;
}

export function outboxToOptimisticTransaction(item: OutboxItem): Transaction {
  const body = item.body as CreateTransactionPayload;
  return {
    id: item.meta?.tempId ?? allocateTempId(),
    type: body.type,
    description: body.description,
    category: body.category ?? null,
    amountCents: body.amountCents,
    occurredOn: body.occurredOn,
    monthRef: body.occurredOn.slice(0, 7),
    status: body.status ?? 'paid',
    isFixed: Boolean(body.isFixed),
    fixedGroupId: null,
    notes: null,
    createdAt: item.createdAt,
    updatedAt: item.createdAt,
    pendingSync: true,
    outboxId: item.id,
  };
}

function buildPurchaseInstallments(item: OutboxItem): {
  cardId: number;
  body: PurchasePayload;
  billing: { firstBillingMonth: string; automatic: boolean; reason: BillingReason };
  installments: Installment[];
} {
  const body = item.body as PurchasePayload;
  const cardId = parseCardIdFromItem(item);
  const closingDay = item.meta?.closingDay ?? 1;
  const dueDay = item.meta?.dueDay ?? 10;
  const baseTempId = item.meta?.tempId ?? allocateTempId();
  const count = Math.max(1, body.installments || 1);

  const billing = resolveBillingDecision(body.purchasedOn, closingDay, body.firstBillingMonth);
  const amounts = splitCents(body.totalCents, count);

  const installments: Installment[] = amounts.map((amountCents, index) => {
    const billingMonth = addMonths(billing.firstBillingMonth, index);
    return {
      id: baseTempId - index,
      purchaseId: baseTempId,
      cardId,
      installmentNumber: index + 1,
      installmentsTotal: count,
      amountCents,
      billingMonth,
      dueOn: resolveDueDate(billingMonth, dueDay, closingDay),
      status: 'pending',
      pendingSync: true,
      outboxId: item.id,
    };
  });

  return { cardId, body, billing, installments };
}

export function outboxToOptimisticPurchaseResponse(item: OutboxItem): CreatePurchaseResponse {
  const { cardId, body, billing, installments } = buildPurchaseInstallments(item);
  const purchaseId = item.meta?.tempId ?? allocateTempId();
  return {
    purchase: {
      id: purchaseId,
      cardId,
      description: body.description,
      category: body.category ?? null,
      purchasedOn: body.purchasedOn,
      firstBillingMonth: billing.firstBillingMonth,
      totalCents: body.totalCents,
      installmentsCount: Math.max(1, body.installments || 1),
    },
    installments,
    billing,
    pendingSync: true,
    outboxId: item.id,
  };
}

export function outboxToOptimisticStatementItems(
  items: OutboxItem[],
  cardId: number,
  month: string,
): StatementItem[] {
  const result: StatementItem[] = [];

  for (const item of items) {
    if (!isCardPurchaseOutbox(item)) continue;
    if (parseCardIdFromItem(item) !== cardId) continue;

    const { body, installments } = buildPurchaseInstallments(item);
    for (const inst of installments) {
      if (inst.billingMonth !== month) continue;
      result.push({
        ...inst,
        description: body.description,
        category: body.category ?? null,
        purchasedOn: body.purchasedOn,
        purchaseTotalCents: body.totalCents,
      });
    }
  }

  return result;
}

export function mergePendingIntoReport(
  report: MonthlyReport | null,
  pendingItems: OutboxItem[],
  month: string,
): MonthlyReport | null {
  const txForMonth = pendingItems.filter(
    (item) => isTransactionOutbox(item) && (item.body as CreateTransactionPayload).occurredOn.slice(0, 7) === month,
  );

  const cardInstallmentsForMonth: Array<{ cardId: number; amountCents: number }> = [];
  for (const item of pendingItems) {
    if (!isCardPurchaseOutbox(item)) continue;
    const { cardId, installments } = buildPurchaseInstallments(item);
    for (const inst of installments) {
      if (inst.billingMonth === month) {
        cardInstallmentsForMonth.push({ cardId, amountCents: inst.amountCents });
      }
    }
  }

  if (txForMonth.length === 0 && cardInstallmentsForMonth.length === 0) {
    return report;
  }

  const base: MonthlyReport = report
    ? {
        ...report,
        income: { ...report.income },
        generalExpenses: { ...report.generalExpenses },
        cards: report.cards.map((card) => ({ ...card })),
      }
    : {
        month,
        income: { totalCents: 0, entries: 0 },
        generalExpenses: { totalCents: 0, paidCents: 0, pendingCents: 0, entries: 0 },
        cards: [],
        cardsTotalCents: 0,
        totalOutflowCents: 0,
        netBalanceCents: 0,
        commitmentPercent: null,
      };

  for (const item of txForMonth) {
    const body = item.body as CreateTransactionPayload;
    if (body.type === 'income') {
      base.income.totalCents += body.amountCents;
      base.income.entries += 1;
    } else {
      base.generalExpenses.totalCents += body.amountCents;
      base.generalExpenses.entries += 1;
      if ((body.status ?? 'paid') === 'paid') {
        base.generalExpenses.paidCents += body.amountCents;
      } else {
        base.generalExpenses.pendingCents += body.amountCents;
      }
    }
  }

  for (const { cardId, amountCents } of cardInstallmentsForMonth) {
    base.cardsTotalCents += amountCents;
    const cardEntry = base.cards.find((card) => card.cardId === cardId);
    if (cardEntry) {
      cardEntry.totalCents += amountCents;
      cardEntry.pendingCents += amountCents;
      cardEntry.entries += 1;
    }
  }

  base.totalOutflowCents = base.generalExpenses.totalCents + base.cardsTotalCents;
  base.netBalanceCents = base.income.totalCents - base.totalOutflowCents;
  base.commitmentPercent =
    base.income.totalCents > 0
      ? Number(((base.totalOutflowCents / base.income.totalCents) * 100).toFixed(1))
      : null;

  return base;
}
