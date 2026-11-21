-- ===========================================================================
-- 001_init.sql — Schema V1 do controle financeiro pessoal
--
-- Convenções:
--   * Valores monetários em CENTAVOS (INTEGER), nunca float.
--   * Datas em ISO-8601: 'YYYY-MM-DD' (dia) ou 'YYYY-MM' (mês de referência).
--   * Timestamps em UTC: 'YYYY-MM-DDTHH:MM:SS.SSSZ'.
--   * status: 'paid' | 'pending'
-- ===========================================================================

-- Metadados gerais do app (ex.: PIN alterado pela última vez, preferências).
CREATE TABLE IF NOT EXISTS app_meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- ---------------------------------------------------------------------------
-- Cartões de crédito
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS cards (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  name                TEXT    NOT NULL,
  brand               TEXT,
  color               TEXT    NOT NULL DEFAULT '#6366F1',
  closing_day         INTEGER NOT NULL CHECK (closing_day BETWEEN 1 AND 31),
  due_day             INTEGER NOT NULL CHECK (due_day BETWEEN 1 AND 31),
  credit_limit_cents  INTEGER CHECK (credit_limit_cents IS NULL OR credit_limit_cents >= 0),
  is_archived         INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
  created_at          TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at          TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_cards_name ON cards (name COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS ix_cards_archived ON cards (is_archived);

-- ---------------------------------------------------------------------------
-- Entradas (salário, freelas) e saídas gerais (contas fixas, débito/PIX)
-- NÃO inclui gastos de cartão: esses vivem em card_installments.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transactions (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  type            TEXT    NOT NULL CHECK (type IN ('income', 'expense')),
  description     TEXT    NOT NULL,
  category        TEXT,
  amount_cents    INTEGER NOT NULL CHECK (amount_cents > 0),
  occurred_on     TEXT    NOT NULL
                          CHECK (occurred_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  month_ref       TEXT    GENERATED ALWAYS AS (substr(occurred_on, 1, 7)) STORED,
  status          TEXT    NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'pending')),
  is_fixed        INTEGER NOT NULL DEFAULT 0 CHECK (is_fixed IN (0, 1)),
  -- Agrupa a "mesma" despesa fixa entre meses (origem + clones importados).
  fixed_group_id  INTEGER,
  notes           TEXT,
  created_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS ix_transactions_month      ON transactions (month_ref);
CREATE INDEX IF NOT EXISTS ix_transactions_type_month ON transactions (type, month_ref);
CREATE INDEX IF NOT EXISTS ix_transactions_status     ON transactions (status);
CREATE INDEX IF NOT EXISTS ix_transactions_fixed      ON transactions (is_fixed, fixed_group_id);

-- ---------------------------------------------------------------------------
-- Compra no cartão (registro "mãe"): guarda a intenção do usuário
-- (3x, 10x...) e a data original. Uma compra à vista gera 1 parcela.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS card_purchases (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  card_id               INTEGER NOT NULL REFERENCES cards (id) ON DELETE CASCADE,
  description           TEXT    NOT NULL,
  category              TEXT,
  purchase_on           TEXT    NOT NULL
                                CHECK (purchase_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  first_billing_month   TEXT    NOT NULL
                                CHECK (first_billing_month GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'),
  total_cents           INTEGER NOT NULL CHECK (total_cents > 0),
  installments_count    INTEGER NOT NULL DEFAULT 1
                                CHECK (installments_count BETWEEN 1 AND 48),
  notes                 TEXT,
  created_at            TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at            TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS ix_card_purchases_card ON card_purchases (card_id, first_billing_month);

-- ---------------------------------------------------------------------------
-- Lançamentos individuais gerados pelo parcelamento.
-- Toda despesa de cartão aparece aqui, uma linha por mês de fatura.
-- card_id é redundante em relação a purchase_id, mas garante o isolamento
-- por cartão em consultas e em ON DELETE sem depender de JOIN.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS card_installments (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  purchase_id          INTEGER NOT NULL REFERENCES card_purchases (id) ON DELETE CASCADE,
  card_id              INTEGER NOT NULL REFERENCES cards (id) ON DELETE CASCADE,
  installment_number   INTEGER NOT NULL CHECK (installment_number >= 1),
  installments_total   INTEGER NOT NULL CHECK (installments_total >= 1),
  amount_cents         INTEGER NOT NULL CHECK (amount_cents > 0),
  billing_month        TEXT    NOT NULL
                               CHECK (billing_month GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'),
  due_on               TEXT    NOT NULL
                               CHECK (due_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  status               TEXT    NOT NULL DEFAULT 'pending'
                               CHECK (status IN ('pending', 'paid')),
  created_at           TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at           TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (purchase_id, installment_number)
);

CREATE INDEX IF NOT EXISTS ix_installments_card_month
  ON card_installments (card_id, billing_month);
CREATE INDEX IF NOT EXISTS ix_installments_month
  ON card_installments (billing_month);
CREATE INDEX IF NOT EXISTS ix_installments_status
  ON card_installments (status);

-- ---------------------------------------------------------------------------
-- Sessões emitidas após validar o PIN.
-- Guardamos apenas o HASH do token (sha256), nunca o token em claro.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sessions (
  id            TEXT PRIMARY KEY,
  token_hash    TEXT NOT NULL UNIQUE,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expires_at    TEXT NOT NULL,
  last_used_at  TEXT,
  revoked_at    TEXT,
  user_agent    TEXT
);

CREATE INDEX IF NOT EXISTS ix_sessions_expires ON sessions (expires_at);
CREATE INDEX IF NOT EXISTS ix_sessions_revoked ON sessions (revoked_at);

-- ---------------------------------------------------------------------------
-- Visão auxiliar: totais de cartão por mês, já por cartão (isolado).
-- ---------------------------------------------------------------------------
CREATE VIEW IF NOT EXISTS v_card_month_totals AS
SELECT
  ci.card_id                                        AS card_id,
  ci.billing_month                                  AS billing_month,
  SUM(ci.amount_cents)                              AS total_cents,
  SUM(CASE WHEN ci.status = 'paid'
           THEN ci.amount_cents ELSE 0 END)         AS paid_cents,
  SUM(CASE WHEN ci.status = 'pending'
           THEN ci.amount_cents ELSE 0 END)         AS pending_cents,
  COUNT(*)                                          AS entries
FROM card_installments ci
GROUP BY ci.card_id, ci.billing_month;
