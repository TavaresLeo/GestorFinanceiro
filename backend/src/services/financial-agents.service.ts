import { getEnv } from '../config/env.js';
import type { Db } from '../db/connection.js';
import {
  fetchFiiQuotes,
  projectFiiIncome,
  simulateCdb,
  simulateLciLca,
  simulatePoupanca,
  type FiiLookupResult,
  type FiiProjection,
  type FixedIncomeResult,
} from '../lib/investment-math.js';
import { getMonthlyReport } from '../modules/reports/services/reports.service.js';
import { currentMonth } from '../shared/dates.js';
import { getBcbIndicators, type MarketIndicators } from './bcb.service.js';
import {
  fetchQuarterlyTrendSummary,
  getMarketRadar,
  type MarketRadarResponse,
  type QuarterlyTrendSummary,
} from './market-radar.service.js';

export type AdviseInput = {
  amountCents: number;
  goal: string;
  horizonMonths: number;
  question?: string;
};

export type CashflowSnapshot = {
  month: string;
  incomeCents: number;
  fixedExpensesCents: number;
  generalExpensesCents: number;
  cardsCurrentMonthCents: number;
  netBalanceCents: number;
  commitmentPercent: number | null;
  futureCardInvoices: Array<{ billingMonth: string; pendingCents: number }>;
};

export type AdvisorInsight = {
  id: number;
  amountCents: number;
  goal: string;
  horizonMonths: number;
  question: string | null;
  agent1Diagnosis: string;
  agentTrend3m: string;
  agent2Strategy: string;
  agent3Review: string;
  debtAlerts: string[];
  vetoedVolatile: boolean;
  safeAmountCents: number;
  modelUsed: string;
  usedLlm: boolean;
  createdAt: string;
  cashflow?: CashflowSnapshot;
  indicators?: MarketIndicators;
  quarterlyTrend?: QuarterlyTrendSummary | null;
  simulations?: {
    cdb100: FixedIncomeResult;
    lci90: FixedIncomeResult;
    poupanca: FixedIncomeResult;
    fiis: FiiProjection[];
  };
};

type InsightRow = {
  id: number;
  amount_cents: number;
  goal: string | null;
  horizon_months: number;
  question: string | null;
  agent1_diagnosis: string;
  agent_trend_3m?: string;
  agent2_strategy: string;
  agent3_review: string;
  debt_alerts_json: string;
  vetoed_volatile: number;
  safe_amount_cents: number;
  model_used: string | null;
  created_at: string;
};

function formatBrl(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function collectCashflowSnapshot(db: Db): CashflowSnapshot {
  const month = currentMonth();
  const report = getMonthlyReport(db, month);

  const fixedRow = db
    .prepare(
      `SELECT COALESCE(SUM(amount_cents), 0) AS total_cents
       FROM transactions
       WHERE type = 'expense' AND is_fixed = 1 AND month_ref = ?`,
    )
    .get(month) as { total_cents: number } | undefined;

  const futureRows = db
    .prepare(
      `SELECT billing_month, SUM(pending_cents) AS pending_cents
       FROM v_card_month_totals
       WHERE billing_month > ?
       GROUP BY billing_month
       HAVING SUM(pending_cents) > 0
       ORDER BY billing_month ASC
       LIMIT 6`,
    )
    .all(month) as Array<{ billing_month: string; pending_cents: number }>;

  return {
    month,
    incomeCents: report.income.totalCents,
    fixedExpensesCents: fixedRow?.total_cents ?? 0,
    generalExpensesCents: report.generalExpenses.totalCents,
    cardsCurrentMonthCents: report.cardsTotalCents,
    netBalanceCents: report.netBalanceCents,
    commitmentPercent: report.commitmentPercent,
    futureCardInvoices: futureRows.map((row) => ({
      billingMonth: row.billing_month,
      pendingCents: row.pending_cents,
    })),
  };
}

function evaluateSuitability(
  cashflow: CashflowSnapshot,
  requestedAmountCents: number,
  horizonMonths: number,
): {
  debtAlerts: string[];
  safeAmountCents: number;
  vetoedVolatile: boolean;
} {
  const debtAlerts: string[] = [];

  if (cashflow.incomeCents === 0) {
    debtAlerts.push('Nenhuma receita registrada no mês atual; valide seu fluxo antes de imobilizar capital.');
  }

  if (cashflow.netBalanceCents <= 0) {
    debtAlerts.push(
      `Saldo líquido do mês atual está em ${formatBrl(cashflow.netBalanceCents)}. Priorize quitar pendências e equilibrar o caixa antes de investir.`,
    );
  }

  if (cashflow.commitmentPercent !== null && cashflow.commitmentPercent >= 75) {
    debtAlerts.push(
      `Comprometimento da renda em ${cashflow.commitmentPercent}% (acima de 75%). Margem de segurança reduzida.`,
    );
  }

  const nextInvoice = cashflow.futureCardInvoices[0];
  if (
    nextInvoice &&
    cashflow.incomeCents > 0 &&
    nextInvoice.pendingCents / cashflow.incomeCents >= 0.35
  ) {
    debtAlerts.push(
      `Fatura futura de ${nextInvoice.billingMonth} já soma ${formatBrl(nextInvoice.pendingCents)} em parcelas pendentes.`,
    );
  }

  // Aporte seguro: até 70% do saldo líquido positivo (preserva folga no mês).
  const safeAmountCents =
    cashflow.netBalanceCents > 0 ? Math.round(cashflow.netBalanceCents * 0.7) : 0;

  if (requestedAmountCents > safeAmountCents && safeAmountCents > 0) {
    debtAlerts.push(
      `O aporte solicitado (${formatBrl(requestedAmountCents)}) supera o aporte seguro estimado (${formatBrl(safeAmountCents)}) para o mês.`,
    );
  }

  const vetoedVolatile =
    cashflow.netBalanceCents <= 0 ||
    (cashflow.commitmentPercent !== null && cashflow.commitmentPercent >= 80) ||
    horizonMonths < 6 ||
    safeAmountCents < requestedAmountCents;

  return { debtAlerts, safeAmountCents, vetoedVolatile };
}

async function callChatCompletion(
  systemPrompt: string,
  userPrompt: string,
): Promise<string | null> {
  const env = getEnv();
  if (!env.LLM_API_KEY || !env.LLM_BASE_URL) {
    return null;
  }

  const endpoint = `${env.LLM_BASE_URL}/chat/completions`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.LLM_API_KEY}`,
    },
    body: JSON.stringify({
      model: env.LLM_MODEL,
      temperature: 0.3,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
    signal: AbortSignal.timeout(25000),
  });

  if (!response.ok) {
    throw new Error(`LLM retornou HTTP ${response.status}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };

  const content = data.choices?.[0]?.message?.content?.trim();
  return content || null;
}

function buildFallbackAgent1(
  cashflow: CashflowSnapshot,
  debtAlerts: string[],
  safeAmountCents: number,
): string {
  const lines = [
    `Diagnóstico do mês (${cashflow.month}): receitas de ${formatBrl(cashflow.incomeCents)}, despesas gerais de ${formatBrl(cashflow.generalExpensesCents)} (fixas: ${formatBrl(cashflow.fixedExpensesCents)}) e cartões de ${formatBrl(cashflow.cardsCurrentMonthCents)}.`,
    `Saldo líquido atual: ${formatBrl(cashflow.netBalanceCents)}. Aporte seguro estimado: ${formatBrl(safeAmountCents)}.`,
  ];
  if (cashflow.futureCardInvoices.length > 0) {
    const next = cashflow.futureCardInvoices
      .slice(0, 3)
      .map((f) => `${f.billingMonth}: ${formatBrl(f.pendingCents)}`)
      .join(' | ');
    lines.push(`Faturas futuras em aberto: ${next}.`);
  }
  if (debtAlerts.length > 0) {
    lines.push(`Alertas: ${debtAlerts.join(' ')}`);
  } else {
    lines.push('Fluxo saudável: sem alertas críticos de endividamento no curto prazo.');
  }
  return lines.join('\n');
}

function buildMarketRadarSummary(radar: MarketRadarResponse | null): Record<string, unknown> | null {
  if (!radar) return null;
  const selicBond = radar.tesouroSelic.data;
  return {
    tesouroSelic: selicBond
      ? {
          name: selicBond.name,
          rateLabel: selicBond.rateLabel,
          minInvestmentBrl: selicBond.minInvestmentBrl,
          unitPriceBrl: selicBond.unitPriceBrl,
        }
      : null,
    fiis: radar.fiis.data.slice(0, 4).map((f) => ({
      ticker: f.ticker,
      priceBrl: f.priceBrl,
      dyPercent: f.dividendYieldPercent,
      changePercent: f.changePercent,
    })),
    indices: radar.indices.data.map((i) => ({
      name: i.name,
      region: i.region,
      changePercent: i.changePercent,
    })),
    currencies: radar.currencies.data.map((c) => ({
      code: c.code,
      bidBrl: c.bidBrl,
      changePercent: c.changePercent,
    })),
    b3Futures: radar.b3Futures.data.map((f) => ({
      code: f.code,
      points: f.points,
      changePercent: f.changePercent,
    })),
    b3TopStocks: radar.b3TopStocks.data.slice(0, 5).map((s) => ({
      ticker: s.ticker,
      priceBrl: s.priceBrl,
      changePercent: s.changePercent,
    })),
    usTopStocks: radar.usTopStocks.data.slice(0, 5).map((s) => ({
      ticker: s.ticker,
      exchange: s.exchange,
      priceUsd: s.priceUsd,
      changePercent: s.changePercent,
    })),
  };
}

function buildFallbackAgent2(
  input: AdviseInput,
  indicators: MarketIndicators,
  cdb100: FixedIncomeResult,
  lci90: FixedIncomeResult,
  poupanca: FixedIncomeResult,
  fiiResult: FiiLookupResult,
  fiiProjections: FiiProjection[],
  marketRadarSummary: Record<string, unknown> | null,
): string {
  const lines = [
    `Comparativo determinístico para ${formatBrl(input.amountCents)} em ${input.horizonMonths} meses (CDI ${indicators.cdi.annualizedPercent}% a.a., Selic ${indicators.selic.annualPercent}% a.a., IPCA 12m ${indicators.ipca.accumulated12mPercent}%):`,
    `1) CDB 100% CDI (liquidez diária): líquido de ${formatBrl(cdb100.netFinalCents)} (lucro ${formatBrl(cdb100.netProfitCents)}, IR ${cdb100.irRatePercent}%, ganho real ${cdb100.realReturnVsIpcaPercent}% vs IPCA).`,
    `2) LCI/LCA 90% CDI (isento de IR): líquido de ${formatBrl(lci90.netFinalCents)} (lucro ${formatBrl(lci90.netProfitCents)}, ganho real ${lci90.realReturnVsIpcaPercent}% vs IPCA).`,
    `3) Poupança (${indicators.poupanca.monthlyPercent}% a.m.): líquido de ${formatBrl(poupanca.netFinalCents)} (lucro ${formatBrl(poupanca.netProfitCents)}, ganho real ${poupanca.realReturnVsIpcaPercent}% vs IPCA).`,
  ];
  if (fiiResult.available && fiiProjections.length > 0) {
    const top = fiiProjections[0]!;
    lines.push(
      `4) FII (${top.ticker} a ${formatBrl(top.priceCents)}, DY ${top.dividendYieldAnnualPercent}% a.a.): ~${top.estimatedShares} cotas, renda passiva estimada de ${formatBrl(top.projectedMonthlyIncomeCents)}/mês.`,
    );
  } else if (marketRadarSummary && Array.isArray(marketRadarSummary.fiis) && marketRadarSummary.fiis.length > 0) {
    const fiiList = (marketRadarSummary.fiis as Array<{ ticker: string; priceBrl: number; dyPercent: number }>)
      .slice(0, 3)
      .map((f) => `${f.ticker} (R$ ${f.priceBrl.toFixed(2)}, DY ${f.dyPercent}%)`)
      .join(', ');
    lines.push(`4) FIIs monitorados no radar: ${fiiList}.`);
  }
  const tesouro = marketRadarSummary?.tesouroSelic as { name?: string; minInvestmentBrl?: number } | null | undefined;
  if (tesouro?.name && typeof tesouro.minInvestmentBrl === 'number') {
    lines.push(`Referência Tesouro Direto: ${tesouro.name} (aplicação mínima R$ ${tesouro.minInvestmentBrl.toFixed(2)}).`);
  }
  return lines.join('\n');
}

function buildFallbackAgent3(
  input: AdviseInput,
  vetoedVolatile: boolean,
  safeAmountCents: number,
  cdb100: FixedIncomeResult,
  lci90: FixedIncomeResult,
): string {
  if (vetoedVolatile) {
    const targetCents = safeAmountCents > 0 ? Math.min(input.amountCents, safeAmountCents) : 0;
    return [
      'Parecer Final (Revisor de Adequação): ATIVOS VOLÁTEIS VETADOS (FIIs não recomendados neste momento).',
      targetCents > 0
        ? `Recomendo limitar o aporte a ${formatBrl(targetCents)} em CDB 100% CDI com liquidez diária para preservar sua reserva e cobrir faturas futuras sem aperto no caixa.`
        : 'Recomendo suspender novos aportes em renda variável/prazo travado e direcionar o fluxo atual para zerar o déficit do mês e reduzir faturas futuras de cartão.',
    ].join('\n');
  }

  const bestIsLci = lci90.netFinalCents >= cdb100.netFinalCents;
  return [
    'Parecer Final (Revisor de Adequação): APROVADO COM SEGURANÇA.',
    bestIsLci
      ? `Para o prazo de ${input.horizonMonths} meses (${input.goal}), LCI/LCA a 90% do CDI entrega o melhor retorno líquido (${formatBrl(lci90.netFinalCents)}) com isenção de IR. Caso precise de resgate imediato, mantenha parte em CDB 100% CDI liquidez diária.`
      : `Para o prazo de ${input.horizonMonths} meses (${input.goal}), CDB 100% CDI com liquidez diária entrega ${formatBrl(cdb100.netFinalCents)} líquidos e mantém flexibilidade total para emergências.`,
  ].join('\n');
}

function buildFallbackTrend3m(trend: QuarterlyTrendSummary | null): string {
  if (!trend || trend.items.length === 0) {
    return 'Cenário Trimestral (3M): histórico de 90 dias indisponível no momento; priorize alocação conservadora baseada na taxa Selic/CDI.';
  }
  const summary = trend.items
    .map((item) => {
      const sign = item.change3mPercent > 0 ? '+' : '';
      return `${item.label} (${item.category}): ${sign}${item.change3mPercent.toFixed(2)}%`;
    })
    .join(' | ');
  return `Cenário Trimestral (últimos 90 dias): ${summary}.`;
}

/**
 * Orquestra o pipeline sequencial de 4 agentes especializados:
 * 1) Organizador de Dívidas & Fluxo (SQLite)
 * 2) Analista de Mercado — Tendência 3M (Bolsas BR/EUA, FIIs e Cripto)
 * 3) Estrategista de Alocação (BCB + Market Radar + investment-math)
 * 4) Revisor / Auditor de Adequação (veto automático a risco excessivo)
 */
export async function adviseInvestments(db: Db, input: AdviseInput): Promise<AdvisorInsight> {
  const env = getEnv();
  const cashflow = collectCashflowSnapshot(db);
  const { debtAlerts, safeAmountCents, vetoedVolatile } = evaluateSuitability(
    cashflow,
    input.amountCents,
    input.horizonMonths,
  );

  const [indicators, fiiLookup, marketRadar, quarterlyTrend] = await Promise.all([
    getBcbIndicators(db),
    fetchFiiQuotes(['MXRF11', 'HGLG11', 'KNRI11']),
    getMarketRadar(db).catch(() => null),
    fetchQuarterlyTrendSummary(db).catch(() => null),
  ]);

  const marketRadarSummary = buildMarketRadarSummary(marketRadar);

  const cdb100 = simulateCdb({
    initialCents: input.amountCents,
    months: input.horizonMonths,
    cdiAnnualPercent: indicators.cdi.annualizedPercent,
    cdbPercentOfCdi: 100,
    ipca12mPercent: indicators.ipca.accumulated12mPercent,
  });

  const lci90 = simulateLciLca({
    initialCents: input.amountCents,
    months: input.horizonMonths,
    cdiAnnualPercent: indicators.cdi.annualizedPercent,
    lciPercentOfCdi: 90,
    ipca12mPercent: indicators.ipca.accumulated12mPercent,
  });

  const poupanca = simulatePoupanca({
    initialCents: input.amountCents,
    months: input.horizonMonths,
    poupancaMonthlyPercent: indicators.poupanca.monthlyPercent,
    ipca12mPercent: indicators.ipca.accumulated12mPercent,
  });

  const fiiProjections: FiiProjection[] = fiiLookup.quotes.map((quote) =>
    projectFiiIncome({
      ticker: quote.ticker,
      initialCents: input.amountCents,
      months: input.horizonMonths,
      priceCents: quote.priceCents,
      dividendYieldAnnualPercent: quote.dividendYieldAnnualPercent,
    }),
  );

  let usedLlm = false;
  let agent1Diagnosis = '';
  let agentTrend3m = '';
  let agent2Strategy = '';
  let agent3Review = '';

  const llmConfigured = Boolean(env.LLM_API_KEY && env.LLM_BASE_URL);

  if (llmConfigured) {
    try {
      const a1 = await callChatCompletion(
        'Você é o Agente 1 (Organizador de Dívidas & Fluxo de Caixa). Seja objetivo, direto, em português do Brasil (máximo 6 linhas). Analise receitas, despesas fixas, saldo líquido e faturas futuras de cartão.',
        JSON.stringify({
          cashflow,
          requestedAmountBrl: formatBrl(input.amountCents),
          safeAmountBrl: formatBrl(safeAmountCents),
          deterministicAlerts: debtAlerts,
          userQuestion: input.question ?? null,
        }),
      );

      if (a1) {
        agent1Diagnosis = a1;

        const aTrend = await callChatCompletion(
          'Você é o Agente 2 (Analista de Mercado — Tendência 3 Meses). Diagnostique de forma objetiva o ciclo dos últimos 90 dias de Ações BR (Ibovespa), Ações EUA (S&P 500/Nasdaq), FIIs e Cripto (Bitcoin) com base nos números fornecidos. Máximo 5 linhas em português.',
          JSON.stringify({
            quarterlyTrend: quarterlyTrend?.items ?? [],
            horizonMonths: input.horizonMonths,
            goal: input.goal,
          }),
        );
        agentTrend3m = aTrend ?? buildFallbackTrend3m(quarterlyTrend);

        const a2 = await callChatCompletion(
          'Você é o Agente 3 (Estrategista de Alocação). Com base no diagnóstico do Agente 1, na leitura de tendência 3M do Agente 2, nos indicadores oficiais do BCB e nos cálculos determinísticos fornecidos, compare até 3 alternativas objetivas (CDB 100% CDI, LCI/LCA isenta, Tesouro Selic e FIIs). Use exatamente os valores calculados, sem inventar números. Máximo 8 linhas.',
          JSON.stringify({
            agent1Diagnosis,
            agentTrend3m,
            goal: input.goal,
            horizonMonths: input.horizonMonths,
            amountBrl: formatBrl(input.amountCents),
            indicators: {
              selicAnnualPercent: indicators.selic.annualPercent,
              cdiAnnualizedPercent: indicators.cdi.annualizedPercent,
              ipca12mPercent: indicators.ipca.accumulated12mPercent,
              poupancaMonthlyPercent: indicators.poupanca.monthlyPercent,
            },
            simulations: { cdb100, lci90, poupanca, fiiProjections },
            fiiNote: fiiLookup.note,
            marketRadar: marketRadarSummary,
          }),
        );

        if (a2) {
          agent2Strategy = a2;
          const a3 = await callChatCompletion(
            'Você é o Agente 4 (Revisor / Auditor de Adequação). Cruze a proposta do Estrategista com o diagnóstico de dívidas (Agente 1) e a tendência de 3 meses (Agente 2). Se vetoedVolatile=true, vete explicitamente FIIs/ativos voláteis e ajuste a recomendação para liquidez diária ou quitação de dívidas. Entregue um parecer final claro, direto e acionável em português (máximo 7 linhas).',
            JSON.stringify({
              agent1Diagnosis,
              agentTrend3m,
              agent2Strategy,
              vetoedVolatile,
              safeAmountBrl: formatBrl(safeAmountCents),
              debtAlerts,
              userQuestion: input.question ?? null,
            }),
          );

          if (a3) {
            agent3Review = a3;
            usedLlm = true;
          }
        }
      }
    } catch {
      usedLlm = false;
    }
  }

  if (!usedLlm) {
    agent1Diagnosis = buildFallbackAgent1(cashflow, debtAlerts, safeAmountCents);
    agentTrend3m = buildFallbackTrend3m(quarterlyTrend);
    agent2Strategy = buildFallbackAgent2(
      input,
      indicators,
      cdb100,
      lci90,
      poupanca,
      fiiLookup,
      fiiProjections,
      marketRadarSummary,
    );
    agent3Review = buildFallbackAgent3(input, vetoedVolatile, safeAmountCents, cdb100, lci90);
  }

  const modelUsed = usedLlm ? env.LLM_MODEL : 'deterministic-fallback';

  const insertResult = db
    .prepare(
      `INSERT INTO advisor_insights (
        amount_cents, goal, horizon_months, question,
        agent1_diagnosis, agent_trend_3m, agent2_strategy, agent3_review,
        debt_alerts_json, vetoed_volatile, safe_amount_cents, model_used
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.amountCents,
      input.goal,
      input.horizonMonths,
      input.question ?? null,
      agent1Diagnosis,
      agentTrend3m,
      agent2Strategy,
      agent3Review,
      JSON.stringify(debtAlerts),
      vetoedVolatile ? 1 : 0,
      safeAmountCents,
      modelUsed,
    );

  const inserted = db
    .prepare('SELECT * FROM advisor_insights WHERE id = ?')
    .get(insertResult.lastInsertRowid) as InsightRow;

  return {
    id: inserted.id,
    amountCents: inserted.amount_cents,
    goal: inserted.goal ?? input.goal,
    horizonMonths: inserted.horizon_months,
    question: inserted.question,
    agent1Diagnosis: inserted.agent1_diagnosis,
    agentTrend3m: inserted.agent_trend_3m ?? agentTrend3m,
    agent2Strategy: inserted.agent2_strategy,
    agent3Review: inserted.agent3_review,
    debtAlerts,
    vetoedVolatile: Boolean(inserted.vetoed_volatile),
    safeAmountCents: inserted.safe_amount_cents,
    modelUsed,
    usedLlm,
    createdAt: inserted.created_at,
    cashflow,
    indicators,
    quarterlyTrend,
    simulations: {
      cdb100,
      lci90,
      poupanca,
      fiis: fiiProjections,
    },
  };
}

export function getLatestAdvisorInsight(db: Db): AdvisorInsight | null {
  const row = db
    .prepare('SELECT * FROM advisor_insights ORDER BY id DESC LIMIT 1')
    .get() as InsightRow | undefined;

  if (!row) return null;

  let debtAlerts: string[] = [];
  try {
    const parsed = JSON.parse(row.debt_alerts_json) as unknown;
    if (Array.isArray(parsed)) {
      debtAlerts = parsed.map(String);
    }
  } catch {
    debtAlerts = [];
  }

  return {
    id: row.id,
    amountCents: row.amount_cents,
    goal: row.goal ?? 'Reserva / Crescimento',
    horizonMonths: row.horizon_months,
    question: row.question,
    agent1Diagnosis: row.agent1_diagnosis,
    agentTrend3m: row.agent_trend_3m ?? '',
    agent2Strategy: row.agent2_strategy,
    agent3Review: row.agent3_review,
    debtAlerts,
    vetoedVolatile: Boolean(row.vetoed_volatile),
    safeAmountCents: row.safe_amount_cents,
    modelUsed: row.model_used ?? 'deterministic-fallback',
    usedLlm: Boolean(row.model_used && row.model_used !== 'deterministic-fallback'),
    createdAt: row.created_at,
  };
}
