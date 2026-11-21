import { centsToDecimalString } from '../../../shared/money.js';
import type { MonthlyDetail } from './reports.service.js';

/** Escapa campo CSV (aspas duplicadas) quando contém separador, aspas ou quebra. */
function escapeCsv(value: string): string {
  if (/[";\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function row(values: Array<string | number>): string {
  return values.map((value) => escapeCsv(String(value))).join(';');
}

const STATUS_LABEL: Record<'paid' | 'pending', string> = {
  paid: 'Pago',
  pending: 'Pendente',
};

/**
 * Exporta o mês consolidado em CSV (separador ';' e decimal ',', padrão do
 * Excel em pt-BR). Inclui resumo, cada cartão isolado e os lançamentos.
 */
export function buildMonthlyCsv(detail: MonthlyDetail): string {
  const { report, transactions, installments } = detail;
  const lines: string[] = [];

  lines.push(row(['Relatório financeiro', report.month]));
  lines.push(row(['Gerado em', new Date().toISOString()]));
  lines.push('');

  lines.push(row(['Resumo', 'Valor (R$)']));
  lines.push(row(['Entradas', centsToDecimalString(report.income.totalCents)]));
  lines.push(row(['Saídas gerais', centsToDecimalString(report.generalExpenses.totalCents)]));
  for (const card of report.cards) {
    lines.push(row([`Cartão ${card.name}`, centsToDecimalString(card.totalCents)]));
  }
  lines.push(row(['Total de cartões', centsToDecimalString(report.cardsTotalCents)]));
  lines.push(row(['Total de saídas', centsToDecimalString(report.totalOutflowCents)]));
  lines.push(row(['Saldo líquido', centsToDecimalString(report.netBalanceCents)]));
  lines.push(
    row([
      'Comprometimento da renda (%)',
      report.commitmentPercent === null
        ? '-'
        : centsToDecimalString(Math.round(report.commitmentPercent * 10)),
    ]),
  );
  lines.push('');

  const incomes = transactions.filter((item) => item.type === 'income');
  lines.push(row(['Entradas']));
  lines.push(row(['Data', 'Descrição', 'Categoria', 'Situação', 'Valor (R$)']));
  if (incomes.length === 0) lines.push(row(['-', 'Sem entradas no mês', '-', '-', '0,00']));
  for (const item of incomes) {
    lines.push(
      row([
        item.occurred_on,
        item.description,
        item.category ?? '-',
        STATUS_LABEL[item.status],
        centsToDecimalString(item.amount_cents),
      ]),
    );
  }
  lines.push('');

  const expenses = transactions.filter((item) => item.type === 'expense');
  lines.push(row(['Saídas gerais']));
  lines.push(row(['Data', 'Descrição', 'Categoria', 'Situação', 'Fixa', 'Valor (R$)']));
  if (expenses.length === 0) lines.push(row(['-', 'Sem saídas no mês', '-', '-', '-', '0,00']));
  for (const item of expenses) {
    lines.push(
      row([
        item.occurred_on,
        item.description,
        item.category ?? '-',
        STATUS_LABEL[item.status],
        item.is_fixed === 1 ? 'Sim' : 'Não',
        centsToDecimalString(item.amount_cents),
      ]),
    );
  }
  lines.push('');

  for (const card of report.cards) {
    const cardItems = installments.filter((item) => item.card_id === card.cardId);
    lines.push(row([`Cartão ${card.name}`]));
    lines.push(
      row(['Compra', 'Descrição', 'Categoria', 'Parcela', 'Vencimento', 'Situação', 'Valor (R$)']),
    );
    if (cardItems.length === 0) {
      lines.push(row(['-', 'Sem gastos no mês', '-', '-', '-', '-', '0,00']));
    }
    for (const item of cardItems) {
      lines.push(
        row([
          item.purchase_on,
          item.description,
          item.category ?? '-',
          `${item.installment_number}/${item.installments_total}`,
          item.due_on,
          STATUS_LABEL[item.status],
          centsToDecimalString(item.amount_cents),
        ]),
      );
    }
    lines.push(row(['Total do cartão', '', '', '', '', '', centsToDecimalString(card.totalCents)]));
    lines.push('');
  }

  return lines.join('\r\n');
}
