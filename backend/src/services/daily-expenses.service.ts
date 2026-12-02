import crypto from 'node:crypto';
import type { Db } from '../db/connection.js';
import { getCardOrThrow } from '../modules/cards/services/cards.service.js';
import { createCardPurchase } from '../modules/cards/services/purchases.service.js';
import { createTransaction } from '../modules/transactions/services/transactions.service.js';
import { HttpError } from '../shared/http-error.js';

export type DailyPaymentMethod = 'pix' | 'dinheiro' | 'debito' | 'credito';

export type DailyExpenseItem = {
  id: string;
  expenseDate: string;
  description: string;
  amountCents: number;
  paymentMethod: DailyPaymentMethod;
  cardId: string | null;
  cardName: string | null;
  checked: boolean;
  consolidatedAt: string | null;
  consolidatedTarget: string | null;
  createdAt: string;
};

type DailyExpenseRow = {
  id: string;
  expense_date: string;
  description: string;
  amount_cents: number;
  payment_method: DailyPaymentMethod;
  card_id: string | null;
  card_name: string | null;
  checked: number;
  consolidated_at: string | null;
  consolidated_target: string | null;
  created_at: string;
};

export type CreateDailyExpensePayload = {
  description: string;
  amountCents: number;
  paymentMethod: DailyPaymentMethod;
  cardId?: string | null;
};

export type TodayDailyExpensesResult = {
  today: string;
  items: DailyExpenseItem[];
  totalTodayCents: number;
  recentConsolidated: DailyExpenseItem[];
};

export type ConsolidateResult = {
  consolidatedCount: number;
  targets: string[];
};

const PAYMENT_LABELS: Record<DailyPaymentMethod, string> = {
  pix: 'Pix',
  dinheiro: 'Dinheiro',
  debito: 'Débito',
  credito: 'Crédito',
};

/** Data local de Brasília (YYYY-MM-DD) para a janela 00:01–23:59. */
export function getTodayLocalDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

function mapRow(row: DailyExpenseRow): DailyExpenseItem {
  return {
    id: row.id,
    expenseDate: row.expense_date,
    description: row.description,
    amountCents: row.amount_cents,
    paymentMethod: row.payment_method,
    cardId: row.card_id,
    cardName: row.card_name ?? null,
    checked: Boolean(row.checked),
    consolidatedAt: row.consolidated_at,
    consolidatedTarget: row.consolidated_target,
    createdAt: row.created_at,
  };
}

function consolidateRows(db: Db, rows: DailyExpenseRow[]): ConsolidateResult {
  if (rows.length === 0) {
    return { consolidatedCount: 0, targets: [] };
  }

  const nowIso = new Date().toISOString();
  const targets: string[] = [];

  const runAtomic = db.transaction(() => {
    const updateStmt = db.prepare(
      `UPDATE daily_expenses
       SET consolidated_at = ?, consolidated_target = ?
       WHERE id = ? AND consolidated_at IS NULL`,
    );

    for (const row of rows) {
      let target = '';

      if (row.payment_method === 'credito' && row.card_id) {
        const cardIdNum = Number.parseInt(row.card_id, 10);
        if (!Number.isInteger(cardIdNum) || cardIdNum <= 0) {
          throw HttpError.badRequest(`Cartão inválido no gasto diário ${row.id}.`);
        }
        const purchaseResult = createCardPurchase(db, cardIdNum, {
          description: row.description,
          category: 'Gasto diário',
          purchasedOn: row.expense_date,
          totalCents: row.amount_cents,
          installments: 1,
          notes: 'Consolidado automaticamente do checklist diário',
        });
        target = `card_purchase:${purchaseResult.purchase.id}`;
      } else {
        const methodLabel =
          row.payment_method === 'debito' && row.card_name
            ? `Débito • ${row.card_name}`
            : PAYMENT_LABELS[row.payment_method];

        const tx = createTransaction(db, {
          type: 'expense',
          description: `${row.description} (${methodLabel})`,
          amountCents: row.amount_cents,
          occurredOn: row.expense_date,
          category: 'Gasto diário',
          status: 'paid',
          notes: 'Consolidado automaticamente do checklist diário',
        });
        target = `transaction:${tx.id}`;
      }

      const res = updateStmt.run(nowIso, target, row.id);
      if (res.changes > 0) {
        targets.push(target);
      }
    }
  });

  runAtomic();
  return { consolidatedCount: targets.length, targets };
}

/**
 * Transfere em transação atômica todos os gastos de dias anteriores ainda não consolidados.
 */
export function consolidatePastDailyExpenses(db: Db): ConsolidateResult {
  const today = getTodayLocalDate();
  const rows = db
    .prepare(
      `SELECT de.*, c.name AS card_name
       FROM daily_expenses de
       LEFT JOIN cards c ON CAST(de.card_id AS INTEGER) = c.id
       WHERE de.consolidated_at IS NULL AND de.expense_date < ?
       ORDER BY de.created_at ASC`,
    )
    .all(today) as DailyExpenseRow[];

  return consolidateRows(db, rows);
}

/**
 * Encerra e consolida manualmente todos os gastos pendentes até hoje (inclusive).
 */
export function consolidateNow(db: Db): ConsolidateResult {
  const today = getTodayLocalDate();
  const rows = db
    .prepare(
      `SELECT de.*, c.name AS card_name
       FROM daily_expenses de
       LEFT JOIN cards c ON CAST(de.card_id AS INTEGER) = c.id
       WHERE de.consolidated_at IS NULL AND de.expense_date <= ?
       ORDER BY de.created_at ASC`,
    )
    .all(today) as DailyExpenseRow[];

  return consolidateRows(db, rows);
}

export function listTodayDailyExpenses(db: Db): TodayDailyExpensesResult {
  consolidatePastDailyExpenses(db);
  const today = getTodayLocalDate();

  const todayRows = db
    .prepare(
      `SELECT de.*, c.name AS card_name
       FROM daily_expenses de
       LEFT JOIN cards c ON CAST(de.card_id AS INTEGER) = c.id
       WHERE de.expense_date = ? AND de.consolidated_at IS NULL
       ORDER BY de.created_at DESC`,
    )
    .all(today) as DailyExpenseRow[];

  const recentRows = db
    .prepare(
      `SELECT de.*, c.name AS card_name
       FROM daily_expenses de
       LEFT JOIN cards c ON CAST(de.card_id AS INTEGER) = c.id
       WHERE de.consolidated_at IS NOT NULL
       ORDER BY de.consolidated_at DESC
       LIMIT 10`,
    )
    .all() as DailyExpenseRow[];

  const items = todayRows.map(mapRow);
  const totalTodayCents = items.reduce((sum, item) => sum + item.amountCents, 0);

  return {
    today,
    items,
    totalTodayCents,
    recentConsolidated: recentRows.map(mapRow),
  };
}

export function createDailyExpense(db: Db, payload: CreateDailyExpensePayload): DailyExpenseItem {
  const description = payload.description.trim();
  if (!description) {
    throw HttpError.badRequest('Informe a descrição do gasto.');
  }
  if (!Number.isInteger(payload.amountCents) || payload.amountCents <= 0) {
    throw HttpError.badRequest('amountCents deve ser um inteiro positivo.');
  }

  let normalizedCardId: string | null = null;
  let cardName: string | null = null;

  if (payload.paymentMethod === 'credito') {
    if (!payload.cardId) {
      throw HttpError.badRequest('Selecione o cartão de crédito utilizado.');
    }
  }

  if (payload.cardId && (payload.paymentMethod === 'credito' || payload.paymentMethod === 'debito')) {
    const parsedId = Number.parseInt(payload.cardId, 10);
    if (!Number.isInteger(parsedId) || parsedId <= 0) {
      throw HttpError.badRequest('Cartão inválido.');
    }
    const card = getCardOrThrow(db, parsedId);
    normalizedCardId = String(card.id);
    cardName = card.name;
  }

  const id = crypto.randomUUID();
  const expenseDate = getTodayLocalDate();
  const createdAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO daily_expenses (
      id, expense_date, description, amount_cents, payment_method, card_id, checked, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
  ).run(
    id,
    expenseDate,
    description,
    payload.amountCents,
    payload.paymentMethod,
    normalizedCardId,
    createdAt,
  );

  return {
    id,
    expenseDate,
    description,
    amountCents: payload.amountCents,
    paymentMethod: payload.paymentMethod,
    cardId: normalizedCardId,
    cardName,
    checked: false,
    consolidatedAt: null,
    consolidatedTarget: null,
    createdAt,
  };
}

export function toggleDailyExpenseCheck(db: Db, id: string): DailyExpenseItem {
  const existing = db
    .prepare(
      `SELECT de.*, c.name AS card_name
       FROM daily_expenses de
       LEFT JOIN cards c ON CAST(de.card_id AS INTEGER) = c.id
       WHERE de.id = ? AND de.consolidated_at IS NULL`,
    )
    .get(id) as DailyExpenseRow | undefined;

  if (!existing) {
    throw HttpError.notFound('Gasto diário não encontrado ou já consolidado.');
  }

  const nextChecked = existing.checked ? 0 : 1;
  db.prepare('UPDATE daily_expenses SET checked = ? WHERE id = ?').run(nextChecked, id);

  return mapRow({ ...existing, checked: nextChecked });
}

export function deleteDailyExpense(db: Db, id: string): void {
  const result = db
    .prepare('DELETE FROM daily_expenses WHERE id = ? AND consolidated_at IS NULL')
    .run(id);

  if (result.changes === 0) {
    throw HttpError.notFound('Gasto diário não encontrado ou já consolidado.');
  }
}
