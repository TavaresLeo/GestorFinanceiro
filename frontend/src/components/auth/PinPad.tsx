import { cn } from '../../lib/cn';
import { BackspaceIcon, ChevronRightIcon } from '../ui/icons';

const MAX_DIGITS = 6;

type PinPadProps = {
  value: string;
  onDigit: (digit: string) => void;
  onBackspace: () => void;
  onSubmit: () => void;
  submitting: boolean;
  error: string | null;
  shakeKey: number;
};

/** Teclado numérico circular e translúcido, pensado para o polegar no celular. */
export function PinPad({
  value,
  onDigit,
  onBackspace,
  onSubmit,
  submitting,
  error,
  shakeKey,
}: PinPadProps) {
  const canSubmit = value.length >= 4 && !submitting;

  return (
    <div className="w-full max-w-[19rem]">
      <div key={shakeKey} className={cn('flex justify-center gap-3.5', error && 'animate-shake')}>
        {Array.from({ length: MAX_DIGITS }, (_, index) => {
          const filled = index < value.length;
          const current = index === value.length;

          return (
            <span
              key={index}
              className={cn(
                'h-3 w-3 rounded-full border transition-all duration-200',
                filled
                  ? 'scale-110 border-emerald-300 bg-emerald-400 shadow-[0_0_14px_rgba(52,211,153,0.9)]'
                  : error
                    ? 'border-coral-400/70 bg-coral-500/10'
                    : current
                      ? 'border-emerald-400/70 bg-emerald-400/10'
                      : 'border-white/15 bg-white/[0.03]',
              )}
            />
          );
        })}
      </div>

      <p className="mt-3 h-5 text-center text-xs font-medium text-coral-400" role="alert">
        {error ?? ''}
      </p>

      <div className="mt-2 grid grid-cols-3 justify-items-center gap-x-4 gap-y-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
          <button
            key={digit}
            type="button"
            onClick={() => onDigit(digit)}
            className="flex h-16 w-16 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-2xl font-light text-mint-50 backdrop-blur transition duration-150 hover:border-emerald-400/30 hover:bg-emerald-500/15 active:scale-95 active:bg-emerald-500/20"
          >
            {digit}
          </button>
        ))}

        <button
          type="button"
          onClick={onBackspace}
          aria-label="Apagar dígito"
          disabled={value.length === 0}
          className="flex h-16 w-16 items-center justify-center rounded-full text-muted transition hover:bg-emerald-500/10 hover:text-mint-100 active:scale-95 disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <BackspaceIcon className="h-6 w-6" />
        </button>

        <button
          type="button"
          onClick={() => onDigit('0')}
          className="flex h-16 w-16 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-2xl font-light text-mint-50 backdrop-blur transition duration-150 hover:border-emerald-400/30 hover:bg-emerald-500/15 active:scale-95 active:bg-emerald-500/20"
        >
          0
        </button>

        <button
          type="button"
          onClick={onSubmit}
          disabled={!canSubmit}
          aria-label="Entrar"
          className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500 font-semibold text-emerald-950 shadow-[0_0_32px_-8px_rgba(52,211,153,0.85)] transition duration-150 hover:bg-emerald-400 active:scale-95 disabled:bg-white/[0.04] disabled:text-muted/50 disabled:shadow-none"
        >
          {submitting ? <span className="text-xs">…</span> : <ChevronRightIcon className="h-6 w-6" />}
        </button>
      </div>

      <p className="mt-4 text-center text-[11px] text-muted/60">PIN de 4 a 6 dígitos</p>
    </div>
  );
}
