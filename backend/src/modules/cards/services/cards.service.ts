import type { Db } from '../../../db/connection.js';
import { HttpError } from '../../../shared/http-error.js';
import {
  deleteCard,
  findCardById,
  findCardByName,
  insertCard,
  listCards,
  mapCard,
  updateCard,
  type CardDto,
  type CardRow,
  type CreateCardInput,
} from '../repositories/cards.repository.js';

export type CreateCardPayload = CreateCardInput;
export type UpdateCardPayload = Partial<CreateCardInput> & { isArchived?: boolean };

function assertDayRange(day: number, field: string): void {
  if (!Number.isInteger(day) || day < 1 || day > 31) {
    throw HttpError.badRequest(`${field} deve ser um dia entre 1 e 31.`);
  }
}

export function listAllCards(db: Db, includeArchived: boolean): CardDto[] {
  return listCards(db, includeArchived).map(mapCard);
}

export function getCardOrThrow(db: Db, cardId: number): CardRow {
  const card = findCardById(db, cardId);
  if (!card) throw HttpError.notFound('Cartão não encontrado.');
  return card;
}

export function createCard(db: Db, payload: CreateCardPayload): CardDto {
  assertDayRange(payload.closingDay, 'Dia de fechamento');
  assertDayRange(payload.dueDay, 'Dia de vencimento');

  const name = payload.name.trim();
  if (!name) throw HttpError.badRequest('Informe o nome do cartão.');
  if (findCardByName(db, name)) throw HttpError.conflict(`Já existe um cartão chamado "${name}".`);

  const id = insertCard(db, { ...payload, name });
  return mapCard(getCardOrThrow(db, id));
}

export function updateCardById(db: Db, cardId: number, payload: UpdateCardPayload): CardDto {
  const current = getCardOrThrow(db, cardId);

  if (payload.closingDay !== undefined) assertDayRange(payload.closingDay, 'Dia de fechamento');
  if (payload.dueDay !== undefined) assertDayRange(payload.dueDay, 'Dia de vencimento');

  if (payload.name !== undefined) {
    const name = payload.name.trim();
    if (!name) throw HttpError.badRequest('Informe o nome do cartão.');

    const existing = findCardByName(db, name);
    if (existing && existing.id !== current.id) {
      throw HttpError.conflict(`Já existe um cartão chamado "${name}".`);
    }
    payload.name = name;
  }

  updateCard(db, cardId, payload);
  return mapCard(getCardOrThrow(db, cardId));
}

export function deleteCardById(db: Db, cardId: number): void {
  getCardOrThrow(db, cardId);
  deleteCard(db, cardId);
}
