import { useEffect, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { errorMessage, isServerOnline, subscribeServerOnline } from '../services/api';
import { PinPad } from '../components/auth/PinPad';
import { ClockIcon, ShieldIcon } from '../components/ui/icons';

/** Tela de bloqueio: experiência de cofre digital com suporte a desbloqueio offline local. */
export function LockPage() {
  const { login, canUnlockOffline } = useAuth();
  const [digits, setDigits] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [online, setOnline] = useState<boolean>(() => isServerOnline() && navigator.onLine);

  useEffect(() => {
    const syncState = () => setOnline(isServerOnline() && navigator.onLine);
    const unsubscribe = subscribeServerOnline(syncState);
    window.addEventListener('online', syncState);
    window.addEventListener('offline', syncState);
    return () => {
      unsubscribe();
      window.removeEventListener('online', syncState);
      window.removeEventListener('offline', syncState);
    };
  }, []);

  function appendDigit(digit: string) {
    setError(null);
    setDigits((current) => (current.length >= 6 ? current : `${current}${digit}`));
  }

  function backspace() {
    setError(null);
    setDigits((current) => current.slice(0, -1));
  }

  async function submit() {
    if (digits.length < 4 || submitting) return;

    setSubmitting(true);
    setError(null);
    try {
      await login(digits);
    } catch (caught) {
      setError(errorMessage(caught));
      setDigits('');
      setShakeKey((value) => value + 1);
    } finally {
      setSubmitting(false);
    }
  }

  // Teclado físico (desktop)
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (/^\d$/.test(event.key)) {
        appendDigit(event.key);
        return;
      }
      if (event.key === 'Backspace') {
        event.preventDefault();
        backspace();
        return;
      }
      if (event.key === 'Enter') {
        void submit();
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const showOfflineBadge = !online && canUnlockOffline;

  return (
    <div className="relative flex min-h-full flex-col items-center justify-center overflow-hidden px-6 py-12">
      {/* Aura esmeralda do cofre */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-[#FFB52E]/12 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(circle_at_50%_0%,rgba(255,181,46,0.14),transparent_70%)]"
      />

      <div className="relative flex flex-col items-center">
        <div className="animate-halo absolute -inset-6 rounded-full bg-[#FFB52E]/10 blur-2xl" aria-hidden="true" />
        <div className="relative mb-6 flex h-24 w-24 items-center justify-center rounded-full border border-[#FFBE5A]/30 bg-[#2D2014]/75 shadow-[0_8px_32px_rgba(0,0,0,0.45),0_0_48px_-12px_rgba(255,181,46,0.45)] backdrop-blur-md">
          <span className="absolute inset-2 rounded-full border border-[#FFBE5A]/20" aria-hidden="true" />
          <ShieldIcon className="h-9 w-9 text-[#FFB52E]" strokeWidth={1.4} />
        </div>

        <p className="text-[9px] uppercase tracking-[0.34em] text-[#FFD580]/80">Cofre digital</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#F5F0E8]">Finanças</h1>
        <p className="mt-1 text-sm text-[#A9A198]">Digite seu PIN para desbloquear</p>

        {showOfflineBadge ? (
          <span className="badge mt-3 border border-gold-400/25 bg-gold-400/10 px-2.5 py-1 text-[11px] text-gold-300">
            <ClockIcon className="h-3.5 w-3.5 text-gold-400" />
            Servidor offline · PIN verificado localmente
          </span>
        ) : null}
      </div>

      <div className="relative mt-9 flex w-full justify-center">
        <PinPad
          value={digits}
          onDigit={appendDigit}
          onBackspace={backspace}
          onSubmit={() => void submit()}
          submitting={submitting}
          error={error}
          shakeKey={shakeKey}
        />
      </div>

      <p className="relative mt-10 max-w-xs text-center text-[11px] leading-relaxed text-muted/70">
        {showOfflineBadge
          ? 'Modo offline ativo. Suas alterações serão sincronizadas quando o servidor local voltar.'
          : 'Seus dados ficam apenas neste computador. O PIN é conferido no servidor local.'}
      </p>
    </div>
  );
}
