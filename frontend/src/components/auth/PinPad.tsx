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
                  ? 'scale-110 border-white bg-gradient-to-r from-[#FFB52E] to-[#F59E0B] shadow-[0_0_14px_rgba(255,255,255,0.45)]'
                  : error
                    ? 'border-coral-400/70 bg-coral-500/10'
                    : current
                      ? 'border-[#E3D9CC]/60 bg-[#E3D9CC]/15'
                      : 'border-[#FFBE5A]/20 bg-[#17120D]/80',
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
            className="flex h-16 w-16 items-center justify-center rounded-full border border-[#FFBE5A]/20 bg-[#2D2014]/75 text-2xl font-light text-[var(--text-primary)] backdrop-blur-md transition duration-150 hover:border-[#FFB52E]/45 hover:bg-[#3A2919]/80 active:scale-95"
          >
            {digit}
          </button>
        ))}

        <button
          type="button"
          onClick={onBackspace}
          aria-label="Apagar dígito"
          disabled={value.length === 0}
          className="flex h-16 w-16 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[#2D2014]/75 hover:text-[var(--text-primary)] active:scale-95 disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <BackspaceIcon className="h-6 w-6" />
        </button>

        <button
          type="button"
          onClick={() => onDigit('0')}
          className="flex h-16 w-16 items-center justify-center rounded-full border border-[#FFBE5A]/20 bg-[#2D2014]/75 text-2xl font-light text-[var(--text-primary)] backdrop-blur-md transition duration-150 hover:border-[#FFB52E]/45 hover:bg-[#3A2919]/80 active:scale-95"
        >
          0
        </button>

        <button
          type="button"
          onClick={onSubmit}
          disabled={!canSubmit}
          aria-label="Entrar"
          className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-r from-[#FFB52E] to-[#F59E0B] font-semibold text-[#0B0907] shadow-[0_6px_24px_rgba(0,0,0,0.35)] transition duration-150 hover:opacity-90 active:scale-95 disabled:bg-[#17120D]/80 disabled:text-[var(--text-muted)] disabled:shadow-none"
        >
          {submitting ? <span className="text-xs">…</span> : <ChevronRightIcon className="h-6 w-6" />}
        </button>
      </div>

      <p className="mt-4 text-center text-[11px] text-muted/60">PIN de 4 a 6 dígitos</p>
    </div>
  );
}
