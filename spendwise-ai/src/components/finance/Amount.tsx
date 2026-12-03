import { Text, type TextVariant } from '@/components/ui/Text';
import { formatMoney } from '@/lib/money';
import type { CurrencyCode, Minor, TransactionType } from '@/models/types';

/**
 * Signed, coloured amount. Sign (+ / −) is always shown alongside colour so
 * income vs. expense never depends on colour perception.
 */
export function Amount({ value, type, currency, variant = 'bodyStrong', neutral, compact }: { value: Minor; type?: TransactionType; currency: CurrencyCode; variant?: TextVariant; neutral?: boolean; compact?: boolean }) {
  const signed = type === 'expense' ? -Math.abs(value) : type === 'income' ? Math.abs(value) : value;
  const tone = neutral ? 'default' : signed > 0 ? 'income' : signed < 0 ? 'expense' : 'default';
  const label = formatMoney(signed, currency, { sign: type ? 'always' : 'negative', compact });
  return (
    <Text variant={variant} tone={tone} numeric accessibilityLabel={`${type === 'income' ? 'Income' : type === 'expense' ? 'Expense' : ''} ${formatMoney(Math.abs(signed), currency)}`.trim()}>
      {label}
    </Text>
  );
}
