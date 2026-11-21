import type { Db } from '../../../db/connection.js';
import { HttpError } from '../../../shared/http-error.js';
import {
  currentMonth,
  dateInMonth,
  dayOf,
  isValidDate,
  isValidMonth,
  monthOf,
  previousMonth,
} from '../../../shared/dates.js';
import {
  deleteTransaction,
  findFixedByGroupAndMonth,
  findTransactionById,
  insertTransaction,
  listFixedExpensesByMonth,
  listTransactions,
  mapTransaction,
  setFixedGroupId,
  updateTransaction,
  type ListTransactionsFilters,
  type TransactionDto,
  type TransactionRow,
  type TransactionStatus,
  type TransactionType,
  type UpdateTransactionInput,
} from '../repositories/transactions.repository.js';

export type CreateTransactionPayload = {
  type: TransactionType;
  description: string;
  amountCents: number;
  occurredOn: string;
  category?: string | null;
  status?: TransactionStatus;
  isFixed?: boolean;
  notes?: string | null;
};

function assertAmount(amountCents: number): void {
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    throw HttpError.badRequest('amountCents deve ser um inteiro positivo (valor em centavos).');
  }
}

function assertDate(occurredOn: string): void {
  if (!isValidDate(occurredOn)) {
    throw HttpError.badRequest('occurredOn inválido: use uma data real no formato YYYY-MM-DD.');
  }
}

export function listTransactionsService(db: Db, filters: ListTransactionsFilters) {
  if (filters.month && !isValidMonth(filters.month)) {
    throw HttpError.badRequest('month inválido: use YYYY-MM.');
  }

  const rows = listTransactions(db, filters);
  const items = rows.map(mapTransaction);

  const incomeCents = items
    .filter((item) => item.type === 'income')
    .reduce((total, item) => total + item.amountCents, 0);
  const expenseCents = items
    .filter((item) => item.type === 'expense')
    .reduce((total, item) => total + item.amountCents, 0);

  return {
    month: filters.month ?? null,
    items,
    summary: {
      incomeCents,
      expenseCents,
      balanceCents: incomeCents - expenseCents,
      count: items.length,
    },
  };
}

export function getTransactionOrThrow(db: Db, id: number): TransactionRow {
  const row = findTransactionById(db, id);
  if (!row) throw HttpError.notFound('Lançamento não encontrado.');
  return row;
}

export function createTransaction(db: Db, payload: CreateTransactionPayload): TransactionDto {
  assertAmount(payload.amountCents);
  assertDate(payload.occurredOn);

  const description = payload.description.trim();
  if (!description) throw HttpError.badRequest('Informe a descrição do lançamento.');

  const id = insertTransaction(db, {
    type: payload.type,
    description,
    category: payload.category ?? null,
    amountCents: payload.amountCents,
    occurredOn: payload.occurredOn,
    status: payload.status ?? 'paid',
    isFixed: payload.isFixed ?? false,
    fixedGroupId: null,
    notes: payload.notes ?? null,
  });

  const created = mapTransaction(getTransactionOrThrow(db, id));

  // Despesa fixa nasce como dona do próprio grupo de recorrência.
  if (created.isFixed) {
    setFixedGroupId(db, id, id);
    return mapTransaction(getTransactionOrThrow(db, id));
  }

  return created;
}

export function updateTransactionById(
  db: Db,
  id: number,
  payload: UpdateTransactionInput,
): TransactionDto {
  getTransactionOrThrow(db, id);

  if (payload.amountCents !== undefined) assertAmount(payload.amountCents);
  if (payload.occurredOn !== undefined) assertDate(payload.occurredOn);
  if (payload.description !== undefined && !payload.description.trim()) {
    throw HttpError.badRequest('Informe a descrição do lançamento.');
  }
  if (payload.description !== undefined) payload.description = payload.description.trim();

  updateTransaction(db, id, payload);
  return mapTransaction(getTransactionOrThrow(db, id));
}

export function deleteTransactionById(db: Db, id: number): void {
  getTransactionOrThrow(db, id);
  deleteTransaction(db, id);
}

export type ImportFixedResult = {
  fromMonth: string;
  toMonth: string;
  created: number;
  skipped: number;
  items: TransactionDto[];
};

/**
 * REGRA 3 — Clonagem idempotente de despesas fixas.
 *
 * Para cada despesa fixa do mês de origem, a conta é identificada pelo
 * `fixed_group_id`. Se já existir um lançamento com o mesmo grupo no mês de
 * destino, ele é ignorado (`skipped`), então clicar duas vezes no botão não
 * gera cobrança duplicada. O índice único do banco (migração 002) reforça isso.
 */
export function importFixedExpenses(
  db: Db,
  input: { fromMonth?: string; toMonth: string },
): ImportFixedResult {
  const toMonth = input.toMonth;
  if (!isValidMonth(toMonth)) throw HttpError.badRequest('toMonth inválido: use YYYY-MM.');

  const fromMonth = input.fromMonth ?? previousMonth(toMonth);
  if (!isValidMonth(fromMonth)) throw HttpError.badRequest('fromMonth inválido: use YYYY-MM.');
  if (fromMonth === toMonth) {
    throw HttpError.badRequest('O mês de origem deve ser diferente do mês de destino.');
  }

  const sources = listFixedExpensesByMonth(db, fromMonth);

  const run = db.transaction((): ImportFixedResult => {
    let created = 0;
    let skipped = 0;
    const items: TransactionDto[] = [];

    for (const source of sources) {
      const fixedGroupId = source.fixed_group_id ?? source.id;

      if (source.fixed_group_id === null) {
        setFixedGroupId(db, source.id, fixedGroupId);
      }

      const alreadyThere = findFixedByGroupAndMonth(db, fixedGroupId, toMonth);
      if (alreadyThere) {
        skipped += 1;
        continue;
      }

      const id = insertTransaction(db, {
        type: source.type,
        description: source.description,
        category: source.category,
        amountCents: source.amount_cents,
        occurredOn: dateInMonth(toMonth, dayOf(source.occurred_on)),
        status: 'pending',
        isFixed: true,
        fixedGroupId,
        notes: source.notes,
      });

      created += 1;
      items.push(mapTransaction(getTransactionOrThrow(db, id)));
    }

    return { fromMonth, toMonth, created, skipped, items };
  });

  return run();
}

/** Resumo do mês usado pelo dashboard (sem cartões — eles têm endpoint próprio). */
export function getMonthSummary(db: Db, month: string = currentMonth()) {
  if (!isValidMonth(month)) throw HttpError.badRequest('month inválido: use YYYY-MM.');

  const rows = listTransactions(db, { month });
  const items = rows.map(mapTransaction);

  const sum = (predicate: (item: TransactionDto) => boolean) =>
    items.filter(predicate).reduce((total, item) => total + item.amountCents, 0);

  return {
    month,
    incomeCents: sum((item) => item.type === 'income'),
    expenseCents: sum((item) => item.type === 'expense'),
    pendingCents: sum((item) => item.type === 'expense' && item.status === 'pending'),
    entries: items.length,
    today: monthOf(new Date().toISOString().slice(0, 10)),
  };
}
