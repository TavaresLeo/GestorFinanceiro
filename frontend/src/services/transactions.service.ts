import { api, isNetworkError } from './api';
import { enqueueOutbox } from './offline-queue';
import { allocateTempId, outboxToOptimisticTransaction } from '../lib/billing';
import type {
  ImportFixedResponse,
  Transaction,
  TransactionsResponse,
  TransactionStatus,
  TransactionType,
} from '../types/api';

export type CreateTransactionPayload = {
  type: TransactionType;
  description: string;
  amountCents: number;
  occurredOn: string;
  category?: string | null;
  status?: TransactionStatus;
  isFixed?: boolean;
};

export const transactionsService = {
  list: (month: string, signal?: AbortSignal) =>
    api.get<TransactionsResponse>(`/transactions?month=${month}`, signal),

  create: async (payload: CreateTransactionPayload): Promise<Transaction> => {
    try {
      return await api.post<Transaction>('/transactions', payload);
    } catch (error) {
      if (!isNetworkError(error)) throw error;

      const queued = await enqueueOutbox({
        method: 'POST',
        url: '/api/transactions',
        body: payload,
        label: payload.description,
        amountCents: payload.amountCents,
        category: payload.category ?? null,
        monthRef: payload.occurredOn.slice(0, 7),
        meta: {
          kind: 'transaction',
          tempId: allocateTempId(),
        },
      });
      return outboxToOptimisticTransaction(queued);
    }
  },

  update: (id: number, payload: Partial<CreateTransactionPayload>) =>
    api.put<Transaction>(`/transactions/${id}`, payload),

  remove: (id: number) => api.delete(`/transactions/${id}`),

  /** Clona as fixas do mês anterior; o backend ignora as já importadas. */
  importFixed: (toMonth: string, fromMonth?: string) =>
    api.post<ImportFixedResponse>('/transactions/import-fixed', { toMonth, fromMonth }),
};
