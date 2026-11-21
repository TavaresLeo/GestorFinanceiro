import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { getDb } from '../../../db/connection.js';
import {
  createTransaction,
  deleteTransactionById,
  importFixedExpenses,
  listTransactionsService,
  updateTransactionById,
} from '../services/transactions.service.js';

const idSchema = z.object({ id: z.coerce.number().int().positive() });

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

const listQuerySchema = z.object({
  month: monthSchema.optional(),
  type: z.enum(['income', 'expense']).optional(),
  status: z.enum(['paid', 'pending']).optional(),
});

const createBodySchema = z.object({
  type: z.enum(['income', 'expense']),
  description: z.string().trim().min(1).max(120),
  amountCents: z.number().int().positive(),
  occurredOn: z.string(),
  category: z.string().trim().max(40).nullish(),
  status: z.enum(['paid', 'pending']).optional(),
  isFixed: z.boolean().optional(),
  notes: z.string().trim().max(500).nullish(),
});

const updateBodySchema = z.object({
  type: z.enum(['income', 'expense']).optional(),
  description: z.string().trim().min(1).max(120).optional(),
  amountCents: z.number().int().positive().optional(),
  occurredOn: z.string().optional(),
  category: z.string().trim().max(40).nullish(),
  status: z.enum(['paid', 'pending']).optional(),
  isFixed: z.boolean().optional(),
  notes: z.string().trim().max(500).nullish(),
});

const importBodySchema = z.object({
  fromMonth: monthSchema.optional(),
  toMonth: monthSchema,
});

export async function listTransactionsHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const filters = listQuerySchema.parse(request.query);
  return reply.send(listTransactionsService(getDb(), filters));
}

export async function createTransactionHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const body = createBodySchema.parse(request.body);
  return reply.status(201).send(createTransaction(getDb(), body));
}

export async function updateTransactionHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = idSchema.parse(request.params);
  const body = updateBodySchema.parse(request.body);
  return reply.send(updateTransactionById(getDb(), id, body));
}

export async function deleteTransactionHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = idSchema.parse(request.params);
  deleteTransactionById(getDb(), id);
  return reply.status(204).send();
}

export async function importFixedHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const body = importBodySchema.parse(request.body);
  return reply.status(200).send(importFixedExpenses(getDb(), body));
}
