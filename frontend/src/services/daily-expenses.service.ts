import { api } from './api';
import type {
  ConsolidateDailyExpensesResponse,
  CreateDailyExpensePayload,
  DailyExpenseItem,
  DailyExpensesTodayResponse,
} from '../types/api';

export const dailyExpensesService = {
  getToday(signal?: AbortSignal): Promise<DailyExpensesTodayResponse> {
    return api.get<DailyExpensesTodayResponse>('/daily-expenses/today', signal);
  },

  create(payload: CreateDailyExpensePayload): Promise<DailyExpenseItem> {
    return api.post<DailyExpenseItem>('/daily-expenses', payload);
  },

  toggle(id: string): Promise<DailyExpenseItem> {
    return api.patch<DailyExpenseItem>(`/daily-expenses/${encodeURIComponent(id)}/toggle`, {});
  },

  remove(id: string): Promise<void> {
    return api.delete<void>(`/daily-expenses/${encodeURIComponent(id)}`);
  },

  consolidateNow(): Promise<ConsolidateDailyExpensesResponse> {
    return api.post<ConsolidateDailyExpensesResponse>('/daily-expenses/consolidate', {});
  },
};
