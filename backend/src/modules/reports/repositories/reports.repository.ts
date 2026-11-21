import type { Db } from '../../../db/connection.js';
import type { TransactionRow } from '../../transactions/repositories/transactions.repository.js';
import type { InstallmentDetailRow } from '../../cards/repositories/purchases.repository.js';

export type GeneralTotalRow = {
  type: 'income' | 'expense';
  status: 'paid' | 'pending';
  total_cents: number;
  entries: number;
};

export function getGeneralTotals(db: Db, month: string): GeneralTotalRow[] {
  return db
    .prepare(
      `SELECT type, status, SUM(amount_cents) AS total_cents, COUNT(*) AS entries
         FROM transactions
        WHERE month_ref = ?
        GROUP BY type, status`,
    )
    .all(month) as GeneralTotalRow[];
}

export type CardTotalRow = {
  card_id: number;
  name: string;
  brand: string | null;
  color: string;
  total_cents: number;
  paid_cents: number;
  pending_cents: number;
  entries: number;
};

/** Todos os cartões ativos, com zero quando não há gasto no mês. */
export function getCardTotals(db: Db, month: string): CardTotalRow[] {
  return db
    .prepare(
      `SELECT c.id           AS card_id,
              c.name         AS name,
              c.brand        AS brand,
              c.color        AS color,
              COALESCE(v.total_cents, 0)   AS total_cents,
              COALESCE(v.paid_cents, 0)    AS paid_cents,
              COALESCE(v.pending_cents, 0) AS pending_cents,
              COALESCE(v.entries, 0)       AS entries
         FROM cards c
         LEFT JOIN v_card_month_totals v
                ON v.card_id = c.id AND v.billing_month = ?
        WHERE c.is_archived = 0
        ORDER BY c.name COLLATE NOCASE`,
    )
    .all(month) as CardTotalRow[];
}

export function listMonthTransactions(db: Db, month: string): TransactionRow[] {
  return db
    .prepare(
      `SELECT * FROM transactions
        WHERE month_ref = ?
        ORDER BY type, occurred_on, id`,
    )
    .all(month) as TransactionRow[];
}

export function listMonthInstallments(db: Db, month: string): InstallmentDetailRow[] {
  return db
    .prepare(
      `SELECT ci.*, p.description, p.category, p.purchase_on,
              p.total_cents AS purchase_total_cents
         FROM card_installments ci
         JOIN card_purchases p ON p.id = ci.purchase_id
        WHERE ci.billing_month = ?
        ORDER BY ci.card_id, p.purchase_on, ci.installment_number`,
    )
    .all(month) as InstallmentDetailRow[];
}

export type MonthlyGeneralRow = {
  month: string;
  type: 'income' | 'expense';
  total_cents: number;
};

/** Entradas/saídas gerais por mês, dentro da janela (meses sem linha não voltam). */
export function getGeneralTotalsByRange(
  db: Db,
  fromMonth: string,
  toMonth: string,
): MonthlyGeneralRow[] {
  return db
    .prepare(
      `SELECT month_ref AS month, type, SUM(amount_cents) AS total_cents
         FROM transactions
        WHERE month_ref BETWEEN ? AND ?
        GROUP BY month_ref, type`,
    )
    .all(fromMonth, toMonth) as MonthlyGeneralRow[];
}

/** Faturas de cartão por mês, dentro da janela. */
export function getCardTotalsByRange(
  db: Db,
  fromMonth: string,
  toMonth: string,
): Array<{ month: string; total_cents: number }> {
  return db
    .prepare(
      `SELECT billing_month AS month, SUM(amount_cents) AS total_cents
         FROM card_installments
        WHERE billing_month BETWEEN ? AND ?
        GROUP BY billing_month`,
    )
    .all(fromMonth, toMonth) as Array<{ month: string; total_cents: number }>;
}

export type CategoryRow = {
  category: string;
  general_cents: number;
  cards_cents: number;
  total_cents: number;
};

/**
 * Gastos do mês por categoria, somando saídas gerais e parcelas de cartão numa
 * única linha por categoria, já ordenado do maior para o menor.
 */
export function getExpensesByCategory(db: Db, month: string): CategoryRow[] {
  return db
    .prepare(
      `SELECT category,
              SUM(general_cents) AS general_cents,
              SUM(cards_cents)   AS cards_cents,
              SUM(general_cents) + SUM(cards_cents) AS total_cents
         FROM (
           SELECT COALESCE(NULLIF(TRIM(category), ''), 'Sem categoria') AS category,
                  amount_cents AS general_cents,
                  0            AS cards_cents
             FROM transactions
            WHERE month_ref = @month AND type = 'expense'
           UNION ALL
           SELECT COALESCE(NULLIF(TRIM(p.category), ''), 'Sem categoria') AS category,
                  0               AS general_cents,
                  ci.amount_cents AS cards_cents
             FROM card_installments ci
             JOIN card_purchases p ON p.id = ci.purchase_id
            WHERE ci.billing_month = @month
         )
        GROUP BY category
        ORDER BY total_cents DESC, category COLLATE NOCASE`,
    )
    .all({ month }) as CategoryRow[];
}
