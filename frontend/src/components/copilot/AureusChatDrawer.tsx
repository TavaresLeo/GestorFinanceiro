import { Fragment, useEffect, useRef, useState } from 'react';
import { useToast } from '../../hooks/useToast';
import { cn } from '../../lib/cn';
import { errorMessage } from '../../services/api';
import { copilotService } from '../../services/copilot.service';
import type { CopilotMessage } from '../../types/api';
import { Button } from '../ui/Button';
import { GlobeIcon, SparkIcon, TrashIcon } from '../ui/icons';

const QUICK_PROMPTS = [
  'Tenho uma loja: como investir sem misturar PF e PJ?',
  'Como pagar menos IR legalmente nos investimentos?',
  'Como funciona investir nos EUA / exterior?',
  'Vale a pena LCI/LCA ou Tesouro Selic hoje?',
] as const;

function renderFormattedInline(text: string) {
  const tokenRegex = /(\[[^\]]+\]\(https:\/\/[^\s)]+\)|\*\*[^*]+\*\*)/g;
  const parts = text.split(tokenRegex);
  return parts.map((part, idx) => {
    const linkMatch = part.match(/^\[([^\]]+)\]\((https:\/\/[^\s)]+)\)$/);
    if (linkMatch) {
      return (
        <a
          key={idx}
          href={linkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[var(--text-primary)] underline decoration-[#E3D9CC]/50 underline-offset-2 transition hover:opacity-80"
        >
          {linkMatch[1]}
        </a>
      );
    }
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-[var(--text-primary)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function FormattedMessage({ content }: { content: string }) {
  const lines = content.split('\n');
  return (
    <div className="space-y-1.5 text-xs leading-relaxed">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;

        const isWarning = trimmed.startsWith('⚠️');
        const isBullet = trimmed.startsWith('•') || trimmed.startsWith('- ');

        if (isWarning) {
          return (
            <div
              key={idx}
              className="rounded-xl border border-coral-400/35 bg-coral-500/10 px-2.5 py-2 text-coral-200"
            >
              {renderFormattedInline(trimmed)}
            </div>
          );
        }

        if (isBullet) {
          return (
            <p key={idx} className="pl-2 text-[#F5F0E8]/95">
              {renderFormattedInline(trimmed)}
            </p>
          );
        }

        return (
          <p key={idx} className="text-[#F5F0E8]/95">
            {renderFormattedInline(trimmed)}
          </p>
        );
      })}
    </div>
  );
}

export function AureusChatDrawer() {
  const { show } = useToast();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<CopilotMessage[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoadingHistory(true);
    copilotService
      .getHistory(controller.signal)
      .then((res) => setMessages(res.messages))
      .catch((err) => {
        if (!controller.signal.aborted) {
          show(errorMessage(err), 'error');
        }
      })
      .finally(() => setLoadingHistory(false));
    return () => controller.abort();
  }, [open, show]);

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, sending, open]);

  async function handleSend(textOverride?: string) {
    const text = (textOverride ?? draft).trim();
    if (!text || sending) return;

    if (!textOverride) setDraft('');
    const optimisticId = -Date.now();
    const optimisticUser: CopilotMessage = {
      id: optimisticId,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setSending(true);

    try {
      const res = await copilotService.sendMessage(text);
      const assistantWithSources: CopilotMessage = {
        ...res.assistantMessage,
        webSources: res.webSources,
      };
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticId),
        res.userMessage,
        assistantWithSources,
      ]);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      show(errorMessage(err), 'error');
    } finally {
      setSending(false);
    }
  }

  async function handleClear() {
    if (messages.length === 0 || sending) return;
    try {
      await copilotService.clearHistory();
      setMessages([]);
      show('Histórico do Aureus limpo.', 'success');
    } catch (err) {
      show(errorMessage(err), 'error');
    }
  }

  return (
    <>
      {/* Botão Flutuante Dourado */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Abrir Aureus IA"
        className={cn(
          'fixed bottom-24 right-4 z-40 flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FFB52E] to-[#F59E0B] px-4 py-3 text-xs font-semibold text-[#0B0907] shadow-[0_8px_28px_rgba(0,0,0,0.35)] transition duration-200 hover:opacity-90 active:scale-95 md:bottom-6 md:right-6',
          open && 'pointer-events-none opacity-0',
        )}
      >
        <SparkIcon className="h-4 w-4" />
        <span>Aureus IA</span>
      </button>

      {/* Backdrop */}
      {open ? (
        <div
          aria-hidden="true"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm animate-fade-in"
        />
      ) : null}

      {/* Drawer Lateral Glassmorphism */}
      <aside
        aria-label="Aureus IA — Copiloto Patrimonial e Tributário"
        className={cn(
          'fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-[#FFBE5A]/20 bg-[#17120D]/90 shadow-2xl backdrop-blur-2xl transition-transform duration-300 sm:w-[440px]',
          open ? 'translate-x-0' : 'translate-x-full',
        )}
      >
        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-3 border-b border-[#FFBE5A]/20 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-[#FFB52E] to-[#F59E0B] text-[#0B0907] shadow-[0_4px_16px_rgba(0,0,0,0.28)]">
              <SparkIcon className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">Aureus IA</h2>
              <span className="badge mt-0.5 border border-[#FFBE5A]/20 bg-[#2D2014]/75 text-[var(--text-muted)]">
                Especialista Tributário, Mercado &amp; Negócios
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleClear()}
              disabled={messages.length === 0 || sending}
              aria-label="Limpar histórico"
              title="Limpar histórico"
              className="rounded-xl border border-[#FFBE5A]/20 bg-[#2D2014]/75 p-2 text-[var(--text-muted)] transition hover:border-[#FFB52E]/45 hover:text-[var(--text-primary)] disabled:opacity-40"
            >
              <TrashIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fechar Aureus"
              className="rounded-xl border border-[#FFBE5A]/20 bg-[#2D2014]/75 px-2.5 py-1.5 text-xs font-semibold text-[var(--text-muted)] transition hover:border-[#FFB52E]/45 hover:text-[var(--text-primary)]"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Área de Mensagens */}
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {loadingHistory ? (
            <p className="py-8 text-center text-xs text-[var(--text-muted)]">Carregando conversa...</p>
          ) : messages.length === 0 ? (
            <div className="space-y-4 py-4">
              <div className="glass-card p-4">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Olá! Sou o Aureus, seu copiloto patrimonial e tributário.
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                  Posso tirar dúvidas sobre Renda Fixa, FIIs, B3, EUA/Exterior (Lei 14.754/2023),
                  cripto, imposto de renda e separação PF/PJ para negócios.
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Perguntas rápidas
                </p>
                <div className="flex flex-col gap-2">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void handleSend(prompt)}
                      className="rounded-xl border border-[#FFBE5A]/20 bg-[#2D2014]/75 px-3 py-2.5 text-left text-xs text-[var(--text-primary)] backdrop-blur-md transition hover:border-[#FFB52E]/45 hover:bg-[#3A2919]/80"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const hasLiveWeb =
                msg.role === 'assistant' &&
                ((msg.webSources && msg.webSources.length > 0) ||
                  msg.content.includes('**Fontes consultadas:**'));
              return (
                <div
                  key={msg.id}
                  className={cn(
                    'flex flex-col',
                    msg.role === 'user' ? 'items-end' : 'items-start',
                  )}
                >
                  <div
                    className={cn(
                      'max-w-[88%] rounded-2xl px-3.5 py-2.5',
                      msg.role === 'user'
                        ? 'bg-gradient-to-r from-[#FFB52E] to-[#F59E0B] text-xs font-medium text-[#0B0907]'
                        : 'glass-card text-[var(--text-primary)]',
                    )}
                  >
                    {hasLiveWeb ? (
                      <div className="mb-1.5 flex items-center gap-1 text-[10px] font-medium text-[var(--text-muted)]">
                        <GlobeIcon className="h-3 w-3" />
                        <span>Web ao vivo</span>
                      </div>
                    ) : null}
                    {msg.role === 'user' ? (
                      <p className="whitespace-pre-line leading-relaxed">{msg.content}</p>
                    ) : (
                      <FormattedMessage content={msg.content} />
                    )}
                  </div>
                </div>
              );
            })
          )}

          {sending ? (
            <div className="flex items-start">
              <div className="glass-card flex items-center gap-2 px-3.5 py-2.5 text-xs text-[var(--text-primary)]">
                <GlobeIcon className="h-3.5 w-3.5 shrink-0 animate-pulse" />
                <span>Pesquisando legislação e mercado na web...</span>
              </div>
            </div>
          ) : null}

          <div ref={listEndRef} />
        </div>

        {/* Input */}
        <div className="border-t border-[#FFBE5A]/20 bg-[#17120D]/85 px-4 py-3">
          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder="Pergunte sobre investimentos, IR, PF/PJ ou exterior..."
              className="input min-h-[44px] flex-1 resize-none py-2 text-xs"
            />
            <Button
              size="sm"
              onClick={() => void handleSend()}
              disabled={!draft.trim() || sending}
              className="h-[44px] shrink-0 px-4"
            >
              Enviar
            </Button>
          </div>
          <p className="mt-1.5 text-[10px] text-[#A9A198]/80">
            Caráter educativo e orientativo. Para decisões fiscais/contábeis formais, consulte um contador.
          </p>
        </div>
      </aside>
    </>
  );
}
