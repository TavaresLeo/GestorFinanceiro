import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

type ToastTone = 'success' | 'error' | 'info';

type Toast = {
  id: number;
  message: string;
  tone: ToastTone;
};

type ToastValue = {
  show: (message: string, tone?: ToastTone) => void;
};

const ToastContext = createContext<ToastValue | null>(null);

const TONE_STYLES: Record<ToastTone, string> = {
  success: 'border-[#FFBE5A]/20 bg-[#2D2014]/75 text-[var(--text-primary)]',
  error: 'border-coral-400/30 bg-[#1A0F12]/95 text-[#F47791]',
  info: 'border-[#FFBE5A]/20 bg-[#2D2014]/75 text-mint-200',
};

const TONE_DOT: Record<ToastTone, string> = {
  success: 'bg-gradient-to-r from-[#FFB52E] to-[#F59E0B] shadow-[0_0_10px_rgba(255,255,255,0.18)]',
  error: 'bg-coral-400 shadow-[0_0_10px_rgba(251,113,133,0.9)]',
  info: 'bg-gold-400 shadow-[0_0_10px_rgba(251,191,36,0.9)]',
};

/** Feedback imediato e efêmero para cada ação (criar, importar, pagar...). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const show = useCallback((message: string, tone: ToastTone = 'info') => {
    const id = nextId.current++;
    setToasts((current) => [...current, { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, 4200);
  }, []);

  const value = useMemo<ToastValue>(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-28 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-8">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={cn(
              'animate-toast-in pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium shadow-glass backdrop-blur-md',
              TONE_STYLES[toast.tone],
            )}
          >
            <span className={cn('mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full', TONE_DOT[toast.tone])} />
            <span className="leading-snug">{toast.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast precisa estar dentro de <ToastProvider>.');
  return context;
}
