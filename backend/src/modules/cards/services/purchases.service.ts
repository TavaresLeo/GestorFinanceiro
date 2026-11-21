import type { Db } from '../../../db/connection.js';
import { HttpError } from '../../../shared/http-error.js';
import {
  addMonths,
  isValidDate,
  isValidMonth,
  resolveDueDate,
  resolveFirstBillingMonth,
} from '../../../shared/dates.js';
import { splitCents, sumCents } from '../../../shared/money.js';
import { getCardOrThrow } from './cards.service.js';
import {
  deletePurchase,
  findInstallmentScoped,
  findPurchaseScoped,
  insertInstallment,
  insertPurchase,
  listInstallmentsByCardMonth,
  listInstallmentsByPurchase,
  mapInstallment,
  mapPurchase,
  updateInstallmentStatus,
  type InstallmentDetailRow,
  type InstallmentDto,
  type PurchaseDto,
} from '../repositories/purchases.repository.js';

const MAX_INSTALLMENTS = 48;

export type CreatePurchasePayload = {
  description: string;
  category?: string | null;
  purchasedOn: string;
  totalCents: number;
  installments?: number;
  /** Sobrescreve a regra automática de virada de fechamento. */
  firstBillingMonth?: string | null;
  notes?: string | null;
  /** SHA-256 da linha importada de um CSV (deduplicação). */
  importHash?: string | null;
};

export type CreatePurchaseResult = {
  purchase: PurchaseDto;
  installments: InstallmentDto[];
  /** Diagnóstico da regra 2: como o mês da 1ª parcela foi definido. */
  billing: {
    firstBillingMonth: string;
    automatic: boolean;
    reason: 'closing_day' | 'current_month' | 'manual_override';
  };
};

type BillingDecision = {
  firstBillingMonth: string;
  automatic: boolean;
  reason: 'closing_day' | 'current_month' | 'manual_override';
};

function decideFirstBillingMonth(
  payload: CreatePurchasePayload,
  closingDay: number,
): BillingDecision {
  if (payload.firstBillingMonth) {
    if (!isValidMonth(payload.firstBillingMonth)) {
      throw HttpError.badRequest('firstBillingMonth inválido: use o formato YYYY-MM.');
    }
    return {
      firstBillingMonth: payload.firstBillingMonth,
      automatic: false,
      reason: 'manual_override',
    };
  }

  const automaticMonth = resolveFirstBillingMonth(payload.purchasedOn, closingDay);
  return {
    firstBillingMonth: automaticMonth,
    automatic: true,
    reason: automaticMonth === payload.purchasedOn.slice(0, 7) ? 'current_month' : 'closing_day',
  };
}

/**
 * Cria a compra-mãe e as N parcelas.
 *
 * REGRA 1: o valor é dividido em centavos com o resto na 1ª parcela
 *          (o service confere que a soma bate exatamente com o total).
 * REGRA 2: o mês da 1ª parcela vem da virada de fechamento, salvo override.
 */
export function createCardPurchase(
  db: Db,
  cardId: number,
  payload: CreatePurchasePayload,
): CreatePurchaseResult {
  const card = getCardOrThrow(db, cardId);

  if (!isValidDate(payload.purchasedOn)) {
    throw HttpError.badRequest('purchasedOn inválido: use uma data real no formato YYYY-MM-DD.');
  }
  if (!Number.isInteger(payload.totalCents) || payload.totalCents <= 0) {
    throw HttpError.badRequest('totalCents deve ser um inteiro positivo (valor em centavos).');
  }

  const installmentsCount = payload.installments ?? 1;
  if (
    !Number.isInteger(installmentsCount) ||
    installmentsCount < 1 ||
    installmentsCount > MAX_INSTALLMENTS
  ) {
    throw HttpError.badRequest(`installments deve ser um inteiro entre 1 e ${MAX_INSTALLMENTS}.`);
  }

  const description = payload.description.trim();
  if (!description) throw HttpError.badRequest('Informe a descrição da compra.');

  const billing = decideFirstBillingMonth(payload, card.closing_day);
  const amounts = splitCents(payload.totalCents, installmentsCount);

  // Invariante da regra do resto: a soma das parcelas é o total, sem sobra.
  if (sumCents(amounts) !== payload.totalCents) {
    throw new HttpError(500, 'Falha ao distribuir as parcelas: a soma difere do total.');
  }

  const persist = db.transaction(() => {
    const purchaseId = insertPurchase(db, {
      cardId: card.id,
      description,
      category: payload.category ?? null,
      purchasedOn: payload.purchasedOn,
      firstBillingMonth: billing.firstBillingMonth,
      totalCents: payload.totalCents,
      installmentsCount,
      notes: payload.notes ?? null,
      importHash: payload.importHash ?? null,
    });

    amounts.forEach((amountCents, index) => {
      const billingMonth = addMonths(billing.firstBillingMonth, index);
      insertInstallment(db, {
        purchaseId,
        cardId: card.id,
        installmentNumber: index + 1,
        installmentsTotal: installmentsCount,
        amountCents,
        billingMonth,
        dueOn: resolveDueDate(billingMonth, card.due_day, card.closing_day),
      });
    });

    return purchaseId;
  });

  const purchaseId = persist();
  const purchase = findPurchaseScoped(db, cardId, purchaseId);
  if (!purchase) throw new HttpError(500, 'Compra criada, mas não encontrada.');

  return {
    purchase: mapPurchase(purchase),
    installments: listInstallmentsByPurchase(db, purchaseId).map(mapInstallment),
    billing,
  };
}

export type CardStatement = {
  month: string;
  items: Array<InstallmentDto & { description: string; category: string | null; purchasedOn: string; purchaseTotalCents: number }>;
  totals: { totalCents: number; paidCents: number; pendingCents: number; entries: number };
};

function mapStatementItem(row: InstallmentDetailRow) {
  return {
    ...mapInstallment(row),
    description: row.description,
    category: row.category,
    purchasedOn: row.purchase_on,
    purchaseTotalCents: row.purchase_total_cents,
  };
}

/** Fatura do cartão no mês — sempre isolada por card_id. */
export function getCardStatement(db: Db, cardId: number, month: string): CardStatement {
  getCardOrThrow(db, cardId);

  if (!isValidMonth(month)) throw HttpError.badRequest('month inválido: use YYYY-MM.');

  const rows = listInstallmentsByCardMonth(db, cardId, month);
  const totalCents = rows.reduce((total, row) => total + row.amount_cents, 0);
  const paidCents = rows
    .filter((row) => row.status === 'paid')
    .reduce((total, row) => total + row.amount_cents, 0);

  return {
    month,
    items: rows.map(mapStatementItem),
    totals: {
      totalCents,
      paidCents,
      pendingCents: totalCents - paidCents,
      entries: rows.length,
    },
  };
}

export function deleteCardPurchase(db: Db, cardId: number, purchaseId: number): void {
  getCardOrThrow(db, cardId);
  if (!findPurchaseScoped(db, cardId, purchaseId)) {
    throw HttpError.notFound('Compra não encontrada para este cartão.');
  }
  deletePurchase(db, cardId, purchaseId);
}

export function setInstallmentStatus(
  db: Db,
  cardId: number,
  purchaseId: number,
  installmentId: number,
  status: 'pending' | 'paid',
): InstallmentDto {
  const installment = findInstallmentScoped(db, { cardId, purchaseId, installmentId });
  if (!installment) throw HttpError.notFound('Parcela não encontrada neste cartão/compra.');

  updateInstallmentStatus(db, installmentId, status);
  return mapInstallment({ ...installment, status });
}
