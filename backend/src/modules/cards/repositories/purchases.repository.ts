import type { Db } from '../../../db/connection.js';

export type PurchaseRow = {
  id: number;
  card_id: number;
  description: string;
  category: string | null;
  purchase_on: string;
  first_billing_month: string;
  total_cents: number;
  installments_count: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type InstallmentRow = {
  id: number;
  purchase_id: number;
  card_id: number;
  installment_number: number;
  installments_total: number;
  amount_cents: number;
  billing_month: string;
  due_on: string;
  status: 'pending' | 'paid';
  created_at: string;
  updated_at: string;
};

export type InstallmentDetailRow = InstallmentRow & {
  description: string;
  category: string | null;
  purchase_on: string;
  purchase_total_cents: number;
};

export type PurchaseDto = {
  id: number;
  cardId: number;
  description: string;
  category: string | null;
  purchasedOn: string;
  firstBillingMonth: string;
  totalCents: number;
  installmentsCount: number;
  notes: string | null;
  createdAt: string;
};

export type InstallmentDto = {
  id: number;
  purchaseId: number;
  cardId: number;
  installmentNumber: number;
  installmentsTotal: number;
  amountCents: number;
  billingMonth: string;
  dueOn: string;
  status: 'pending' | 'paid';
};

export function mapPurchase(row: PurchaseRow): PurchaseDto {
  return {
    id: row.id,
    cardId: row.card_id,
    description: row.description,
    category: row.category,
    purchasedOn: row.purchase_on,
    firstBillingMonth: row.first_billing_month,
    totalCents: row.total_cents,
    installmentsCount: row.installments_count,
    notes: row.notes,
    createdAt: row.created_at,
  };
}

export function mapInstallment(row: InstallmentRow): InstallmentDto {
  return {
    id: row.id,
    purchaseId: row.purchase_id,
    cardId: row.card_id,
    installmentNumber: row.installment_number,
    installmentsTotal: row.installments_total,
    amountCents: row.amount_cents,
    billingMonth: row.billing_month,
    dueOn: row.due_on,
    status: row.status,
  };
}

export type InsertPurchaseInput = {
  cardId: number;
  description: string;
  category: string | null;
  purchasedOn: string;
  firstBillingMonth: string;
  totalCents: number;
  installmentsCount: number;
  notes: string | null;
  /** SHA-256 da linha do CSV; NULL em compras lançadas manualmente. */
  importHash?: string | null;
};

export function insertPurchase(db: Db, input: InsertPurchaseInput): number {
  const info = db
    .prepare(
      `INSERT INTO card_purchases
         (card_id, description, category, purchase_on, first_billing_month,
          total_cents, installments_count, notes, import_hash)
       VALUES
         (@cardId, @description, @category, @purchasedOn, @firstBillingMonth,
          @totalCents, @installmentsCount, @notes, @importHash)`,
    )
    .run({ ...input, importHash: input.importHash ?? null });
  return Number(info.lastInsertRowid);
}

/** Hashes de importação já gravados para este cartão (deduplicação). */
export function listImportHashes(db: Db, cardId: number): string[] {
  const rows = db
    .prepare(
      `SELECT import_hash FROM card_purchases
        WHERE card_id = ? AND import_hash IS NOT NULL`,
    )
    .all(cardId) as Array<{ import_hash: string }>;
  return rows.map((row) => row.import_hash);
}

export function purchaseExistsByImportHash(
  db: Db,
  cardId: number,
  importHash: string,
): boolean {
  const row = db
    .prepare('SELECT 1 AS found FROM card_purchases WHERE card_id = ? AND import_hash = ?')
    .get(cardId, importHash) as { found: number } | undefined;
  return row !== undefined;
}

/** Histórico de descrição → categoria para a auto-sugestão da importação. */
export function listCategoryHistory(
  db: Db,
): Array<{ description: string; category: string }> {
  return db
    .prepare(
      `SELECT description, category FROM card_purchases
        WHERE category IS NOT NULL AND TRIM(category) <> ''
        UNION
       SELECT description, category FROM transactions
        WHERE type = 'expense' AND category IS NOT NULL AND TRIM(category) <> ''`,
    )
    .all() as Array<{ description: string; category: string }>;
}

export type InsertInstallmentInput = {
  purchaseId: number;
  cardId: number;
  installmentNumber: number;
  installmentsTotal: number;
  amountCents: number;
  billingMonth: string;
  dueOn: string;
};

export function insertInstallment(db: Db, input: InsertInstallmentInput): number {
  const info = db
    .prepare(
      `INSERT INTO card_installments
         (purchase_id, card_id, installment_number, installments_total,
          amount_cents, billing_month, due_on)
       VALUES
         (@purchaseId, @cardId, @installmentNumber, @installmentsTotal,
          @amountCents, @billingMonth, @dueOn)`,
    )
    .run(input);
  return Number(info.lastInsertRowid);
}

export function findPurchaseById(db: Db, purchaseId: number): PurchaseRow | undefined {
  return db.prepare('SELECT * FROM card_purchases WHERE id = ?').get(purchaseId) as
    | PurchaseRow
    | undefined;
}

export function findPurchaseScoped(
  db: Db,
  cardId: number,
  purchaseId: number,
): PurchaseRow | undefined {
  return db
    .prepare('SELECT * FROM card_purchases WHERE id = ? AND card_id = ?')
    .get(purchaseId, cardId) as PurchaseRow | undefined;
}

export function deletePurchase(db: Db, cardId: number, purchaseId: number): boolean {
  return (
    db.prepare('DELETE FROM card_purchases WHERE id = ? AND card_id = ?').run(purchaseId, cardId)
      .changes > 0
  );
}

/**
 * Fatura de UM cartão em UM mês — a consulta que materializa o isolamento:
 * sempre filtrada por card_id, nunca agregando outros cartões.
 */
export function listInstallmentsByCardMonth(
  db: Db,
  cardId: number,
  billingMonth: string,
): InstallmentDetailRow[] {
  return db
    .prepare(
      `SELECT ci.*, p.description, p.category, p.purchase_on, p.total_cents AS purchase_total_cents
         FROM card_installments ci
         JOIN card_purchases p ON p.id = ci.purchase_id
        WHERE ci.card_id = ? AND ci.billing_month = ?
        ORDER BY p.purchase_on, ci.installment_number`,
    )
    .all(cardId, billingMonth) as InstallmentDetailRow[];
}

export function listInstallmentsByPurchase(db: Db, purchaseId: number): InstallmentRow[] {
  return db
    .prepare(
      'SELECT * FROM card_installments WHERE purchase_id = ? ORDER BY installment_number',
    )
    .all(purchaseId) as InstallmentRow[];
}

export function findInstallmentScoped(
  db: Db,
  params: { cardId: number; purchaseId: number; installmentId: number },
): InstallmentRow | undefined {
  return db
    .prepare(
      `SELECT * FROM card_installments
        WHERE id = ? AND purchase_id = ? AND card_id = ?`,
    )
    .get(params.installmentId, params.purchaseId, params.cardId) as InstallmentRow | undefined;
}

export function updateInstallmentStatus(
  db: Db,
  installmentId: number,
  status: 'pending' | 'paid',
): void {
  db.prepare(
    `UPDATE card_installments
        SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE id = ?`,
  ).run(status, installmentId);
}
