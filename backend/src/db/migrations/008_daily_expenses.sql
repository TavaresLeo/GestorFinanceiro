-- ===========================================================================
-- 008_daily_expenses.sql — Checklist de Gastos Diários (00:01 - 23:59)
-- ===========================================================================

CREATE TABLE IF NOT EXISTS daily_expenses (
  id                  TEXT PRIMARY KEY,
  expense_date        TEXT NOT NULL,
  description         TEXT NOT NULL,
  amount_cents        INTEGER NOT NULL CHECK (amount_cents > 0),
  payment_method      TEXT NOT NULL CHECK (payment_method IN ('pix', 'dinheiro', 'debito', 'credito')),
  card_id             TEXT NULL,
  checked             INTEGER NOT NULL DEFAULT 0 CHECK (checked IN (0, 1)),
  consolidated_at     TEXT NULL,
  consolidated_target TEXT NULL,
  created_at          TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS ix_daily_expenses_date_consolidated
  ON daily_expenses (expense_date, consolidated_at);
