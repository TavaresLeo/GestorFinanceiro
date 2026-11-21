import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { getDb } from '../../../db/connection.js';
import { currentMonth } from '../../../shared/dates.js';
import {
  deleteCategoryBudget,
  getBudgetOverview,
  listCategorySuggestions,
  upsertCategoryBudget,
} from '../services/budgets.service.js';

const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'month deve estar no formato YYYY-MM');

const querySchema = z.object({ month: monthSchema.optional() });

const upsertSchema = z.object({
  category: z.string().trim().min(1, 'Informe a categoria da meta.').max(40),
  limitCents: z.number().int().positive('limitCents deve ser maior que zero.'),
});

const paramsSchema = z.object({ id: z.string().trim().min(1).max(64) });

export async function listBudgetsHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { month } = querySchema.parse(request.query);
  return reply.send(getBudgetOverview(getDb(), month ?? currentMonth()));
}

export async function budgetCategoriesHandler(
  _request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  return reply.send({ items: listCategorySuggestions(getDb()) });
}

export async function upsertBudgetHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const body = upsertSchema.parse(request.body);
  return reply.send(upsertCategoryBudget(getDb(), body));
}

export async function deleteBudgetHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = paramsSchema.parse(request.params);
  deleteCategoryBudget(getDb(), id);
  return reply.status(204).send();
}
