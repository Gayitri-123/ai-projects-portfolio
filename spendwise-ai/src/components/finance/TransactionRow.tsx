import { Feather } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { Amount } from '@/components/finance/Amount';
import { CategoryIcon } from '@/components/finance/CategoryIcon';
import { IconButton, PressableCard } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { getCategory, paymentMethodLabel } from '@/data/categories';
import { formatDate, formatRelativeDay } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import type { CurrencyCode, Transaction } from '@/models/types';

interface Props {
  tx: Transaction;
  currency: CurrencyCode;
  onPress?: () => void;
  onDelete?: () => void;
  showDate?: boolean;
  /** Desktop table layout with separate columns. */
  layout?: 'card' | 'table';
}

export function TransactionRow({ tx, currency, onPress, onDelete, showDate = true, layout = 'card' }: Props) {
  const { colors } = useTheme();
  const cat = getCategory(tx.categoryId);
  const a11y = `${tx.description}, ${cat.label}, ${tx.type === 'income' ? 'income' : 'expense'} ${formatMoney(tx.amount, currency)}, ${formatDate(tx.date)}, ${paymentMethodLabel(tx.paymentMethod)}`;

  if (layout === 'table') {
    return (
      // Row is a plain container: it holds its own buttons, and buttons can't nest.
      <View style={styles.tableRow}>
        <PressableCard onPress={onPress} accessibilityLabel={a11y} accessibilityHint="Opens transaction to edit" style={[styles.col, styles.descCell]}>
          <CategoryIcon categoryId={tx.categoryId} size={36} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong" numberOfLines={1}>
              {tx.description}
            </Text>
            {tx.notes ? (
              <Text variant="caption" tone="subtle" numberOfLines={1}>
                {tx.notes}
              </Text>
            ) : null}
          </View>
        </PressableCard>
        <Text variant="body" tone="muted" style={[styles.col, { flex: 2 }]} numberOfLines={1}>
          {cat.label}
        </Text>
        <Text variant="body" tone="muted" style={[styles.col, { flex: 1.4 }]} numberOfLines={1}>
          {formatDate(tx.date)}
        </Text>
        <Text variant="body" tone="muted" style={[styles.col, { flex: 1.4 }]} numberOfLines={1}>
          {paymentMethodLabel(tx.paymentMethod)}
        </Text>
        <View style={[styles.col, { flex: 1.6, alignItems: 'flex-end' }]}>
          <Amount value={tx.amount} type={tx.type} currency={currency} />
        </View>
        <View style={{ width: 88, flexDirection: 'row', justifyContent: 'flex-end' }}>
          <IconButton icon="edit-2" label={`Edit ${tx.description}`} onPress={onPress} size={16} />
          {onDelete && <IconButton icon="trash-2" label={`Delete ${tx.description}`} onPress={onDelete} size={16} />}
        </View>
      </View>
    );
  }

  return (
    <PressableCard onPress={onPress} accessibilityLabel={a11y} accessibilityHint="Opens transaction to edit" style={styles.row}>
      <CategoryIcon categoryId={tx.categoryId} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {tx.description}
        </Text>
        <View style={styles.meta}>
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {cat.label}
            {showDate ? ` · ${formatRelativeDay(tx.date)}` : ''}
          </Text>
          {tx.notes ? <Feather name="file-text" size={11} color={colors.textSubtle} /> : null}
        </View>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Amount value={tx.amount} type={tx.type} currency={currency} />
        <Text variant="caption" tone="subtle">
          {paymentMethodLabel(tx.paymentMethod)}
        </Text>
      </View>
    </PressableCard>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 8, borderRadius: 12, minHeight: 60 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 1 },
  tableRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, gap: 12, minHeight: 56 },
  col: { minWidth: 0 },
  descCell: { flex: 3, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 8, padding: 4, marginLeft: -4 },
});
