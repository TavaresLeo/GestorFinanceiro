-- ===========================================================================
-- 006_advisor_trend.sql — Coluna para o Agente Analista de Tendência 3M
-- ===========================================================================

ALTER TABLE advisor_insights
  ADD COLUMN agent_trend_3m TEXT NOT NULL DEFAULT '';
