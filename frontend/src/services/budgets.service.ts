import { api } from './api';
import type { Budget, BudgetsResponse, UpsertBudgetPayload } from '../types/api';

export const budgetsService = {
  /** Metas cadastradas já com o consumo do mês informado. */
  list: (month: string, signal?: AbortSignal) =>
    api.get<BudgetsResponse>(`/budgets?month=${month}`, signal),

  /** Categorias já usadas no histórico (sugestões do formulário). */
  categories: async (signal?: AbortSignal): Promise<string[]> => {
    const response = await api.get<{ items: string[] }>('/budgets/categories', signal);
    return response.items;
  },

  upsert: (payload: UpsertBudgetPayload) => api.put<Budget>('/budgets', payload),

  remove: (id: string) => api.delete(`/budgets/${encodeURIComponent(id)}`),
};
