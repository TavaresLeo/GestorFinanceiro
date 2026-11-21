import { getEnv } from '../config/env.js';

export type FixedIncomeInput = {
  initialCents: number;
  monthlyCents?: number;
  months: number;
  annualRatePercent: number;
  ipca12mPercent: number;
  applyRegressiveIr: boolean;
};

export type FixedIncomeResult = {
  totalInvestedCents: number;
  grossFinalCents: number;
  grossProfitCents: number;
  irRatePercent: number;
  irWithheldCents: number;
  netFinalCents: number;
  netProfitCents: number;
  netReturnPercent: number;
  realReturnVsIpcaPercent: number;
  effectiveAnnualRatePercent: number;
};

export type FiiQuote = {
  ticker: string;
  priceCents: number;
  dividendYieldAnnualPercent: number;
  monthlyDividendPerShareCents: number;
  name: string | null;
};

export type FiiLookupResult = {
  available: boolean;
  quotes: FiiQuote[];
  note: string | null;
};

export type FiiProjection = {
  ticker: string;
  priceCents: number;
  dividendYieldAnnualPercent: number;
  estimatedShares: number;
  totalInvestedCents: number;
  projectedMonthlyIncomeCents: number;
  projectedTotalDividendsCents: number;
};

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/** Tabela regressiva de IR da Renda Fixa brasileira. */
export function getRegressiveIrRate(days: number): number {
  if (days <= 180) return 0.225;
  if (days <= 360) return 0.2;
  if (days <= 720) return 0.175;
  return 0.15;
}

function compoundMonthlyBalance(
  initialCents: number,
  monthlyCents: number,
  months: number,
  monthlyRate: number,
): number {
  let balance = initialCents;
  for (let m = 0; m < months; m += 1) {
    balance = balance * (1 + monthlyRate) + monthlyCents;
  }
  return balance;
}

function simulateFixedIncome(input: FixedIncomeInput): FixedIncomeResult {
  const initialCents = Math.max(0, Math.round(input.initialCents));
  const monthlyCents = Math.max(0, Math.round(input.monthlyCents ?? 0));
  const months = Math.max(1, Math.round(input.months));

  const monthlyRate = Math.pow(1 + input.annualRatePercent / 100, 1 / 12) - 1;
  const totalInvestedCents = initialCents + monthlyCents * months;
  const grossFinalFloat = compoundMonthlyBalance(initialCents, monthlyCents, months, monthlyRate);
  const grossFinalCents = Math.round(grossFinalFloat);
  const grossProfitCents = Math.max(0, grossFinalCents - totalInvestedCents);

  const days = months * 30;
  const irRate = input.applyRegressiveIr ? getRegressiveIrRate(days) : 0;
  const irWithheldCents = Math.round(grossProfitCents * irRate);
  const netFinalCents = grossFinalCents - irWithheldCents;
  const netProfitCents = netFinalCents - totalInvestedCents;

  const netReturnPercent =
    totalInvestedCents > 0 ? roundTo((netProfitCents / totalInvestedCents) * 100, 2) : 0;

  const ipcaPeriodFactor = Math.pow(1 + input.ipca12mPercent / 100, months / 12);
  const nominalFactor = totalInvestedCents > 0 ? netFinalCents / totalInvestedCents : 1;
  const realReturnVsIpcaPercent = roundTo((nominalFactor / ipcaPeriodFactor - 1) * 100, 2);

  return {
    totalInvestedCents,
    grossFinalCents,
    grossProfitCents,
    irRatePercent: roundTo(irRate * 100, 1),
    irWithheldCents,
    netFinalCents,
    netProfitCents,
    netReturnPercent,
    realReturnVsIpcaPercent,
    effectiveAnnualRatePercent: roundTo(input.annualRatePercent, 2),
  };
}

/** Simula CDB indexado a % do CDI com IR regressivo automático. */
export function simulateCdb(params: {
  initialCents: number;
  monthlyCents?: number;
  months: number;
  cdiAnnualPercent: number;
  cdbPercentOfCdi?: number;
  ipca12mPercent: number;
}): FixedIncomeResult {
  const cdbPercentOfCdi = params.cdbPercentOfCdi ?? 100;
  const annualRatePercent = params.cdiAnnualPercent * (cdbPercentOfCdi / 100);
  return simulateFixedIncome({
    initialCents: params.initialCents,
    monthlyCents: params.monthlyCents,
    months: params.months,
    annualRatePercent,
    ipca12mPercent: params.ipca12mPercent,
    applyRegressiveIr: true,
  });
}

/** Simula LCI / LCA indexado a % do CDI com isenção total de IR (0%). */
export function simulateLciLca(params: {
  initialCents: number;
  monthlyCents?: number;
  months: number;
  cdiAnnualPercent: number;
  lciPercentOfCdi?: number;
  ipca12mPercent: number;
}): FixedIncomeResult {
  const lciPercentOfCdi = params.lciPercentOfCdi ?? 90;
  const annualRatePercent = params.cdiAnnualPercent * (lciPercentOfCdi / 100);
  return simulateFixedIncome({
    initialCents: params.initialCents,
    monthlyCents: params.monthlyCents,
    months: params.months,
    annualRatePercent,
    ipca12mPercent: params.ipca12mPercent,
    applyRegressiveIr: false,
  });
}

/** Simula Poupança usando a taxa mensal oficial do Banco Central (isenta de IR). */
export function simulatePoupanca(params: {
  initialCents: number;
  monthlyCents?: number;
  months: number;
  poupancaMonthlyPercent: number;
  ipca12mPercent: number;
}): FixedIncomeResult {
  const annualRatePercent = (Math.pow(1 + params.poupancaMonthlyPercent / 100, 12) - 1) * 100;
  return simulateFixedIncome({
    initialCents: params.initialCents,
    monthlyCents: params.monthlyCents,
    months: params.months,
    annualRatePercent,
    ipca12mPercent: params.ipca12mPercent,
    applyRegressiveIr: false,
  });
}

/** Simula Tesouro Selic (Selic + spread adicional, com IR regressivo). */
export function simulateTesouroSelic(params: {
  initialCents: number;
  monthlyCents?: number;
  months: number;
  selicAnnualPercent: number;
  additionalRatePercent?: number;
  ipca12mPercent: number;
}): FixedIncomeResult {
  const annualRatePercent = params.selicAnnualPercent + (params.additionalRatePercent ?? 0.05);
  return simulateFixedIncome({
    initialCents: params.initialCents,
    monthlyCents: params.monthlyCents,
    months: params.months,
    annualRatePercent,
    ipca12mPercent: params.ipca12mPercent,
    applyRegressiveIr: true,
  });
}

/** Simula Cesta de FIIs com reinvestimento mensal de dividendos isentos de IR. */
export function simulateFiiBasket(params: {
  initialCents: number;
  monthlyCents?: number;
  months: number;
  avgDividendYieldPercent: number;
  ipca12mPercent: number;
}): FixedIncomeResult {
  const monthlyRate = params.avgDividendYieldPercent / 100 / 12;
  const annualRatePercent = (Math.pow(1 + monthlyRate, 12) - 1) * 100;
  return simulateFixedIncome({
    initialCents: params.initialCents,
    monthlyCents: params.monthlyCents,
    months: params.months,
    annualRatePercent,
    ipca12mPercent: params.ipca12mPercent,
    applyRegressiveIr: false,
  });
}

export type ComparisonSeriesPoint = {
  month: number;
  cdbCents: number;
  lciLcaCents: number;
  tesouroSelicCents: number;
  poupancaCents: number;
  fiiBasketCents: number;
};

/** Gera série mensal resumida (valores líquidos em centavos) para gráfico comparativo SVG. */
export function buildComparisonSeries(params: {
  initialCents: number;
  monthlyCents?: number;
  months: number;
  cdiAnnualPercent: number;
  cdbPercentOfCdi?: number;
  lciPercentOfCdi?: number;
  selicAnnualPercent: number;
  tesouroSpreadPercent?: number;
  poupancaMonthlyPercent: number;
  fiiDyPercent: number;
}): ComparisonSeriesPoint[] {
  const initialCents = Math.max(0, Math.round(params.initialCents));
  const monthlyCents = Math.max(0, Math.round(params.monthlyCents ?? 0));
  const months = Math.max(1, Math.round(params.months));

  const cdbRate = (params.cdiAnnualPercent * (params.cdbPercentOfCdi ?? 100)) / 100;
  const lciRate = (params.cdiAnnualPercent * (params.lciPercentOfCdi ?? 90)) / 100;
  const tesouroRate = params.selicAnnualPercent + (params.tesouroSpreadPercent ?? 0.05);
  const poupancaAnnual = (Math.pow(1 + params.poupancaMonthlyPercent / 100, 12) - 1) * 100;
  const fiiAnnual = (Math.pow(1 + params.fiiDyPercent / 100 / 12, 12) - 1) * 100;

  const step = months <= 12 ? 1 : Math.ceil(months / 12);
  const sampleMonths: number[] = [0];
  for (let m = step; m < months; m += step) {
    sampleMonths.push(m);
  }
  sampleMonths.push(months);

  return sampleMonths.map((m) => {
    if (m === 0) {
      return {
        month: 0,
        cdbCents: initialCents,
        lciLcaCents: initialCents,
        tesouroSelicCents: initialCents,
        poupancaCents: initialCents,
        fiiBasketCents: initialCents,
      };
    }

    const cdb = simulateFixedIncome({
      initialCents,
      monthlyCents,
      months: m,
      annualRatePercent: cdbRate,
      ipca12mPercent: 0,
      applyRegressiveIr: true,
    });
    const lci = simulateFixedIncome({
      initialCents,
      monthlyCents,
      months: m,
      annualRatePercent: lciRate,
      ipca12mPercent: 0,
      applyRegressiveIr: false,
    });
    const tesouro = simulateFixedIncome({
      initialCents,
      monthlyCents,
      months: m,
      annualRatePercent: tesouroRate,
      ipca12mPercent: 0,
      applyRegressiveIr: true,
    });
    const poupanca = simulateFixedIncome({
      initialCents,
      monthlyCents,
      months: m,
      annualRatePercent: poupancaAnnual,
      ipca12mPercent: 0,
      applyRegressiveIr: false,
    });
    const fii = simulateFixedIncome({
      initialCents,
      monthlyCents,
      months: m,
      annualRatePercent: fiiAnnual,
      ipca12mPercent: 0,
      applyRegressiveIr: false,
    });

    return {
      month: m,
      cdbCents: cdb.netFinalCents,
      lciLcaCents: lci.netFinalCents,
      tesouroSelicCents: tesouro.netFinalCents,
      poupancaCents: poupanca.netFinalCents,
      fiiBasketCents: fii.netFinalCents,
    };
  });
}

/** Projeta renda passiva mensal de um FII a partir do preço da cota e Dividend Yield anual. */
export function projectFiiIncome(params: {
  ticker: string;
  initialCents: number;
  monthlyCents?: number;
  months: number;
  priceCents: number;
  dividendYieldAnnualPercent: number;
}): FiiProjection {
  const initialCents = Math.max(0, Math.round(params.initialCents));
  const monthlyCents = Math.max(0, Math.round(params.monthlyCents ?? 0));
  const months = Math.max(1, Math.round(params.months));
  const priceCents = Math.max(1, Math.round(params.priceCents));

  const totalInvestedCents = initialCents + monthlyCents * months;
  const estimatedShares = Math.floor(totalInvestedCents / priceCents);
  const monthlyYieldRate = params.dividendYieldAnnualPercent / 100 / 12;

  const projectedMonthlyIncomeCents = Math.round(
    estimatedShares * priceCents * monthlyYieldRate,
  );

  // Acúmulo simples de dividendos ao longo dos meses considerando aportes lineares.
  let accumulatedDividends = 0;
  for (let m = 0; m < months; m += 1) {
    const investedAtMonth = initialCents + monthlyCents * m;
    const sharesAtMonth = Math.floor(investedAtMonth / priceCents);
    accumulatedDividends += sharesAtMonth * priceCents * monthlyYieldRate;
  }

  return {
    ticker: params.ticker.toUpperCase(),
    priceCents,
    dividendYieldAnnualPercent: roundTo(params.dividendYieldAnnualPercent, 2),
    estimatedShares,
    totalInvestedCents,
    projectedMonthlyIncomeCents,
    projectedTotalDividendsCents: Math.round(accumulatedDividends),
  };
}

/**
 * Consulta cotações e Dividend Yield de FIIs via FII_API_URL configurada no backend/.env.
 * Retorna fallback gracioso se não estiver configurada ou em caso de falha na rede.
 */
export async function fetchFiiQuotes(tickers: string[]): Promise<FiiLookupResult> {
  const env = getEnv();
  if (!env.FII_API_URL) {
    return {
      available: false,
      quotes: [],
      note: 'FII_API_URL não configurada no backend/.env; projeções de FIIs usam apenas referência educacional quando necessário.',
    };
  }

  const normalized = tickers.map((t) => t.trim().toUpperCase()).filter(Boolean);
  if (normalized.length === 0) {
    return { available: true, quotes: [], note: null };
  }

  try {
    const joined = normalized.join(',');
    const url = new URL(
      env.FII_API_URL.includes('{tickers}')
        ? env.FII_API_URL.replace('{tickers}', joined)
        : `${env.FII_API_URL}/${joined}`,
    );

    if (env.FII_API_KEY && !url.searchParams.has('token')) {
      url.searchParams.set('token', env.FII_API_KEY);
    }

    const headers: Record<string, string> = { Accept: 'application/json' };
    if (env.FII_API_KEY) {
      headers.Authorization = `Bearer ${env.FII_API_KEY}`;
    }

    const response = await fetch(url.toString(), {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(6000),
    });

    if (!response.ok) {
      return {
        available: false,
        quotes: [],
        note: `FII API respondeu HTTP ${response.status}.`,
      };
    }

    const payload = (await response.json()) as {
      results?: Array<Record<string, unknown>>;
      quotes?: Array<Record<string, unknown>>;
    };

    const items = Array.isArray(payload.results)
      ? payload.results
      : Array.isArray(payload.quotes)
        ? payload.quotes
        : Array.isArray(payload)
          ? (payload as Array<Record<string, unknown>>)
          : [];

    const quotes: FiiQuote[] = [];
    for (const item of items) {
      const ticker = String(item.symbol ?? item.ticker ?? '').toUpperCase();
      const rawPrice = Number(item.regularMarketPrice ?? item.price ?? 0);
      if (!ticker || !Number.isFinite(rawPrice) || rawPrice <= 0) continue;

      const rawDy = Number(item.dividendYield ?? item.dy ?? 10.5);
      const dyPercent = Number.isFinite(rawDy) && rawDy > 0 ? rawDy : 10.5;
      const priceCents = Math.round(rawPrice * 100);
      const monthlyDividendPerShareCents = Math.round((priceCents * (dyPercent / 100)) / 12);

      quotes.push({
        ticker,
        priceCents,
        dividendYieldAnnualPercent: roundTo(dyPercent, 2),
        monthlyDividendPerShareCents,
        name: typeof item.shortName === 'string' ? item.shortName : typeof item.longName === 'string' ? item.longName : null,
      });
    }

    return {
      available: quotes.length > 0,
      quotes,
      note: quotes.length === 0 ? 'FII API não retornou cotações válidas.' : null,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'erro desconhecido';
    return {
      available: false,
      quotes: [],
      note: `Falha ao consultar FII API (${msg}).`,
    };
  }
}
