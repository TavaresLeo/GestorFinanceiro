import { api } from './api';
import type { NewsFeedResponse, WeeklyNewsBriefing } from '../types/api';

const FEED_CACHE_KEY = 'financas.news.feed.v1';
const BRIEFING_CACHE_KEY = 'financas.news.briefing.v1';

function saveCache<T>(key: string, data: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // localStorage indisponível.
  }
}

function readCache<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export const newsService = {
  async getFeed(signal?: AbortSignal, forceRefresh = false): Promise<NewsFeedResponse> {
    const query = forceRefresh ? '?refresh=true' : '';
    try {
      const data = await api.get<NewsFeedResponse>(`/news/feed${query}`, signal);
      saveCache(FEED_CACHE_KEY, data);
      return data;
    } catch (error) {
      const cached = readCache<NewsFeedResponse>(FEED_CACHE_KEY);
      if (cached) {
        return { ...cached, fromCache: true, stale: true };
      }
      throw error;
    }
  },

  async getWeeklyBriefing(signal?: AbortSignal): Promise<WeeklyNewsBriefing> {
    try {
      const data = await api.get<WeeklyNewsBriefing>('/news/weekly-briefing', signal, 30000);
      saveCache(BRIEFING_CACHE_KEY, data);
      return data;
    } catch (error) {
      const cached = readCache<WeeklyNewsBriefing>(BRIEFING_CACHE_KEY);
      if (cached) {
        return { ...cached, fromCache: true };
      }
      throw error;
    }
  },

  async refreshWeeklyBriefing(): Promise<WeeklyNewsBriefing> {
    const data = await api.post<WeeklyNewsBriefing>('/news/weekly-briefing/refresh', {}, 30000);
    saveCache(BRIEFING_CACHE_KEY, data);
    return data;
  },
};
