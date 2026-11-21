import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { getDb } from '../../../db/connection.js';
import {
  buildComparisonSeries,
  fetchFiiQuotes,
  projectFiiIncome,
  simulateCdb,
  simulateFiiBasket,
  simulateLciLca,
  simulatePoupanca,
  simulateTesouroSelic,
} from '../../../lib/investment-math.js';
import { getBcbIndicators } from '../../../services/bcb.service.js';
import {
  adviseInvestments,
  getLatestAdvisorInsight,
} from '../../../services/financial-agents.service.js';
import { getMarketRadar } from '../../../services/market-radar.service.js';

const indicatorsQuerySchema = z.object({
  refresh: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

const simulateBodySchema = z.object({
  initialCents: z.number().int().min(0).max(1_000_000_000).default(20000),
  monthlyCents: z.number().int().min(0).max(1_000_000_000).default(0),
  months: z.number().int().min(1).max(360).default(12),
  cdbPercentOfCdi: z.number().min(50).max(200).default(100),
  lciPercentOfCdi: z.number().min(50).max(150).default(90),
  fiiTickers: z.array(z.string().min(4).max(10)).max(5).optional(),
});

const adviseBodySchema = z.object({
  amountCents: z.number().int().min(100).max(1_000_000_000),
  goal: z.string().trim().min(2).max(120).default('Reserva e crescimento'),
  horizonMonths: z.number().int().min(1).max(360).default(12),
  question: z.string().trim().max(500).optional(),
});

export async function indicatorsHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { refresh } = indicatorsQuerySchema.parse(request.query);
  const indicators = await getBcbIndicators(getDb(), { forceRefresh: refresh });
  return reply.send(indicators);
}

export async function simulateHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const body = simulateBodySchema.parse(request.body);
  const db = getDb();
  const [indicators, radar] = await Promise.all([
    getBcbIndicators(db),
    getMarketRadar(db).catch(() => null),
  ]);

  const tesouroSpreadPercent = radar?.tesouroSelic.data?.additionalRatePercent ?? 0.05;
  const fiiDys = (radar?.fiis.data ?? []).map((f) => f.dividendYieldPercent).filter((v) => v > 0);
  const fiiAvgDyPercent =
    fiiDys.length > 0
      ? Math.round((fiiDys.reduce((a, b) => a + b, 0) / fiiDys.length) * 100) / 100
      : 10.5;

  const cdb = simulateCdb({
    initialCents: body.initialCents,
    monthlyCents: body.monthlyCents,
    months: body.months,
    cdiAnnualPercent: indicators.cdi.annualizedPercent,
    cdbPercentOfCdi: body.cdbPercentOfCdi,
    ipca12mPercent: indicators.ipca.accumulated12mPercent,
  });

  const lciLca = simulateLciLca({
    initialCents: body.initialCents,
    monthlyCents: body.monthlyCents,
    months: body.months,
    cdiAnnualPercent: indicators.cdi.annualizedPercent,
    lciPercentOfCdi: body.lciPercentOfCdi,
    ipca12mPercent: indicators.ipca.accumulated12mPercent,
  });

  const tesouroSelic = simulateTesouroSelic({
    initialCents: body.initialCents,
    monthlyCents: body.monthlyCents,
    months: body.months,
    selicAnnualPercent: indicators.selic.annualPercent,
    additionalRatePercent: tesouroSpreadPercent,
    ipca12mPercent: indicators.ipca.accumulated12mPercent,
  });

  const poupanca = simulatePoupanca({
    initialCents: body.initialCents,
    monthlyCents: body.monthlyCents,
    months: body.months,
    poupancaMonthlyPercent: indicators.poupanca.monthlyPercent,
    ipca12mPercent: indicators.ipca.accumulated12mPercent,
  });

  const fiiBasket = simulateFiiBasket({
    initialCents: body.initialCents,
    monthlyCents: body.monthlyCents,
    months: body.months,
    avgDividendYieldPercent: fiiAvgDyPercent,
    ipca12mPercent: indicators.ipca.accumulated12mPercent,
  });

  const series = buildComparisonSeries({
    initialCents: body.initialCents,
    monthlyCents: body.monthlyCents,
    months: body.months,
    cdiAnnualPercent: indicators.cdi.annualizedPercent,
    cdbPercentOfCdi: body.cdbPercentOfCdi,
    lciPercentOfCdi: body.lciPercentOfCdi,
    selicAnnualPercent: indicators.selic.annualPercent,
    tesouroSpreadPercent,
    poupancaMonthlyPercent: indicators.poupanca.monthlyPercent,
    fiiDyPercent: fiiAvgDyPercent,
  });

  const fiiLookup = body.fiiTickers?.length
    ? await fetchFiiQuotes(body.fiiTickers)
    : { available: false, quotes: [], note: null };

  const fiis = fiiLookup.quotes.map((quote) =>
    projectFiiIncome({
      ticker: quote.ticker,
      initialCents: body.initialCents,
      monthlyCents: body.monthlyCents,
      months: body.months,
      priceCents: quote.priceCents,
      dividendYieldAnnualPercent: quote.dividendYieldAnnualPercent,
    }),
  );

  return reply.send({
    input: body,
    indicators: {
      selicAnnualPercent: indicators.selic.annualPercent,
      cdiAnnualizedPercent: indicators.cdi.annualizedPercent,
      ipca12mPercent: indicators.ipca.accumulated12mPercent,
      poupancaMonthlyPercent: indicators.poupanca.monthlyPercent,
      updatedAt: indicators.updatedAt,
    },
    results: {
      cdb,
      lciLca,
      tesouroSelic,
      poupanca,
      fiiBasket,
      fiiAvgDyPercent,
      series,
      fiis,
      fiiNote: fiiLookup.note,
    },
  });
}

export async function adviseHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const body = adviseBodySchema.parse(request.body);
  const insight = await adviseInvestments(getDb(), body);
  return reply.send(insight);
}

export async function latestInsightHandler(
  _request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const insight = getLatestAdvisorInsight(getDb());
  return reply.send({ insight });
}

export async function marketRadarHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { refresh } = indicatorsQuerySchema.parse(request.query);
  const radar = await getMarketRadar(getDb(), { forceRefresh: refresh });
  return reply.send(radar);
}
