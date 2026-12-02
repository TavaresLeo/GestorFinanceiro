import { useState } from 'react';
import { formatBRL } from '../../lib/money';
import { monthLabel, monthLabelShort } from '../../lib/dates';
import { cn } from '../../lib/cn';
import type { EvolutionPoint } from '../../types/api';

/* Geometria do SVG em unidades de viewBox (escala junto com a largura). */
const WIDTH = 360;
const HEIGHT = 176;
const PADDING_X = 8;
const TOP = 14;
const BASELINE_Y = 132;
const CHART_HEIGHT = BASELINE_Y - TOP;
const BAR_WIDTH = 13;
const BAR_GAP = 4;
const GRID_LEVELS = [0.25, 0.5, 0.75, 1];

/** '2026-06' => "Jun" (o nome completo fica no card de detalhe). */
function tickLabel(month: string): string {
  const short = monthLabelShort(month).split('/')[0] ?? month;
  return short.charAt(0).toUpperCase() + short.slice(1);
}

function Metric({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-wide text-muted/70">{label}</p>
      <p className={cn('tabular mt-0.5 text-sm font-medium', tone)}>{formatBRL(value)}</p>
    </div>
  );
}

/**
 * Barras agrupadas (entradas × saídas totais) desenhadas em SVG puro, com
 * gradientes esmeralda/coral e cantos arredondados. Toque/clique/hover em um
 * mês atualiza o card de detalhe — a seleção não depende de :hover.
 */
export function EvolutionChart({ series }: { series: EvolutionPoint[] }) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  if (series.length === 0) {
    return <p className="py-6 text-center text-sm text-muted">Sem dados para exibir.</p>;
  }

  const activeIndex = Math.min(selectedIndex ?? series.length - 1, series.length - 1);
  const active = series[activeIndex] ?? series[series.length - 1];
  if (!active) return null;

  const maxValue = Math.max(
    1,
    ...series.map((point) => Math.max(point.incomeCents, point.totalExpenseCents)),
  );
  const slotWidth = (WIDTH - PADDING_X * 2) / series.length;
  const pairWidth = BAR_WIDTH * 2 + BAR_GAP;
  const heightFor = (cents: number) => (cents / maxValue) * CHART_HEIGHT;

  return (
    <div>
      <div className="mb-3 flex items-center gap-4 text-[10px] uppercase tracking-wide text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-gradient-to-b from-emerald-300 to-emerald-500 shadow-[0_0_8px_rgba(255,255,255,0.18)]" />
          Entradas
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-gradient-to-b from-coral-400 to-coral-500 shadow-[0_0_8px_rgba(251,113,133,0.6)]" />
          Saídas totais
        </span>
      </div>

      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-auto w-full select-none"
        role="img"
        aria-label="Evolução de entradas e saídas nos últimos meses"
      >
        <defs>
          <linearGradient id="evolution-income" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6EE7B7" />
            <stop offset="100%" stopColor="#C59B27" stopOpacity="0.7" />
          </linearGradient>
          <linearGradient id="evolution-expense" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FB7185" />
            <stop offset="100%" stopColor="#F43F5E" stopOpacity="0.65" />
          </linearGradient>
        </defs>

        {/* Linhas de referência */}
        {GRID_LEVELS.map((level) => {
          const y = BASELINE_Y - level * CHART_HEIGHT;
          return (
            <line
              key={level}
              x1={PADDING_X}
              x2={WIDTH - PADDING_X}
              y1={y}
              y2={y}
              stroke="rgba(255,255,255,0.18)"
              strokeWidth={1}
              strokeDasharray="2 4"
            />
          );
        })}
        <line
          x1={PADDING_X}
          x2={WIDTH - PADDING_X}
          y1={BASELINE_Y}
          y2={BASELINE_Y}
          stroke="rgba(255,255,255,0.18)"
          strokeWidth={1}
        />

        {series.map((point, index) => {
          const isActive = index === activeIndex;
          const center = PADDING_X + slotWidth * (index + 0.5);
          const startX = center - pairWidth / 2;
          const incomeHeight = heightFor(point.incomeCents);
          const expenseHeight = heightFor(point.totalExpenseCents);

          return (
            <g key={point.month}>
              {isActive ? (
                <rect
                  x={PADDING_X + slotWidth * index + 1}
                  y={TOP - 4}
                  width={slotWidth - 2}
                  height={CHART_HEIGHT + 8}
                  rx={8}
                  className="fill-white/[0.035] transition-all duration-300"
                />
              ) : null}

              <rect
                x={startX}
                y={BASELINE_Y - incomeHeight}
                width={BAR_WIDTH}
                height={Math.max(incomeHeight, point.incomeCents > 0 ? 2 : 0)}
                rx={6}
                fill="url(#evolution-income)"
                className={cn(
                  'transition-all duration-300',
                  isActive ? 'opacity-100' : 'opacity-55',
                )}
              />
              <rect
                x={startX + BAR_WIDTH + BAR_GAP}
                y={BASELINE_Y - expenseHeight}
                width={BAR_WIDTH}
                height={Math.max(expenseHeight, point.totalExpenseCents > 0 ? 2 : 0)}
                rx={6}
                fill="url(#evolution-expense)"
                className={cn(
                  'transition-all duration-300',
                  isActive ? 'opacity-100' : 'opacity-55',
                )}
              />

              <text
                x={center}
                y={BASELINE_Y + 20}
                textAnchor="middle"
                fontSize={10}
                className={cn('tabular', isActive ? 'fill-mint-100' : 'fill-muted')}
              >
                {tickLabel(point.month)}
              </text>

              {/* Área de toque de toda a coluna (celular e desktop) */}
              <rect
                x={PADDING_X + slotWidth * index}
                y={TOP}
                width={slotWidth}
                height={CHART_HEIGHT + 12}
                fill="transparent"
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label={`${monthLabel(point.month)}: entradas ${formatBRL(point.incomeCents)}, saídas ${formatBRL(point.totalExpenseCents)}`}
                onPointerEnter={() => setSelectedIndex(index)}
                onPointerDown={() => setSelectedIndex(index)}
                onFocus={() => setSelectedIndex(index)}
              />
            </g>
          );
        })}
      </svg>

      <div className="glass-soft mt-2 grid grid-cols-2 gap-x-4 gap-y-3 p-3.5">
        <div className="col-span-2 flex items-baseline justify-between border-b border-[#E3D9CC]/35/[0.08] pb-2">
          <span className="text-xs font-semibold text-[var(--text-primary)]">{monthLabel(active.month)}</span>
          <span
            className={cn(
              'tabular text-xs font-semibold',
              active.netBalanceCents >= 0 ? 'text-[var(--text-primary)]' : 'text-[#F47791]',
            )}
          >
            saldo {formatBRL(active.netBalanceCents)}
          </span>
        </div>
        <Metric label="Entradas" value={active.incomeCents} tone="text-[var(--text-primary)]" />
        <Metric label="Saídas gerais" value={active.generalExpenseCents} tone="text-[var(--text-primary)]" />
        <Metric label="Cartões" value={active.cardsExpenseCents} tone="text-[var(--text-primary)]" />
        <Metric label="Saídas totais" value={active.totalExpenseCents} tone="text-[#F47791]" />
      </div>
    </div>
  );
}
