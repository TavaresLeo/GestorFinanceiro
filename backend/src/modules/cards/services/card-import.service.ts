/**
 * Importação de fatura de cartão via CSV.
 *
 * Fluxo em duas etapas: `preview` apenas lê e classifica (nada é gravado);
 * `confirm` grava dentro de uma única transação, ignorando hashes repetidos.
 * Uma mesma linha nunca entra duas vezes no mesmo cartão — nem por clique
 * duplo, porque o índice único (card_id, import_hash) é a última barreira.
 */
import { createHash } from 'node:crypto';
import type { Db } from '../../../db/connection.js';
import { HttpError } from '../../../shared/http-error.js';
import { getCardOrThrow } from './cards.service.js';
import { parseCardCsv } from './csv-parser.js';
import { createCardPurchase } from './purchases.service.js';
import {
  listCategoryHistory,
  listImportHashes,
  purchaseExistsByImportHash,
} from '../repositories/purchases.repository.js';

const MAX_IMPORT_ITEMS = 500;

/** Chave de comparação textual: sem caixa, sem acento, sem pontuação. */
function matchKey(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Normalização usada no hash: só caixa e espaços, preservando o texto. */
function normalizeForHash(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function buildImportHash(
  cardId: number,
  purchasedOn: string,
  description: string,
  totalCents: number,
  installmentInfo: string | null,
): string {
  const payload = [
    cardId,
    purchasedOn,
    normalizeForHash(description),
    totalCents,
    installmentInfo ?? '',
  ].join('|');
  return createHash('sha256').update(payload).digest('hex');
}

type HistoryIndex = Map<string, Map<string, number>>;

function buildHistoryIndex(db: Db): HistoryIndex {
  const index: HistoryIndex = new Map();

  for (const row of listCategoryHistory(db)) {
    const key = matchKey(row.description);
    if (!key) continue;

    const categories = index.get(key) ?? new Map<string, number>();
    categories.set(row.category, (categories.get(row.category) ?? 0) + 1);
    index.set(key, categories);
  }

  return index;
}

function mostFrequent(categories: Map<string, number>): string {
  let best = '';
  let bestCount = -1;
  for (const [category, count] of categories) {
    if (count > bestCount) {
      best = category;
      bestCount = count;
    }
  }
  return best;
}

/**
 * Categoria sugerida: correspondência exata primeiro; depois parcial
 * ("UBER *TRIP" ↔ "Uber Trip"), escolhendo o histórico mais longo. Sem
 * correspondência, usa `defaultCategory` (ou null).
 */
function suggestCategory(
  description: string,
  history: HistoryIndex,
  defaultCategory: string | null,
): string | null {
  const key = matchKey(description);

  if (key) {
    const exact = history.get(key);
    if (exact) return mostFrequent(exact);

    let bestMatch: { length: number; categories: Map<string, number> } | null = null;
    for (const [historyKey, categories] of history) {
      if (historyKey.length < 3) continue;

      const partial = historyKey.includes(key) || key.includes(historyKey);
      if (!partial) continue;

      if (!bestMatch || historyKey.length > bestMatch.length) {
        bestMatch = { length: historyKey.length, categories };
      }
    }

    if (bestMatch) return mostFrequent(bestMatch.categories);
  }

  return defaultCategory;
}

export type ImportPreviewItem = {
  rowNumber: number;
  purchasedOn: string;
  description: string;
  totalCents: number;
  installmentsCount: number;
  currentInstallment: number;
  importHash: string;
  alreadyImported: boolean;
  suggestedCategory: string | null;
};

export type ImportPreviewResult = {
  items: ImportPreviewItem[];
  skippedLines: number;
};

export type PreviewImportPayload = {
  csvText: string;
  defaultCategory?: string | null;
};

export function previewCardImport(
  db: Db,
  cardId: number,
  payload: PreviewImportPayload,
): ImportPreviewResult {
  getCardOrThrow(db, cardId);

  const { rows, skippedLines } = parseCardCsv(payload.csvText);
  const existingHashes = new Set(listImportHashes(db, cardId));
  const history = buildHistoryIndex(db);
  const defaultCategory = payload.defaultCategory?.trim() || null;

  const items = rows.map<ImportPreviewItem>((row) => {
    const importHash = buildImportHash(
      cardId,
      row.purchasedOn,
      row.description,
      row.totalCents,
      row.installmentInfo,
    );

    return {
      rowNumber: row.rowNumber,
      purchasedOn: row.purchasedOn,
      description: row.description,
      totalCents: row.totalCents,
      installmentsCount: row.installmentsCount,
      currentInstallment: row.currentInstallment,
      importHash,
      alreadyImported: existingHashes.has(importHash),
      suggestedCategory: suggestCategory(row.description, history, defaultCategory),
    };
  });

  return { items, skippedLines };
}

export type ConfirmImportItem = {
  purchasedOn: string;
  description: string;
  totalCents: number;
  installmentsCount: number;
  category?: string | null;
  importHash: string;
  currentInstallment?: number;
};

export type ConfirmImportPayload = {
  items: ConfirmImportItem[];
};

export type ConfirmImportResult = {
  created: number;
  skipped: number;
};

/**
 * Grava as linhas confirmadas. Recalcula cada hash no servidor: o valor vindo
 * do cliente é apenas conferido, nunca confiado no lugar do cálculo.
 */
export function confirmCardImport(
  db: Db,
  cardId: number,
  payload: ConfirmImportPayload,
): ConfirmImportResult {
  getCardOrThrow(db, cardId);

  if (payload.items.length > MAX_IMPORT_ITEMS) {
    throw HttpError.badRequest(`Envie no máximo ${MAX_IMPORT_ITEMS} linhas por importação.`);
  }

  const prepared = payload.items.map((item) => {
    const installmentsCount = item.installmentsCount;
    const currentInstallment = item.currentInstallment ?? 1;
    const installmentInfo = installmentsCount > 1 ? `${currentInstallment}/${installmentsCount}` : null;

    const importHash = buildImportHash(
      cardId,
      item.purchasedOn,
      item.description,
      item.totalCents,
      installmentInfo,
    );

    if (importHash !== item.importHash) {
      throw HttpError.badRequest(
        `Hash de importação inválido para "${item.description}": refaça a pré-visualização.`,
      );
    }

    return { ...item, installmentsCount, importHash };
  });

  const run = db.transaction((): ConfirmImportResult => {
    const seen = new Set<string>();
    let created = 0;
    let skipped = 0;

    for (const item of prepared) {
      if (seen.has(item.importHash) || purchaseExistsByImportHash(db, cardId, item.importHash)) {
        skipped += 1;
        continue;
      }

      seen.add(item.importHash);
      createCardPurchase(db, cardId, {
        description: item.description,
        category: item.category?.trim() || null,
        purchasedOn: item.purchasedOn,
        totalCents: item.totalCents,
        installments: item.installmentsCount,
        importHash: item.importHash,
      });
      created += 1;
    }

    return { created, skipped };
  });

  return run();
}
