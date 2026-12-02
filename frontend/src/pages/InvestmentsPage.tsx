import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '../components/ui/Button';
import { MoneyInput } from '../components/ui/MoneyInput';
import { Surface } from '../components/ui/Surface';
import {
  CheckIcon,
  ExternalLinkIcon,
  RefreshIcon,
  ShieldAlertIcon,
  SparkIcon,
  TrendingUpIcon,
} from '../components/ui/icons';
import { useApiResource } from '../hooks/useApiResource';
import { useToast } from '../hooks/useToast';
import { cn } from '../lib/cn';
import { formatBRL } from '../lib/money';
import { errorMessage } from '../services/api';
import { investmentsService } from '../services/investments.service';
import type {
  AdvisorInsight,
  FixedIncomeResult,
  MarketIndicators,
  MarketRadarResponse,
} from '../types/api';

function getRegressiveIrRate(days: number): number {
  if (days <= 180) return 0.225;
  if (days <= 360) return 0.2;
  if (days <= 720) return 0.175;
  return 0.15;
}

function computeLocalFixedIncome(params: {
  initialCents: number;
  monthlyCents: number;
  months: number;
  annualRatePercent: number;
  ipca12mPercent: number;
  applyRegressiveIr: boolean;
}): FixedIncomeResult {
  const initialCents = Math.max(0, Math.round(params.initialCents));
  const monthlyCents = Math.max(0, Math.round(params.monthlyCents));
  const months = Math.max(1, Math.round(params.months));

  const monthlyRate = Math.pow(1 + params.annualRatePercent / 100, 1 / 12) - 1;
  let balance = initialCents;
  for (let m = 0; m < months; m += 1) {
    balance = balance * (1 + monthlyRate) + monthlyCents;
  }

  const totalInvestedCents = initialCents + monthlyCents * months;
  const grossFinalCents = Math.round(balance);
  const grossProfitCents = Math.max(0, grossFinalCents - totalInvestedCents);

  const irRate = params.applyRegressiveIr ? getRegressiveIrRate(months * 30) : 0;
  const irWithheldCents = Math.round(grossProfitCents * irRate);
  const netFinalCents = grossFinalCents - irWithheldCents;
  const netProfitCents = netFinalCents - totalInvestedCents;

  const netReturnPercent =
    totalInvestedCents > 0 ? Math.round((netProfitCents / totalInvestedCents) * 10000) / 100 : 0;

  const ipcaFactor = Math.pow(1 + params.ipca12mPercent / 100, months / 12);
  const nominalFactor = totalInvestedCents > 0 ? netFinalCents / totalInvestedCents : 1;
  const realReturnVsIpcaPercent = Math.round((nominalFactor / ipcaFactor - 1) * 10000) / 100;

  return {
    totalInvestedCents,
    grossFinalCents,
    grossProfitCents,
    irRatePercent: Math.round(irRate * 1000) / 10,
    irWithheldCents,
    netFinalCents,
    netProfitCents,
    netReturnPercent,
    realReturnVsIpcaPercent,
    effectiveAnnualRatePercent: Math.round(params.annualRatePercent * 100) / 100,
  };
}

function formatPercent(value: number, decimals = 2): string {
  return `${value.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}%`;
}

function formatBrlNumber(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatUsdNumber(value: number): string {
  return value.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

function formatSignedPercent(value: number): string {
  const prefix = value > 0 ? '+' : '';
  return `${prefix}${formatPercent(value)}`;
}

const AGENT_STEPS = [
  '1. Analisando dívidas e fluxo',
  '2. Tendência 3M (Bolsas/FIIs/Cripto)',
  '3. Calculando opções BCB/FIIs',
  '4. Revisando recomendação',
] as const;

const GOAL_OPTIONS = [
  'Reserva de emergência',
  'Renda passiva',
  'Médio prazo',
  'Quitar dívidas primeiro',
] as const;

export function InvestmentsPage() {
  const { show } = useToast();

  // Indicadores oficiais BCB
  const loadIndicators = useCallback(
    (signal: AbortSignal) => investmentsService.getIndicators(signal),
    [],
  );
  const {
    data: indicators,
    loading: loadingIndicators,
    error: indicatorsError,
    reload: reloadIndicators,
  } = useApiResource<MarketIndicators>(loadIndicators, []);

  // Radar de Mercado Global (Bolsas, Tesouro Selic, FIIs, Top 10 Cripto)
  const loadMarketRadar = useCallback(
    (signal: AbortSignal) => investmentsService.getMarketRadar(signal),
    [],
  );
  const {
    data: marketRadar,
    loading: loadingRadar,
    reload: reloadMarketRadar,
  } = useApiResource<MarketRadarResponse>(loadMarketRadar, []);

  const [radarTab, setRadarTab] = useState<'fiis' | 'crypto'>('fiis');
  const [stocksTab, setStocksTab] = useState<'b3' | 'us'>('b3');
  const [refreshingBcb, setRefreshingBcb] = useState(false);

  async function handleRefreshIndicators() {
    setRefreshingBcb(true);
    try {
      await Promise.all([
        investmentsService.getIndicators(undefined, true),
        investmentsService.getMarketRadar(undefined, true),
      ]);
      reloadIndicators();
      reloadMarketRadar();
      show('Indicadores e radar de mercado atualizados.', 'success');
    } catch (error) {
      show(errorMessage(error), 'error');
    } finally {
      setRefreshingBcb(false);
    }
  }

  // Simulador Rápido
  const [simInitialCents, setSimInitialCents] = useState(20000); // R$ 200,00
  const [simMonthlyCents, setSimMonthlyCents] = useState(0);
  const [simMonths, setSimMonths] = useState(12);
  const [cdbPct, setCdbPct] = useState(100);
  const [lciPct, setLciPct] = useState(90);

  const cdiAnnual = indicators?.cdi.annualizedPercent ?? 11.15;
  const selicAnnual = indicators?.selic.annualPercent ?? 11.25;
  const tesouroSpread = marketRadar?.tesouroSelic.data?.additionalRatePercent ?? 0.05;
  const ipca12m = indicators?.ipca.accumulated12mPercent ?? 4.5;
  const poupancaMonthly = indicators?.poupanca.monthlyPercent ?? 0.5;
  const poupancaAnnual = (Math.pow(1 + poupancaMonthly / 100, 12) - 1) * 100;

  const fiiDys = (marketRadar?.fiis.data ?? [])
    .map((f) => f.dividendYieldPercent)
    .filter((v) => v > 0);
  const fiiAvgDyPercent =
    fiiDys.length > 0
      ? Math.round((fiiDys.reduce((a, b) => a + b, 0) / fiiDys.length) * 100) / 100
      : 10.5;
  const fiiAnnual = (Math.pow(1 + fiiAvgDyPercent / 100 / 12, 12) - 1) * 100;

  const simulation = useMemo(() => {
    const cdb = computeLocalFixedIncome({
      initialCents: simInitialCents,
      monthlyCents: simMonthlyCents,
      months: simMonths,
      annualRatePercent: cdiAnnual * (cdbPct / 100),
      ipca12mPercent: ipca12m,
      applyRegressiveIr: true,
    });
    const lci = computeLocalFixedIncome({
      initialCents: simInitialCents,
      monthlyCents: simMonthlyCents,
      months: simMonths,
      annualRatePercent: cdiAnnual * (lciPct / 100),
      ipca12mPercent: ipca12m,
      applyRegressiveIr: false,
    });
    const tesouroSelic = computeLocalFixedIncome({
      initialCents: simInitialCents,
      monthlyCents: simMonthlyCents,
      months: simMonths,
      annualRatePercent: selicAnnual + tesouroSpread,
      ipca12mPercent: ipca12m,
      applyRegressiveIr: true,
    });
    const poupanca = computeLocalFixedIncome({
      initialCents: simInitialCents,
      monthlyCents: simMonthlyCents,
      months: simMonths,
      annualRatePercent: poupancaAnnual,
      ipca12mPercent: ipca12m,
      applyRegressiveIr: false,
    });
    const fiiBasket = computeLocalFixedIncome({
      initialCents: simInitialCents,
      monthlyCents: simMonthlyCents,
      months: simMonths,
      annualRatePercent: fiiAnnual,
      ipca12mPercent: ipca12m,
      applyRegressiveIr: false,
    });

    const step = simMonths <= 12 ? 1 : Math.ceil(simMonths / 12);
    const sampleMonths: number[] = [0];
    for (let m = step; m < simMonths; m += step) {
      sampleMonths.push(m);
    }
    sampleMonths.push(simMonths);

    const series = sampleMonths.map((m) => {
      if (m === 0) {
        return {
          month: 0,
          cdbCents: simInitialCents,
          lciLcaCents: simInitialCents,
          tesouroSelicCents: simInitialCents,
          poupancaCents: simInitialCents,
          fiiBasketCents: simInitialCents,
        };
      }
      return {
        month: m,
        cdbCents: computeLocalFixedIncome({
          initialCents: simInitialCents,
          monthlyCents: simMonthlyCents,
          months: m,
          annualRatePercent: cdiAnnual * (cdbPct / 100),
          ipca12mPercent: 0,
          applyRegressiveIr: true,
        }).netFinalCents,
        lciLcaCents: computeLocalFixedIncome({
          initialCents: simInitialCents,
          monthlyCents: simMonthlyCents,
          months: m,
          annualRatePercent: cdiAnnual * (lciPct / 100),
          ipca12mPercent: 0,
          applyRegressiveIr: false,
        }).netFinalCents,
        tesouroSelicCents: computeLocalFixedIncome({
          initialCents: simInitialCents,
          monthlyCents: simMonthlyCents,
          months: m,
          annualRatePercent: selicAnnual + tesouroSpread,
          ipca12mPercent: 0,
          applyRegressiveIr: true,
        }).netFinalCents,
        poupancaCents: computeLocalFixedIncome({
          initialCents: simInitialCents,
          monthlyCents: simMonthlyCents,
          months: m,
          annualRatePercent: poupancaAnnual,
          ipca12mPercent: 0,
          applyRegressiveIr: false,
        }).netFinalCents,
        fiiBasketCents: computeLocalFixedIncome({
          initialCents: simInitialCents,
          monthlyCents: simMonthlyCents,
          months: m,
          annualRatePercent: fiiAnnual,
          ipca12mPercent: 0,
          applyRegressiveIr: false,
        }).netFinalCents,
      };
    });

    const bestNet = Math.max(
      cdb.netFinalCents,
      lci.netFinalCents,
      tesouroSelic.netFinalCents,
      poupanca.netFinalCents,
      fiiBasket.netFinalCents,
    );
    return { cdb, lci, tesouroSelic, poupanca, fiiBasket, series, bestNet };
  }, [
    simInitialCents,
    simMonthlyCents,
    simMonths,
    cdiAnnual,
    cdbPct,
    lciPct,
    selicAnnual,
    tesouroSpread,
    ipca12m,
    poupancaAnnual,
    fiiAnnual,
  ]);

  // Consultor Multi-Agentes
  const [adviseAmountCents, setAdviseAmountCents] = useState(50000); // R$ 500,00
  const [adviseGoal, setAdviseGoal] = useState<string>(GOAL_OPTIONS[0]);
  const [adviseHorizon, setAdviseHorizon] = useState(12);
  const [adviseQuestion, setAdviseQuestion] = useState('');
  const [advising, setAdvising] = useState(false);
  const [activeAgentStep, setActiveAgentStep] = useState(0);
  const [insight, setInsight] = useState<AdvisorInsight | null>(null);
  const [activeAgentTab, setActiveAgentTab] = useState<'review' | 'agent1' | 'trend' | 'agent2'>('review');

  useEffect(() => {
    const controller = new AbortController();
    investmentsService
      .getLatestInsight(controller.signal)
      .then((res) => {
        if (res.insight) setInsight(res.insight);
      })
      .catch(() => {
        // Silencioso caso offline ou sem parecer anterior.
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!advising) {
      setActiveAgentStep(0);
      return;
    }
    setActiveAgentStep(0);
    const t1 = window.setTimeout(() => setActiveAgentStep(1), 1200);
    const t2 = window.setTimeout(() => setActiveAgentStep(2), 2600);
    const t3 = window.setTimeout(() => setActiveAgentStep(3), 4200);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [advising]);

  async function handleRunAdvisor(event: React.FormEvent) {
    event.preventDefault();
    if (adviseAmountCents < 100) {
      show('Informe um valor mínimo de R$ 1,00 para análise.', 'error');
      return;
    }
    setAdvising(true);
    try {
      const result = await investmentsService.advise({
        amountCents: adviseAmountCents,
        goal: adviseGoal,
        horizonMonths: adviseHorizon,
        question: adviseQuestion.trim() || undefined,
      });
      setInsight(result);
      setActiveAgentTab('review');
      show('Parecer multi-agentes concluído.', 'success');
    } catch (error) {
      show(errorMessage(error), 'error');
    } finally {
      setAdvising(false);
    }
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.22em] text-[var(--text-muted)]">
            Renda Fixa &amp; Consultor IA
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[var(--text-primary)]">Investimentos</h1>
        </div>

        <div className="flex items-center gap-2">
          {indicators?.stale ? (
            <span className="badge border border-gold-400/30 bg-gold-400/10 text-gold-300">
              Cache offline
            </span>
          ) : null}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void handleRefreshIndicators()}
            disabled={refreshingBcb}
          >
            <RefreshIcon className={cn('h-3.5 w-3.5', refreshingBcb && 'animate-spin')} />
            Atualizar BCB
          </Button>
        </div>
      </div>

      {/* Termômetro de Bolsas Globais (Marquee contínuo com pausa no hover) */}
      <section aria-label="Termômetro de bolsas globais" className="overflow-hidden">
        {loadingRadar && !marketRadar ? (
          <div className="glass-soft flex w-full items-center justify-center px-4 py-3 text-xs text-muted">
            Carregando bolsas mundiais...
          </div>
        ) : (marketRadar?.indices.data ?? []).length === 0 ? (
          <div className="glass-soft flex w-full items-center justify-between px-4 py-3 text-xs text-muted">
            <span>Bolsas mundiais indisponíveis no momento.</span>
            {marketRadar?.indices.error ? (
              <span className="text-[#F47791]">{marketRadar.indices.error}</span>
            ) : null}
          </div>
        ) : (
          <div className="group flex w-max animate-ticker-scroll hover:[animation-play-state:paused]">
            {[0, 1].map((dupIndex) => (
              <div
                key={dupIndex}
                aria-hidden={dupIndex === 1}
                className="flex shrink-0 gap-2.5 pr-2.5"
              >
                {(marketRadar?.indices.data ?? []).map((idx) => {
                  const positive = idx.changePercent >= 0;
                  return (
                    <div
                      key={`${dupIndex}-${idx.symbol}`}
                      onDoubleClick={() => {
                        if (idx.infoUrl?.startsWith('https://')) {
                          window.open(idx.infoUrl, '_blank', 'noopener,noreferrer');
                        }
                      }}
                      title="Duplo clique para abrir gráfico e notícias da bolsa ↗"
                      className="glass-soft group/card flex min-w-[176px] shrink-0 cursor-pointer select-none flex-col justify-between px-3.5 py-2.5 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#FFB52E]/45 hover:bg-[#3A2919]/80 hover:shadow-[0_12px_28px_rgba(255,255,255,0.18)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-medium uppercase tracking-wider text-muted">
                          {idx.region}
                        </span>
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 text-[10px] font-medium',
                            idx.isOpen ? 'text-[#55DDA5]' : 'text-muted',
                          )}
                        >
                          <span
                            className={cn(
                              'h-1.5 w-1.5 rounded-full',
                              idx.isOpen ? 'bg-gradient-to-r from-[#FFB52E] to-[#F59E0B] animate-pulse' : 'bg-white/25',
                            )}
                          />
                          {idx.isOpen ? 'Aberto' : 'Fechado'}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-1">
                        <p className="text-xs font-semibold text-[var(--text-primary)]">{idx.name}</p>
                        {idx.infoUrl ? (
                          <span className="text-[9px] font-medium text-[var(--text-muted)] opacity-0 transition-opacity duration-200 group-hover/card:opacity-100">
                            2x clique ↗
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-1 flex items-baseline justify-between gap-2 tabular">
                        {idx.unavailable ? (
                          <span className="text-[11px] text-muted">Ref. regional</span>
                        ) : (
                          <>
                            <span className="text-xs text-[var(--text-primary)]/90">
                              {idx.price.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}
                            </span>
                            <span
                              className={cn(
                                'text-xs font-semibold',
                                positive ? 'text-[#55DDA5]' : 'text-coral-400',
                              )}
                            >
                              {formatSignedPercent(idx.changePercent)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Câmbio Internacional em Tempo Real */}
      <section aria-label="Câmbio internacional">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {loadingRadar && !marketRadar ? (
            <div className="glass-soft col-span-2 flex items-center justify-center px-3 py-2.5 text-xs text-muted sm:col-span-4">
              Carregando cotações de câmbio...
            </div>
          ) : (marketRadar?.currencies?.data ?? []).length === 0 ? (
            <div className="glass-soft col-span-2 flex items-center justify-between px-3 py-2.5 text-xs text-muted sm:col-span-4">
              <span>Câmbio indisponível no momento.</span>
              {marketRadar?.currencies?.error ? (
                <span className="text-[#F47791]">{marketRadar.currencies.error}</span>
              ) : null}
            </div>
          ) : (
            (marketRadar?.currencies?.data ?? []).map((cur) => {
              const positive = cur.changePercent >= 0;
              const isJpy = cur.code === 'JPY';
              const decimals = isJpy ? 4 : 2;
              return (
                <div
                  key={cur.code}
                  className="glass-soft flex flex-col justify-between px-3.5 py-2.5 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#FFB52E]/45 hover:bg-[#3A2919]/80 hover:shadow-[inset_0_1px_0_rgba(227,217,204,0.08)]"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-medium text-muted">
                      <span aria-hidden="true" className="mr-1">
                        {cur.flag}
                      </span>
                      {cur.name} {cur.code}
                    </span>
                    <span
                      className={cn(
                        'text-[11px] font-semibold tabular',
                        positive ? 'text-[#55DDA5]' : 'text-coral-400',
                      )}
                    >
                      {formatSignedPercent(cur.changePercent)}
                    </span>
                  </div>
                  <p className="mt-1 text-base font-bold text-[var(--text-primary)] tabular">
                    R${' '}
                    {cur.bidBrl.toLocaleString('pt-BR', {
                      minimumFractionDigits: decimals,
                      maximumFractionDigits: decimals,
                    })}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1 text-[10px] text-muted tabular">
                    {typeof cur.highBrl === 'number' && typeof cur.lowBrl === 'number' ? (
                      <span>
                        Máx{' '}
                        {cur.highBrl.toLocaleString('pt-BR', {
                          minimumFractionDigits: decimals,
                          maximumFractionDigits: decimals,
                        })}{' '}
                        · Mín{' '}
                        {cur.lowBrl.toLocaleString('pt-BR', {
                          minimumFractionDigits: decimals,
                          maximumFractionDigits: decimals,
                        })}
                      </span>
                    ) : null}
                    {isJpy && typeof cur.per100Brl === 'number' ? (
                      <span>100 JPY = {formatBrlNumber(cur.per100Brl)}</span>
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Cards de Indicadores Oficiais do Banco Central + Tesouro Selic */}
      <section aria-label="Indicadores oficiais do Banco Central">
        {indicatorsError && !indicators ? (
          <Surface className="p-4 text-sm text-[#F47791]">{indicatorsError}</Surface>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Surface interactive className="p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted">Selic Meta</span>
                <span className="badge border border-[#FFBE5A]/20 bg-[#2D2014]/75 text-[var(--text-primary)]">
                  Fonte: Banco Central
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular">
                {loadingIndicators && !indicators
                  ? '—'
                  : `${formatPercent(indicators?.selic.annualPercent ?? 0)} a.a.`}
              </p>
              <p className="mt-1 text-[11px] text-muted">
                Ref.: {indicators?.selic.referenceDate ?? '—'}
              </p>
            </Surface>

            <Surface interactive className="p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted">CDI Anualizado</span>
                <span className="badge border border-[#FFBE5A]/20 bg-[#2D2014]/75 text-[var(--text-primary)]">
                  Fonte: Banco Central
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular">
                {loadingIndicators && !indicators
                  ? '—'
                  : `${formatPercent(indicators?.cdi.annualizedPercent ?? 0)} a.a.`}
              </p>
              <p className="mt-1 text-[11px] text-muted tabular">
                Mês: {formatPercent(indicators?.cdi.monthlyLatestPercent ?? 0)} · Ref.:{' '}
                {indicators?.cdi.referenceDate ?? '—'}
              </p>
            </Surface>

            <Surface interactive className="flex flex-col justify-between p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted">IPCA (12 meses)</span>
                  <span className="badge border border-[#FFBE5A]/20 bg-[#2D2014]/75 text-[var(--text-primary)]">
                    Fonte: Banco Central
                  </span>
                </div>
                <p className="mt-2 text-2xl font-bold tracking-tight text-gold-300 tabular">
                  {loadingIndicators && !indicators
                    ? '—'
                    : formatPercent(indicators?.ipca.accumulated12mPercent ?? 0)}
                </p>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <p className="text-[11px] text-muted tabular">
                  Mês: {formatPercent(indicators?.ipca.latestMonthlyPercent ?? 0)} · Poup.:{' '}
                  {formatPercent(indicators?.poupanca.monthlyPercent ?? 0)}
                </p>
                <a
                  href="https://www.tesourodireto.com.br/titulos/precos-e-taxas.htm"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#FFBE5A]/20 bg-[#2D2014]/75 px-2 py-1 text-[11px] font-semibold text-[var(--text-primary)] transition hover:bg-[#3A2919]/80"
                >
                  Tesouro IPCA+ <ExternalLinkIcon className="h-3 w-3" />
                </a>
              </div>
            </Surface>

            <Surface interactive className="flex flex-col justify-between p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted">Tesouro Selic</span>
                  <span className="badge border border-[#FFBE5A]/20 bg-[#2D2014]/75 text-[var(--text-primary)]">
                    {marketRadar?.tesouroSelic.data?.estimated ? 'Ref. BCB' : 'Tesouro Direto'}
                  </span>
                </div>
                <p className="mt-2 text-lg font-bold tracking-tight text-[var(--text-primary)] tabular">
                  {marketRadar?.tesouroSelic.data
                    ? formatBrlNumber(marketRadar.tesouroSelic.data.minInvestmentBrl)
                    : '—'}
                </p>
                <p className="mt-0.5 text-[11px] text-muted tabular">
                  {marketRadar?.tesouroSelic.data
                    ? `Mínimo · Unit: ${formatBrlNumber(marketRadar.tesouroSelic.data.unitPriceBrl)}`
                    : 'Carregando título...'}
                </p>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="truncate text-[11px] font-medium text-[var(--text-primary)]">
                  {marketRadar?.tesouroSelic.data?.rateLabel ?? '—'}
                </span>
                <a
                  href={
                    marketRadar?.tesouroSelic.data?.url ??
                    'https://www.tesourodireto.com.br/titulos/precos-e-taxas.htm'
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#FFBE5A]/20 bg-[#2D2014]/75 px-2 py-1 text-[11px] font-semibold text-[var(--text-primary)] transition hover:bg-[#3A2919]/80"
                >
                  Ver <ExternalLinkIcon className="h-3 w-3" />
                </a>
              </div>
            </Surface>
          </div>
        )}
      </section>

      {/* Cockpit Principal em 3 Colunas (12 cols no desktop, 1 col no mobile) */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        {/* Coluna Esquerda: B3 & EUA Ao Vivo (Futuros + Top 20 B3 / Top 15 EUA) */}
        <Surface className="p-5 xl:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">B3 &amp; EUA Ao Vivo</h2>
              <p className="text-xs text-muted">Futuros B3 e ações líderes por volume</p>
            </div>
            {(marketRadar?.b3Futures?.data?.[0]?.isOpen ?? false) ? (
              <span className="badge border border-[#FFBE5A]/20 bg-[#2D2014]/75 text-[var(--text-primary)]">
                <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-[#FFB52E] to-[#F59E0B] animate-pulse" />
                Pregão aberto
              </span>
            ) : (
              <span className="badge border border-white/10 bg-white/[0.04] text-muted">
                Pregão fechado
              </span>
            )}
          </div>

          {/* 4 Mini-cards Futuros B3 */}
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {(marketRadar?.b3Futures?.data ?? []).length === 0 ? (
              <div className="glass-soft col-span-2 px-3 py-2.5 text-center text-xs text-muted">
                {loadingRadar ? 'Carregando futuros B3...' : 'Futuros B3 indisponíveis.'}
              </div>
            ) : (
              (marketRadar?.b3Futures?.data ?? []).map((fut) => {
                const positive = fut.changePercent >= 0;
                return (
                  <a
                    key={fut.code}
                    href={fut.actionUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="glass-soft group flex flex-col justify-between p-3 transition hover:border-[#FFB52E]/45"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-[var(--text-primary)]">{fut.code}</span>
                      <ExternalLinkIcon className="h-3 w-3 text-muted transition group-hover:text-[var(--text-primary)]" />
                    </div>
                    <p className="text-[10px] text-muted">{fut.name}</p>
                    <div className="mt-1.5 flex items-baseline justify-between gap-1 tabular">
                      <span className="text-sm font-bold text-[var(--text-primary)]">
                        {fut.points.toLocaleString('pt-BR')}
                      </span>
                      <span
                        className={cn(
                          'text-[11px] font-semibold',
                          positive ? 'text-[#55DDA5]' : 'text-coral-400',
                        )}
                      >
                        {formatSignedPercent(fut.changePercent)}
                      </span>
                    </div>
                  </a>
                );
              })
            )}
          </div>

          {/* Top 20 Ações da B3 | S&P 500 & Nasdaq (15) */}
          <div className="mt-4 border-t border-[#FFBE5A]/20 pt-3">
            <div className="mb-2.5 flex items-center gap-1 rounded-xl border border-[#FFBE5A]/20 bg-[#17120D]/80 p-1">
              <button
                type="button"
                onClick={() => setStocksTab('b3')}
                className={cn(
                  'flex-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition',
                  stocksTab === 'b3'
                    ? 'bg-[#2D2014]/75 text-[var(--text-primary)]'
                    : 'text-muted hover:text-[var(--text-primary)]',
                )}
              >
                B3 (Top 20)
              </button>
              <button
                type="button"
                onClick={() => setStocksTab('us')}
                className={cn(
                  'flex-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition',
                  stocksTab === 'us'
                    ? 'bg-[#2D2014]/75 text-[var(--text-primary)]'
                    : 'text-muted hover:text-[var(--text-primary)]',
                )}
              >
                EUA (S&amp;P 500, Nasdaq &amp; Dow)
              </button>
            </div>

            <div className="max-h-[420px] divide-y divide-emerald-500/10 overflow-y-auto pr-1">
              {stocksTab === 'b3' ? (
                (marketRadar?.b3TopStocks?.data ?? []).length === 0 ? (
                  <p className="py-4 text-center text-xs text-muted">
                    {loadingRadar
                      ? 'Carregando ações da B3...'
                      : (marketRadar?.b3TopStocks?.error ?? 'Ações indisponíveis no momento.')}
                  </p>
                ) : (
                  (marketRadar?.b3TopStocks?.data ?? []).map((stock) => {
                    const positive = stock.changePercent >= 0;
                    return (
                      <div
                        key={stock.ticker}
                        className="flex items-center justify-between gap-2 py-2"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-white/[0.04] text-[10px] font-semibold text-muted tabular">
                            {stock.rank}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[var(--text-primary)]">{stock.ticker}</p>
                            <p className="truncate text-[10px] text-muted">{stock.name}</p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2.5">
                          <div className="text-right tabular">
                            <p className="text-xs font-semibold text-[var(--text-primary)]">
                              {formatBrlNumber(stock.priceBrl)}
                            </p>
                            <p
                              className={cn(
                                'text-[10px] font-medium',
                                positive ? 'text-[#55DDA5]' : 'text-coral-400',
                              )}
                            >
                              {formatSignedPercent(stock.changePercent)}
                            </p>
                          </div>

                          <a
                            href={stock.actionUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 rounded-lg border border-[#FFBE5A]/20 bg-[#2D2014]/75 px-2 py-1 text-[11px] font-semibold text-[var(--text-primary)] transition hover:bg-[#3A2919]/80"
                          >
                            Ver <ExternalLinkIcon className="h-2.5 w-2.5" />
                          </a>
                        </div>
                      </div>
                    );
                  })
                )
              ) : (marketRadar?.usTopStocks?.data ?? []).length === 0 ? (
                <p className="py-4 text-center text-xs text-muted">
                  {loadingRadar
                    ? 'Carregando S&P 500 & Nasdaq...'
                    : (marketRadar?.usTopStocks?.error ?? 'Ações americanas indisponíveis no momento.')}
                </p>
              ) : (
                (marketRadar?.usTopStocks?.data ?? []).map((stock) => {
                  const positive = stock.changePercent >= 0;
                  return (
                    <div
                      key={stock.ticker}
                      className="flex items-center justify-between gap-2 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-white/[0.04] text-[10px] font-semibold text-muted tabular">
                          {stock.rank}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-bold text-[var(--text-primary)]">{stock.ticker}</p>
                            <span className="badge border border-white/10 bg-white/[0.04] px-1.5 py-0 text-[9px] text-muted">
                              {stock.exchange}
                            </span>
                          </div>
                          <p className="truncate text-[10px] text-muted">{stock.name}</p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        <div className="text-right tabular">
                          <p className="text-xs font-semibold text-[var(--text-primary)]">
                            {formatUsdNumber(stock.priceUsd)}
                          </p>
                          <p
                            className={cn(
                              'text-[10px] font-medium',
                              positive ? 'text-[#55DDA5]' : 'text-coral-400',
                            )}
                          >
                            {formatSignedPercent(stock.changePercent)}
                          </p>
                        </div>

                        <a
                          href={stock.actionUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 rounded-lg border border-[#FFBE5A]/20 bg-[#2D2014]/75 px-2 py-1 text-[11px] font-semibold text-[var(--text-primary)] transition hover:bg-[#3A2919]/80"
                        >
                          Ver <ExternalLinkIcon className="h-2.5 w-2.5" />
                        </a>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </Surface>

        {/* Coluna Central: Radar de Ativos + Simulador Rápido */}
        <div className="space-y-5 xl:col-span-4">
          {/* Radar de Ativos: FIIs & Top 10 Criptomoedas */}
          <Surface className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">Radar de Ativos</h2>
            <p className="text-xs text-muted">
              Cotações em BRL com acesso rápido para consulta e negociação
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-[#FFBE5A]/20 bg-[#17120D]/80 p-1">
            <button
              type="button"
              onClick={() => setRadarTab('fiis')}
              className={cn(
                'rounded-lg px-3 py-1.5 text-xs font-semibold transition',
                radarTab === 'fiis'
                  ? 'bg-[#2D2014]/75 text-[var(--text-primary)]'
                  : 'text-muted hover:text-[var(--text-primary)]',
              )}
            >
              Fundos Imobiliários
            </button>
            <button
              type="button"
              onClick={() => setRadarTab('crypto')}
              className={cn(
                'rounded-lg px-3 py-1.5 text-xs font-semibold transition',
                radarTab === 'crypto'
                  ? 'bg-[#2D2014]/75 text-[var(--text-primary)]'
                  : 'text-muted hover:text-[var(--text-primary)]',
              )}
            >
              Top 10 Criptomoedas
            </button>
          </div>
        </div>

        <div className="mt-4 max-h-[480px] divide-y divide-emerald-500/10 overflow-y-auto pr-1">
          {radarTab === 'fiis' ? (
            (marketRadar?.fiis.data ?? []).length === 0 ? (
              <p className="py-4 text-xs text-muted">
                {loadingRadar
                  ? 'Carregando cotações de FIIs...'
                  : (marketRadar?.fiis.error ?? 'Nenhum FII disponível no momento.')}
              </p>
            ) : (
              (marketRadar?.fiis.data ?? []).map((fii) => {
                const positive = fii.changePercent >= 0;
                return (
                  <div
                    key={fii.ticker}
                    className="flex flex-wrap items-center justify-between gap-3 py-2.5"
                  >
                    <div className="min-w-[140px]">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[var(--text-primary)]">{fii.ticker}</span>
                        <span className="badge border border-white/10 bg-white/[0.03] text-muted">
                          {fii.segment}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)] tabular">
                        DY est.: {formatPercent(fii.dividendYieldPercent)} a.a.
                      </p>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="text-right tabular">
                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                          {formatBrlNumber(fii.priceBrl)}
                        </p>
                        <p
                          className={cn(
                            'text-[11px] font-medium',
                            positive ? 'text-[#55DDA5]' : 'text-coral-400',
                          )}
                        >
                          {formatSignedPercent(fii.changePercent)}
                        </p>
                      </div>

                      <a
                        href={fii.buyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl border border-[#FFBE5A]/20 bg-[#2D2014]/75 px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[#3A2919]/80"
                      >
                        Comprar / Ver <ExternalLinkIcon className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                );
              })
            )
          ) : (marketRadar?.crypto.data ?? []).length === 0 ? (
            <p className="py-4 text-xs text-muted">
              {loadingRadar
                ? 'Carregando Top 10 criptomoedas...'
                : (marketRadar?.crypto.error ?? 'Cotações de criptomoedas indisponíveis.')}
            </p>
          ) : (
            (marketRadar?.crypto.data ?? []).map((coin) => {
              const positive = coin.change24hPercent >= 0;
              return (
                <div
                  key={`${coin.rank}-${coin.symbol}`}
                  className="flex flex-wrap items-center justify-between gap-3 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-[150px]">
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/[0.04] text-[11px] font-semibold text-muted tabular">
                      #{coin.rank}
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[var(--text-primary)]">{coin.symbol}</p>
                      <p className="text-[11px] text-muted">{coin.name}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right tabular">
                      <p className="text-sm font-semibold text-[var(--text-primary)]">
                        {formatBrlNumber(coin.priceBrl)}
                      </p>
                      <p
                        className={cn(
                          'text-[11px] font-medium',
                          positive ? 'text-[#55DDA5]' : 'text-coral-400',
                        )}
                      >
                        {formatSignedPercent(coin.change24hPercent)} (24h)
                      </p>
                    </div>

                    <a
                      href={coin.buyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl border border-[#FFBE5A]/20 bg-[#2D2014]/75 px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[#3A2919]/80"
                    >
                      Comprar / Ver <ExternalLinkIcon className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </Surface>
        </div>

        {/* Coluna Direita: Consultor IA Multi-Agentes */}
        <Surface className="p-5 xl:col-span-4">
        <div className="flex items-center gap-2">
          <span className="icon-halo flex h-8 w-8 items-center justify-center rounded-xl text-[#55DDA5]">
            <SparkIcon className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Consultor IA Multi-Agentes
            </h2>
            <p className="text-xs text-muted">
              1. Dívidas → 2. Tendência 3M → 3. Estrategista → 4. Revisor
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleRunAdvisor(e)} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="advise-amount" className="field-label">
                Quanto deseja investir?
              </label>
              <MoneyInput
                id="advise-amount"
                value={adviseAmountCents}
                onChange={setAdviseAmountCents}
              />
            </div>

            <div>
              <label htmlFor="advise-goal" className="field-label">
                Objetivo
              </label>
              <select
                id="advise-goal"
                value={adviseGoal}
                onChange={(e) => setAdviseGoal(e.target.value)}
                className="input"
              >
                {GOAL_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="advise-horizon" className="field-label">
                Prazo (meses)
              </label>
              <input
                id="advise-horizon"
                type="number"
                min={1}
                max={360}
                value={adviseHorizon}
                onChange={(e) => setAdviseHorizon(Math.max(1, Number(e.target.value) || 1))}
                className="input tabular"
              />
            </div>
          </div>

          <div>
            <label htmlFor="advise-question" className="field-label">
              Pergunta ou contexto adicional (opcional)
            </label>
            <textarea
              id="advise-question"
              rows={2}
              value={adviseQuestion}
              onChange={(e) => setAdviseQuestion(e.target.value)}
              placeholder="Ex.: Vale a pena investir agora ou devo priorizar as faturas dos cartões?"
              className="input resize-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button type="submit" disabled={advising}>
              <SparkIcon className="h-4 w-4" />
              {advising ? 'Consultando 4 agentes...' : 'Analisar com 4 Agentes'}
            </Button>

            {advising ? (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {AGENT_STEPS.map((step, index) => {
                  const done = index < activeAgentStep;
                  const current = index === activeAgentStep;
                  return (
                    <span
                      key={step}
                      className={cn(
                        'badge border transition',
                        done
                          ? 'border-[#FFBE5A]/20 bg-[#2D2014]/75 text-[#55DDA5]'
                          : current
                            ? 'border-gold-400/40 bg-gold-400/10 text-gold-300 animate-pulse'
                            : 'border-white/10 bg-white/[0.02] text-muted',
                      )}
                    >
                      {done ? <CheckIcon className="h-3 w-3" /> : null}
                      {step}
                    </span>
                  );
                })}
              </div>
            ) : null}
          </div>
        </form>

        {/* Parecer e Alertas */}
        {insight ? (
          <div className="mt-6 space-y-4 border-t border-[#FFBE5A]/20 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {insight.vetoedVolatile ? (
                  <span className="badge border border-coral-400/40 bg-coral-500/15 text-[#F47791]">
                    <ShieldAlertIcon className="h-3 w-3" />
                    Ativos voláteis vetados pelo Revisor
                  </span>
                ) : (
                  <span className="badge border border-[#FFBE5A]/20 bg-[#2D2014]/75 text-[var(--text-primary)]">
                    <CheckIcon className="h-3 w-3" />
                    Adequação aprovada
                  </span>
                )}
                <span className="badge border border-white/10 bg-white/[0.04] text-muted tabular">
                  Aporte seguro: {formatBRL(insight.safeAmountCents)}
                </span>
              </div>

              <span className="text-[11px] text-muted">
                Modelo: {insight.modelUsed}
              </span>
            </div>

            {insight.debtAlerts.length > 0 ? (
              <div className="space-y-2 rounded-2xl border border-gold-400/25 bg-gold-400/[0.06] p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-gold-300">
                  <ShieldAlertIcon className="h-4 w-4" />
                  Alertas de Organização de Dívidas &amp; Fluxo
                </p>
                <ul className="space-y-1 text-xs text-[var(--text-primary)]/90">
                  {insight.debtAlerts.map((alert) => (
                    <li key={alert}>• {alert}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* Resumo Trimestral (3M) */}
            {insight.quarterlyTrend && insight.quarterlyTrend.items.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {insight.quarterlyTrend.items.map((item) => {
                  const pos = item.change3mPercent >= 0;
                  return (
                    <span
                      key={item.symbol}
                      className="badge border border-white/10 bg-white/[0.03] text-[10px] tabular"
                    >
                      <span className="text-muted">{item.label} (3M):</span>
                      <span className={pos ? 'text-[#55DDA5]' : 'text-coral-400'}>
                        {formatSignedPercent(item.change3mPercent)}
                      </span>
                    </span>
                  );
                })}
              </div>
            ) : null}

            {/* Tabs dos 4 Agentes */}
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'review' as const, label: '4. Parecer Final' },
                { id: 'agent1' as const, label: '1. Dívidas & Fluxo' },
                { id: 'trend' as const, label: '2. Tendência 3M' },
                { id: 'agent2' as const, label: '3. Estrategista' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveAgentTab(tab.id)}
                  className={cn(
                    'rounded-xl px-3 py-1.5 text-xs font-medium transition',
                    activeAgentTab === tab.id
                      ? 'bg-[#2D2014]/75 text-[var(--text-primary)] ring-1 ring-[#E3D9CC]/40'
                      : 'bg-white/[0.03] text-muted hover:text-[var(--text-primary)]',
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="rounded-2xl border border-[#FFBE5A]/20 bg-[#2D2014]/75 p-4 text-sm leading-relaxed text-[var(--text-primary)] whitespace-pre-line">
              {activeAgentTab === 'review'
                ? insight.agent3Review
                : activeAgentTab === 'agent1'
                  ? insight.agent1Diagnosis
                  : activeAgentTab === 'trend'
                    ? (insight.agentTrend3m || 'Análise trimestral não registrada neste parecer.')
                    : insight.agent2Strategy}
            </div>
          </div>
        ) : null}
      </Surface>

      {/* Simulador Panorâmico Full-Width no Rodapé */}
      <Surface className="p-5 xl:col-span-12">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="icon-halo flex h-8 w-8 items-center justify-center rounded-xl text-[#55DDA5]">
              <TrendingUpIcon className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Simulador Panorâmico: Renda Fixa vs Tesouro Selic vs Poupança vs FIIs
              </h2>
              <p className="text-xs text-muted">
                Comparativo líquido em tempo real com IR regressivo, ganho real vs IPCA e curva de evolução
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="badge border border-white/10 bg-white/[0.04] text-mint-200 tabular">
              CDI: {formatPercent(cdiAnnual)} a.a.
            </span>
            <span className="badge border border-white/10 bg-white/[0.04] text-mint-200 tabular">
              Selic: {formatPercent(selicAnnual)} a.a.
            </span>
            <span className="badge border border-white/10 bg-white/[0.04] text-[#55DDA5] tabular">
              DY médio FIIs: {formatPercent(fiiAvgDyPercent)} a.a.
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Controles à Esquerda */}
          <div className="space-y-4 lg:col-span-4">
            <div>
              <label htmlFor="sim-initial" className="field-label">
                Aporte inicial
              </label>
              <MoneyInput
                id="sim-initial"
                value={simInitialCents}
                onChange={setSimInitialCents}
              />
              <input
                type="range"
                aria-label="Slider de aporte inicial"
                min={1000}
                max={5000000}
                step={5000}
                value={Math.min(simInitialCents, 5000000)}
                onChange={(e) => setSimInitialCents(Number(e.target.value))}
                className="mt-2 w-full accent-[#E3D9CC]"
              />
            </div>

            <div>
              <label htmlFor="sim-monthly" className="field-label">
                Aporte mensal (opcional)
              </label>
              <MoneyInput
                id="sim-monthly"
                value={simMonthlyCents}
                onChange={setSimMonthlyCents}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[0, 20000, 50000, 100000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSimMonthlyCents(preset)}
                    className={cn(
                      'rounded-lg border px-2 py-1 text-[11px] tabular transition',
                      simMonthlyCents === preset
                        ? 'border-[#FFBE5A]/20 bg-[#2D2014]/75 text-[#55DDA5]'
                        : 'border-white/10 bg-white/[0.02] text-muted hover:text-[var(--text-primary)]',
                    )}
                  >
                    {preset === 0 ? 'Único' : formatBRL(preset)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="sim-months" className="field-label mb-0">
                  Prazo
                </label>
                <span className="text-sm font-semibold text-[var(--text-primary)] tabular">
                  {simMonths} {simMonths === 1 ? 'mês' : 'meses'}
                </span>
              </div>
              <input
                id="sim-months"
                type="range"
                min={1}
                max={60}
                value={simMonths}
                onChange={(e) => setSimMonths(Number(e.target.value))}
                className="mt-2 w-full accent-[#E3D9CC]"
              />
              <div className="mt-3 flex justify-between gap-2 text-[11px] text-muted">
                <label className="flex items-center gap-1">
                  CDB %CDI:
                  <input
                    type="number"
                    min={80}
                    max={150}
                    value={cdbPct}
                    onChange={(e) => setCdbPct(Math.max(50, Number(e.target.value) || 100))}
                    className="w-14 rounded-lg border border-[#FFBE5A]/20 bg-[#17120D]/80 px-1.5 py-0.5 text-right text-xs text-[var(--text-primary)] tabular"
                  />
                </label>
                <label className="flex items-center gap-1">
                  LCI %CDI:
                  <input
                    type="number"
                    min={70}
                    max={120}
                    value={lciPct}
                    onChange={(e) => setLciPct(Math.max(50, Number(e.target.value) || 90))}
                    className="w-14 rounded-lg border border-[#FFBE5A]/20 bg-[#17120D]/80 px-1.5 py-0.5 text-right text-xs text-[var(--text-primary)] tabular"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* 5 Cards + Curva SVG à Direita */}
          <div className="space-y-4 lg:col-span-8">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              {[
                {
                  key: 'cdb',
                  title: `CDB ${cdbPct}%`,
                  subtitle: `IR ${simulation.cdb.irRatePercent}%`,
                  color: '#34D399',
                  href: 'https://statusinvest.com.br/renda-fixa',
                  data: simulation.cdb,
                },
                {
                  key: 'lci',
                  title: `LCI ${lciPct}%`,
                  subtitle: 'Isento IR',
                  color: '#6EE7B7',
                  href: 'https://statusinvest.com.br/renda-fixa',
                  data: simulation.lci,
                },
                {
                  key: 'tesouro',
                  title: 'Tesouro Selic',
                  subtitle: `IR ${simulation.tesouroSelic.irRatePercent}%`,
                  color: '#FBBF24',
                  href: 'https://www.tesourodireto.com.br/titulos/precos-e-taxas.htm',
                  data: simulation.tesouroSelic,
                },
                {
                  key: 'poupanca',
                  title: 'Poupança',
                  subtitle: 'Isento IR',
                  color: '#FB7185',
                  href: 'https://www.tesourodireto.com.br/titulos/precos-e-taxas.htm',
                  data: simulation.poupanca,
                },
                {
                  key: 'fii',
                  title: 'Cesta FIIs',
                  subtitle: `DY ${formatPercent(fiiAvgDyPercent, 1)}`,
                  color: '#38BDF8',
                  href: 'https://statusinvest.com.br/fundos-imobiliarios',
                  data: simulation.fiiBasket,
                },
              ].map((item) => {
                const isBest = item.data.netFinalCents === simulation.bestNet;
                return (
                  <a
                    key={item.key}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      'group flex flex-col justify-between rounded-2xl border p-3 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#FFB52E]/45 hover:bg-[#3A2919]/80 hover:shadow-[inset_0_1px_0_rgba(227,217,204,0.08)]',
                      isBest
                        ? 'border-[#FFBE5A]/20 bg-gradient-to-r from-[#FFB52E] to-[#F59E0B]/[0.08] shadow-[0_0_24px_-12px_rgba(255,255,255,0.18)]'
                        : 'border-[#FFBE5A]/20 bg-[#2D2014]/75',
                    )}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: item.color }}
                          />
                          {item.title}
                        </span>
                        <span className="text-[10px] text-muted">{item.subtitle}</span>
                      </div>

                      <p className="mt-2 text-base font-bold text-[var(--text-primary)] tabular">
                        {formatBRL(item.data.netFinalCents)}
                      </p>

                      <div className="mt-1.5 space-y-0.5 text-[10px] text-muted tabular">
                        <div className="flex justify-between">
                          <span>Lucro</span>
                          <span className="text-[#55DDA5]">
                            +{formatBRL(item.data.netProfitCents)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>Real IPCA</span>
                          <span
                            className={
                              item.data.realReturnVsIpcaPercent >= 0
                                ? 'text-[#55DDA5]'
                                : 'text-[#F47791]'
                            }
                          >
                            {item.data.realReturnVsIpcaPercent >= 0 ? '+' : ''}
                            {formatPercent(item.data.realReturnVsIpcaPercent)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between border-t border-[#FFBE5A]/20 pt-2 text-[10px] font-semibold text-[var(--text-muted)] group-hover:text-[var(--text-primary)]">
                      <span>Acessar / Investir</span>
                      <ExternalLinkIcon className="h-3 w-3" />
                    </div>
                  </a>
                );
              })}
            </div>

            {/* Gráfico Comparativo Minimalista em SVG Puro */}
            {(() => {
              const pts = simulation.series;
              if (pts.length < 2) return null;
              const width = 640;
              const height = 150;
              const padX = 12;
              const padY = 14;
              const allValues = pts.flatMap((p) => [
                p.cdbCents,
                p.lciLcaCents,
                p.tesouroSelicCents,
                p.poupancaCents,
                p.fiiBasketCents,
              ]);
              const minVal = Math.min(...allValues);
              const maxVal = Math.max(...allValues);
              const range = Math.max(1, maxVal - minVal);

              const toPath = (pick: (p: (typeof pts)[number]) => number) =>
                pts
                  .map((p, idx) => {
                    const x = padX + (idx / (pts.length - 1)) * (width - padX * 2);
                    const y = height - padY - ((pick(p) - minVal) / range) * (height - padY * 2);
                    return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
                  })
                  .join(' ');

              const lines = [
                { id: 'cdb', label: 'CDB', color: '#34D399', d: toPath((p) => p.cdbCents) },
                { id: 'lci', label: 'LCI/LCA', color: '#6EE7B7', d: toPath((p) => p.lciLcaCents) },
                { id: 'tesouro', label: 'Tesouro Selic', color: '#FBBF24', d: toPath((p) => p.tesouroSelicCents) },
                { id: 'poupanca', label: 'Poupança', color: '#FB7185', d: toPath((p) => p.poupancaCents) },
                { id: 'fii', label: 'FIIs (DY)', color: '#38BDF8', d: toPath((p) => p.fiiBasketCents) },
              ];

              return (
                <div className="rounded-2xl border border-[#FFBE5A]/20 bg-[#2D2014]/75 p-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                    <span>Curva de evolução líquida ({simMonths} meses)</span>
                    <div className="flex flex-wrap items-center gap-3">
                      {lines.map((l) => (
                        <span key={l.id} className="inline-flex items-center gap-1">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: l.color }}
                          />
                          {l.label}
                        </span>
                      ))}
                    </div>
                  </div>
                  <svg
                    viewBox={`0 0 ${width} ${height}`}
                    className="h-36 w-full overflow-visible"
                    role="img"
                    aria-label="Curva comparativa de evolução líquida dos investimentos"
                  >
                    <line
                      x1={padX}
                      y1={height - padY}
                      x2={width - padX}
                      y2={height - padY}
                      stroke="rgba(52,211,153,0.14)"
                      strokeDasharray="3 3"
                    />
                    <line
                      x1={padX}
                      y1={padY}
                      x2={width - padX}
                      y2={padY}
                      stroke="rgba(52,211,153,0.14)"
                      strokeDasharray="3 3"
                    />
                    {lines.map((l) => (
                      <path
                        key={l.id}
                        d={l.d}
                        fill="none"
                        stroke={l.color}
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ))}
                  </svg>
                  <div className="mt-1 flex justify-between text-[10px] text-muted tabular">
                    <span>Mês 0: {formatBRL(simInitialCents)}</span>
                    <span>
                      Mês {simMonths}: {formatBRL(simulation.bestNet)} (melhor)
                    </span>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      </Surface>
      </div>
    </div>
  );
}
