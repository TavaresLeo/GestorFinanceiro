import { useCallback, useMemo, useState } from 'react';
import { Button } from '../components/ui/Button';
import { Surface } from '../components/ui/Surface';
import {
  ExternalLinkIcon,
  NewspaperIcon,
  RefreshIcon,
  SparkIcon,
} from '../components/ui/icons';
import { useApiResource } from '../hooks/useApiResource';
import { useToast } from '../hooks/useToast';
import { cn } from '../lib/cn';
import { errorMessage } from '../services/api';
import { newsService } from '../services/news.service';
import type { NewsCategory, NewsFeedResponse, WeeklyNewsBriefing } from '../types/api';

type CategoryFilter = 'all' | NewsCategory;

const CATEGORY_TABS: ReadonlyArray<{ id: CategoryFilter; label: string }> = [
  { id: 'all', label: 'Todas' },
  { id: 'economia-br', label: 'Economia BR' },
  { id: 'mundo-geopolitica', label: 'Mundo & Geopolítica' },
  { id: 'tecnologia', label: 'Tecnologia' },
  { id: 'lancamentos-games', label: 'Lançamentos & Games' },
];

const CATEGORY_LABELS: Record<NewsCategory, string> = {
  'economia-br': 'Economia BR',
  'mundo-geopolitica': 'Mundo & Geopolítica',
  tecnologia: 'Tecnologia & IA',
  'lancamentos-games': 'Lançamentos & Games',
};

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function NewsPage() {
  const { show } = useToast();
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [refreshingFeed, setRefreshingFeed] = useState(false);
  const [refreshingBriefing, setRefreshingBriefing] = useState(false);

  const loadFeed = useCallback((signal: AbortSignal) => newsService.getFeed(signal), []);
  const {
    data: feed,
    loading: loadingFeed,
    error: feedError,
    reload: reloadFeed,
  } = useApiResource<NewsFeedResponse>(loadFeed, []);

  const loadBriefing = useCallback((signal: AbortSignal) => newsService.getWeeklyBriefing(signal), []);
  const {
    data: briefing,
    loading: loadingBriefing,
    error: briefingError,
    reload: reloadBriefing,
  } = useApiResource<WeeklyNewsBriefing>(loadBriefing, []);

  async function handleRefreshFeed() {
    setRefreshingFeed(true);
    try {
      await newsService.getFeed(undefined, true);
      reloadFeed();
      show('Feed de notícias atualizado.', 'success');
    } catch (error) {
      show(errorMessage(error), 'error');
    } finally {
      setRefreshingFeed(false);
    }
  }

  async function handleRefreshBriefing() {
    setRefreshingBriefing(true);
    try {
      await newsService.refreshWeeklyBriefing();
      reloadBriefing();
      show('Resumo semanal IA atualizado.', 'success');
    } catch (error) {
      show(errorMessage(error), 'error');
    } finally {
      setRefreshingBriefing(false);
    }
  }

  const filteredItems = useMemo(() => {
    const items = feed?.items ?? [];
    if (category === 'all') return items;
    return items.filter((item) => item.category === category);
  }, [feed?.items, category]);

  const featured = feed?.featured ?? null;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.22em] text-[var(--text-muted)]">
            Radar Informativo &amp; Briefing IA
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[var(--text-primary)]">Notícias</h1>
        </div>

        <div className="flex items-center gap-2">
          {feed?.stale ? (
            <span className="badge border border-[#FFBE5A]/20 bg-[#2D2014]/75 text-[var(--text-primary)]">
              Cache offline
            </span>
          ) : null}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void handleRefreshFeed()}
            disabled={refreshingFeed}
          >
            <RefreshIcon className={cn('h-3.5 w-3.5', refreshingFeed && 'animate-spin')} />
            Atualizar Feed
          </Button>
        </div>
      </div>

      {/* Topo Widescreen: Notícia do Dia (7 cols) + Briefing Semanal IA (5 cols) */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        {/* Card Principal: Notícia do Dia */}
        <Surface interactive className="relative overflow-hidden p-6 xl:col-span-7">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-14 -top-20 h-52 w-52 rounded-full bg-[#2D2014]/75 blur-3xl"
          />

          <div className="relative flex flex-wrap items-center justify-between gap-2">
            <span className="badge border border-[#FFBE5A]/20 bg-[#2D2014]/75 text-[var(--text-primary)]">
              <NewspaperIcon className="h-3 w-3" />
              Notícia do Dia
            </span>
            {featured ? (
              <span className="text-xs text-[var(--text-muted)] tabular">
                {featured.source} · {formatDateTime(featured.publishedAt)}
              </span>
            ) : null}
          </div>

          {loadingFeed && !featured ? (
            <p className="py-10 text-sm text-[var(--text-muted)]">Carregando manchetes...</p>
          ) : feedError && !featured ? (
            <p className="py-10 text-sm text-[#F47791]">{feedError}</p>
          ) : featured ? (
            <div className="relative mt-4 space-y-4">
              <div>
                <span className="badge border border-white/10 bg-[#17120D]/80 text-[var(--text-muted)]">
                  {CATEGORY_LABELS[featured.category]}
                </span>
                <h2 className="mt-2.5 text-xl font-bold leading-snug tracking-tight text-[var(--text-primary)] sm:text-2xl">
                  {featured.title}
                </h2>
              </div>

              <p className="text-sm leading-relaxed text-[var(--text-muted)]">{featured.summary}</p>

              <div className="pt-1">
                <a
                  href={featured.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#FFB52E] to-[#F59E0B] px-4 py-2.5 text-xs font-semibold text-[#0B0907] shadow-[0_4px_20px_rgba(255,255,255,0.18)] transition hover:brightness-110"
                >
                  Ler matéria original
                  <ExternalLinkIcon className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          ) : (
            <p className="py-10 text-sm text-[var(--text-muted)]">Nenhuma manchete disponível no momento.</p>
          )}
        </Surface>

        {/* Briefing Semanal IA (Últimos 7 Dias) */}
        <Surface className="border-[#FFBE5A]/20 bg-[#2D2014]/75 p-5 xl:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="icon-halo flex h-8 w-8 items-center justify-center rounded-xl text-[var(--text-primary)]">
                <SparkIcon className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Briefing Semanal IA
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">Últimos 7 dias · 4 pilares</p>
              </div>
            </div>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => void handleRefreshBriefing()}
              disabled={refreshingBriefing}
            >
              <RefreshIcon className={cn('h-3.5 w-3.5', refreshingBriefing && 'animate-spin')} />
              Atualizar Resumo IA
            </Button>
          </div>

          {loadingBriefing && !briefing ? (
            <p className="py-8 text-xs text-[var(--text-muted)]">Sintetizando panorama da semana...</p>
          ) : briefingError && !briefing ? (
            <p className="py-8 text-xs text-[#F47791]">{briefingError}</p>
          ) : briefing ? (
            <div className="mt-4 space-y-3">
              <p className="rounded-xl border border-[#FFBE5A]/20 bg-[#2D2014]/75 p-3 text-xs leading-relaxed text-[var(--text-primary)]">
                {briefing.headlineSummary}
              </p>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-1">
                {[
                  { title: 'Economia Brasil & Global', text: briefing.economySection },
                  { title: 'Mundo, Geopolítica & Saúde', text: briefing.worldGeoHealthSection },
                  { title: 'Tecnologia & IA', text: briefing.techSection },
                  { title: 'Lançamentos & Games', text: briefing.launchesGamesSection },
                ].map((block) => (
                  <div
                    key={block.title}
                    className="rounded-xl border border-[#FFBE5A]/20 bg-[#2D2014]/75 p-3"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                      {block.title}
                    </p>
                    <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[var(--text-muted)]">
                      {block.text}
                    </p>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between pt-1 text-[10px] text-[var(--text-muted)]">
                <span>Modelo: {briefing.modelUsed}</span>
                <span className="tabular">{formatDateTime(briefing.generatedAt)}</span>
              </div>
            </div>
          ) : null}
        </Surface>
      </div>

      {/* Mural de Notícias por Categoria */}
      <section aria-label="Mural de notícias por categoria" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Mural de Notícias</h2>

          <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#FFBE5A]/20 bg-[#17120D]/80 p-1">
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-semibold transition',
                  category === tab.id
                    ? 'bg-gradient-to-r from-[#FFB52E] to-[#F59E0B] text-[#0B0907]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <Surface className="p-8 text-center text-sm text-[var(--text-muted)]">
            {loadingFeed ? 'Carregando notícias...' : 'Nenhuma notícia encontrada nesta categoria.'}
          </Surface>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
            {filteredItems.map((item) => (
              <a
                key={item.id}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group block xl:col-span-4"
              >
                <Surface
                  interactive
                  className="flex h-full flex-col justify-between p-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="badge border border-[#FFBE5A]/20 bg-[#2D2014]/75 text-[var(--text-primary)]">
                        {CATEGORY_LABELS[item.category]}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)] tabular">
                        {formatDateTime(item.publishedAt)}
                      </span>
                    </div>

                    <h3 className="mt-2.5 text-sm font-semibold leading-snug text-[var(--text-primary)] transition group-hover:text-[var(--text-primary)]">
                      {item.title}
                    </h3>

                    <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-[var(--text-muted)]">
                      {item.summary}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-[#FFBE5A]/20 pt-2.5 text-[11px]">
                    <span className="truncate font-medium text-[var(--text-muted)]">{item.source}</span>
                    <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[var(--text-primary)]">
                      Ler <ExternalLinkIcon className="h-3 w-3" />
                    </span>
                  </div>
                </Surface>
              </a>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
