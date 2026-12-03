import { Feather } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { CategoryIcon } from '@/components/finance/CategoryIcon';
import { PressableCard } from '@/components/ui/Button';
import { ProgressBar, StatusPill } from '@/components/ui/Feedback';
import { Text } from '@/components/ui/Text';
import type { BudgetUsage } from '@/lib/finance';
import { formatMoney, formatPercent } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import type { CurrencyCode } from '@/models/types';

export function BudgetRow({ usage, currency, onPress, dense }: { usage: BudgetUsage; currency: CurrencyCode; onPress?: () => void; dense?: boolean }) {
  const { colors } = useTheme();
  const over = usage.remaining < 0;
  const body = (
    <View style={{ gap: 8 }}>
      <View style={styles.top}>
        {usage.categoryId ? <CategoryIcon categoryId={usage.categoryId} size={dense ? 32 : 36} /> : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {usage.label}
          </Text>
          <Text variant="caption" tone="muted" numeric>
            {formatMoney(usage.spent, currency)} of {formatMoney(usage.limit, currency)}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          {!dense && <StatusPill status={usage.status} />}
          <Text variant="caption" numeric style={{ color: over ? colors.expense : colors.textMuted, fontWeight: '600' }}>
            {over ? `${formatMoney(-usage.remaining, currency)} over` : `${formatMoney(usage.remaining, currency)} left`}
          </Text>
        </View>
      </View>
      <ProgressBar value={usage.used} status={usage.status} accessibilityLabel={`${usage.label} budget used ${formatPercent(usage.used)}`} height={dense ? 6 : 8} />
      {dense && usage.status !== 'ok' && (
        <View style={styles.inline}>
          <Feather name={usage.status === 'over' ? 'alert-octagon' : 'alert-triangle'} size={12} color={usage.status === 'over' ? colors.expense : colors.warning} />
          <Text variant="caption" style={{ color: usage.status === 'over' ? colors.expense : colors.warning }}>
            {usage.status === 'over' ? 'Over budget' : `${formatPercent(usage.used)} used`}
          </Text>
        </View>
      )}
    </View>
  );
  if (!onPress) return <View style={{ paddingVertical: 8 }}>{body}</View>;
  return (
    <PressableCard onPress={onPress} accessibilityLabel={`${usage.label}: ${formatMoney(usage.spent, currency)} of ${formatMoney(usage.limit, currency)} used, ${usage.status === 'over' ? 'over budget' : usage.status === 'warning' ? 'near limit' : 'on track'}`} accessibilityHint="Edit this budget" style={{ padding: 10, borderRadius: 12 }}>
      {body}
    </PressableCard>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
