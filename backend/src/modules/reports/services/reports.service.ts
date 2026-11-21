import type { Db } from '../../../db/connection.js';
import { addMonths, currentMonth, isValidMonth } from '../../../shared/dates.js';
import { HttpError } from '../../../shared/http-error.js';
import {
  getCardTotals,
  getCardTotalsByRange,
  getExpensesByCategory,
  getGeneralTotals,
  getGeneralTotalsByRange,
  listMonthInstallments,
  listMonthTransactions,
} from '../repositories/reports.repository.js';

export type CardReport = {
  cardId: number;
  name: string;
  brand: string | null;
  color: string;
  totalCents: number;
  paidCents: number;
  pendingCents: number;
  entries: number;
};

export type MonthlyReport = {
  month: string;
  income: { totalCents: number; entries: number };
  generalExpenses: {
    totalCents: number;
    paidCents: number;
    pendingCents: number;
    entries: number;
  };
  /** Cada cartão aparece isolado, com seu próprio total. */
  cards: CardReport[];
  cardsTotalCents: number;
  totalOutflowCents: number;
  netBalanceCents: number;
  /** (saídas gerais + cartões) / entradas × 100. `null` quando não há entradas. */
  commitmentPercent: number | null;
};

export function getMonthlyReport(db: Db, month: string = currentMonth()): MonthlyReport {
  if (!isValidMonth(month)) throw HttpError.badRequest('month inválido: use YYYY-MM.');

  const generalTotals = getGeneralTotals(db, month);

  let incomeCents = 0;
  let incomeEntries = 0;
  let expenseTotal = 0;
  let expensePaid = 0;
  let expensePending = 0;
  let expenseEntries = 0;

  for (const row of generalTotals) {
    if (row.type === 'income') {
      incomeCents += row.total_cents;
      incomeEntries += row.entries;
      continue;
    }
    expenseTotal += row.total_cents;
    expenseEntries += row.entries;
    if (row.status === 'paid') expensePaid += row.total_cents;
    else expensePending += row.total_cents;
  }

  const cards: CardReport[] = getCardTotals(db, month).map((row) => ({
    cardId: row.card_id,
    name: row.name,
    brand: row.brand,
    color: row.color,
    totalCents: row.total_cents,
    paidCents: row.paid_cents,
    pendingCents: row.pending_cents,
    entries: row.entries,
  }));

  const cardsTotalCents = cards.reduce((total, card) => total + card.totalCents, 0);
  const totalOutflowCents = expenseTotal + cardsTotalCents;
  const commitmentPercent =
    incomeCents > 0 ? Number(((totalOutflowCents / incomeCents) * 100).toFixed(1)) : null;

  return {
    month,
    income: { totalCents: incomeCents, entries: incomeEntries },
    generalExpenses: {
      totalCents: expenseTotal,
      paidCents: expensePaid,
      pendingCents: expensePending,
      entries: expenseEntries,
    },
    cards,
    cardsTotalCents,
    totalOutflowCents,
    netBalanceCents: incomeCents - totalOutflowCents,
    commitmentPercent,
  };
}

export type MonthlyDetail = {
  report: MonthlyReport;
  transactions: ReturnType<typeof listMonthTransactions>;
  installments: ReturnType<typeof listMonthInstallments>;
};

export function getMonthlyDetail(db: Db, month: string): MonthlyDetail {
  return {
    report: getMonthlyReport(db, month),
    transactions: listMonthTransactions(db, month),
    installments: listMonthInstallments(db, month),
  };
}

export type EvolutionPoint = {
  month: string;
  incomeCents: number;
  generalExpenseCents: number;
  cardsExpenseCents: number;
  totalExpenseCents: number;
  netBalanceCents: number;
};

export type EvolutionReport = {
  month: string;
  from: string;
  to: string;
  months: number;
  series: EvolutionPoint[];
};

const DEFAULT_EVOLUTION_MONTHS = 6;
const MAX_EVOLUTION_MONTHS = 24;

/**
 * Janela retroativa de `months` meses terminando em `month`. Meses sem
 * lançamento aparecem zerados para o gráfico manter o eixo contínuo.
 */
export function getEvolution(
  db: Db,
  month: string = currentMonth(),
  months: number = DEFAULT_EVOLUTION_MONTHS,
): EvolutionReport {
  if (!isValidMonth(month)) throw HttpError.badRequest('month inválido: use YYYY-MM.');
  if (!Number.isInteger(months) || months < 1 || months > MAX_EVOLUTION_MONTHS) {
    throw HttpError.badRequest(`months deve ser um inteiro entre 1 e ${MAX_EVOLUTION_MONTHS}.`);
  }

  const from = addMonths(month, -(months - 1));

  const generalByMonth = new Map<string, { income: number; expense: number }>();
  for (const row of getGeneralTotalsByRange(db, from, month)) {
    const bucket = generalByMonth.get(row.month) ?? { income: 0, expense: 0 };
    if (row.type === 'income') bucket.income += row.total_cents;
    else bucket.expense += row.total_cents;
    generalByMonth.set(row.month, bucket);
  }

  const cardsByMonth = new Map<string, number>();
  for (const row of getCardTotalsByRange(db, from, month)) {
    cardsByMonth.set(row.month, row.total_cents);
  }

  const series = Array.from({ length: months }, (_, index) => {
    const reference = addMonths(from, index);
    const general = generalByMonth.get(reference) ?? { income: 0, expense: 0 };
    const cards = cardsByMonth.get(reference) ?? 0;
    const totalExpenseCents = general.expense + cards;

    return {
      month: reference,
      incomeCents: general.income,
      generalExpenseCents: general.expense,
      cardsExpenseCents: cards,
      totalExpenseCents,
      netBalanceCents: general.income - totalExpenseCents,
    };
  });

  return { month, from, to: month, months, series };
}

export type CategoryItem = {
  category: string;
  generalCents: number;
  cardsCents: number;
  totalCents: number;
  percentOfTotal: number;
};

export type CategoryBreakdown = {
  month: string;
  totalCents: number;
  items: CategoryItem[];
};

/** Distribuição dos gastos do mês por categoria (geral + cartões), maior primeiro. */
export function getCategoryBreakdown(
  db: Db,
  month: string = currentMonth(),
): CategoryBreakdown {
  if (!isValidMonth(month)) throw HttpError.badRequest('month inválido: use YYYY-MM.');

  const rows = getExpensesByCategory(db, month);
  const totalCents = rows.reduce((total, row) => total + row.total_cents, 0);

  const items = rows.map((row) => ({
    category: row.category,
    generalCents: row.general_cents,
    cardsCents: row.cards_cents,
    totalCents: row.total_cents,
    percentOfTotal:
      totalCents > 0 ? Number(((row.total_cents / totalCents) * 100).toFixed(1)) : 0,
  }));

  return { month, totalCents, items };
}
