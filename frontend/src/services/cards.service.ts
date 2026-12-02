import { api, isNetworkError } from './api';
import { enqueueOutbox } from './offline-queue';
import {
  allocateTempId,
  outboxToOptimisticPurchaseResponse,
  resolveBillingDecision,
} from '../lib/billing';
import type {
  Card,
  CreatePurchaseResponse,
  CsvConfirmResponse,
  CsvPreviewResponse,
  Statement,
  TransactionStatus,
} from '../types/api';

export type CardPayload = {
  name: string;
  brand?: string | null;
  color: string;
  closingDay: number;
  dueDay: number;
  creditLimitCents?: number | null;
};

export type PurchasePayload = {
  description: string;
  category?: string | null;
  purchasedOn: string;
  totalCents: number;
  installments: number;
  firstBillingMonth?: string | null;
};

export type CsvPreviewItemPayload = {
  purchasedOn: string;
  description: string;
  totalCents: number;
  installmentsCount: number;
  currentInstallment: number;
  category: string | null;
  importHash: string;
};

export const cardsService = {
  list: (signal?: AbortSignal) =>
    api.get<{ items: Card[] }>('/cards?includeArchived=false', signal),

  create: (payload: CardPayload) => api.post<Card>('/cards', payload),

  remove: (cardId: number) => api.delete<void>(`/cards/${cardId}`),

  statement: (cardId: number, month: string, signal?: AbortSignal) =>
    api.get<Statement>(`/cards/${cardId}/statement?month=${month}`, signal),

  createPurchase: async (
    cardId: number,
    payload: PurchasePayload,
    cardDates?: { closingDay: number; dueDay: number },
  ): Promise<CreatePurchaseResponse> => {
    try {
      return await api.post<CreatePurchaseResponse>(`/cards/${cardId}/purchases`, payload);
    } catch (error) {
      if (!isNetworkError(error)) throw error;

      const closingDay = cardDates?.closingDay ?? 1;
      const dueDay = cardDates?.dueDay ?? 10;
      const billing = resolveBillingDecision(
        payload.purchasedOn,
        closingDay,
        payload.firstBillingMonth,
      );

      const queued = await enqueueOutbox({
        method: 'POST',
        url: `/api/cards/${cardId}/purchases`,
        body: payload,
        label: payload.description,
        amountCents: payload.totalCents,
        category: payload.category ?? null,
        monthRef: billing.firstBillingMonth,
        meta: {
          kind: 'card_purchase',
          tempId: allocateTempId(),
          cardId,
          closingDay,
          dueDay,
        },
      });
      return outboxToOptimisticPurchaseResponse(queued);
    }
  },

  setInstallmentStatus: (
    cardId: number,
    purchaseId: number,
    installmentId: number,
    status: TransactionStatus,
  ) =>
    api.patch(`/cards/${cardId}/purchases/${purchaseId}/installments/${installmentId}`, {
      status,
    }),

  /** Lê o CSV sem gravar nada: devolve hashes, duplicados e categorias sugeridas. */
  importPreview: (cardId: number, csvText: string, defaultCategory?: string | null) =>
    api.post<CsvPreviewResponse>(`/cards/${cardId}/import/preview`, {
      csvText,
      defaultCategory: defaultCategory ?? null,
    }),

  /** Grava as linhas escolhidas; hashes repetidos são ignorados no servidor. */
  importConfirm: (cardId: number, items: CsvPreviewItemPayload[]) =>
    api.post<CsvConfirmResponse>(`/cards/${cardId}/import/confirm`, { items }),
};
