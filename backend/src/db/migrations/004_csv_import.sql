-- ===========================================================================
-- 004_csv_import.sql — Importação de fatura de cartão via CSV
--
-- `import_hash` guarda o SHA-256 determinístico da linha importada
-- (cardId|data|descrição normalizada|total|parcela). O índice único é PARCIAL:
-- compras lançadas manualmente continuam com import_hash NULL e não colidem
-- entre si; só linhas importadas de um mesmo cartão são deduplicadas.
-- ===========================================================================

ALTER TABLE card_purchases ADD COLUMN import_hash TEXT;

CREATE UNIQUE INDEX ux_card_purchases_import_hash
  ON card_purchases (card_id, import_hash)
  WHERE import_hash IS NOT NULL;
