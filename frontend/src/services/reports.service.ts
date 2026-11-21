import { api } from './api';
import type { CategoryBreakdown, EvolutionReport, MonthlyReport } from '../types/api';

export const reportsService = {
  monthly: (month: string, signal?: AbortSignal) =>
    api.get<MonthlyReport>(`/reports/monthly?month=${month}`, signal),

  /** Janela retroativa terminando em `month` (inclusive). */
  evolution: (month: string, months = 6, signal?: AbortSignal) =>
    api.get<EvolutionReport>(`/reports/evolution?month=${month}&months=${months}`, signal),

  /** Gastos do mês por categoria (saídas gerais + parcelas de cartão). */
  categories: (month: string, signal?: AbortSignal) =>
    api.get<CategoryBreakdown>(`/reports/categories?month=${month}`, signal),

  monthlyCsv: (month: string) => api.blob(`/reports/monthly/csv?month=${month}`),
};
