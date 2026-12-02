import crypto from 'node:crypto';
import type { Db } from '../db/connection.js';
import { sanitizeExternalText, sanitizeHttpsUrl } from '../shared/url.js';

const WEB_CACHE_TTL_MS = 30 * 60 * 1000;
const FETCH_TIMEOUT_MS = 6000;
const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

export type WebSearchResult = {
  title: string;
  snippet: string;
  source: string;
  url: string;
  publishedAt?: string;
};

export type LiveWebSearchResponse = {
  results: WebSearchResult[];
  searchedAt: string;
  queryUsed: string;
};

type CacheRow = {
  value_json: string;
  updated_at: string;
};

const STOPWORDS = new Set([
  'a', 'o', 'os', 'as', 'um', 'uma', 'uns', 'umas',
  'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas',
  'por', 'para', 'com', 'sem', 'sob', 'sobre', 'entre',
  'e', 'ou', 'mas', 'que', 'qual', 'quais', 'quem', 'onde', 'quando',
  'como', 'porque', 'porquê', 'se', 'me', 'te', 'eu', 'voce', 'você',
  'meu', 'minha', 'meus', 'minhas', 'seu', 'sua', 'isso', 'isto', 'esse', 'essa',
  'esta', 'este', 'tem', 'tenho', 'posso', 'quero', 'saber', 'vale', 'pena',
  'hoje', 'agora', 'fazer', 'ser', 'estar', 'esta', 'sao', 'são', 'foi',
]);

const TAX_OR_MARKET_TRIGGERS = [
  'lei', 'imposto', 'ir', 'irpf', 'tribut', 'receita', 'federal', 'mei', 'simples',
  'nacional', 'tesouro', 'cvm', 'b3', 'fii', 'cdb', 'lci', 'lca', 'cripto',
  'exterior', 'eua', 'pgbl', 'vgbl', 'iof', 'pro-labore', 'lucros', 'loja',
  'cnpj', 'cpf', 'aliquota', 'alíquota', 'teto', 'faturamento', 'isencao', 'isenção',
];

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, code) => {
      const n = Number.parseInt(code, 10);
      return Number.isFinite(n) ? String.fromCharCode(n) : '';
    });
}

function stripHtml(input: string): string {
  return sanitizeExternalText(decodeHtmlEntities(input), 500);
}

function extractTag(block: string, tag: string): string {
  const regex = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const match = block.match(regex);
  return match?.[1] ? match[1].trim() : '';
}

export function buildCleanSearchQuery(userQuestion: string): string {
  const normalized = userQuestion
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const words = normalized
    .split(' ')
    .map((w) => w.trim())
    .filter((w) => w.length > 1 && !STOPWORDS.has(w.toLowerCase()));

  const keywords = (words.length > 0 ? words : normalized.split(' ')).slice(0, 8);
  const lowerQuestion = userQuestion.toLowerCase();
  const needsBrContext = TAX_OR_MARKET_TRIGGERS.some((term) => lowerQuestion.includes(term));

  const currentYear = String(new Date().getFullYear());
  if (needsBrContext) {
    if (!keywords.some((k) => k.toLowerCase() === 'brasil')) {
      keywords.push('Brasil');
    }
    if (!keywords.includes(currentYear)) {
      keywords.push(currentYear);
    }
  }

  return keywords.join(' ').trim();
}

function readCachedSearch(db: Db, key: string): { data: LiveWebSearchResponse; ageMs: number } | null {
  const row = db
    .prepare('SELECT value_json, updated_at FROM market_indicators_cache WHERE key = ?')
    .get(key) as CacheRow | undefined;
  if (!row) return null;

  try {
    const data = JSON.parse(row.value_json) as LiveWebSearchResponse;
    const updatedMs = Date.parse(row.updated_at);
    const ageMs = Number.isFinite(updatedMs) ? Math.max(0, Date.now() - updatedMs) : WEB_CACHE_TTL_MS + 1;
    return { data, ageMs };
  } catch {
    return null;
  }
}

function writeCachedSearch(db: Db, key: string, data: LiveWebSearchResponse): void {
  db.prepare(
    `INSERT INTO market_indicators_cache (key, value_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET
       value_json = excluded.value_json,
       updated_at = excluded.updated_at`,
  ).run(key, JSON.stringify(data), data.searchedAt);
}

async function fetchGoogleNewsRss(query: string): Promise<WebSearchResult[]> {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=pt-BR&gl=BR&ceid=BR:pt-419`;
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      'User-Agent': USER_AGENT,
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Google News RSS HTTP ${response.status}`);
  }

  const xml = await response.text();
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  const results: WebSearchResult[] = [];

  for (const rawItem of itemMatches.slice(0, 5)) {
    const title = stripHtml(extractTag(rawItem, 'title'));
    const link = sanitizeHttpsUrl(decodeHtmlEntities(extractTag(rawItem, 'link')));
    const desc = stripHtml(extractTag(rawItem, 'description'));
    const pubDate = extractTag(rawItem, 'pubDate');
    const source = stripHtml(extractTag(rawItem, 'source')) || 'Google News';

    if (!title || !link) continue;

    const parsedDate = Date.parse(pubDate);
    results.push({
      title,
      snippet: desc && desc !== title ? desc.slice(0, 240) : `Notícia recente de ${source}.`,
      source,
      url: link,
      publishedAt: Number.isFinite(parsedDate) ? new Date(parsedDate).toISOString() : undefined,
    });
  }

  return results;
}

function resolveDuckDuckGoUrl(rawHref: string): string {
  const decoded = decodeHtmlEntities(rawHref).trim();
  if (decoded.startsWith('//')) {
    const full = `https:${decoded}`;
    try {
      const u = new URL(full);
      const uddg = u.searchParams.get('uddg');
      if (uddg && uddg.startsWith('http')) return uddg;
    } catch {
      return full;
    }
    return full;
  }
  if (decoded.startsWith('/l/?')) {
    try {
      const u = new URL(`https://duckduckgo.com${decoded}`);
      const uddg = u.searchParams.get('uddg');
      if (uddg && uddg.startsWith('http')) return uddg;
    } catch {
      return '';
    }
  }
  return decoded;
}

async function fetchDuckDuckGoHtml(query: string): Promise<WebSearchResult[]> {
  const response = await fetch('https://html.duckduckgo.com/html/', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': USER_AGENT,
      Accept: 'text/html',
    },
    body: `q=${encodeURIComponent(query)}&kl=br-pt`,
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`DuckDuckGo HTML HTTP ${response.status}`);
  }

  const html = await response.text();
  const linkRegex = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  const snippetRegex = /<(?:a|div|span)[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/(?:a|div|span)>/gi;

  const links: Array<{ url: string; title: string }> = [];
  let match: RegExpExecArray | null;
  while ((match = linkRegex.exec(html)) !== null && links.length < 5) {
    const resolvedUrl = sanitizeHttpsUrl(resolveDuckDuckGoUrl(match[1] ?? ''));
    const title = stripHtml(match[2] ?? '');
    if (resolvedUrl && title) {
      links.push({ url: resolvedUrl, title });
    }
  }

  const snippets: string[] = [];
  while ((match = snippetRegex.exec(html)) !== null && snippets.length < 5) {
    snippets.push(stripHtml(match[1] ?? ''));
  }

  return links.map((item, idx) => {
    let source = 'Web';
    try {
      source = new URL(item.url).hostname.replace(/^www\./, '');
    } catch {
      source = 'Web';
    }
    return {
      title: item.title,
      snippet: (snippets[idx] || item.title).slice(0, 240),
      source,
      url: item.url,
    };
  });
}

/**
 * Executa pesquisa web ao vivo em paralelo (Google News RSS + DuckDuckGo HTML Lite)
 * com cache SQLite de 30 minutos e tolerância a falhas individuais.
 */
export async function searchLiveWebContext(
  db: Db,
  userQuestion: string,
): Promise<LiveWebSearchResponse> {
  const queryUsed = buildCleanSearchQuery(userQuestion);
  const hash = crypto.createHash('sha1').update(queryUsed.toLowerCase()).digest('hex').slice(0, 16);
  const cacheKey = `web_research_v1:${hash}`;

  const cached = readCachedSearch(db, cacheKey);
  if (cached && cached.ageMs < WEB_CACHE_TTL_MS && cached.data.results.length > 0) {
    return cached.data;
  }

  const [rssRes, ddgRes] = await Promise.allSettled([
    fetchGoogleNewsRss(queryUsed),
    fetchDuckDuckGoHtml(queryUsed),
  ]);

  const combined: WebSearchResult[] = [];
  if (ddgRes.status === 'fulfilled') combined.push(...ddgRes.value);
  if (rssRes.status === 'fulfilled') combined.push(...rssRes.value);

  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  const deduped: WebSearchResult[] = [];

  for (const item of combined) {
    const titleKey = item.title.toLowerCase().slice(0, 60);
    if (seenUrls.has(item.url) || seenTitles.has(titleKey)) continue;
    seenUrls.add(item.url);
    seenTitles.add(titleKey);
    deduped.push(item);
    if (deduped.length >= 6) break;
  }

  if (deduped.length > 0) {
    const fresh: LiveWebSearchResponse = {
      results: deduped,
      searchedAt: new Date().toISOString(),
      queryUsed,
    };
    writeCachedSearch(db, cacheKey, fresh);
    return fresh;
  }

  if (cached) {
    return cached.data;
  }

  return {
    results: [],
    searchedAt: new Date().toISOString(),
    queryUsed,
  };
}
