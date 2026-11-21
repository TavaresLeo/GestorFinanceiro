import type { Db } from '../../../db/connection.js';

export type BudgetRow = {
  id: string;
  category: string;
  category_normalized: string;
  limit_cents: number;
  created_at: string;
  updated_at: string;
};

export type BudgetDto = {
  id: string;
  category: string;
  limitCents: number;
  createdAt: string;
  updatedAt: string;
};

export function mapBudget(row: BudgetRow): BudgetDto {
  return {
    id: row.id,
    category: row.category,
    limitCents: row.limit_cents,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listBudgets(db: Db): BudgetRow[] {
  return db
    .prepare('SELECT * FROM category_budgets ORDER BY category COLLATE NOCASE')
    .all() as BudgetRow[];
}

export function findBudgetById(db: Db, id: string): BudgetRow | undefined {
  return db.prepare('SELECT * FROM category_budgets WHERE id = ?').get(id) as
    | BudgetRow
    | undefined;
}

export function findBudgetByNormalized(
  db: Db,
  categoryNormalized: string,
): BudgetRow | undefined {
  return db
    .prepare('SELECT * FROM category_budgets WHERE category_normalized = ?')
    .get(categoryNormalized) as BudgetRow | undefined;
}

export type UpsertBudgetInput = {
  id: string;
  category: string;
  categoryNormalized: string;
  limitCents: number;
};

/**
 * Upsert idempotente pela chave normalizada: a categoria é a identidade da
 * meta, então repetir o PUT atualiza o mesmo registro (e o nome de exibição).
 */
export function upsertBudget(db: Db, input: UpsertBudgetInput): void {
  db.prepare(
    `INSERT INTO category_budgets
       (id, category, category_normalized, limit_cents, created_at, updated_at)
     VALUES
       (@id, @category, @categoryNormalized, @limitCents,
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
     ON CONFLICT (category_normalized) DO UPDATE SET
       category     = excluded.category,
       limit_cents  = excluded.limit_cents,
       updated_at   = excluded.updated_at`,
  ).run(input);
}

export function deleteBudget(db: Db, id: string): boolean {
  return db.prepare('DELETE FROM category_budgets WHERE id = ?').run(id).changes > 0;
}

export type CategorySpendingRow = {
  category: string;
  general_cents: number;
  cards_cents: number;
};

/**
 * Consumo real do mês por categoria, somando saídas gerais (débito/PIX) e
 * parcelas de cartão daquele mês de fatura.
 *
 * O agrupamento é pela categoria como está gravada: a normalização
 * (minúsculas, espaço) acontece no service, porque o `lower()` do SQLite só
 * cobre ASCII e deixaria "ALIMENTAÇÃO" (com Ç/Ã) sem par.
 */
export function getCategorySpending(db: Db, month: string): CategorySpendingRow[] {
  return db
    .prepare(
      `SELECT category,
              SUM(general_cents) AS general_cents,
              SUM(cards_cents)   AS cards_cents
         FROM (
           SELECT TRIM(category) AS category,
                  amount_cents   AS general_cents,
                  0              AS cards_cents
             FROM transactions
            WHERE month_ref = @month AND type = 'expense'
           UNION ALL
           SELECT TRIM(p.category) AS category,
                  0               AS general_cents,
                  ci.amount_cents AS cards_cents
             FROM card_installments ci
             JOIN card_purchases p ON p.id = ci.purchase_id
            WHERE ci.billing_month = @month
         )
        GROUP BY category`,
    )
    .all({ month }) as CategorySpendingRow[];
}

/** Categorias gravadas no histórico (lançamentos + compras) com a contagem de uso. */
export function listKnownCategoryRows(db: Db): Array<{ category: string; uses: number }> {
  return db
    .prepare(
      `SELECT TRIM(category) AS category, COUNT(*) AS uses
         FROM (
           SELECT category FROM transactions
            WHERE category IS NOT NULL AND TRIM(category) <> ''
           UNION ALL
           SELECT category FROM card_purchases
            WHERE category IS NOT NULL AND TRIM(category) <> ''
         )
        GROUP BY TRIM(category)`,
    )
    .all() as Array<{ category: string; uses: number }>;
}
