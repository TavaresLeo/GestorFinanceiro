import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { addMonths, currentMonth } from '../lib/dates';

type MonthValue = {
  /** Mês selecionado no formato 'YYYY-MM'. */
  month: string;
  /** Mês real de hoje, para o atalho "voltar ao mês atual". */
  isCurrentMonth: boolean;
  goPrevious: () => void;
  goNext: () => void;
  goCurrent: () => void;
};

const MonthContext = createContext<MonthValue | null>(null);

/** Seletor global de mês: uma fonte de verdade para Dashboard, Cartões e Relatório. */
export function MonthProvider({ children }: { children: ReactNode }) {
  const [month, setMonth] = useState<string>(() => currentMonth());

  const goPrevious = useCallback(() => setMonth((value) => addMonths(value, -1)), []);
  const goNext = useCallback(() => setMonth((value) => addMonths(value, 1)), []);
  const goCurrent = useCallback(() => setMonth(currentMonth()), []);

  const value = useMemo<MonthValue>(
    () => ({
      month,
      isCurrentMonth: month === currentMonth(),
      goPrevious,
      goNext,
      goCurrent,
    }),
    [month, goPrevious, goNext, goCurrent],
  );

  return <MonthContext.Provider value={value}>{children}</MonthContext.Provider>;
}

export function useMonth(): MonthValue {
  const context = useContext(MonthContext);
  if (!context) throw new Error('useMonth precisa estar dentro de <MonthProvider>.');
  return context;
}
