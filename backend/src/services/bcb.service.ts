import type { Db } from '../db/connection.js';
import { HttpError } from '../shared/http-error.js';

const CACHE_KEY = 'bcb_indicators_v1';
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 8000;

const BCB_ENDPOINTS = {
  selicMeta: 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados/ultimos/1?formato=json',
  cdiDaily: 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.12/dados/ultimos/1?formato=json',
  cdiMonthly: 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.4391/dados/ultimos/6?formato=json',
  ipcaMonthly: 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.433/dados/ultimos/12?formato=json',
  poupanca: 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.195/dados/ultimos/1?formato=json',
} as const;

type SgsPointRaw = {
  data: string;
  valor: string;
};

export type IndicatorSeriesPoint = {
  date: string;
  valuePercent: number;
};

export type MarketIndicators = {
  source: string;
  updatedAt: string;
  fromCache: boolean;
  stale: boolean;
  selic: {
    annualPercent: number;
    referenceDate: string;
  };
  cdi: {
    dailyPercent: number;
    annualizedPercent: number;
    monthlyLatestPercent: number;
    referenceDate: string;
    monthlySeries: IndicatorSeriesPoint[];
  };
  ipca: {
    accumulated12mPercent: number;
    latestMonthlyPercent: number;
    referenceDate: string;
    monthlySeries: IndicatorSeriesPoint[];
  };
  poupanca: {
    monthlyPercent: number;
    annualizedPercent: number;
    referenceDate: string;
  };
};

type CacheRow = {
  key: string;
  value_json: string;
  updated_at: string;
};

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function parseSgsNumber(raw: string): number {
  const parsed = Number.parseFloat(raw.replace(',', '.'));
  if (!Number.isFinite(parsed)) {
    throw new Error(`Valor inválido retornado pelo BCB: ${raw}`);
  }
  return parsed;
}

function sgsDateSortKey(dateStr: string): string {
  const [day = '01', month = '01', year = '1970'] = dateStr.split('/');
  return `${year}-${month}-${day}`;
}

async function fetchSgsSeries(url: string): Promise<IndicatorSeriesPoint[]> {
  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`BCB SGS retornou HTTP ${response.status} para ${url}`);
  }

  const data = (await response.json()) as unknown;
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error(`BCB SGS retornou lista vazia para ${url}`);
  }

  return data
    .map((item: SgsPointRaw) => ({
      date: String(item.data),
      valuePercent: parseSgsNumber(String(item.valor)),
    }))
    .sort((a, b) => sgsDateSortKey(a.date).localeCompare(sgsDateSortKey(b.date)));
}

function readCachedRow(db: Db): { payload: MarketIndicators; ageMs: number } | null {
  const row = db
    .prepare('SELECT key, value_json, updated_at FROM market_indicators_cache WHERE key = ?')
    .get(CACHE_KEY) as CacheRow | undefined;

  if (!row) return null;

  try {
    const payload = JSON.parse(row.value_json) as MarketIndicators;
    const updatedMs = Date.parse(row.updated_at);
    const ageMs = Number.isFinite(updatedMs) ? Math.max(0, Date.now() - updatedMs) : CACHE_TTL_MS + 1;
    return { payload, ageMs };
  } catch {
    return null;
  }
}

function writeCachedRow(db: Db, payload: MarketIndicators): void {
  db.prepare(
    `INSERT INTO market_indicators_cache (key, value_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET
       value_json = excluded.value_json,
       updated_at = excluded.updated_at`,
  ).run(CACHE_KEY, JSON.stringify(payload), payload.updatedAt);
}

/**
 * Busca os indicadores oficiais do Banco Central (SGS) com cache SQLite de 12 horas
 * e fallback automático para o último cache válido em caso de indisponibilidade.
 */
export async function getBcbIndicators(
  db: Db,
  options: { forceRefresh?: boolean } = {},
): Promise<MarketIndicators> {
  const cached = readCachedRow(db);

  if (!options.forceRefresh && cached && cached.ageMs < CACHE_TTL_MS) {
    return {
      ...cached.payload,
      fromCache: true,
      stale: false,
    };
  }

  try {
    const [selicSeries, cdiDailySeries, cdiMonthlySeries, ipcaMonthlySeries, poupancaSeries] =
      await Promise.all([
        fetchSgsSeries(BCB_ENDPOINTS.selicMeta),
        fetchSgsSeries(BCB_ENDPOINTS.cdiDaily),
        fetchSgsSeries(BCB_ENDPOINTS.cdiMonthly),
        fetchSgsSeries(BCB_ENDPOINTS.ipcaMonthly),
        fetchSgsSeries(BCB_ENDPOINTS.poupanca),
      ]);

    const selicLast = selicSeries[selicSeries.length - 1]!;
    const cdiDailyLast = cdiDailySeries[cdiDailySeries.length - 1]!;
    const cdiMonthlyLast = cdiMonthlySeries[cdiMonthlySeries.length - 1]!;
    const ipcaLast = ipcaMonthlySeries[ipcaMonthlySeries.length - 1]!;
    const poupancaLast = poupancaSeries[poupancaSeries.length - 1]!;

    const cdiAnnualizedPercent = roundTo(
      (Math.pow(1 + cdiDailyLast.valuePercent / 100, 252) - 1) * 100,
      2,
    );

    const ipcaFactor = ipcaMonthlySeries.reduce(
      (acc, point) => acc * (1 + point.valuePercent / 100),
      1,
    );
    const ipca12mPercent = roundTo((ipcaFactor - 1) * 100, 2);

    const poupancaAnnualizedPercent = roundTo(
      (Math.pow(1 + poupancaLast.valuePercent / 100, 12) - 1) * 100,
      2,
    );

    const nowIso = new Date().toISOString();
    const fresh: MarketIndicators = {
      source: 'Banco Central do Brasil (SGS)',
      updatedAt: nowIso,
      fromCache: false,
      stale: false,
      selic: {
        annualPercent: roundTo(selicLast.valuePercent, 2),
        referenceDate: selicLast.date,
      },
      cdi: {
        dailyPercent: roundTo(cdiDailyLast.valuePercent, 6),
        annualizedPercent: cdiAnnualizedPercent,
        monthlyLatestPercent: roundTo(cdiMonthlyLast.valuePercent, 2),
        referenceDate: cdiDailyLast.date,
        monthlySeries: cdiMonthlySeries,
      },
      ipca: {
        accumulated12mPercent: ipca12mPercent,
        latestMonthlyPercent: roundTo(ipcaLast.valuePercent, 2),
        referenceDate: ipcaLast.date,
        monthlySeries: ipcaMonthlySeries,
      },
      poupanca: {
        monthlyPercent: roundTo(poupancaLast.valuePercent, 4),
        annualizedPercent: poupancaAnnualizedPercent,
        referenceDate: poupancaLast.date,
      },
    };

    writeCachedRow(db, fresh);
    return fresh;
  } catch (error) {
    if (cached) {
      return {
        ...cached.payload,
        fromCache: true,
        stale: true,
      };
    }

    const message =
      error instanceof Error ? error.message : 'Erro desconhecido ao consultar Banco Central.';
    throw new HttpError(
      503,
      'bcb_unavailable',
      `Não foi possível obter os indicadores do Banco Central e não há cache local: ${message}`,
    );
  }
}
