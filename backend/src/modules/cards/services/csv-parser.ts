/**
 * Parser CSV leve, sem dependências.
 *
 * Suporta:
 *   * delimitadores `;` e `,` (detectados pela primeira linha);
 *   * campos entre aspas, com `""` escapando aspas e quebras de linha internas;
 *   * datas `YYYY-MM-DD` e `DD/MM/YYYY` (ano de 2 dígitos vira 20YY);
 *   * valores `1.234,56` (BR) e `1234.56` (US), inclusive negativos/`(parênteses)`.
 *
 * Linhas sem data/descrição/valor válido e valores <= 0 (pagamento de fatura,
 * crédito, estorno) são descartadas e contadas em `skippedLines`.
 */
import { isValidDate } from '../../../shared/dates.js';

export type ParsedCsvRow = {
  rowNumber: number;
  purchasedOn: string;
  description: string;
  totalCents: number;
  installmentsCount: number;
  currentInstallment: number;
  /** "3/10" quando a linha é uma parcela; null à vista. */
  installmentInfo: string | null;
};

export type CsvParseResult = {
  rows: ParsedCsvRow[];
  skippedLines: number;
};

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const BR_DATE_RE = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/;
const INSTALLMENT_CELL_RE = /^(\d{1,2})\s*[/x]\s*(\d{1,2})$/i;
const INSTALLMENT_WORD_RE = /^(\d{1,2})\s*de\s*(\d{1,2})$/i;
const INSTALLMENT_TAIL_RE = /(?:^|\s)(\d{1,2})\s*\/\s*(\d{1,2})\s*$/;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** Conta o delimitador fora de aspas na primeira linha não vazia. */
function detectDelimiter(text: string): ';' | ',' {
  let inQuotes = false;
  let semicolons = 0;
  let commas = 0;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (char === '\n' && !inQuotes) break;
    if (inQuotes) continue;
    if (char === ';') semicolons += 1;
    else if (char === ',') commas += 1;
  }

  return semicolons > commas ? ';' : ',';
}

function parseRecords(text: string, delimiter: ';' | ','): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let inQuotes = false;

  const pushField = () => {
    record.push(field);
    field = '';
  };

  const pushRecord = () => {
    pushField();
    if (record.some((cell) => cell.trim() !== '')) records.push(record);
    record = [];
  };

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index] ?? '';

    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      pushField();
    } else if (char === '\n') {
      pushRecord();
    } else if (char !== '\r') {
      field += char;
    }
  }

  if (field !== '' || record.length > 0) pushRecord();

  return records;
}

/** `DD/MM/YYYY` ou `YYYY-MM-DD` → ISO, validando a data real. */
export function parseCsvDate(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;

  const iso = ISO_DATE_RE.exec(value);
  if (iso) {
    const parsed = `${iso[1]}-${iso[2]}-${iso[3]}`;
    return isValidDate(parsed) ? parsed : null;
  }

  const br = BR_DATE_RE.exec(value);
  if (br) {
    const day = Number(br[1]);
    const month = Number(br[2]);
    const year = br[3] && br[3].length === 2 ? 2000 + Number(br[3]) : Number(br[3]);
    const parsed = `${year}-${pad2(month)}-${pad2(day)}`;
    return isValidDate(parsed) ? parsed : null;
  }

  return null;
}

/**
 * Valor monetário em centavos, sem passar por float.
 * `1.234,56` → 123456 · `1234.56` → 123456 · `1.234` → 123400.
 */
export function parseCsvMoney(raw: string): number | null {
  let value = raw.replace(/\u00a0/g, ' ').trim();
  if (!value) return null;

  let negative = false;
  if (/^\(.*\)$/.test(value)) {
    negative = true;
    value = value.slice(1, -1);
  }

  value = value.replace(/R\$\s?/gi, '').replace(/\s/g, '');
  if (value.startsWith('-')) {
    negative = true;
    value = value.slice(1);
  } else if (value.startsWith('+')) {
    value = value.slice(1);
  }

  if (!/^[\d.,]+$/.test(value)) return null;

  const lastComma = value.lastIndexOf(',');
  const lastDot = value.lastIndexOf('.');

  let decimalSeparator: '.' | ',' | null = null;
  if (lastComma >= 0 && lastDot >= 0) {
    decimalSeparator = lastComma > lastDot ? ',' : '.';
  } else if (lastComma >= 0) {
    decimalSeparator = ',';
  } else if (lastDot >= 0) {
    // Só pontos: "1.234"/"1.234.567" são milhares; "24.50" é decimal.
    const groups = value.split('.');
    const thousands = groups.length > 1 && groups.slice(1).every((group) => group.length === 3);
    decimalSeparator = thousands ? null : '.';
  }

  let integerPart = value;
  let fractionPart = '';

  if (decimalSeparator) {
    const splitAt = value.lastIndexOf(decimalSeparator);
    integerPart = value.slice(0, splitAt);
    fractionPart = value.slice(splitAt + 1);
  }

  const integerDigits = integerPart.replace(/[^\d]/g, '');
  const fractionDigits = fractionPart.replace(/[^\d]/g, '');
  if (!integerDigits && !fractionDigits) return null;

  const cents =
    Number(integerDigits || '0') * 100 + Number((fractionDigits + '00').slice(0, 2));

  if (!Number.isSafeInteger(cents)) return null;
  return negative ? -cents : cents;
}

function parseInstallmentCell(raw: string): { current: number; total: number } | null {
  const value = raw.trim();
  if (!value) return null;

  for (const pattern of [INSTALLMENT_CELL_RE, INSTALLMENT_WORD_RE]) {
    const match = pattern.exec(value);
    if (match) {
      const current = Number(match[1]);
      const total = Number(match[2]);
      if (current >= 1 && total >= 1 && current <= total) return { current, total };
    }
  }

  return null;
}

function detectInstallmentInDescription(description: string): { current: number; total: number } | null {
  const match = INSTALLMENT_TAIL_RE.exec(description);
  if (!match) return null;
  const current = Number(match[1]);
  const total = Number(match[2]);
  if (current >= 1 && total >= 1 && current <= total) return { current, total };
  return null;
}

function looksLikeHeader(cells: string[]): boolean {
  return cells.every((cell) => !parseCsvDate(cell));
}

/**
 * Converte o texto CSV em linhas normalizadas de compra.
 *
 * Heurística de colunas: primeira célula com data → data; célula seguinte com
 * texto → descrição; primeira célula monetária depois dela → valor; célula
 * seguinte no formato "3/10" → parcela.
 */
export function parseCardCsv(csvText: string): CsvParseResult {
  const text = csvText.replace(/^\uFEFF/, '');
  if (!text.trim()) return { rows: [], skippedLines: 0 };

  const delimiter = detectDelimiter(text);
  const records = parseRecords(text, delimiter);
  const rows: ParsedCsvRow[] = [];
  let skippedLines = 0;

  records.forEach((cells, index) => {
    const rowNumber = index + 1;
    const trimmed = cells.map((cell) => cell.trim());

    if (index === 0 && looksLikeHeader(trimmed)) return;

    const dateIndex = trimmed.findIndex((cell) => parseCsvDate(cell) !== null);
    const purchasedOn = dateIndex >= 0 ? parseCsvDate(trimmed[dateIndex] ?? '') : null;

    const description = dateIndex >= 0 ? (trimmed[dateIndex + 1] ?? '') : '';
    let amountIndex = -1;
    let totalCents: number | null = null;

    if (dateIndex >= 0) {
      for (let cellIndex = dateIndex + 2; cellIndex < trimmed.length; cellIndex += 1) {
        const parsed = parseCsvMoney(trimmed[cellIndex] ?? '');
        if (parsed !== null) {
          amountIndex = cellIndex;
          totalCents = parsed;
          break;
        }
      }
    }

    if (!purchasedOn || !description || totalCents === null || totalCents <= 0) {
      skippedLines += 1;
      return;
    }

    let installment = amountIndex >= 0 ? parseInstallmentCell(trimmed[amountIndex + 1] ?? '') : null;
    if (!installment) installment = detectInstallmentInDescription(description);

    rows.push({
      rowNumber,
      purchasedOn,
      description,
      totalCents,
      installmentsCount: installment?.total ?? 1,
      currentInstallment: installment?.current ?? 1,
      installmentInfo: installment ? `${installment.current}/${installment.total}` : null,
    });
  });

  return { rows, skippedLines };
}
