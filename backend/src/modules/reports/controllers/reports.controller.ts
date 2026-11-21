import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { getDb } from '../../../db/connection.js';
import { currentMonth } from '../../../shared/dates.js';
import { buildMonthlyCsv } from '../services/csv.service.js';
import {
  getCategoryBreakdown,
  getEvolution,
  getMonthlyDetail,
  getMonthlyReport,
} from '../services/reports.service.js';

const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'month deve estar no formato YYYY-MM');

const querySchema = z.object({ month: monthSchema.optional() });

const evolutionQuerySchema = z.object({
  month: monthSchema.optional(),
  months: z.coerce.number().int().min(1).max(24).default(6),
});

export async function monthlyReportHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { month } = querySchema.parse(request.query);
  return reply.send(getMonthlyReport(getDb(), month ?? currentMonth()));
}

export async function monthlyCsvHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { month } = querySchema.parse(request.query);
  const targetMonth = month ?? currentMonth();
  const csv = buildMonthlyCsv(getMonthlyDetail(getDb(), targetMonth));

  return reply
    .header('Content-Type', 'text/csv; charset=utf-8')
    .header('Content-Disposition', `attachment; filename="relatorio-${targetMonth}.csv"`)
    .send(`\uFEFF${csv}`);
}

export async function evolutionHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { month, months } = evolutionQuerySchema.parse(request.query);
  return reply.send(getEvolution(getDb(), month ?? currentMonth(), months));
}

export async function categoriesHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { month } = querySchema.parse(request.query);
  return reply.send(getCategoryBreakdown(getDb(), month ?? currentMonth()));
}
