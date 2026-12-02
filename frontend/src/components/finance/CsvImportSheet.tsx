import { useId, useState } from 'react';
import type { ChangeEvent } from 'react';
import { Button } from '../ui/Button';
import { formatBRL } from '../../lib/money';
import { formatDateBR } from '../../lib/dates';
import { errorMessage } from '../../services/api';
import { cardsService, type CsvPreviewItemPayload } from '../../services/cards.service';
import type { CsvPreviewItem } from '../../types/api';
import { cn } from '../../lib/cn';

type RowState = CsvPreviewItem & { selected: boolean; category: string };

type CsvImportSheetProps = {
  cardId: number;
  cardName: string;
  /** Categorias já usadas, para o datalist da revisão. */
  categories: string[];
  onImported: (created: number, skipped: number) => void;
};

const CSV_PLACEHOLDER = `15/11/2026;Mercado Silva;145,90
16/11/2026;Uber Trip;24,50`;

/**
 * Importação de fatura em dois passos: colar/escolher o CSV e revisar as
 * compras detectadas. Nada é gravado até o usuário confirmar.
 */
export function CsvImportSheet({ cardId, cardName, categories, onImported }: CsvImportSheetProps) {
  const listId = useId();
  const [step, setStep] = useState<'upload' | 'review'>('upload');
  const [csvText, setCsvText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<RowState[]>([]);
  const [skippedLines, setSkippedLines] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedRows = rows.filter((row) => row.selected);

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      setCsvText(text);
      setFileName(file.name);
      setError(null);
    } catch {
      setError('Não foi possível ler o arquivo. Cole o conteúdo do CSV.');
    }
  }

  async function handleAnalyze() {
    if (!csvText.trim()) {
      setError('Cole o conteúdo do CSV ou selecione um arquivo .csv.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const preview = await cardsService.importPreview(cardId, csvText);
      if (preview.items.length === 0) {
        setError(
          'Nenhuma compra válida encontrada. O CSV precisa ter data, descrição e valor acima de zero.',
        );
        return;
      }

      setRows(
        preview.items.map((item) => ({
          ...item,
          selected: !item.alreadyImported,
          category: item.suggestedCategory ?? '',
        })),
      );
      setSkippedLines(preview.skippedLines);
      setStep('review');
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirm() {
    if (selectedRows.length === 0) return;

    const items: CsvPreviewItemPayload[] = selectedRows.map((row) => ({
      purchasedOn: row.purchasedOn,
      description: row.description,
      totalCents: row.totalCents,
      installmentsCount: row.installmentsCount,
      currentInstallment: row.currentInstallment,
      category: row.category.trim() || null,
      importHash: row.importHash,
    }));

    setSubmitting(true);
    setError(null);
    try {
      const result = await cardsService.importConfirm(cardId, items);
      onImported(result.created, result.skipped);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  function updateRow(rowNumber: number, patch: Partial<RowState>) {
    setRows((current) =>
      current.map((row) => (row.rowNumber === rowNumber ? { ...row, ...patch } : row)),
    );
  }

  if (step === 'upload') {
    return (
      <div className="space-y-4">
        <p className="rounded-xl border border-[#FFBE5A]/20 bg-white/[0.02] px-3.5 py-2.5 text-xs text-muted">
          Fatura de <span className="font-semibold text-[var(--text-primary)]">{cardName}</span>. Nada é lançado
          antes de você revisar as compras.
        </p>

        <div>
          <label className="field-label" htmlFor="csv-file">
            Arquivo .csv
          </label>
          <input
            id="csv-file"
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => void handleFile(event)}
            className="block w-full cursor-pointer rounded-xl border border-[#FFBE5A]/20 bg-[#17120D]/80 px-3 py-2.5 text-xs text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-[#2D2014]/75 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[var(--text-primary)]"
          />
          {fileName ? (
            <p className="mt-1.5 text-[11px] text-muted">Arquivo lido: {fileName}</p>
          ) : null}
        </div>

        <div>
          <label className="field-label" htmlFor="csv-text">
            Ou cole o extrato
          </label>
          <textarea
            id="csv-text"
            className="input min-h-32 font-mono text-xs"
            value={csvText}
            onChange={(event) => {
              setCsvText(event.target.value);
              setFileName(null);
            }}
            placeholder={CSV_PLACEHOLDER}
            spellCheck={false}
          />
          <p className="mt-1.5 text-[11px] text-muted">
            Aceita separador ; ou , com data DD/MM/AAAA ou AAAA-MM-DD e valor 1.234,56 ou 1234.56.
          </p>
        </div>

        {error ? <p className="text-xs text-coral-400">{error}</p> : null}

        <Button fullWidth onClick={() => void handleAnalyze()} disabled={loading}>
          {loading ? 'Analisando…' : 'Analisar CSV'}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-[11px] text-muted">
        <span>
          {rows.length} compra(s) detectada(s)
          {skippedLines > 0 ? ` · ${skippedLines} linha(s) ignorada(s)` : ''}
        </span>
        <span>{selectedRows.length} selecionada(s)</span>
      </div>

      <datalist id={listId}>
        {categories.map((category) => (
          <option key={category} value={category} />
        ))}
      </datalist>

      <ul className="max-h-[46dvh] space-y-2 overflow-y-auto pr-1">
        {rows.map((row) => {
          const disabled = row.alreadyImported;

          return (
            <li
              key={row.importHash}
              className={cn(
                'rounded-xl border px-3 py-2.5 transition',
                row.selected
                  ? 'border-[#FFBE5A]/20 bg-gradient-to-r from-[#FFB52E] to-[#F59E0B]/[0.05]'
                  : 'border-[#FFBE5A]/20 bg-white/[0.01] opacity-70',
              )}
            >
              <div className="flex items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={row.selected}
                  onChange={(event) =>
                    updateRow(row.rowNumber, { selected: event.target.checked })
                  }
                  aria-label={`Importar ${row.description}`}
                  className="mt-1 h-4 w-4 shrink-0 accent-emerald-500"
                />

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {row.description}
                    </p>
                    <p className="tabular shrink-0 text-sm font-semibold text-[var(--text-primary)]">
                      {formatBRL(row.totalCents)}
                    </p>
                  </div>

                  <p className="mt-0.5 text-[11px] text-muted">
                    {formatDateBR(row.purchasedOn)}
                    {row.installmentsCount > 1
                      ? ` · parcela ${row.currentInstallment}/${row.installmentsCount}`
                      : ''}
                  </p>

                  {disabled ? (
                    <p className="mt-1 inline-flex rounded-md border border-gold-400/20 bg-gold-400/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-gold-300">
                      Já importado
                    </p>
                  ) : null}

                  <input
                    className="input mt-2 py-1.5 text-xs"
                    list={listId}
                    value={row.category}
                    onChange={(event) =>
                      updateRow(row.rowNumber, { category: event.target.value })
                    }
                    placeholder="Categoria (opcional)"
                    maxLength={40}
                    aria-label={`Categoria de ${row.description}`}
                  />
                </div>
              </div>
            </li>
          );
        })}
      </ul>

            {error ? <p className="text-xs text-coral-400">{error}</p> : null}

      <div className="grid grid-cols-2 gap-2">
        <Button variant="ghost" onClick={() => setStep('upload')} disabled={submitting}>
          Voltar
        </Button>
        <Button
          onClick={() => void handleConfirm()}
          disabled={submitting || selectedRows.length === 0}
        >
          {submitting
            ? 'Importando…'
            : `Importar ${selectedRows.length} compra${selectedRows.length === 1 ? '' : 's'}`}
        </Button>
      </div>
    </div>
  );
}
