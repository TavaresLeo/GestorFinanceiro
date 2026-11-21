-- ===========================================================================
-- 003_budgets.sql — Metas (tetos) de gasto por categoria
--
-- Uma meta por categoria, sem vínculo com um mês específico: o limite vale para
-- todo mês e o consumo é recalculado no mês consultado.
--
-- `category_normalized` (lower + trim) é a chave lógica: "Alimentação" e
-- " alimentação " são a MESMA meta. `category` guarda o nome de exibição
-- escolhido pelo usuário, atualizado pelo upsert.
-- ===========================================================================

CREATE TABLE IF NOT EXISTS category_budgets (
  id                  TEXT    PRIMARY KEY,
  category            TEXT    NOT NULL,
  category_normalized TEXT    NOT NULL UNIQUE,
  limit_cents         INTEGER NOT NULL CHECK (limit_cents > 0),
  created_at          TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at          TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
