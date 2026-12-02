#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
PROJECT_DIR="$(cd "${BACKEND_DIR}/.." && pwd)"

DB_PATH="${DB_PATH:-${BACKEND_DIR}/data/financas.sqlite}"
BACKUP_DIR="${HOME}/Backups/financas"
TIMESTAMP="$(date +%Y-%m-%d_%H-%M)"
DEST_FILE="${BACKUP_DIR}/financas-${TIMESTAMP}.db"

if [[ ! -f "$DB_PATH" ]]; then
  echo "[backup] Banco não encontrado em: $DB_PATH" >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

if command -v sqlite3 >/dev/null 2>&1; then
  sqlite3 "$DB_PATH" ".backup '${DEST_FILE}'"
else
  NODE_PATH="${PROJECT_DIR}/node_modules" node -e '
    const Database = require("better-sqlite3");
    const [src, dest] = process.argv.slice(1);
    const db = new Database(src, { readonly: true });
    db.backup(dest)
      .then(() => {
        db.close();
        process.exit(0);
      })
      .catch((err) => {
        console.error("[backup] Falha no backup SQLite:", err);
        process.exit(1);
      });
  ' "$DB_PATH" "$DEST_FILE"
fi

chmod 600 "$DEST_FILE"
echo "[backup] Criado: $DEST_FILE"

# Retenção automática: mantém apenas os 12 backups mais recentes.
mapfile -t OLD_BACKUPS < <(ls -1t "${BACKUP_DIR}"/financas-*.db 2>/dev/null | tail -n +13 || true)
if (( ${#OLD_BACKUPS[@]} > 0 )); then
  rm -f -- "${OLD_BACKUPS[@]}"
  echo "[backup] Removidos ${#OLD_BACKUPS[@]} backup(s) antigo(s)."
fi
