-- ===========================================================================
-- 007_aureus_chat.sql — Histórico conversacional do Aureus Copiloto IA
-- ===========================================================================

CREATE TABLE IF NOT EXISTS aureus_chat_messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  role       TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content    TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
