import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { getDb } from '../../../db/connection.js';
import {
  consolidateNow,
  createDailyExpense,
  deleteDailyExpense,
  listTodayDailyExpenses,
  toggleDailyExpenseCheck,
} from '../../../services/daily-expenses.service.js';

const createBodySchema = z.object({
  description: z.string().trim().min(1, 'Informe a descrição.').max(160),
  amountCents: z.number().int().positive(),
  paymentMethod: z.enum(['pix', 'dinheiro', 'debito', 'credito']),
  cardId: z.string().trim().optional().nullable(),
});

const idParamsSchema = z.object({
  id: z.string().trim().min(1),
});

export async function listTodayDailyExpensesHandler(
  _request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  return reply.send(listTodayDailyExpenses(getDb()));
}

export async function createDailyExpenseHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const body = createBodySchema.parse(request.body);
  const item = createDailyExpense(getDb(), body);
  return reply.status(201).send(item);
}

export async function toggleDailyExpenseHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = idParamsSchema.parse(request.params);
  const item = toggleDailyExpenseCheck(getDb(), id);
  return reply.send(item);
}

export async function deleteDailyExpenseHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = idParamsSchema.parse(request.params);
  deleteDailyExpense(getDb(), id);
  return reply.status(204).send();
}

export async function consolidateDailyExpensesHandler(
  _request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const result = consolidateNow(getDb());
  return reply.send(result);
}
