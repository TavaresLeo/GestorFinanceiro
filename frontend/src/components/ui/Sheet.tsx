import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { CloseIcon } from './icons';

type SheetProps = {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
};

/**
 * Bottom sheet no mobile, diálogo centralizado no desktop.
 * Esc e clique no fundo fecham; o scroll do body é travado enquanto aberto.
 */
export function Sheet({ open, title, subtitle, onClose, children }: SheetProps) {
  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div
        className="animate-fade-in absolute inset-0 bg-black/70 backdrop-blur-md"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="animate-sheet-in relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[2rem] border border-emerald-500/15 bg-[#0B1916]/95 p-5 pb-8 shadow-2xl shadow-black/60 backdrop-blur-xl sm:rounded-[1.75rem] sm:pb-5"
      >
        {/* Alça superior (mobile) */}
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-emerald-500/30 sm:hidden" />

        <header className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-mint-50">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-xs text-muted">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-full border border-white/10 bg-white/[0.03] p-2 text-muted transition hover:border-emerald-400/30 hover:bg-emerald-500/10 hover:text-mint-100"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </header>

        {children}
      </div>
    </div>
  );
}
