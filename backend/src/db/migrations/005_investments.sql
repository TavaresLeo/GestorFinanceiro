-- ===========================================================================
-- 005_investments.sql — Cache de indicadores BCB e pareceres do Consultor IA
-- ===========================================================================

CREATE TABLE IF NOT EXISTS market_indicators_cache (
  key        TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS advisor_insights (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  amount_cents      INTEGER NOT NULL,
  goal              TEXT,
  horizon_months    INTEGER NOT NULL,
  question          TEXT,
  agent1_diagnosis  TEXT    NOT NULL,
  agent2_strategy   TEXT    NOT NULL,
  agent3_review     TEXT    NOT NULL,
  debt_alerts_json  TEXT    NOT NULL DEFAULT '[]',
  vetoed_volatile   INTEGER NOT NULL DEFAULT 0 CHECK (vetoed_volatile IN (0, 1)),
  safe_amount_cents INTEGER NOT NULL DEFAULT 0,
  model_used        TEXT,
  created_at        TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS ix_advisor_insights_created
  ON advisor_insights (created_at DESC);
