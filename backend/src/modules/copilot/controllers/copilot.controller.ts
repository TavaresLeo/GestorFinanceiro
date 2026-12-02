import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { getDb } from '../../../db/connection.js';
import {
  clearChatHistory,
  getChatHistory,
  sendMessageToAureus,
} from '../../../services/aureus-copilot.service.js';

const chatBodySchema = z.object({
  message: z.string().trim().min(1, 'Digite uma mensagem.').max(2000),
});

export async function getCopilotHistoryHandler(
  _request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const messages = getChatHistory(getDb(), 40);
  return reply.send({ messages });
}

export async function postCopilotChatHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { message } = chatBodySchema.parse(request.body);
  const result = await sendMessageToAureus(getDb(), message);
  return reply.send(result);
}

export async function deleteCopilotHistoryHandler(
  _request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  clearChatHistory(getDb());
  return reply.status(204).send();
}
