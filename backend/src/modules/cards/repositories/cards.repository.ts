import type { Db } from '../../../db/connection.js';

export type CardRow = {
  id: number;
  name: string;
  brand: string | null;
  color: string;
  closing_day: number;
  due_day: number;
  credit_limit_cents: number | null;
  is_archived: number;
  created_at: string;
  updated_at: string;
};

export type CardDto = {
  id: number;
  name: string;
  brand: string | null;
  color: string;
  closingDay: number;
  dueDay: number;
  creditLimitCents: number | null;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
};

export function mapCard(row: CardRow): CardDto {
  return {
    id: row.id,
    name: row.name,
    brand: row.brand,
    color: row.color,
    closingDay: row.closing_day,
    dueDay: row.due_day,
    creditLimitCents: row.credit_limit_cents,
    isArchived: row.is_archived === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listCards(db: Db, includeArchived: boolean): CardRow[] {
  const sql = includeArchived
    ? 'SELECT * FROM cards ORDER BY name COLLATE NOCASE'
    : 'SELECT * FROM cards WHERE is_archived = 0 ORDER BY name COLLATE NOCASE';
  return db.prepare(sql).all() as CardRow[];
}

export function findCardById(db: Db, id: number): CardRow | undefined {
  return db.prepare('SELECT * FROM cards WHERE id = ?').get(id) as CardRow | undefined;
}

export function findCardByName(db: Db, name: string): CardRow | undefined {
  return db.prepare('SELECT * FROM cards WHERE name = ? COLLATE NOCASE').get(name) as
    | CardRow
    | undefined;
}

export type CreateCardInput = {
  name: string;
  brand: string | null;
  color: string;
  closingDay: number;
  dueDay: number;
  creditLimitCents: number | null;
};

export function insertCard(db: Db, input: CreateCardInput): number {
  const info = db
    .prepare(
      `INSERT INTO cards (name, brand, color, closing_day, due_day, credit_limit_cents)
       VALUES (@name, @brand, @color, @closingDay, @dueDay, @creditLimitCents)`,
    )
    .run(input);
  return Number(info.lastInsertRowid);
}

export type UpdateCardInput = Partial<CreateCardInput> & { isArchived?: boolean };

const CARD_COLUMNS: Record<keyof Omit<UpdateCardInput, 'isArchived'>, string> = {
  name: 'name',
  brand: 'brand',
  color: 'color',
  closingDay: 'closing_day',
  dueDay: 'due_day',
  creditLimitCents: 'credit_limit_cents',
};

export function updateCard(db: Db, id: number, input: UpdateCardInput): void {
  const assignments: string[] = [];
  const values: Record<string, unknown> = { id };

  for (const [key, column] of Object.entries(CARD_COLUMNS)) {
    const value = input[key as keyof typeof CARD_COLUMNS];
    if (value === undefined) continue;
    assignments.push(`${column} = @${key}`);
    values[key] = value;
  }

  if (input.isArchived !== undefined) {
    assignments.push('is_archived = @isArchived');
    values.isArchived = input.isArchived ? 1 : 0;
  }

  if (assignments.length === 0) return;

  assignments.push("updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')");
  db.prepare(`UPDATE cards SET ${assignments.join(', ')} WHERE id = @id`).run(values);
}

export function deleteCard(db: Db, id: number): boolean {
  return db.prepare('DELETE FROM cards WHERE id = ?').run(id).changes > 0;
}
