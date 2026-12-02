import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { getDb } from '../../../db/connection.js';
import {
  generateWeeklyNewsBriefing,
  getNewsFeed,
} from '../../../services/news-radar.service.js';

const feedQuerySchema = z.object({
  refresh: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export async function newsFeedHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { refresh } = feedQuerySchema.parse(request.query);
  const feed = await getNewsFeed(getDb(), { forceRefresh: refresh });
  return reply.send(feed);
}

export async function weeklyBriefingHandler(
  _request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const briefing = await generateWeeklyNewsBriefing(getDb(), false);
  return reply.send(briefing);
}

export async function refreshWeeklyBriefingHandler(
  _request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const briefing = await generateWeeklyNewsBriefing(getDb(), true);
  return reply.send(briefing);
}
