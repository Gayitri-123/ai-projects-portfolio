import { getCategory, paymentMethodLabel } from '@/data/categories';
import { toInputString } from '@/lib/money';
import type { CurrencyCode, Transaction } from '@/models/types';

function cell(v: string): string {
  // Neutralise spreadsheet formula injection and quote when needed.
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function transactionsToCSV(txs: readonly Transaction[], currency: CurrencyCode): string {
  const header = ['Date', 'Type', 'Category', 'Description', 'Amount', 'Currency', 'Payment method', 'Notes'];
  const rows = txs.map((t) => [
    t.date,
    t.type === 'income' ? 'Income' : 'Expense',
    getCategory(t.categoryId).label,
    t.description,
    (t.type === 'expense' ? '-' : '') + toInputString(t.amount, currency),
    currency,
    paymentMethodLabel(t.paymentMethod),
    t.notes ?? '',
  ]);
  return [header, ...rows].map((r, i) => r.map((v, j) => (i > 0 && j === 4 ? v : cell(v))).join(',')).join('\r\n');
}
