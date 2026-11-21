-- ===========================================================================
-- 002_fixed_group_unique.sql
-- Garante no nível do banco a idempotência da clonagem de despesas fixas:
-- um mesmo fixed_group_id só pode ter UMA linha por mês de referência.
-- A verificação no service continua existindo (para devolver `skipped`
-- sem erro); este índice é a rede de segurança contra duplicação.
-- ===========================================================================

CREATE UNIQUE INDEX IF NOT EXISTS ux_transactions_fixed_group_month
  ON transactions (fixed_group_id, month_ref)
  WHERE fixed_group_id IS NOT NULL;
