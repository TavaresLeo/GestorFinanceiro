import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { getDb } from '../../../db/connection.js';
import {
  createCard,
  deleteCardById,
  getCardOrThrow,
  listAllCards,
  updateCardById,
} from '../services/cards.service.js';
import { mapCard } from '../repositories/cards.repository.js';
import {
  createCardPurchase,
  deleteCardPurchase,
  getCardStatement,
  setInstallmentStatus,
} from '../services/purchases.service.js';
import {
  confirmCardImport,
  previewCardImport,
} from '../services/card-import.service.js';

const idSchema = z.object({ id: z.coerce.number().int().positive() });

const purchaseParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
  purchaseId: z.coerce.number().int().positive(),
});

const installmentParamsSchema = purchaseParamsSchema.extend({
  installmentId: z.coerce.number().int().positive(),
});

const cardBodySchema = z.object({
  name: z.string().trim().min(1).max(60),
  brand: z.string().trim().max(30).nullish(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'color deve ser um hex no formato #RRGGBB')
    .default('#6366F1'),
  closingDay: z.number().int().min(1).max(31),
  dueDay: z.number().int().min(1).max(31),
  creditLimitCents: z.number().int().min(0).nullish(),
});

const cardUpdateSchema = cardBodySchema.partial().extend({
  isArchived: z.boolean().optional(),
});

const purchaseBodySchema = z.object({
  description: z.string().trim().min(1).max(120),
  category: z.string().trim().max(40).nullish(),
  purchasedOn: z.string(),
  totalCents: z.number().int().positive(),
  installments: z.number().int().min(1).max(48).optional(),
  firstBillingMonth: z.string().nullish(),
  notes: z.string().trim().max(500).nullish(),
});

const statementQuerySchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
});

const listQuerySchema = z.object({
  includeArchived: z.enum(['true', 'false']).optional(),
});

const installmentStatusSchema = z.object({
  status: z.enum(['pending', 'paid']),
});

const importPreviewSchema = z.object({
  csvText: z.string().min(1).max(200_000),
  defaultCategory: z.string().trim().max(40).nullish(),
});

const importConfirmSchema = z.object({
  items: z
    .array(
      z.object({
        purchasedOn: z.string(),
        description: z.string().trim().min(1).max(120),
        totalCents: z.number().int().positive(),
        installmentsCount: z.number().int().min(1).max(48),
        currentInstallment: z.number().int().min(1).max(48).optional(),
        category: z.string().trim().max(40).nullish(),
        importHash: z.string().regex(/^[0-9a-f]{64}$/),
      }),
    )
    .max(500),
});

export async function listCardsHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { includeArchived } = listQuerySchema.parse(request.query);
  return reply.send({ items: listAllCards(getDb(), includeArchived === 'true') });
}

export async function getCardHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = idSchema.parse(request.params);
  return reply.send(mapCard(getCardOrThrow(getDb(), id)));
}

export async function createCardHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const parsed = cardBodySchema.parse(request.body);

  // Normaliza opcionais para null: better-sqlite3 trata `undefined` como
  // parâmetro ausente, e a coluna é NULL no banco.
  return reply.status(201).send(
    createCard(getDb(), {
      name: parsed.name,
      brand: parsed.brand ?? null,
      color: parsed.color,
      closingDay: parsed.closingDay,
      dueDay: parsed.dueDay,
      creditLimitCents: parsed.creditLimitCents ?? null,
    }),
  );
}

export async function updateCardHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = idSchema.parse(request.params);
  const body = cardUpdateSchema.parse(request.body);
  return reply.send(updateCardById(getDb(), id, body));
}

export async function deleteCardHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = idSchema.parse(request.params);
  deleteCardById(getDb(), id);
  return reply.status(204).send();
}

export async function statementHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = idSchema.parse(request.params);
  const query = statementQuerySchema.parse(request.query);
  const month = query.month ?? new Date().toISOString().slice(0, 7);
  return reply.send(getCardStatement(getDb(), id, month));
}

export async function createPurchaseHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = idSchema.parse(request.params);
  const body = purchaseBodySchema.parse(request.body);
  return reply.status(201).send(createCardPurchase(getDb(), id, body));
}

export async function deletePurchaseHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id, purchaseId } = purchaseParamsSchema.parse(request.params);
  deleteCardPurchase(getDb(), id, purchaseId);
  return reply.status(204).send();
}

export async function previewImportHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = idSchema.parse(request.params);
  const body = importPreviewSchema.parse(request.body);
  return reply.send(previewCardImport(getDb(), id, body));
}

export async function confirmImportHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = idSchema.parse(request.params);
  const body = importConfirmSchema.parse(request.body);
  return reply.send(confirmCardImport(getDb(), id, body));
}

export async function updateInstallmentHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id, purchaseId, installmentId } = installmentParamsSchema.parse(request.params);
  const { status } = installmentStatusSchema.parse(request.body);
  return reply.send(setInstallmentStatus(getDb(), id, purchaseId, installmentId, status));
}
