import type { Db } from '../../../db/connection.js';

export type TransactionType = 'income' | 'expense';
export type TransactionStatus = 'paid' | 'pending';

export type TransactionRow = {
  id: number;
  type: TransactionType;
  description: string;
  category: string | null;
  amount_cents: number;
  occurred_on: string;
  month_ref: string;
  status: TransactionStatus;
  is_fixed: number;
  fixed_group_id: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type TransactionDto = {
  id: number;
  type: TransactionType;
  description: string;
  category: string | null;
  amountCents: number;
  occurredOn: string;
  monthRef: string;
  status: TransactionStatus;
  isFixed: boolean;
  fixedGroupId: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export function mapTransaction(row: TransactionRow): TransactionDto {
  return {
    id: row.id,
    type: row.type,
    description: row.description,
    category: row.category,
    amountCents: row.amount_cents,
    occurredOn: row.occurred_on,
    monthRef: row.month_ref,
    status: row.status,
    isFixed: row.is_fixed === 1,
    fixedGroupId: row.fixed_group_id,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export type InsertTransactionInput = {
  type: TransactionType;
  description: string;
  category: string | null;
  amountCents: number;
  occurredOn: string;
  status: TransactionStatus;
  isFixed: boolean;
  fixedGroupId: number | null;
  notes: string | null;
};

export function insertTransaction(db: Db, input: InsertTransactionInput): number {
  const info = db
    .prepare(
      `INSERT INTO transactions
         (type, description, category, amount_cents, occurred_on, status,
          is_fixed, fixed_group_id, notes)
       VALUES
         (@type, @description, @category, @amountCents, @occurredOn, @status,
          @isFixed, @fixedGroupId, @notes)`,
    )
    .run({
      ...input,
      isFixed: input.isFixed ? 1 : 0,
    });
  return Number(info.lastInsertRowid);
}

export function findTransactionById(db: Db, id: number): TransactionRow | undefined {
  return db.prepare('SELECT * FROM transactions WHERE id = ?').get(id) as
    | TransactionRow
    | undefined;
}

export type ListTransactionsFilters = {
  month?: string;
  type?: TransactionType;
  status?: TransactionStatus;
};

export function listTransactions(db: Db, filters: ListTransactionsFilters): TransactionRow[] {
  const clauses: string[] = [];
  const params: Record<string, unknown> = {};

  if (filters.month) {
    clauses.push('month_ref = @month');
    params.month = filters.month;
  }
  if (filters.type) {
    clauses.push('type = @type');
    params.type = filters.type;
  }
  if (filters.status) {
    clauses.push('status = @status');
    params.status = filters.status;
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const statement = db.prepare(
    `SELECT * FROM transactions ${where} ORDER BY occurred_on DESC, id DESC`,
  );

  // Sem filtros a query não tem placeholders: passar um objeto vazio faria o
  // better-sqlite3 reclamar de parâmetro sobrando.
  return (clauses.length > 0 ? statement.all(params) : statement.all()) as TransactionRow[];
}

export type UpdateTransactionInput = {
  type?: TransactionType;
  description?: string;
  category?: string | null;
  amountCents?: number;
  occurredOn?: string;
  status?: TransactionStatus;
  isFixed?: boolean;
  notes?: string | null;
};

const UPDATE_COLUMNS: Record<keyof UpdateTransactionInput, string> = {
  type: 'type',
  description: 'description',
  category: 'category',
  amountCents: 'amount_cents',
  occurredOn: 'occurred_on',
  status: 'status',
  isFixed: 'is_fixed',
  notes: 'notes',
};

export function updateTransaction(db: Db, id: number, input: UpdateTransactionInput): void {
  const assignments: string[] = [];
  const values: Record<string, unknown> = { id };

  for (const [key, column] of Object.entries(UPDATE_COLUMNS)) {
    const value = input[key as keyof UpdateTransactionInput];
    if (value === undefined) continue;
    assignments.push(`${column} = @${key}`);
    values[key] = key === 'isFixed' ? (value ? 1 : 0) : value;
  }

  if (assignments.length === 0) return;

  assignments.push("updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')");
  db.prepare(`UPDATE transactions SET ${assignments.join(', ')} WHERE id = @id`).run(values);
}

export function deleteTransaction(db: Db, id: number): boolean {
  return db.prepare('DELETE FROM transactions WHERE id = ?').run(id).changes > 0;
}

/** Despesas fixas de um mês — base da clonagem. */
export function listFixedExpensesByMonth(db: Db, month: string): TransactionRow[] {
  return db
    .prepare(
      `SELECT * FROM transactions
        WHERE month_ref = ? AND is_fixed = 1 AND type = 'expense'
        ORDER BY id`,
    )
    .all(month) as TransactionRow[];
}

export function findFixedByGroupAndMonth(
  db: Db,
  fixedGroupId: number,
  month: string,
): TransactionRow | undefined {
  return db
    .prepare('SELECT * FROM transactions WHERE fixed_group_id = ? AND month_ref = ?')
    .get(fixedGroupId, month) as TransactionRow | undefined;
}

export function setFixedGroupId(db: Db, id: number, fixedGroupId: number): void {
  db.prepare(
    `UPDATE transactions
        SET fixed_group_id = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE id = ? AND fixed_group_id IS NULL`,
  ).run(fixedGroupId, id);
}
