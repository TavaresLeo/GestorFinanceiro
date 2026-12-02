import path from 'node:path';
import { getEnv } from '../config/env.js';
import { closeDb, getDb } from './connection.js';
import { runMigrations } from './migrate.js';
import { createCard } from '../modules/cards/services/cards.service.js';
import { createCardPurchase } from '../modules/cards/services/purchases.service.js';
import { createTransaction } from '../modules/transactions/services/transactions.service.js';
import { upsertCategoryBudget } from '../modules/budgets/services/budgets.service.js';
import { createDailyExpense } from '../services/daily-expenses.service.js';
import { currentMonth, daysInMonth, parseMonth, previousMonth } from '../shared/dates.js';

function assertDemoDatabasePath(dbPath: string): void {
  const filename = path.basename(dbPath).toLowerCase();
  if (!filename.includes('demo') && !filename.includes('test')) {
    throw new Error(
      `[seed-demo] ABORTADO por segurança: "${dbPath}" não contém "demo" ou "test" no nome do arquivo. Nunca execute o seed no banco de produção!`,
    );
  }
}

function dateIn(month: string, day: number): string {
  const { year, month: m } = parseMonth(month);
  const clamped = Math.min(day, daysInMonth(year, m));
  return `${month}-${String(clamped).padStart(2, '0')}`;
}

function main(): void {
  const env = getEnv();
  assertDemoDatabasePath(env.DATABASE_PATH);

  const db = getDb();
  const { applied, version } = runMigrations(db);
  if (applied.length > 0) {
    console.log(`[seed-demo] Migrações aplicadas: ${applied.join(', ')} (schema v${version})`);
  }

  const m0 = currentMonth();
  const m1 = previousMonth(m0);
  const m2 = previousMonth(m1);
  const months = [m2, m1, m0];

  const runSeed = db.transaction(() => {
    // Limpa apenas as tabelas de domínio financeiro (preserva schema / user_version).
    db.exec(`
      DELETE FROM daily_expenses;
      DELETE FROM card_installments;
      DELETE FROM card_purchases;
      DELETE FROM cards;
      DELETE FROM transactions;
      DELETE FROM category_budgets;
    `);

    // 1. Transações (Receitas + Saídas Fixas/Variáveis) para os 3 meses
    for (const month of months) {
      // Receitas
      createTransaction(db, {
        type: 'income',
        description: 'Salário Mensal',
        category: 'Salário',
        amountCents: 680000,
        occurredOn: dateIn(month, 5),
        status: 'paid',
        isFixed: true,
      });
      createTransaction(db, {
        type: 'income',
        description: 'Freela Desenvolvimento Web',
        category: 'Freela',
        amountCents: 185000,
        occurredOn: dateIn(month, 18),
        status: 'paid',
      });
      createTransaction(db, {
        type: 'income',
        description: 'Dividendos FIIs',
        category: 'Investimentos',
        amountCents: 32000,
        occurredOn: dateIn(month, 15),
        status: 'paid',
      });

      // Saídas fixas e variáveis
      createTransaction(db, {
        type: 'expense',
        description: 'Aluguel / Condomínio',
        category: 'Moradia',
        amountCents: 165000,
        occurredOn: dateIn(month, 6),
        status: 'paid',
        isFixed: true,
      });
      createTransaction(db, {
        type: 'expense',
        description: 'Energia Elétrica',
        category: 'Moradia',
        amountCents: 21000,
        occurredOn: dateIn(month, 10),
        status: 'paid',
        isFixed: true,
      });
      createTransaction(db, {
        type: 'expense',
        description: 'Internet Fibra 600MB',
        category: 'Assinaturas',
        amountCents: 11990,
        occurredOn: dateIn(month, 12),
        status: 'paid',
        isFixed: true,
      });
      createTransaction(db, {
        type: 'expense',
        description: 'Academia',
        category: 'Saúde',
        amountCents: 10990,
        occurredOn: dateIn(month, 8),
        status: 'paid',
        isFixed: true,
      });
      createTransaction(db, {
        type: 'expense',
        description: 'Supermercado Mensal',
        category: 'Alimentação',
        amountCents: 98000,
        occurredOn: dateIn(month, 14),
        status: 'paid',
      });
      createTransaction(db, {
        type: 'expense',
        description: 'Transporte / Combustível',
        category: 'Transporte',
        amountCents: 34000,
        occurredOn: dateIn(month, 19),
        status: 'paid',
      });
      createTransaction(db, {
        type: 'expense',
        description: 'Reserva Investimentos',
        category: 'Investimentos',
        amountCents: 120000,
        occurredOn: dateIn(month, 7),
        status: month === m0 ? 'pending' : 'paid',
        isFixed: true,
      });
    }

    // 2. Cartões de Crédito & Compras
    const nubank = createCard(db, {
      name: 'Nubank Ultravioleta',
      brand: 'Mastercard Black',
      color: '#7C3AED',
      closingDay: 5,
      dueDay: 12,
      creditLimitCents: 850000,
    });

    const santander = createCard(db, {
      name: 'Santander SX',
      brand: 'Visa',
      color: '#DC2626',
      closingDay: 15,
      dueDay: 22,
      creditLimitCents: 320000,
    });

    // Compras Nubank (4 compras, incluindo parcela de notebook/hardware)
    createCardPurchase(db, nubank.id, {
      description: 'Notebook / Hardware Dev',
      category: 'Equipamentos',
      purchasedOn: dateIn(m2, 2),
      totalCents: 420000,
      installments: 6,
    });
    createCardPurchase(db, nubank.id, {
      description: 'Supermercado Extra',
      category: 'Alimentação',
      purchasedOn: dateIn(m0, 4),
      totalCents: 48550,
      installments: 1,
    });
    createCardPurchase(db, nubank.id, {
      description: 'Jantar Restaurante',
      category: 'Lazer',
      purchasedOn: dateIn(m0, 3),
      totalCents: 21800,
      installments: 1,
    });
    createCardPurchase(db, nubank.id, {
      description: 'Assinaturas Streaming & Cloud',
      category: 'Assinaturas',
      purchasedOn: dateIn(m0, 2),
      totalCents: 14990,
      installments: 1,
    });

    // Compras Santander SX (3 compras)
    createCardPurchase(db, santander.id, {
      description: 'Farmácia & Saúde',
      category: 'Saúde',
      purchasedOn: dateIn(m0, 7),
      totalCents: 16480,
      installments: 1,
    });
    createCardPurchase(db, santander.id, {
      description: 'Tênis Corrida',
      category: 'Lazer',
      purchasedOn: dateIn(m1, 10),
      totalCents: 54000,
      installments: 3,
    });
    createCardPurchase(db, santander.id, {
      description: 'Combustível Posto',
      category: 'Transporte',
      purchasedOn: dateIn(m0, 11),
      totalCents: 23000,
      installments: 1,
    });

    // 3. Orçamentos por Categoria
    const budgets = [
      { category: 'Alimentação', limitCents: 180000 },
      { category: 'Moradia', limitCents: 210000 },
      { category: 'Transporte', limitCents: 70000 },
      { category: 'Lazer', limitCents: 60000 },
      { category: 'Assinaturas', limitCents: 35000 },
    ];
    for (const b of budgets) {
      upsertCategoryBudget(db, b);
    }

    // 4. Checklist de Gastos Diários (hoje)
    createDailyExpense(db, {
      description: 'Café e pão na chapa',
      amountCents: 1450,
      paymentMethod: 'pix',
    });
    createDailyExpense(db, {
      description: 'Almoço executivo',
      amountCents: 3200,
      paymentMethod: 'debito',
      cardId: String(nubank.id),
    });
    createDailyExpense(db, {
      description: 'Uber retorno',
      amountCents: 1890,
      paymentMethod: 'credito',
      cardId: String(nubank.id),
    });
  });

  runSeed();
  console.log(`[seed-demo] Banco demo populado com sucesso em: ${env.DATABASE_PATH}`);
  console.log(`[seed-demo] Meses populados: ${months.join(', ')}`);
  closeDb();
}

main();
