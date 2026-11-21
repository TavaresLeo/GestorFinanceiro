import { api } from './api';
import type {
  AdvisorInsight,
  MarketIndicators,
  MarketRadarResponse,
  SimulationResponse,
} from '../types/api';

const INDICATORS_LOCAL_CACHE_KEY = 'financas.investments.indicators.v1';
const RADAR_LOCAL_CACHE_KEY = 'financas.investments.marketRadar.v1';

function saveJsonCache<T>(key: string, data: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // localStorage indisponível.
  }
}

export function readJsonCache<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export const investmentsService = {
  async getIndicators(signal?: AbortSignal, forceRefresh = false): Promise<MarketIndicators> {
    const query = forceRefresh ? '?refresh=true' : '';
    try {
      const data = await api.get<MarketIndicators>(`/investments/indicators${query}`, signal);
      saveJsonCache(INDICATORS_LOCAL_CACHE_KEY, data);
      return data;
    } catch (error) {
      const cached = readJsonCache<MarketIndicators>(INDICATORS_LOCAL_CACHE_KEY);
      if (cached) {
        return { ...cached, fromCache: true, stale: true };
      }
      throw error;
    }
  },

  async getMarketRadar(signal?: AbortSignal, forceRefresh = false): Promise<MarketRadarResponse> {
    const query = forceRefresh ? '?refresh=true' : '';
    try {
      const data = await api.get<MarketRadarResponse>(`/investments/market-radar${query}`, signal);
      saveJsonCache(RADAR_LOCAL_CACHE_KEY, data);
      return data;
    } catch (error) {
      const cached = readJsonCache<MarketRadarResponse>(RADAR_LOCAL_CACHE_KEY);
      if (cached) {
        return {
          ...cached,
          indices: { ...cached.indices, fromCache: true, stale: true },
          currencies: cached.currencies
            ? { ...cached.currencies, fromCache: true, stale: true }
            : {
                data: [],
                updatedAt: cached.updatedAt,
                fromCache: true,
                stale: true,
                error: null,
              },
          crypto: { ...cached.crypto, fromCache: true, stale: true },
          tesouroSelic: { ...cached.tesouroSelic, fromCache: true, stale: true },
          fiis: { ...cached.fiis, fromCache: true, stale: true },
          b3Futures: cached.b3Futures
            ? { ...cached.b3Futures, fromCache: true, stale: true }
            : { data: [], updatedAt: cached.updatedAt, fromCache: true, stale: true, error: null },
          b3TopStocks: cached.b3TopStocks
            ? { ...cached.b3TopStocks, fromCache: true, stale: true }
            : { data: [], updatedAt: cached.updatedAt, fromCache: true, stale: true, error: null },
          usTopStocks: cached.usTopStocks
            ? { ...cached.usTopStocks, fromCache: true, stale: true }
            : { data: [], updatedAt: cached.updatedAt, fromCache: true, stale: true, error: null },
        };
      }
      throw error;
    }
  },

  simulate(payload: {
    initialCents: number;
    monthlyCents?: number;
    months: number;
    cdbPercentOfCdi?: number;
    lciPercentOfCdi?: number;
    fiiTickers?: string[];
  }): Promise<SimulationResponse> {
    return api.post<SimulationResponse>('/investments/simulate', payload);
  },

  advise(payload: {
    amountCents: number;
    goal: string;
    horizonMonths: number;
    question?: string;
  }): Promise<AdvisorInsight> {
    return api.post<AdvisorInsight>('/investments/advise', payload, 60000);
  },

  getLatestInsight(signal?: AbortSignal): Promise<{ insight: AdvisorInsight | null }> {
    return api.get<{ insight: AdvisorInsight | null }>('/investments/insights/latest', signal);
  },
};
