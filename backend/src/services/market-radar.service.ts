import { getEnv } from '../config/env.js';
import type { Db } from '../db/connection.js';
import { fetchFiiQuotes } from '../lib/investment-math.js';
import { sanitizeHttpsUrl } from '../shared/url.js';
import { getBcbIndicators } from './bcb.service.js';

const FETCH_TIMEOUT_MS = 5000;
const USER_AGENT = 'Mozilla/5.0 (compatible; FinancasApp/3.1)';

const CACHE_KEYS = {
  indices: 'market_radar_indices_v4',
  crypto: 'market_radar_crypto_v1',
  tesouro: 'market_radar_tesouro_v1',
  fiis: 'market_radar_fiis_v2',
  currencies: 'market_radar_currencies_v2',
  b3: 'market_radar_b3_v1',
  usStocks: 'market_radar_us_stocks_v2',
  quarterlyTrend: 'market_radar_trend_3m_v1',
} as const;

const CACHE_TTL_MS = {
  indices: 15 * 60 * 1000,
  crypto: 5 * 60 * 1000,
  tesouro: 6 * 60 * 60 * 1000,
  fiis: 30 * 60 * 1000,
  currencies: 10 * 60 * 1000,
  b3: 5 * 60 * 1000,
  usStocks: 5 * 60 * 1000,
  quarterlyTrend: 6 * 60 * 60 * 1000,
} as const;

export type GlobalIndexQuote = {
  symbol: string;
  name: string;
  region: string;
  price: number;
  changePercent: number;
  isOpen: boolean;
  currency: string;
  infoUrl: string;
  unavailable?: boolean;
};

export type CryptoQuote = {
  rank: number;
  symbol: string;
  name: string;
  priceBrl: number;
  change24hPercent: number;
  buyUrl: string;
};

export type TesouroSelicInfo = {
  name: string;
  maturityDate: string;
  additionalRatePercent: number;
  selicRatePercent: number;
  rateLabel: string;
  unitPriceBrl: number;
  minInvestmentBrl: number;
  url: string;
  estimated: boolean;
};

export type FiiRadarItem = {
  ticker: string;
  segment: string;
  priceBrl: number;
  changePercent: number;
  dividendYieldPercent: number;
  infoUrl: string;
  buyUrl: string;
};

export type CurrencyQuote = {
  code: string;
  name: string;
  symbol: string;
  flag: string;
  bidBrl: number;
  highBrl: number;
  lowBrl: number;
  per100Brl?: number;
  changePercent: number;
  updatedAt: string;
};

export type B3FutureQuote = {
  code: 'WIN' | 'IND' | 'WDO' | 'DOL';
  name: string;
  points: number;
  changePercent: number;
  isOpen: boolean;
  actionUrl: string;
};

export type B3StockQuote = {
  rank: number;
  ticker: string;
  name: string;
  priceBrl: number;
  changePercent: number;
  volume: number;
  financialVolumeBrl: number;
  actionUrl: string;
};

export type B3RadarData = {
  futures: B3FutureQuote[];
  topStocks: B3StockQuote[];
};

export type UsStockQuote = {
  rank: number;
  ticker: string;
  name: string;
  exchange: 'NASDAQ' | 'NYSE';
  indexTag: 'Dow Jones / Nasdaq' | 'Dow Jones / S&P 500' | 'Nasdaq / S&P 500' | 'S&P 500';
  priceUsd: number;
  changePercent: number;
  volume: number;
  financialVolumeUsd: number;
  actionUrl: string;
};

export type QuarterlyTrendItem = {
  symbol: string;
  label: string;
  category: 'Ações BR' | 'Ações EUA' | 'Cripto' | 'FIIs';
  change3mPercent: number;
};

export type QuarterlyTrendSummary = {
  updatedAt: string;
  fromCache: boolean;
  stale: boolean;
  items: QuarterlyTrendItem[];
};

export type RadarSection<T> = {
  data: T;
  updatedAt: string;
  fromCache: boolean;
  stale: boolean;
  error: string | null;
};

export type MarketRadarResponse = {
  updatedAt: string;
  indices: RadarSection<GlobalIndexQuote[]>;
  currencies: RadarSection<CurrencyQuote[]>;
  crypto: RadarSection<CryptoQuote[]>;
  tesouroSelic: RadarSection<TesouroSelicInfo | null>;
  fiis: RadarSection<FiiRadarItem[]>;
  b3Futures: RadarSection<B3FutureQuote[]>;
  b3TopStocks: RadarSection<B3StockQuote[]>;
  usTopStocks: RadarSection<UsStockQuote[]>;
};

type CacheRow = {
  value_json: string;
  updated_at: string;
};

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function readSectionCache<T>(db: Db, key: string): { data: T; updatedAt: string; ageMs: number } | null {
  const row = db
    .prepare('SELECT value_json, updated_at FROM market_indicators_cache WHERE key = ?')
    .get(key) as CacheRow | undefined;
  if (!row) return null;

  try {
    const data = JSON.parse(row.value_json) as T;
    const updatedMs = Date.parse(row.updated_at);
    const ageMs = Number.isFinite(updatedMs) ? Math.max(0, Date.now() - updatedMs) : Number.MAX_SAFE_INTEGER;
    return { data, updatedAt: row.updated_at, ageMs };
  } catch {
    return null;
  }
}

function writeSectionCache<T>(db: Db, key: string, data: T, updatedAt: string): void {
  db.prepare(
    `INSERT INTO market_indicators_cache (key, value_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET
       value_json = excluded.value_json,
       updated_at = excluded.updated_at`,
  ).run(key, JSON.stringify(data), updatedAt);
}

async function withSectionCache<T>(
  db: Db,
  key: string,
  ttlMs: number,
  forceRefresh: boolean,
  fetcher: () => Promise<T>,
  emptyFallback: T,
): Promise<RadarSection<T>> {
  const cached = readSectionCache<T>(db, key);
  if (!forceRefresh && cached && cached.ageMs < ttlMs) {
    return {
      data: cached.data,
      updatedAt: cached.updatedAt,
      fromCache: true,
      stale: false,
      error: null,
    };
  }

  try {
    const fresh = await fetcher();
    const nowIso = new Date().toISOString();
    writeSectionCache(db, key, fresh, nowIso);
    return {
      data: fresh,
      updatedAt: nowIso,
      fromCache: false,
      stale: false,
      error: null,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro desconhecido';
    if (cached) {
      return {
        data: cached.data,
        updatedAt: cached.updatedAt,
        fromCache: true,
        stale: true,
        error: message,
      };
    }
    return {
      data: emptyFallback,
      updatedAt: new Date().toISOString(),
      fromCache: false,
      stale: true,
      error: message,
    };
  }
}

function isExchangeOpen(
  timeZone: string,
  openHour: number,
  openMinute: number,
  closeHour: number,
  closeMinute: number,
): boolean {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date());

    const weekday = parts.find((p) => p.type === 'weekday')?.value ?? '';
    if (weekday === 'Sat' || weekday === 'Sun') return false;

    const hour = Number.parseInt(parts.find((p) => p.type === 'hour')?.value ?? '0', 10);
    const minute = Number.parseInt(parts.find((p) => p.type === 'minute')?.value ?? '0', 10);
    const totalMinutes = (hour === 24 ? 0 : hour) * 60 + minute;
    return totalMinutes >= openHour * 60 + openMinute && totalMinutes <= closeHour * 60 + closeMinute;
  } catch {
    return false;
  }
}

type YahooChartResponse = {
  chart?: {
    result?: Array<{
      meta?: {
        regularMarketPrice?: number;
        chartPreviousClose?: number;
        previousClose?: number;
        regularMarketVolume?: number;
        shortName?: string;
        longName?: string;
        currency?: string;
      };
    }>;
  };
};

async function fetchYahooQuote(symbol: string): Promise<{
  price: number;
  changePercent: number;
  volume: number;
  shortName: string;
  currency: string;
}> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1d`;
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'User-Agent': USER_AGENT,
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Yahoo Finance HTTP ${response.status} (${symbol})`);
  }

  const json = (await response.json()) as YahooChartResponse;
  const meta = json.chart?.result?.[0]?.meta;
  const price = meta?.regularMarketPrice;
  const prev = meta?.chartPreviousClose ?? meta?.previousClose;

  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
    throw new Error(`Cotação indisponível para ${symbol}`);
  }

  const changePercent =
    typeof prev === 'number' && Number.isFinite(prev) && prev > 0
      ? ((price - prev) / prev) * 100
      : 0;

  return {
    price: roundTo(price, 2),
    changePercent: roundTo(changePercent, 2),
    volume: typeof meta?.regularMarketVolume === 'number' && Number.isFinite(meta.regularMarketVolume)
      ? Math.round(meta.regularMarketVolume)
      : 0,
    shortName: String(meta?.shortName ?? meta?.longName ?? symbol.replace('.SA', '')),
    currency: meta?.currency ?? 'USD',
  };
}

const INDEX_DEFINITIONS = [
  {
    symbol: '^BVSP',
    name: 'Ibovespa',
    region: 'Brasil',
    timeZone: 'America/Sao_Paulo',
    open: [10, 0] as const,
    close: [17, 55] as const,
    infoUrl: 'https://br.tradingview.com/symbols/BMFBOVESPA-IBOV/',
  },
  {
    symbol: '^GSPC',
    name: 'S&P 500',
    region: 'EUA',
    timeZone: 'America/New_York',
    open: [9, 30] as const,
    close: [16, 0] as const,
    infoUrl: 'https://br.tradingview.com/symbols/SP-SPX/',
  },
  {
    symbol: '^IXIC',
    name: 'Nasdaq',
    region: 'EUA',
    timeZone: 'America/New_York',
    open: [9, 30] as const,
    close: [16, 0] as const,
    infoUrl: 'https://br.tradingview.com/symbols/NASDAQ-IXIC/',
  },
  {
    symbol: '^DJI',
    name: 'Dow Jones',
    region: 'EUA',
    timeZone: 'America/New_York',
    open: [9, 30] as const,
    close: [16, 0] as const,
    infoUrl: 'https://br.tradingview.com/symbols/DJ-DJI/',
  },
  {
    symbol: '^STOXX50E',
    name: 'Euro Stoxx 50',
    region: 'União Europeia',
    timeZone: 'Europe/Berlin',
    open: [9, 0] as const,
    close: [17, 30] as const,
    infoUrl: 'https://br.tradingview.com/symbols/TVC-SX5E/',
  },
  {
    symbol: '^FTSE',
    name: 'FTSE 100',
    region: 'Londres',
    timeZone: 'Europe/London',
    open: [8, 0] as const,
    close: [16, 30] as const,
    infoUrl: 'https://br.tradingview.com/symbols/TVC-UKX/',
  },
  {
    symbol: '^N225',
    name: 'Nikkei 225',
    region: 'Japão',
    timeZone: 'Asia/Tokyo',
    open: [9, 0] as const,
    close: [15, 0] as const,
    infoUrl: 'https://br.tradingview.com/symbols/TVC-NI225/',
  },
  {
    symbol: '000001.SS',
    name: 'Shanghai Composite',
    region: 'China',
    timeZone: 'Asia/Shanghai',
    open: [9, 30] as const,
    close: [15, 0] as const,
    infoUrl: 'https://br.tradingview.com/symbols/SSE-000001/',
  },
  {
    symbol: '^STI',
    name: 'Straits Times',
    region: 'Singapura',
    timeZone: 'Asia/Singapore',
    open: [9, 0] as const,
    close: [17, 0] as const,
    infoUrl: 'https://br.tradingview.com/symbols/SGX-STI/',
  },
  {
    symbol: '^FCHI',
    name: 'CAC 40',
    region: 'França',
    timeZone: 'Europe/Paris',
    open: [9, 0] as const,
    close: [17, 30] as const,
    infoUrl: 'https://br.tradingview.com/symbols/EURONEXT-PX1/',
  },
  {
    symbol: '^GDAXI',
    name: 'DAX',
    region: 'Alemanha',
    timeZone: 'Europe/Berlin',
    open: [9, 0] as const,
    close: [17, 30] as const,
    infoUrl: 'https://br.tradingview.com/symbols/XETR-DAX/',
  },
  {
    symbol: '^GSPTSE',
    name: 'S&P/TSX',
    region: 'Canadá',
    timeZone: 'America/Toronto',
    open: [9, 30] as const,
    close: [16, 0] as const,
    infoUrl: 'https://br.tradingview.com/symbols/TSX-TSX/',
  },
  {
    symbol: '^NSEI',
    name: 'Nifty 50',
    region: 'Índia',
    timeZone: 'Asia/Kolkata',
    open: [9, 15] as const,
    close: [15, 30] as const,
    infoUrl: 'https://br.tradingview.com/symbols/NSE-NIFTY/',
  },
  {
    symbol: 'IMOEX.ME',
    name: 'MOEX',
    region: 'Rússia',
    timeZone: 'Europe/Moscow',
    open: [10, 0] as const,
    close: [18, 50] as const,
    infoUrl: 'https://br.tradingview.com/symbols/MOEX-IMOEX/',
  },
] as const;

const REGIONAL_SOUTH_AMERICA_INDICES = [
  {
    symbol: 'MVD',
    name: 'BVM (Montevidéu)',
    region: 'Uruguai',
    timeZone: 'America/Montevideo',
    open: [10, 0] as const,
    close: [17, 0] as const,
    currency: 'UYU',
    infoUrl: 'https://www.bolsadevalores.com.uy/',
  },
  {
    symbol: 'ASU',
    name: 'BVPASA (Assunção)',
    region: 'Paraguai',
    timeZone: 'America/Asuncion',
    open: [9, 30] as const,
    close: [16, 30] as const,
    currency: 'PYG',
    infoUrl: 'https://www.bolsadevalores.com.py/',
  },
] as const;

async function fetchGlobalIndices(): Promise<GlobalIndexQuote[]> {
  const settled = await Promise.allSettled(
    INDEX_DEFINITIONS.map(async (def): Promise<GlobalIndexQuote> => {
      const quote = await fetchYahooQuote(def.symbol);
      return {
        symbol: def.symbol,
        name: def.name,
        region: def.region,
        price: quote.price,
        changePercent: quote.changePercent,
        isOpen: isExchangeOpen(def.timeZone, def.open[0], def.open[1], def.close[0], def.close[1]),
        currency: quote.currency,
        infoUrl: sanitizeHttpsUrl(def.infoUrl) ?? 'https://br.tradingview.com/markets/indices/',
      };
    }),
  );

  const items = settled
    .filter((res): res is PromiseFulfilledResult<GlobalIndexQuote> => res.status === 'fulfilled')
    .map((res) => res.value);

  if (items.length === 0) {
    throw new Error('Não foi possível obter cotações das bolsas mundiais.');
  }

  // Praças sul-americanas sem ticker intradiário ativo no Yahoo Finance (fallback regional gracioso).
  for (const reg of REGIONAL_SOUTH_AMERICA_INDICES) {
    items.push({
      symbol: reg.symbol,
      name: reg.name,
      region: reg.region,
      price: 0,
      changePercent: 0,
      isOpen: isExchangeOpen(reg.timeZone, reg.open[0], reg.open[1], reg.close[0], reg.close[1]),
      currency: reg.currency,
      infoUrl: sanitizeHttpsUrl(reg.infoUrl) ?? 'https://br.tradingview.com/markets/indices/',
      unavailable: true,
    });
  }

  return items;
}

type CoinGeckoMarketItem = {
  symbol: string;
  name: string;
  current_price: number;
  price_change_percentage_24h: number | null;
  market_cap_rank: number | null;
};

async function fetchTop10Crypto(): Promise<CryptoQuote[]> {
  const url =
    'https://api.coingecko.com/api/v3/coins/markets?vs_currency=brl&order=market_cap_desc&per_page=10&page=1&sparkline=false';
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'User-Agent': USER_AGENT,
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`CoinGecko HTTP ${response.status}`);
  }

  const raw = (await response.json()) as unknown;
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error('CoinGecko retornou lista vazia.');
  }

  return (raw as CoinGeckoMarketItem[]).slice(0, 10).map((coin, index) => {
    const symbolUpper = String(coin.symbol ?? '').toUpperCase();
    return {
      rank: coin.market_cap_rank ?? index + 1,
      symbol: symbolUpper,
      name: String(coin.name ?? symbolUpper),
      priceBrl: roundTo(Number(coin.current_price ?? 0), 2),
      change24hPercent: roundTo(Number(coin.price_change_percentage_24h ?? 0), 2),
      buyUrl: `https://www.binance.com/pt-BR/trade/${symbolUpper}_BRL`,
    };
  });
}

const TESOURO_URL = 'https://www.tesourodireto.com.br/titulos/precos-e-taxas.htm';
const TESOURO_API_URL =
  'https://www.tesourodireto.com.br/json/br/com/b3/tesourodireto/service/api/treasurybondsinfo.json';

type TesouroBondRaw = {
  TrsrBd?: {
    nm?: string;
    mtrtyDt?: string;
    anulInvRate?: number;
    minInvAmt?: number;
    untrInvVal?: number;
  };
};

async function fetchTesouroSelic(db: Db): Promise<TesouroSelicInfo> {
  const bcb = await getBcbIndicators(db).catch(() => null);
  const selicRatePercent = bcb?.selic.annualPercent ?? 11.25;

  try {
    const response = await fetch(TESOURO_API_URL, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
      },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new Error(`Tesouro Direto HTTP ${response.status}`);
    }

    const json = (await response.json()) as {
      response?: { TrsrBdTradgList?: TesouroBondRaw[] };
    };

    const list = json.response?.TrsrBdTradgList ?? [];
    const selicBonds = list
      .map((item) => item.TrsrBd)
      .filter(
        (bond): bond is NonNullable<TesouroBondRaw['TrsrBd']> =>
          Boolean(
            bond &&
              typeof bond.nm === 'string' &&
              bond.nm.toLowerCase().includes('tesouro selic') &&
              typeof bond.untrInvVal === 'number' &&
              bond.untrInvVal > 0,
          ),
      )
      .sort((a, b) => String(a.mtrtyDt ?? '').localeCompare(String(b.mtrtyDt ?? '')));

    const chosen = selicBonds[0];
    if (chosen && chosen.untrInvVal) {
      const additionalRate = roundTo(Number(chosen.anulInvRate ?? 0.05), 4);
      const maturityRaw = String(chosen.mtrtyDt ?? '').slice(0, 10);
      const minInv =
        typeof chosen.minInvAmt === 'number' && chosen.minInvAmt > 0
          ? roundTo(chosen.minInvAmt, 2)
          : roundTo(chosen.untrInvVal * 0.01, 2);

      return {
        name: chosen.nm ?? 'Tesouro Selic',
        maturityDate: maturityRaw || '2029-03-01',
        additionalRatePercent: additionalRate,
        selicRatePercent,
        rateLabel: `Selic + ${additionalRate.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}%`,
        unitPriceBrl: roundTo(chosen.untrInvVal, 2),
        minInvestmentBrl: minInv,
        url: TESOURO_URL,
        estimated: false,
      };
    }
  } catch {
    // Fallback determinístico baseado na Selic oficial do BCB abaixo.
  }

  return {
    name: 'Tesouro Selic 2029 (Ref. BCB)',
    maturityDate: '2029-03-01',
    additionalRatePercent: 0.05,
    selicRatePercent,
    rateLabel: `Selic (${selicRatePercent.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}% a.a.) + 0,05%`,
    unitPriceBrl: 15840.0,
    minInvestmentBrl: 158.4,
    url: TESOURO_URL,
    estimated: true,
  };
}

const POPULAR_FIIS = [
  { ticker: 'HGLG11', segment: 'Logística', fallbackDy: 9.2 },
  { ticker: 'MXRF11', segment: 'Papel / Recebíveis', fallbackDy: 12.1 },
  { ticker: 'XPML11', segment: 'Shoppings', fallbackDy: 9.8 },
  { ticker: 'KNCR11', segment: 'Papel / CDI', fallbackDy: 13.0 },
  { ticker: 'BTLG11', segment: 'Logística', fallbackDy: 9.4 },
  { ticker: 'VISC11', segment: 'Shoppings', fallbackDy: 9.6 },
  { ticker: 'KNRI11', segment: 'Híbrido', fallbackDy: 8.8 },
  { ticker: 'XPLG11', segment: 'Logística', fallbackDy: 9.5 },
  { ticker: 'IRDM11', segment: 'Papel / Recebíveis', fallbackDy: 11.8 },
  { ticker: 'KISU11', segment: 'Fundo de Fundos', fallbackDy: 10.6 },
] as const;

function buildFiiBuyUrl(ticker: string, infoUrl: string): string {
  const template = getEnv().BROKER_BUY_URL_TEMPLATE;
  if (!template) return infoUrl;
  const candidate = template
    .replaceAll('{ticker}', ticker.toLowerCase())
    .replaceAll('{TICKER}', ticker.toUpperCase());
  return sanitizeHttpsUrl(candidate) ?? infoUrl;
}

async function fetchPopularFiis(): Promise<FiiRadarItem[]> {
  const env = getEnv();
  const tickers = POPULAR_FIIS.map((f) => f.ticker);

  if (env.FII_API_URL) {
    const lookup = await fetchFiiQuotes(tickers);
    if (lookup.available && lookup.quotes.length > 0) {
      return lookup.quotes.map((quote) => {
        const meta = POPULAR_FIIS.find((f) => f.ticker === quote.ticker);
        const infoUrl = `https://statusinvest.com.br/fundos-imobiliarios/${quote.ticker.toLowerCase()}`;
        return {
          ticker: quote.ticker,
          segment: meta?.segment ?? 'FII',
          priceBrl: roundTo(quote.priceCents / 100, 2),
          changePercent: 0,
          dividendYieldPercent: quote.dividendYieldAnnualPercent,
          infoUrl,
          buyUrl: buildFiiBuyUrl(quote.ticker, infoUrl),
        };
      });
    }
  }

  const settled = await Promise.allSettled(
    POPULAR_FIIS.map(async (fii): Promise<FiiRadarItem> => {
      const quote = await fetchYahooQuote(`${fii.ticker}.SA`);
      const infoUrl = `https://statusinvest.com.br/fundos-imobiliarios/${fii.ticker.toLowerCase()}`;
      return {
        ticker: fii.ticker,
        segment: fii.segment,
        priceBrl: quote.price,
        changePercent: quote.changePercent,
        dividendYieldPercent: fii.fallbackDy,
        infoUrl,
        buyUrl: buildFiiBuyUrl(fii.ticker, infoUrl),
      };
    }),
  );

  const items = settled
    .filter((res): res is PromiseFulfilledResult<FiiRadarItem> => res.status === 'fulfilled')
    .map((res) => res.value);

  if (items.length === 0) {
    throw new Error('Não foi possível obter cotações dos FIIs.');
  }
  return items;
}

const CURRENCY_DEFS = [
  { key: 'USDBRL', code: 'USD', name: 'Dólar', symbol: 'US$', flag: '🇺🇸', sgsSeries: 1 },
  { key: 'EURBRL', code: 'EUR', name: 'Euro', symbol: '€', flag: '🇪🇺', sgsSeries: 21619 },
  { key: 'GBPBRL', code: 'GBP', name: 'Libra', symbol: '£', flag: '🇬🇧', sgsSeries: 21623 },
  { key: 'JPYBRL', code: 'JPY', name: 'Iene', symbol: '¥', flag: '🇯🇵', sgsSeries: 21621 },
] as const;

type AwesomeApiQuoteRaw = {
  bid?: string;
  high?: string;
  low?: string;
  pctChange?: string;
  create_date?: string;
};

type BcbPtaxRaw = {
  data: string;
  valor: string;
};

async function fetchExchangeRatesFromBcb(): Promise<CurrencyQuote[]> {
  const settled = await Promise.allSettled(
    CURRENCY_DEFS.map(async (def): Promise<CurrencyQuote> => {
      const url = `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${def.sgsSeries}/dados/ultimos/2?formato=json`;
      const response = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!response.ok) {
        throw new Error(`BCB PTAX HTTP ${response.status} (${def.code})`);
      }
      const rows = (await response.json()) as BcbPtaxRaw[];
      if (!Array.isArray(rows) || rows.length === 0) {
        throw new Error(`BCB PTAX vazio (${def.code})`);
      }
      const latest = rows[rows.length - 1]!;
      const prev = rows.length > 1 ? rows[rows.length - 2]! : latest;
      const bidRaw = Number.parseFloat(String(latest.valor).replace(',', '.'));
      const prevRaw = Number.parseFloat(String(prev.valor).replace(',', '.'));
      if (!Number.isFinite(bidRaw) || bidRaw <= 0) {
        throw new Error(`BCB PTAX inválido (${def.code})`);
      }
      const changePercent =
        Number.isFinite(prevRaw) && prevRaw > 0 ? roundTo(((bidRaw - prevRaw) / prevRaw) * 100, 2) : 0;

      const isJpy = def.code === 'JPY';
      const decimals = isJpy ? 4 : 2;
      const bidBrl = roundTo(bidRaw, decimals);
      const prevBrl = Number.isFinite(prevRaw) && prevRaw > 0 ? roundTo(prevRaw, decimals) : bidBrl;
      return {
        code: def.code,
        name: def.name,
        symbol: def.symbol,
        flag: def.flag,
        bidBrl,
        highBrl: Math.max(bidBrl, prevBrl),
        lowBrl: Math.min(bidBrl, prevBrl),
        per100Brl: isJpy ? roundTo(bidRaw * 100, 2) : undefined,
        changePercent,
        updatedAt: latest.data,
      };
    }),
  );

  const items = settled
    .filter((res): res is PromiseFulfilledResult<CurrencyQuote> => res.status === 'fulfilled')
    .map((res) => res.value);

  if (items.length === 0) {
    throw new Error('Falha ao obter câmbio na AwesomeAPI e no BCB PTAX.');
  }
  return items;
}

/**
 * Busca cotações de câmbio (USD, EUR, GBP, JPY) na AwesomeAPI com fallback para PTAX (BCB SGS).
 */
export async function fetchExchangeRates(): Promise<CurrencyQuote[]> {
  try {
    const url = 'https://economia.awesomeapi.com.br/last/USD-BRL,EUR-BRL,GBP-BRL,JPY-BRL';
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
      },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new Error(`AwesomeAPI HTTP ${response.status}`);
    }

    const payload = (await response.json()) as Record<string, AwesomeApiQuoteRaw>;
    const quotes: CurrencyQuote[] = [];

    for (const def of CURRENCY_DEFS) {
      const raw = payload[def.key];
      if (!raw) continue;
      const bidRaw = Number.parseFloat(String(raw.bid ?? '0'));
      const pct = Number.parseFloat(String(raw.pctChange ?? '0'));
      if (!Number.isFinite(bidRaw) || bidRaw <= 0) continue;

      const isJpy = def.code === 'JPY';
      const decimals = isJpy ? 4 : 2;
      const bidBrl = roundTo(bidRaw, decimals);
      const highRaw = Number.parseFloat(String(raw.high ?? '0'));
      const lowRaw = Number.parseFloat(String(raw.low ?? '0'));
      quotes.push({
        code: def.code,
        name: def.name,
        symbol: def.symbol,
        flag: def.flag,
        bidBrl,
        highBrl: Number.isFinite(highRaw) && highRaw > 0 ? roundTo(highRaw, decimals) : bidBrl,
        lowBrl: Number.isFinite(lowRaw) && lowRaw > 0 ? roundTo(lowRaw, decimals) : bidBrl,
        per100Brl: isJpy ? roundTo(bidRaw * 100, 2) : undefined,
        changePercent: Number.isFinite(pct) ? roundTo(pct, 2) : 0,
        updatedAt: raw.create_date ?? new Date().toISOString(),
      });
    }

    if (quotes.length === 0) {
      throw new Error('AwesomeAPI retornou payload sem cotações válidas.');
    }
    return quotes;
  } catch {
    return fetchExchangeRatesFromBcb();
  }
}

const B3_TOP_TICKERS = [
  'PETR4',
  'VALE3',
  'ITUB4',
  'BBDC4',
  'BBAS3',
  'WEGE3',
  'ABEV3',
  'ITSA4',
  'B3SA3',
  'RENT3',
  'SUZB3',
  'GGBR4',
  'PRIO3',
  'RADL3',
  'EQTL3',
  'JBSS3',
  'LREN3',
  'ELET3',
  'RAIL3',
  'MGLU3',
] as const;

/**
 * Busca Futuros B3 (WIN, IND, WDO, DOL) e Top 20 ações de maior liquidez da B3 via Yahoo Finance.
 */
export async function fetchB3Radar(
  indicesHint?: GlobalIndexQuote[],
  currenciesHint?: CurrencyQuote[],
): Promise<B3RadarData> {
  const isB3Open = isExchangeOpen('America/Sao_Paulo', 9, 0, 18, 25);

  const ibovPromise = (() => {
    const existing = indicesHint?.find((i) => i.symbol === '^BVSP');
    if (existing) {
      return Promise.resolve({ price: existing.price, changePercent: existing.changePercent });
    }
    return fetchYahooQuote('^BVSP').catch(() => ({ price: 0, changePercent: 0 }));
  })();

  const usdPromise = (() => {
    const existing = currenciesHint?.find((c) => c.code === 'USD');
    if (existing) {
      return Promise.resolve({ bidBrl: existing.bidBrl, changePercent: existing.changePercent });
    }
    return fetchExchangeRates()
      .then((list) => {
        const usd = list.find((c) => c.code === 'USD');
        return usd ? { bidBrl: usd.bidBrl, changePercent: usd.changePercent } : { bidBrl: 0, changePercent: 0 };
      })
      .catch(() => ({ bidBrl: 0, changePercent: 0 }));
  })();

  const stocksPromise = Promise.allSettled(
    B3_TOP_TICKERS.map(async (ticker): Promise<Omit<B3StockQuote, 'rank'>> => {
      const quote = await fetchYahooQuote(`${ticker}.SA`);
      const financialVolumeBrl = roundTo(quote.volume * quote.price, 2);
      return {
        ticker,
        name: quote.shortName,
        priceBrl: quote.price,
        changePercent: quote.changePercent,
        volume: quote.volume,
        financialVolumeBrl,
        actionUrl: `https://br.tradingview.com/symbols/BMFBOVESPA-${ticker}/`,
      };
    }),
  );

  const [ibov, usd, settledStocks] = await Promise.all([ibovPromise, usdPromise, stocksPromise]);

  const futures: B3FutureQuote[] = [
    {
      code: 'WIN',
      name: 'Mini-Índice',
      points: Math.round(ibov.price),
      changePercent: ibov.changePercent,
      isOpen: isB3Open,
      actionUrl: 'https://br.tradingview.com/chart/?symbol=BMFBOVESPA%3AWIN1%21',
    },
    {
      code: 'IND',
      name: 'Índice Cheio',
      points: Math.round(ibov.price),
      changePercent: ibov.changePercent,
      isOpen: isB3Open,
      actionUrl: 'https://br.tradingview.com/chart/?symbol=BMFBOVESPA%3AIND1%21',
    },
    {
      code: 'WDO',
      name: 'Mini-Dólar',
      points: roundTo(usd.bidBrl * 1000, 1),
      changePercent: usd.changePercent,
      isOpen: isB3Open,
      actionUrl: 'https://br.tradingview.com/chart/?symbol=BMFBOVESPA%3AWDO1%21',
    },
    {
      code: 'DOL',
      name: 'Dólar Cheio',
      points: roundTo(usd.bidBrl * 1000, 1),
      changePercent: usd.changePercent,
      isOpen: isB3Open,
      actionUrl: 'https://br.tradingview.com/chart/?symbol=BMFBOVESPA%3ADOL1%21',
    },
  ];

  const topStocks: B3StockQuote[] = settledStocks
    .filter((res): res is PromiseFulfilledResult<Omit<B3StockQuote, 'rank'>> => res.status === 'fulfilled')
    .map((res) => res.value)
    .sort((a, b) => b.financialVolumeBrl - a.financialVolumeBrl)
    .map((item, idx) => ({
      rank: idx + 1,
      ...item,
    }));

  if (topStocks.length === 0 && ibov.price === 0 && usd.bidBrl === 0) {
    throw new Error('Não foi possível obter cotações da B3.');
  }

  return { futures, topStocks };
}

const US_TOP_STOCKS_DEFS: ReadonlyArray<{
  ticker: string;
  exchange: 'NASDAQ' | 'NYSE';
  indexTag: 'Dow Jones / Nasdaq' | 'Dow Jones / S&P 500' | 'Nasdaq / S&P 500' | 'S&P 500';
}> = [
  { ticker: 'AAPL', exchange: 'NASDAQ', indexTag: 'Dow Jones / Nasdaq' },
  { ticker: 'MSFT', exchange: 'NASDAQ', indexTag: 'Dow Jones / Nasdaq' },
  { ticker: 'NVDA', exchange: 'NASDAQ', indexTag: 'Dow Jones / Nasdaq' },
  { ticker: 'AMZN', exchange: 'NASDAQ', indexTag: 'Dow Jones / Nasdaq' },
  { ticker: 'GOOGL', exchange: 'NASDAQ', indexTag: 'Nasdaq / S&P 500' },
  { ticker: 'META', exchange: 'NASDAQ', indexTag: 'Nasdaq / S&P 500' },
  { ticker: 'TSLA', exchange: 'NASDAQ', indexTag: 'Nasdaq / S&P 500' },
  { ticker: 'AVGO', exchange: 'NASDAQ', indexTag: 'Nasdaq / S&P 500' },
  { ticker: 'NFLX', exchange: 'NASDAQ', indexTag: 'Nasdaq / S&P 500' },
  { ticker: 'AMD', exchange: 'NASDAQ', indexTag: 'Nasdaq / S&P 500' },
  { ticker: 'JPM', exchange: 'NYSE', indexTag: 'Dow Jones / S&P 500' },
  { ticker: 'V', exchange: 'NYSE', indexTag: 'Dow Jones / S&P 500' },
  { ticker: 'WMT', exchange: 'NYSE', indexTag: 'Dow Jones / S&P 500' },
  { ticker: 'UNH', exchange: 'NYSE', indexTag: 'Dow Jones / S&P 500' },
  { ticker: 'GS', exchange: 'NYSE', indexTag: 'Dow Jones / S&P 500' },
  { ticker: 'BRK-B', exchange: 'NYSE', indexTag: 'S&P 500' },
  { ticker: 'LLY', exchange: 'NYSE', indexTag: 'S&P 500' },
];

/**
 * Busca as 15 principais ações da Nasdaq e S&P 500 via Yahoo Finance, ordenadas por volume financeiro.
 */
export async function fetchUsTopStocks(): Promise<UsStockQuote[]> {
  const settled = await Promise.allSettled(
    US_TOP_STOCKS_DEFS.map(async (def): Promise<Omit<UsStockQuote, 'rank'>> => {
      const quote = await fetchYahooQuote(def.ticker);
      const financialVolumeUsd = roundTo(quote.volume * quote.price, 2);
      return {
        ticker: def.ticker,
        name: quote.shortName,
        exchange: def.exchange,
        indexTag: def.indexTag,
        priceUsd: quote.price,
        changePercent: quote.changePercent,
        volume: quote.volume,
        financialVolumeUsd,
        actionUrl: `https://br.tradingview.com/symbols/${def.exchange}-${def.ticker.replace('-', '.')}/`,
      };
    }),
  );

  const items = settled
    .filter((res): res is PromiseFulfilledResult<Omit<UsStockQuote, 'rank'>> => res.status === 'fulfilled')
    .map((res) => res.value)
    .sort((a, b) => b.financialVolumeUsd - a.financialVolumeUsd)
    .map((item, idx) => ({
      rank: idx + 1,
      ...item,
    }));

  if (items.length === 0) {
    throw new Error('Não foi possível obter cotações das ações americanas.');
  }
  return items;
}

/**
 * Consolida Bolsas Mundiais, Câmbio Internacional, B3 (Futuros + Top 20 Ações),
 * EUA (Top 15 S&P 500 & Nasdaq), Top 10 Criptomoedas em BRL, Tesouro Selic e 10 FIIs.
 */
export async function getMarketRadar(
  db: Db,
  options: { forceRefresh?: boolean } = {},
): Promise<MarketRadarResponse> {
  const force = Boolean(options.forceRefresh);

  const [indices, currencies, crypto, tesouroSelic, fiis, usTopStocks] = await Promise.all([
    withSectionCache<GlobalIndexQuote[]>(
      db,
      CACHE_KEYS.indices,
      CACHE_TTL_MS.indices,
      force,
      fetchGlobalIndices,
      [],
    ),
    withSectionCache<CurrencyQuote[]>(
      db,
      CACHE_KEYS.currencies,
      CACHE_TTL_MS.currencies,
      force,
      fetchExchangeRates,
      [],
    ),
    withSectionCache<CryptoQuote[]>(
      db,
      CACHE_KEYS.crypto,
      CACHE_TTL_MS.crypto,
      force,
      fetchTop10Crypto,
      [],
    ),
    withSectionCache<TesouroSelicInfo | null>(
      db,
      CACHE_KEYS.tesouro,
      CACHE_TTL_MS.tesouro,
      force,
      () => fetchTesouroSelic(db),
      null,
    ),
    withSectionCache<FiiRadarItem[]>(
      db,
      CACHE_KEYS.fiis,
      CACHE_TTL_MS.fiis,
      force,
      fetchPopularFiis,
      [],
    ),
    withSectionCache<UsStockQuote[]>(
      db,
      CACHE_KEYS.usStocks,
      CACHE_TTL_MS.usStocks,
      force,
      fetchUsTopStocks,
      [],
    ),
  ]);

  const b3Section = await withSectionCache<B3RadarData>(
    db,
    CACHE_KEYS.b3,
    CACHE_TTL_MS.b3,
    force,
    () => fetchB3Radar(indices.data, currencies.data),
    { futures: [], topStocks: [] },
  );

  return {
    updatedAt: new Date().toISOString(),
    indices,
    currencies,
    crypto,
    tesouroSelic,
    fiis,
    b3Futures: {
      data: b3Section.data.futures,
      updatedAt: b3Section.updatedAt,
      fromCache: b3Section.fromCache,
      stale: b3Section.stale,
      error: b3Section.error,
    },
    b3TopStocks: {
      data: b3Section.data.topStocks,
      updatedAt: b3Section.updatedAt,
      fromCache: b3Section.fromCache,
      stale: b3Section.stale,
      error: b3Section.error,
    },
    usTopStocks,
  };
}

type YahooHistoryResponse = {
  chart?: {
    result?: Array<{
      indicators?: {
        quote?: Array<{
          close?: Array<number | null>;
        }>;
      };
    }>;
  };
};

async function fetchYahoo3mReturn(symbol: string): Promise<number> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=3mo&interval=1wk`;
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'User-Agent': USER_AGENT,
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Yahoo 3mo HTTP ${response.status} (${symbol})`);
  }

  const json = (await response.json()) as YahooHistoryResponse;
  const rawCloses = json.chart?.result?.[0]?.indicators?.quote?.[0]?.close ?? [];
  const closes = rawCloses.filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
  if (closes.length < 2) {
    throw new Error(`Histórico 3m insuficiente para ${symbol}`);
  }

  const first = closes[0]!;
  const last = closes[closes.length - 1]!;
  return roundTo(((last - first) / first) * 100, 2);
}

/**
 * Busca a tendência acumulada dos últimos 3 meses (range=3mo&interval=1wk) de Ibovespa,
 * S&P 500, Nasdaq, Bitcoin e FIIs de referência, com cache SQLite de 6 horas.
 */
export async function fetchQuarterlyTrendSummary(
  db: Db,
  options: { forceRefresh?: boolean } = {},
): Promise<QuarterlyTrendSummary> {
  const section = await withSectionCache<QuarterlyTrendItem[]>(
    db,
    CACHE_KEYS.quarterlyTrend,
    CACHE_TTL_MS.quarterlyTrend,
    Boolean(options.forceRefresh),
    async () => {
      const [ibov, sp500, nasdaq, btc, hglg, mxrf] = await Promise.allSettled([
        fetchYahoo3mReturn('^BVSP'),
        fetchYahoo3mReturn('^GSPC'),
        fetchYahoo3mReturn('^IXIC'),
        fetchYahoo3mReturn('BTC-USD'),
        fetchYahoo3mReturn('HGLG11.SA'),
        fetchYahoo3mReturn('MXRF11.SA'),
      ]);

      const items: QuarterlyTrendItem[] = [];
      if (ibov.status === 'fulfilled') {
        items.push({ symbol: '^BVSP', label: 'Ibovespa', category: 'Ações BR', change3mPercent: ibov.value });
      }
      if (sp500.status === 'fulfilled') {
        items.push({ symbol: '^GSPC', label: 'S&P 500', category: 'Ações EUA', change3mPercent: sp500.value });
      }
      if (nasdaq.status === 'fulfilled') {
        items.push({ symbol: '^IXIC', label: 'Nasdaq', category: 'Ações EUA', change3mPercent: nasdaq.value });
      }
      if (btc.status === 'fulfilled') {
        items.push({ symbol: 'BTC-USD', label: 'Bitcoin', category: 'Cripto', change3mPercent: btc.value });
      }

      const fiiReturns: number[] = [];
      if (hglg.status === 'fulfilled') fiiReturns.push(hglg.value);
      if (mxrf.status === 'fulfilled') fiiReturns.push(mxrf.value);
      if (fiiReturns.length > 0) {
        const avg = roundTo(fiiReturns.reduce((a, b) => a + b, 0) / fiiReturns.length, 2);
        items.push({ symbol: 'IFIX-REF', label: 'Cesta FIIs (HGLG/MXRF)', category: 'FIIs', change3mPercent: avg });
      }

      if (items.length === 0) {
        throw new Error('Sem dados de tendência 3M disponíveis.');
      }
      return items;
    },
    [],
  );

  return {
    updatedAt: section.updatedAt,
    fromCache: section.fromCache,
    stale: section.stale,
    items: section.data,
  };
}
