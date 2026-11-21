/**
 * Testes de integração da API (node --test + app.inject, sem abrir porta).
 * Cada execução usa um arquivo SQLite temporário próprio.
 *
 * Cobre o critério de conclusão da Etapa 2:
 *   1. login via PIN
 *   2. divisão de parcela com centavo quebrado (regra do resto)
 *   3. virada de dia de fechamento
 *   4. clonagem idempotente de despesas fixas
 *   5. isolamento de soma entre dois cartões distintos
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'financas-test-'));
process.env.NODE_ENV = 'test';
process.env.ACCESS_PIN = '4321';
process.env.SESSION_TTL_HOURS = '1';
process.env.DATABASE_PATH = path.join(tmpDir, 'financas-test.sqlite');
process.env.CORS_ORIGIN = 'http://localhost:5173';

const { buildApp } = await import('../src/app.js');
const { closeDb, getDb } = await import('../src/db/connection.js');
const { runMigrations } = await import('../src/db/migrate.js');

const db = getDb();
runMigrations(db);

const app = buildApp();

let token = '';
let nubankId = 0;
let itauId = 0;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

async function api(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  url: string,
  payload?: unknown,
) {
  return app.inject({
    method,
    url,
    payload: payload as never,
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
}

async function publicApi(
  method: 'GET' | 'POST',
  url: string,
  payload?: unknown,
) {
  return app.inject({ method, url, payload: payload as never });
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/* ------------------------------------------------------------------ */
/* Preparação: PIN válido + dois cartões com fechamentos diferentes    */
/* ------------------------------------------------------------------ */

before(async () => {
  const login = await publicApi('POST', '/api/auth/login', { pin: '4321' });
  assert.equal(login.statusCode, 200, 'login deveria funcionar no setup');
  token = login.json().token;
  assert.ok(token, 'login deve devolver um token');

  // Fecha dia 5, vence dia 12 (vencimento no mesmo mês da fatura).
  const nubank = await api('POST', '/api/cards', {
    name: 'Nubank',
    brand: 'Mastercard',
    color: '#820AD1',
    closingDay: 5,
    dueDay: 12,
  });
  assert.equal(nubank.statusCode, 201);
  nubankId = nubank.json().id;

  // Fecha dia 20, vence dia 8 (vencimento no mês seguinte ao fechamento).
  const itau = await api('POST', '/api/cards', {
    name: 'Itaú',
    brand: 'Visa',
    color: '#EC7000',
    closingDay: 20,
    dueDay: 8,
  });
  assert.equal(itau.statusCode, 201);
  itauId = itau.json().id;
});

after(() => {
  closeDb();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

/* ------------------------------------------------------------------ */
/* 1. Login via PIN                                                    */
/* ------------------------------------------------------------------ */

test('1) login via PIN: rejeita PIN errado e libera rotas com o token', async () => {
  const wrongPin = await publicApi('POST', '/api/auth/login', { pin: '0000' });
  assert.equal(wrongPin.statusCode, 401);
  assert.equal(wrongPin.json().error.code, 'unauthorized');

  const malformedPin = await publicApi('POST', '/api/auth/login', { pin: '12' });
  assert.equal(malformedPin.statusCode, 401);

  // Rota privada sem token
  const noToken = await app.inject({ method: 'GET', url: '/api/cards' });
  assert.equal(noToken.statusCode, 401);

  // Rota privada com token inválido
  const badToken = await app.inject({
    method: 'GET',
    url: '/api/cards',
    headers: { authorization: 'Bearer token-inventado' },
  });
  assert.equal(badToken.statusCode, 401);

  // Rota privada com token válido
  const withToken = await api('GET', '/api/cards');
  assert.equal(withToken.statusCode, 200);
  assert.equal(withToken.json().items.length, 2);

  // Logout invalida o token
  const logout = await api('POST', '/api/auth/logout');
  assert.equal(logout.statusCode, 204);

  const afterLogout = await api('GET', '/api/cards');
  assert.equal(afterLogout.statusCode, 401, 'token revogado não deve autenticar');

  // Novo login para o restante da suíte
  const relogin = await publicApi('POST', '/api/auth/login', { pin: '4321' });
  token = relogin.json().token;
});

/* ------------------------------------------------------------------ */
/* 2. Regra do resto: R$ 100,00 em 3x => 3334 + 3333 + 3333            */
/* ------------------------------------------------------------------ */

test('2) divisão de parcelas: resto de centavos vai para a 1ª parcela', async () => {
  // Compra em 03/01, cartão fecha dia 5 => 1ª fatura em janeiro.
  const response = await api('POST', `/api/cards/${nubankId}/purchases`, {
    description: 'Compra 100 reais em 3x',
    category: 'Eletrônicos',
    purchasedOn: '2026-01-03',
    totalCents: 10000,
    installments: 3,
  });

  assert.equal(response.statusCode, 201, JSON.stringify(response.json()));
  const body = response.json();

  const amounts = body.installments.map((item: { amountCents: number }) => item.amountCents);
  assert.deepEqual(amounts, [3334, 3333, 3333]);
  assert.equal(sum(amounts), 10000, 'a soma das parcelas deve ser exatamente o total');

  const months = body.installments.map((item: { billingMonth: string }) => item.billingMonth);
  assert.deepEqual(months, ['2026-01', '2026-02', '2026-03']);

  const numbers = body.installments.map((item: { installmentNumber: number }) => item.installmentNumber);
  assert.deepEqual(numbers, [1, 2, 3]);

  // Cada parcela aparece na fatura do seu próprio mês.
  const january = await api('GET', `/api/cards/${nubankId}/statement?month=2026-01`);
  assert.equal(january.json().totals.totalCents, 3334);
  const february = await api('GET', `/api/cards/${nubankId}/statement?month=2026-02`);
  assert.equal(february.json().totals.totalCents, 3333);
});

/* ------------------------------------------------------------------ */
/* 3. Virada de fechamento                                             */
/* ------------------------------------------------------------------ */

test('3) virada de fechamento: dia da compra >= closing_day cai no mês seguinte', async () => {
  // 05/03 com fechamento dia 5 => fatura de abril.
  const onClosingDay = await api('POST', `/api/cards/${nubankId}/purchases`, {
    description: 'Compra no dia do fechamento',
    purchasedOn: '2026-03-05',
    totalCents: 5000,
    installments: 1,
  });
  assert.equal(onClosingDay.statusCode, 201);
  assert.equal(onClosingDay.json().purchase.firstBillingMonth, '2026-04');
  assert.equal(onClosingDay.json().billing.reason, 'closing_day');
  assert.equal(onClosingDay.json().billing.automatic, true);

  // 04/03 com fechamento dia 5 => fatura de março.
  const beforeClosing = await api('POST', `/api/cards/${nubankId}/purchases`, {
    description: 'Compra antes do fechamento',
    purchasedOn: '2026-03-04',
    totalCents: 7000,
    installments: 1,
  });
  assert.equal(beforeClosing.statusCode, 201);
  assert.equal(beforeClosing.json().purchase.firstBillingMonth, '2026-03');
  assert.equal(beforeClosing.json().billing.reason, 'current_month');

  // Override manual do mês da 1ª parcela.
  const override = await api('POST', `/api/cards/${nubankId}/purchases`, {
    description: 'Compra com mês manual',
    purchasedOn: '2026-03-04',
    totalCents: 9000,
    installments: 2,
    firstBillingMonth: '2026-07',
  });
  assert.equal(override.statusCode, 201);
  assert.equal(override.json().purchase.firstBillingMonth, '2026-07');
  assert.equal(override.json().billing.reason, 'manual_override');
  const overrideMonths = override
    .json()
    .installments.map((item: { billingMonth: string }) => item.billingMonth);
  assert.deepEqual(overrideMonths, ['2026-07', '2026-08']);

  // A compra virada não entra na fatura de março; entra na de abril.
  const march = await api('GET', `/api/cards/${nubankId}/statement?month=2026-03`);
  const marchDescriptions = march
    .json()
    .items.map((item: { description: string }) => item.description);
  assert.ok(marchDescriptions.includes('Compra antes do fechamento'));
  assert.ok(!marchDescriptions.includes('Compra no dia do fechamento'));

  const april = await api('GET', `/api/cards/${nubankId}/statement?month=2026-04`);
  const aprilDescriptions = april
    .json()
    .items.map((item: { description: string }) => item.description);
  assert.ok(aprilDescriptions.includes('Compra no dia do fechamento'));
});

/* ------------------------------------------------------------------ */
/* 4. Clonagem idempotente de fixas                                    */
/* ------------------------------------------------------------------ */

test('4) importar fixas do mês anterior é idempotente (não duplica)', async () => {
  const rent = await api('POST', '/api/transactions', {
    type: 'expense',
    description: 'Aluguel',
    category: 'Moradia',
    amountCents: 150000,
    occurredOn: '2026-04-10',
    status: 'paid',
    isFixed: true,
  });
  assert.equal(rent.statusCode, 201);
  assert.equal(rent.json().isFixed, true);
  assert.equal(rent.json().fixedGroupId, rent.json().id, 'a fixa nasce dona do próprio grupo');

  const internet = await api('POST', '/api/transactions', {
    type: 'expense',
    description: 'Internet',
    category: 'Casa',
    amountCents: 12000,
    occurredOn: '2026-04-15',
    status: 'pending',
    isFixed: true,
  });
  assert.equal(internet.statusCode, 201);

  // Primeira importação: cria as duas.
  const first = await api('POST', '/api/transactions/import-fixed', { toMonth: '2026-05' });
  assert.equal(first.statusCode, 200);
  assert.equal(first.json().created, 2);
  assert.equal(first.json().skipped, 0);
  assert.equal(first.json().fromMonth, '2026-04');

  // Segunda importação (clique duplo): não cria nada.
  const second = await api('POST', '/api/transactions/import-fixed', { toMonth: '2026-05' });
  assert.equal(second.statusCode, 200);
  assert.equal(second.json().created, 0, 'não deve duplicar contas já importadas');
  assert.equal(second.json().skipped, 2);

  const may = await api('GET', '/api/transactions?month=2026-05');
  const mayItems = may.json().items;
  assert.equal(mayItems.length, 2, 'maio deve ter exatamente 2 lançamentos');
  assert.equal(sum(mayItems.map((item: { amountCents: number }) => item.amountCents)), 162000);

  const rentClone = mayItems.find((item: { description: string }) => item.description === 'Aluguel');
  assert.ok(rentClone);
  assert.equal(rentClone.status, 'pending', 'clone entra como pendente no novo mês');
  assert.equal(rentClone.occurredOn, '2026-05-10', 'mantém o dia original dentro do novo mês');
  assert.equal(rentClone.isFixed, true);

  // Importação parcial: mês já com um dos grupos (ex.: usuário apagou um clone).
  await api('DELETE', `/api/transactions/${rentClone.id}`);
  const third = await api('POST', '/api/transactions/import-fixed', { toMonth: '2026-05' });
  assert.equal(third.json().created, 1);
  assert.equal(third.json().skipped, 1);
});

/* ------------------------------------------------------------------ */
/* 5. Isolamento entre cartões                                         */
/* ------------------------------------------------------------------ */

test('5) isolamento: cada cartão tem soma própria e não vaza para o outro', async () => {
  await api('POST', '/api/transactions', {
    type: 'income',
    description: 'Salário',
    category: 'Renda',
    amountCents: 500000,
    occurredOn: '2026-06-01',
  });
  await api('POST', '/api/transactions', {
    type: 'expense',
    description: 'Faculdade',
    category: 'Educação',
    amountCents: 30000,
    occurredOn: '2026-06-05',
    status: 'paid',
  });

  // Nubank (fecha 5): compra 02/06 entra em junho. R$ 500,00
  const nubankPurchase = await api('POST', `/api/cards/${nubankId}/purchases`, {
    description: 'Notebook',
    purchasedOn: '2026-06-02',
    totalCents: 50000,
    installments: 1,
  });
  assert.equal(nubankPurchase.statusCode, 201);

  // Itaú (fecha 20): 02/06 < 20, também junho. R$ 200,00
  const itauPurchase = await api('POST', `/api/cards/${itauId}/purchases`, {
    description: 'Mercado',
    purchasedOn: '2026-06-02',
    totalCents: 20000,
    installments: 1,
  });
  assert.equal(itauPurchase.statusCode, 201);
  assert.equal(itauPurchase.json().purchase.cardId, itauId);

  const nubankStatement = await api('GET', `/api/cards/${nubankId}/statement?month=2026-06`);
  const itauStatement = await api('GET', `/api/cards/${itauId}/statement?month=2026-06`);

  assert.equal(nubankStatement.json().totals.totalCents, 50000);
  assert.equal(nubankStatement.json().totals.entries, 1);
  assert.equal(itauStatement.json().totals.totalCents, 20000);
  assert.equal(itauStatement.json().totals.entries, 1);

  // Nenhum item de um cartão aparece no outro.
  const nubankDescriptions = nubankStatement
    .json()
    .items.map((item: { description: string }) => item.description);
  assert.deepEqual(nubankDescriptions, ['Notebook']);
  assert.ok(nubankStatement.json().items.every((item: { cardId: number }) => item.cardId === nubankId));
  assert.ok(itauStatement.json().items.every((item: { cardId: number }) => item.cardId === itauId));

  const report = await api('GET', '/api/reports/monthly?month=2026-06');
  assert.equal(report.statusCode, 200);
  const body = report.json();

  const nubankReport = body.cards.find((card: { cardId: number }) => card.cardId === nubankId);
  const itauReport = body.cards.find((card: { cardId: number }) => card.cardId === itauId);

  assert.equal(nubankReport.totalCents, 50000);
  assert.equal(itauReport.totalCents, 20000);
  assert.equal(body.cardsTotalCents, 70000);
  assert.equal(body.income.totalCents, 500000);
  assert.equal(body.generalExpenses.totalCents, 30000, 'gasto de cartão não entra em saídas gerais');
  assert.equal(body.totalOutflowCents, 100000);
  assert.equal(body.netBalanceCents, 400000);
  assert.equal(body.commitmentPercent, 20);

  // Exportação CSV do mês consolidado
  const csv = await api('GET', '/api/reports/monthly/csv?month=2026-06');
  assert.equal(csv.statusCode, 200);
  assert.match(String(csv.headers['content-type']), /text\/csv/);
  assert.match(String(csv.headers['content-disposition']), /relatorio-2026-06\.csv/);
  assert.ok(csv.body.includes('Cartão Nubank'));
  assert.ok(csv.body.includes('Cartão Itaú'));
  assert.ok(csv.body.includes('Saldo líquido'));
  assert.ok(csv.body.includes('500,00'));
  assert.ok(csv.body.includes('200,00'));
});

/* ------------------------------------------------------------------ */
/* 6. CRUD de lançamentos                                              */
/* ------------------------------------------------------------------ */

test('6) CRUD de entradas/saídas gerais', async () => {
  const created = await api('POST', '/api/transactions', {
    type: 'income',
    description: 'Freela',
    category: 'Extra',
    amountCents: 80000,
    occurredOn: '2026-09-12',
  });
  assert.equal(created.statusCode, 201);
  const id = created.json().id;
  assert.equal(created.json().monthRef, '2026-09');

  const updated = await api('PUT', `/api/transactions/${id}`, {
    amountCents: 95000,
    status: 'pending',
  });
  assert.equal(updated.statusCode, 200);
  assert.equal(updated.json().amountCents, 95000);
  assert.equal(updated.json().status, 'pending');

  const list = await api('GET', '/api/transactions?month=2026-09');
  assert.equal(list.json().items.length, 1);
  assert.equal(list.json().summary.incomeCents, 95000);

  const removed = await api('DELETE', `/api/transactions/${id}`);
  assert.equal(removed.statusCode, 204);

  const afterDelete = await api('GET', '/api/transactions?month=2026-09');
  assert.equal(afterDelete.json().items.length, 0);
});

/* ------------------------------------------------------------------ */
/* 7. Evolução: janela de 6 meses, ordem e meses vazios                */
/* ------------------------------------------------------------------ */

test('7) evolution: 6 meses em ordem, meses vazios zerados e somas corretas', async () => {
  // Março/2025: R$ 2.000,00 de entrada e R$ 500,00 de saída geral.
  await api('POST', '/api/transactions', {
    type: 'income',
    description: 'Salário 2025',
    amountCents: 200000,
    occurredOn: '2025-03-05',
  });
  await api('POST', '/api/transactions', {
    type: 'expense',
    description: 'Curso 2025',
    category: 'Educação',
    amountCents: 50000,
    occurredOn: '2025-03-10',
    status: 'paid',
  });

  // Compra de R$ 100,00 em 2x em 02/03 (fecha dia 5) => 2025-03 e 2025-04.
  const purchase = await api('POST', `/api/cards/${nubankId}/purchases`, {
    description: 'Compra janela 2025',
    purchasedOn: '2025-03-02',
    totalCents: 10000,
    installments: 2,
  });
  assert.equal(purchase.statusCode, 201);
  assert.equal(purchase.json().purchase.firstBillingMonth, '2025-03');

  const response = await api('GET', '/api/reports/evolution?month=2025-06&months=6');
  assert.equal(response.statusCode, 200);
  const body = response.json();

  assert.equal(body.months, 6);
  assert.equal(body.from, '2025-01');
  assert.equal(body.to, '2025-06');
  assert.equal(body.series.length, 6);
  assert.deepEqual(
    body.series.map((point: { month: string }) => point.month),
    ['2025-01', '2025-02', '2025-03', '2025-04', '2025-05', '2025-06'],
  );

  const month = (ref: string) =>
    body.series.find((point: { month: string }) => point.month === ref);

  // Meses sem lançamento aparecem com todos os totais zerados.
  for (const empty of ['2025-01', '2025-02', '2025-05', '2025-06']) {
    assert.deepEqual(month(empty), {
      month: empty,
      incomeCents: 0,
      generalExpenseCents: 0,
      cardsExpenseCents: 0,
      totalExpenseCents: 0,
      netBalanceCents: 0,
    });
  }

  // Março: entrada 200000, geral 50000, cartão 5000 (1/2 da compra).
  assert.deepEqual(month('2025-03'), {
    month: '2025-03',
    incomeCents: 200000,
    generalExpenseCents: 50000,
    cardsExpenseCents: 5000,
    totalExpenseCents: 55000,
    netBalanceCents: 145000,
  });

  // Abril: só a 2ª parcela, e ela NÃO entra em saídas gerais.
  assert.deepEqual(month('2025-04'), {
    month: '2025-04',
    incomeCents: 0,
    generalExpenseCents: 0,
    cardsExpenseCents: 5000,
    totalExpenseCents: 5000,
    netBalanceCents: -5000,
  });

  // Janela menor terminando no mesmo mês.
  const shorter = await api('GET', '/api/reports/evolution?month=2025-06&months=3');
  assert.deepEqual(
    shorter.json().series.map((point: { month: string }) => point.month),
    ['2025-04', '2025-05', '2025-06'],
  );
  assert.equal(shorter.json().from, '2025-04');
});

/* ------------------------------------------------------------------ */
/* 8. Categorias: consolida geral + cartão e ordena desc              */
/* ------------------------------------------------------------------ */

test('8) categories: soma geral + cartão na mesma categoria e ordena do maior', async () => {
  // Mercado: R$ 40,00 no débito + R$ 200,00 no cartão = R$ 240,00.
  await api('POST', '/api/transactions', {
    type: 'expense',
    description: 'Feira',
    category: 'Mercado',
    amountCents: 4000,
    occurredOn: '2025-07-03',
  });
  await api('POST', '/api/transactions', {
    type: 'expense',
    description: 'Curso',
    category: 'Educação',
    amountCents: 10000,
    occurredOn: '2025-07-04',
  });
  const purchase = await api('POST', `/api/cards/${nubankId}/purchases`, {
    description: 'Mercado no cartão',
    category: 'Mercado',
    purchasedOn: '2025-07-02',
    totalCents: 20000,
    installments: 1,
  });
  assert.equal(purchase.statusCode, 201);

  const response = await api('GET', '/api/reports/categories?month=2025-07');
  assert.equal(response.statusCode, 200);
  const body = response.json();

  assert.equal(body.month, '2025-07');
  assert.equal(body.totalCents, 34000);
  assert.deepEqual(
    body.items.map((item: { category: string }) => item.category),
    ['Mercado', 'Educação'],
  );

  assert.deepEqual(body.items[0], {
    category: 'Mercado',
    generalCents: 4000,
    cardsCents: 20000,
    totalCents: 24000,
    percentOfTotal: 70.6,
  });

  assert.deepEqual(body.items[1], {
    category: 'Educação',
    generalCents: 10000,
    cardsCents: 0,
    totalCents: 10000,
    percentOfTotal: 29.4,
  });

  // Mês sem gastos: lista vazia, sem divisão por zero.
  const empty = await api('GET', '/api/reports/categories?month=2025-08');
  assert.equal(empty.statusCode, 200);
  assert.deepEqual(empty.json().items, []);
  assert.equal(empty.json().totalCents, 0);
});

/* ------------------------------------------------------------------ */
/* 9. Metas: upsert idempotente por categoria normalizada             */
/* ------------------------------------------------------------------ */

test('9) metas: PUT é idempotente e normaliza caixa/espaços', async () => {
  // Rota protegida.
  const noToken = await app.inject({ method: 'GET', url: '/api/budgets?month=2025-10' });
  assert.equal(noToken.statusCode, 401);

  const created = await api('PUT', '/api/budgets', {
    category: 'Alimentação',
    limitCents: 80000,
  });
  assert.equal(created.statusCode, 200, JSON.stringify(created.json()));
  const first = created.json();
  assert.ok(first.id, 'a meta deve nascer com id');
  assert.equal(first.category, 'Alimentação');
  assert.equal(first.limitCents, 80000);

  // Mesma categoria com espaços e minúsculas: atualiza, não duplica.
  const updated = await api('PUT', '/api/budgets', {
    category: ' alimentação ',
    limitCents: 60000,
  });
  assert.equal(updated.statusCode, 200);
  assert.equal(updated.json().id, first.id, 'o upsert deve reaproveitar o mesmo registro');
  assert.equal(updated.json().limitCents, 60000);
  assert.equal(updated.json().category, 'alimentação', 'o nome de exibição acompanha o PUT');

  const list = await api('GET', '/api/budgets?month=2025-10');
  assert.equal(list.statusCode, 200);
  const items = list.json().items;
  assert.equal(items.length, 1, 'não pode haver meta duplicada');
  assert.equal(items[0].id, first.id);
  assert.equal(items[0].limitCents, 60000);
  assert.equal(items[0].spentTotalCents, 0);
  assert.equal(items[0].remainingCents, 60000);
  assert.equal(items[0].usagePercent, 0);
  assert.equal(items[0].status, 'ok');

  // Validações do corpo.
  const zeroLimit = await api('PUT', '/api/budgets', { category: 'Lazer', limitCents: 0 });
  assert.equal(zeroLimit.statusCode, 400);
  const blankCategory = await api('PUT', '/api/budgets', { category: '   ', limitCents: 1000 });
  assert.equal(blankCategory.statusCode, 400);
  const badMonth = await api('GET', '/api/budgets?month=2025-13');
  assert.equal(badMonth.statusCode, 400);

  // Remover a meta não apaga lançamentos e devolve 204; id inexistente 404.
  const removed = await api('DELETE', `/api/budgets/${first.id}`);
  assert.equal(removed.statusCode, 204);
  const afterDelete = await api('GET', '/api/budgets?month=2025-10');
  assert.deepEqual(afterDelete.json().items, []);
  const missing = await api('DELETE', `/api/budgets/${first.id}`);
  assert.equal(missing.statusCode, 404);
});

/* ------------------------------------------------------------------ */
/* 10. Metas: consumo soma débito + parcela de cartão                 */
/* ------------------------------------------------------------------ */

test('10) metas: débito + cartão somam no consumo (90% => warning)', async () => {
  const budget = await api('PUT', '/api/budgets', {
    category: 'Alimentação',
    limitCents: 50000,
  });
  assert.equal(budget.statusCode, 200);

  // R$ 150,00 no débito (categoria com espaços) em setembro.
  const debit = await api('POST', '/api/transactions', {
    type: 'expense',
    description: 'Feira do mês',
    category: ' Alimentação ',
    amountCents: 15000,
    occurredOn: '2025-09-08',
    status: 'paid',
  });
  assert.equal(debit.statusCode, 201);

  // R$ 300,00 em 1x no cartão (fecha dia 5) => fatura de setembro.
  const purchase = await api('POST', `/api/cards/${nubankId}/purchases`, {
    description: 'Mercado no cartão',
    category: 'ALIMENTAÇÃO',
    purchasedOn: '2025-09-02',
    totalCents: 30000,
    installments: 1,
  });
  assert.equal(purchase.statusCode, 201);
  assert.equal(purchase.json().purchase.firstBillingMonth, '2025-09');

  const response = await api('GET', '/api/budgets?month=2025-09');
  assert.equal(response.statusCode, 200);
  const item = response
    .json()
    .items.find((entry: { category: string }) => entry.category === 'Alimentação');

  assert.ok(item, 'a meta de Alimentação deve aparecer na lista');
  assert.equal(item.spentGeneralCents, 15000);
  assert.equal(item.spentCardsCents, 30000);
  assert.equal(item.spentTotalCents, 45000);
  assert.equal(item.remainingCents, 5000);
  assert.equal(item.usagePercent, 90);
  assert.equal(item.status, 'warning');

  // Outro mês sem gastos: mesmo teto, consumo zerado.
  const otherMonth = await api('GET', '/api/budgets?month=2025-12');
  const sameBudget = otherMonth
    .json()
    .items.find((entry: { category: string }) => entry.category === 'Alimentação');
  assert.equal(sameBudget.spentTotalCents, 0);
  assert.equal(sameBudget.usagePercent, 0);
  assert.equal(sameBudget.status, 'ok');

  // Sugestões de categoria vêm do histórico, sem duplicar por caixa/espaço.
  const categories = await api('GET', '/api/budgets/categories');
  assert.equal(categories.statusCode, 200);
  const suggestions = categories.json().items as string[];
  assert.equal(
    suggestions.filter((category) => category.toLowerCase() === 'alimentação').length,
    1,
  );
  assert.ok(suggestions.includes('Mercado') || suggestions.includes('Educação'));
});

/* ------------------------------------------------------------------ */
/* 11. Metas: estouro deixa saldo negativo                            */
/* ------------------------------------------------------------------ */

test('11) metas: estourar o teto deixa saldo negativo e status exceeded', async () => {
  await api('PUT', '/api/budgets', { category: 'Transporte', limitCents: 10000 });
  await api('POST', '/api/transactions', {
    type: 'expense',
    description: 'Uber',
    category: 'transporte',
    amountCents: 12000,
    occurredOn: '2025-11-04',
  });

  // Limite exatamente consumido (100%) fica no limiar de atenção, não estourado.
  await api('PUT', '/api/budgets', { category: 'Saúde', limitCents: 10000 });
  await api('POST', '/api/transactions', {
    type: 'expense',
    description: 'Farmácia',
    category: 'Saúde',
    amountCents: 10000,
    occurredOn: '2025-11-06',
  });

  const response = await api('GET', '/api/budgets?month=2025-11');
  assert.equal(response.statusCode, 200);
  const items = response.json().items as Array<{
    id: string;
    category: string;
    limitCents: number;
    spentTotalCents: number;
    remainingCents: number;
    usagePercent: number;
    status: string;
  }>;

  const transport = items.find((item) => item.category === 'Transporte');
  assert.ok(transport);
  assert.equal(transport.limitCents, 10000);
  assert.equal(transport.spentTotalCents, 12000);
  assert.equal(transport.remainingCents, -2000);
  assert.equal(transport.usagePercent, 120);
  assert.equal(transport.status, 'exceeded');

  const health = items.find((item) => item.category === 'Saúde');
  assert.ok(health);
  assert.equal(health.spentTotalCents, 10000);
  assert.equal(health.remainingCents, 0);
  assert.equal(health.usagePercent, 100);
  assert.equal(health.status, 'warning');

  // Remover o teto não apaga o lançamento da categoria.
  const removed = await api('DELETE', `/api/budgets/${transport.id}`);
  assert.equal(removed.statusCode, 204);
  const stillThere = await api('GET', '/api/transactions?month=2025-11');
  assert.ok(
    stillThere.json().items.some((entry: { description: string }) => entry.description === 'Uber'),
  );
});

/* ------------------------------------------------------------------ */
/* 12. Importação CSV: parser multi-formato                            */
/* ------------------------------------------------------------------ */

let importCardId = 0;

test('12) importação CSV: aceita ";" com valor BR e "," com valor US', async () => {
  const created = await api('POST', '/api/cards', {
    name: 'Importação',
    brand: 'Visa',
    color: '#22C55E',
    closingDay: 28,
    dueDay: 5,
  });
  assert.equal(created.statusCode, 201);
  importCardId = created.json().id;

  // Separador ";" + data DD/MM/YYYY + valor 1.234,56 + cabeçalho + pagamento.
  const semicolon = await api('POST', `/api/cards/${importCardId}/import/preview`, {
    csvText:
      'Data;Descrição;Valor\n' +
      '"15/11/2026";"Mercado Silva";"145,90"\n' +
      '"16/11/2026";"Pagamento recebido";"-300,00"\n',
  });
  assert.equal(semicolon.statusCode, 200, JSON.stringify(semicolon.json()));
  const br = semicolon.json();
  assert.equal(br.items.length, 1, 'pagamento negativo não entra como compra');
  assert.equal(br.skippedLines, 1);
  assert.equal(br.items[0].rowNumber, 2);
  assert.equal(br.items[0].purchasedOn, '2026-11-15');
  assert.equal(br.items[0].description, 'Mercado Silva');
  assert.equal(br.items[0].totalCents, 14590);
  assert.equal(br.items[0].installmentsCount, 1);
  assert.equal(br.items[0].currentInstallment, 1);
  assert.match(br.items[0].importHash, /^[0-9a-f]{64}$/);
  assert.equal(br.items[0].alreadyImported, false);
  assert.equal(br.items[0].suggestedCategory, null);

  // Separador "," + data ISO + valor US.
  const comma = await api('POST', `/api/cards/${importCardId}/import/preview`, {
    csvText: '2026-11-16,Uber Trip,24.50',
  });
  assert.equal(comma.statusCode, 200, JSON.stringify(comma.json()));
  const us = comma.json();
  assert.equal(us.skippedLines, 0);
  assert.equal(us.items[0].purchasedOn, '2026-11-16');
  assert.equal(us.items[0].description, 'Uber Trip');
  assert.equal(us.items[0].totalCents, 2450);

  // Coluna de parcela "2/10" e valor com milhar BR.
  const installment = await api('POST', `/api/cards/${importCardId}/import/preview`, {
    csvText: '"01/11/2026";"Notebook";"1.234,56";"2/10"',
  });
  const item = installment.json().items[0];
  assert.equal(item.totalCents, 123456);
  assert.equal(item.installmentsCount, 10);
  assert.equal(item.currentInstallment, 2);

  // Prefixo de categoria padrão quando não há histórico.
  const withDefault = await api('POST', `/api/cards/${importCardId}/import/preview`, {
    csvText: '2026-11-18,Padaria,9.90',
    defaultCategory: 'Outros',
  });
  assert.equal(withDefault.json().items[0].suggestedCategory, 'Outros');

  // Rota protegida por Bearer.
  const noToken = await app.inject({
    method: 'POST',
    url: `/api/cards/${importCardId}/import/preview`,
    payload: { csvText: '2026-11-18,Padaria,9.90' },
  });
  assert.equal(noToken.statusCode, 401);
});

/* ------------------------------------------------------------------ */
/* 13. Importação: auto-categorização e deduplicação                   */
/* ------------------------------------------------------------------ */

test('13) importação: sugere categoria do histórico e não duplica', async () => {
  // Histórico que alimenta a sugestão: uma compra no cartão e uma saída geral.
  const history = await api('POST', `/api/cards/${importCardId}/purchases`, {
    description: 'Uber Trip',
    category: 'Transporte',
    purchasedOn: '2026-01-05',
    totalCents: 2000,
    installments: 1,
  });
  assert.equal(history.statusCode, 201);

  const general = await api('POST', '/api/transactions', {
    type: 'expense',
    description: 'Mercado Silva',
    category: 'Alimentação',
    amountCents: 5000,
    occurredOn: '2026-01-06',
  });
  assert.equal(general.statusCode, 201);

  const csvText = '15/11/2026;Mercado Silva;145,90\n16/11/2026;Uber Trip;24,50\n';

  const preview = await api('POST', `/api/cards/${importCardId}/import/preview`, { csvText });
  assert.equal(preview.statusCode, 200);
  const items = preview.json().items as Array<{
    purchasedOn: string;
    description: string;
    totalCents: number;
    installmentsCount: number;
    currentInstallment: number;
    importHash: string;
    alreadyImported: boolean;
    suggestedCategory: string | null;
  }>;

  assert.equal(items.length, 2);
  assert.deepEqual(
    items.map((item) => item.suggestedCategory),
    ['Alimentação', 'Transporte'],
    'a categoria vem do histórico, por correspondência exata na descrição',
  );
  assert.ok(items.every((item) => item.alreadyImported === false));

  const payload = {
    items: items.map((item) => ({
      purchasedOn: item.purchasedOn,
      description: item.description,
      totalCents: item.totalCents,
      installmentsCount: item.installmentsCount,
      currentInstallment: item.currentInstallment,
      category: item.suggestedCategory,
      importHash: item.importHash,
    })),
  };

  const confirm = await api('POST', `/api/cards/${importCardId}/import/confirm`, payload);
  assert.equal(confirm.statusCode, 200, JSON.stringify(confirm.json()));
  assert.deepEqual(confirm.json(), { created: 2, skipped: 0 });

  // Mesmo CSV de novo: tudo marcado como já importado, com a categoria salva.
  const again = await api('POST', `/api/cards/${importCardId}/import/preview`, { csvText });
  const againItems = again.json().items;
  assert.ok(againItems.every((item: { alreadyImported: boolean }) => item.alreadyImported === true));
  assert.deepEqual(
    againItems.map((item: { suggestedCategory: string | null }) => item.suggestedCategory),
    ['Alimentação', 'Transporte'],
  );

  // Clique duplo no confirm: nada é criado e nada é duplicado.
  const duplicated = await api('POST', `/api/cards/${importCardId}/import/confirm`, payload);
  assert.equal(duplicated.statusCode, 200);
  assert.deepEqual(duplicated.json(), { created: 0, skipped: 2 });

  // A fatura de novembro tem exatamente as 2 compras importadas.
  const statement = await api('GET', `/api/cards/${importCardId}/statement?month=2026-11`);
  assert.equal(statement.json().totals.entries, 2);
  assert.equal(statement.json().totals.totalCents, 17040);

  // Hash adulterado é recusado (o servidor recalcula, não confia no cliente).
  const tampered = await api('POST', `/api/cards/${importCardId}/import/confirm`, {
    items: [{ ...payload.items[0], importHash: 'f'.repeat(64) }],
  });
  assert.equal(tampered.statusCode, 400);
});
