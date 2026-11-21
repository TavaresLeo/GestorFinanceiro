import { randomUUID } from 'node:crypto';
import type { Db } from '../../../db/connection.js';
import { currentMonth, isValidMonth } from '../../../shared/dates.js';
import { HttpError } from '../../../shared/http-error.js';
import {
  deleteBudget,
  findBudgetByNormalized,
  getCategorySpending,
  listBudgets,
  listKnownCategoryRows,
  mapBudget,
  upsertBudget,
  type BudgetDto,
  type BudgetRow,
} from '../repositories/budgets.repository.js';

export type BudgetStatus = 'ok' | 'warning' | 'exceeded';

export type BudgetItem = BudgetDto & {
  spentGeneralCents: number;
  spentCardsCents: number;
  spentTotalCents: number;
  /** Pode ficar negativo quando o teto é estourado. */
  remainingCents: number;
  usagePercent: number;
  status: BudgetStatus;
};

export type BudgetOverview = {
  month: string;
  items: BudgetItem[];
};

/** Chave lógica da meta: mesma regra usada no SQL (lower + trim). */
export function normalizeCategory(category: string): string {
  return category.trim().toLowerCase();
}

/**
 * limiares: < 80% ok · 80%–100% warning · > 100% exceeded.
 * A comparação é feita em inteiros (centavos), sem float, para que 80% e 100%
 * exatos caiam em `warning`.
 */
function statusFor(spentTotalCents: number, limitCents: number): BudgetStatus {
  if (spentTotalCents > limitCents) return 'exceeded';
  if (spentTotalCents * 100 >= limitCents * 80) return 'warning';
  return 'ok';
}

function toItem(
  row: BudgetRow,
  spentGeneralCents: number,
  spentCardsCents: number,
): BudgetItem {
  const spentTotalCents = spentGeneralCents + spentCardsCents;
  const usagePercent = Number(((spentTotalCents / row.limit_cents) * 100).toFixed(1));

  return {
    id: row.id,
    category: row.category,
    limitCents: row.limit_cents,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    spentGeneralCents,
    spentCardsCents,
    spentTotalCents,
    remainingCents: row.limit_cents - spentTotalCents,
    usagePercent,
    status: statusFor(spentTotalCents, row.limit_cents),
  };
}

/** Todas as metas cadastradas, já cruzadas com o consumo do mês informado. */
export function getBudgetOverview(db: Db, month: string = currentMonth()): BudgetOverview {
  if (!isValidMonth(month)) throw HttpError.badRequest('month inválido: use YYYY-MM.');

  const spending = new Map<string, { general: number; cards: number }>();
  for (const row of getCategorySpending(db, month)) {
    const key = normalizeCategory(row.category ?? '');
    if (!key) continue;
    const bucket = spending.get(key) ?? { general: 0, cards: 0 };
    bucket.general += row.general_cents;
    bucket.cards += row.cards_cents;
    spending.set(key, bucket);
  }

  const items = listBudgets(db).map((row) => {
    const spent = spending.get(row.category_normalized);
    return toItem(row, spent?.general ?? 0, spent?.cards ?? 0);
  });

  return { month, items };
}

/** Cria ou atualiza (idempotente) a meta da categoria informada. */
export function upsertCategoryBudget(
  db: Db,
  payload: { category: string; limitCents: number },
): BudgetDto {
  const category = payload.category.trim();
  if (!category) throw HttpError.badRequest('Informe a categoria da meta.');
  if (!Number.isInteger(payload.limitCents) || payload.limitCents <= 0) {
    throw HttpError.badRequest('limitCents deve ser um inteiro positivo (em centavos).');
  }

  const normalized = normalizeCategory(category);

  upsertBudget(db, {
    id: randomUUID(),
    category,
    categoryNormalized: normalized,
    limitCents: payload.limitCents,
  });

  const saved = findBudgetByNormalized(db, normalized);
  if (!saved) throw new Error('Meta não encontrada logo após o upsert.');

  return mapBudget(saved);
}

/** Remove apenas o teto: os lançamentos da categoria continuam intactos. */
export function deleteCategoryBudget(db: Db, id: string): void {
  if (!deleteBudget(db, id)) throw HttpError.notFound('Meta não encontrada.');
}

/**
 * Categorias do histórico, usadas como sugestão no formulário. Agrupa pela
 * chave normalizada ("Alimentação" e "ALIMENTAÇÃO" viram uma sugestão só),
 * mantendo o nome como foi digitado e a categoria mais usada primeiro.
 */
export function listCategorySuggestions(db: Db): string[] {
  const merged = new Map<string, { category: string; uses: number }>();

  for (const row of listKnownCategoryRows(db)) {
    const key = normalizeCategory(row.category);
    if (!key) continue;

    const current = merged.get(key);
    if (current) current.uses += row.uses;
    else merged.set(key, { category: row.category, uses: row.uses });
  }

  return [...merged.values()]
    .sort((a, b) => b.uses - a.uses || a.category.localeCompare(b.category, 'pt-BR'))
    .slice(0, 50)
    .map((entry) => entry.category);
}
