import { Feather } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { PressableCard, type FeatherName } from '@/components/ui/Button';
import { Pill, ProgressBar, ProgressRing } from '@/components/ui/Feedback';
import { Text } from '@/components/ui/Text';
import { formatDate } from '@/lib/dates';
import type { CompletionEstimate, GoalProgress } from '@/lib/finance';
import { formatMoney, formatPercent } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import type { CurrencyCode } from '@/models/types';

export const GOAL_STATUS: Record<GoalProgress['status'], { label: string; icon: FeatherName; tone: 'income' | 'primary' | 'warning' | 'expense' }> = {
  completed: { label: 'Completed', icon: 'award', tone: 'income' },
  in_progress: { label: 'In progress', icon: 'trending-up', tone: 'primary' },
  behind: { label: 'Behind schedule', icon: 'alert-triangle', tone: 'warning' },
  due: { label: 'Due this month', icon: 'clock', tone: 'warning' },
  overdue: { label: 'Past deadline', icon: 'alert-octagon', tone: 'expense' },
};

/** One line describing the completion estimate, always labelled as an estimate. */
export function estimateText(e: CompletionEstimate, currency: CurrencyCode): string {
  switch (e.kind) {
    case 'complete':
      return 'Target reached.';
    case 'insufficient':
      return `Not enough history to estimate a completion date. ${e.reason}`;
    case 'not_progressing':
      return `No net progress since ${formatDate(e.from)} (withdrawals matched deposits), so no completion date can be estimated.`;
    case 'estimated':
      return `Estimated completion: ${formatDate(e.date)} — at your recent pace of about ${formatMoney(e.monthlyPace, currency)}/month (${e.deposits} deposits since ${formatDate(e.from)}).`;
  }
}

export function GoalCard({ p, currency, onPress, compact }: { p: GoalProgress; currency: CurrencyCode; onPress?: () => void; compact?: boolean }) {
  const { colors } = useTheme();
  const s = GOAL_STATUS[p.status];
  const done = p.status === 'completed';

  if (compact) {
    return (
      <PressableCard onPress={onPress} accessibilityLabel={`${p.goal.title}: ${formatMoney(p.saved, currency)} of ${formatMoney(p.goal.target, currency)}, ${formatPercent(p.progress)}`} style={styles.compact}>
        <View style={styles.row}>
          <Feather name={p.goal.icon as FeatherName} size={16} color={done ? colors.income : colors.primary} />
          <Text variant="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>
            {p.goal.title}
          </Text>
          <Text variant="caption" tone="muted" numeric>
            {formatPercent(p.progress)}
          </Text>
        </View>
        <ProgressBar value={p.progress} color={done ? colors.income : colors.primary} accessibilityLabel={`${p.goal.title} progress`} height={6} />
        <Text variant="caption" tone="subtle" numeric>
          {formatMoney(p.saved, currency)} of {formatMoney(p.goal.target, currency)}
        </Text>
      </PressableCard>
    );
  }

  return (
    <PressableCard onPress={onPress} accessibilityLabel={`${p.goal.title}. ${s.label}. Saved ${formatMoney(p.saved, currency)} of ${formatMoney(p.goal.target, currency)}.`} accessibilityHint="Open goal details" style={styles.full}>
      <View style={styles.row}>
        <ProgressRing value={p.progress} size={76} color={done ? colors.income : colors.primary} accessibilityLabel={`${formatPercent(p.progress)} saved`}>
          {done ? <Feather name="check" size={26} color={colors.income} /> : <Text variant="subheading" numeric>{`${Math.floor(p.progress)}%`}</Text>}
        </ProgressRing>
        <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
          <View style={styles.row}>
            <Feather name={p.goal.icon as FeatherName} size={16} color={colors.textMuted} />
            <Text variant="heading" numberOfLines={1} style={{ flex: 1 }}>
              {p.goal.title}
            </Text>
          </View>
          <Text variant="body" numeric>
            <Text variant="bodyStrong" numeric>
              {formatMoney(p.saved, currency)}
            </Text>
            <Text tone="muted">{` of ${formatMoney(p.goal.target, currency)}`}</Text>
          </Text>
          <Pill label={s.label} icon={s.icon} tone={s.tone} />
        </View>
      </View>
      <View style={[styles.stats, { borderTopColor: colors.border }]}>
        <Stat label="Remaining" value={formatMoney(p.remaining, currency)} />
        <Stat label="Deadline" value={p.goal.targetDate ? formatDate(p.goal.targetDate) : 'None'} />
        <Stat label="Per month" value={p.suggestedMonthly != null ? formatMoney(p.suggestedMonthly, currency) : '—'} hint={p.suggestedMonthly != null && p.monthsLeft ? `to meet deadline (${p.monthsLeft} mo)` : undefined} />
      </View>
      {!done && (
        <View style={styles.estimate}>
          <Feather name="calendar" size={13} color={colors.textSubtle} style={{ marginTop: 2 }} />
          <Text variant="caption" tone="muted" style={{ flex: 1 }}>
            {estimateText(p.estimate, currency)}
          </Text>
        </View>
      )}
    </PressableCard>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <View style={{ flex: 1, minWidth: 90 }}>
      <Text variant="caption" tone="subtle">
        {label}
      </Text>
      <Text variant="bodyStrong" numeric numberOfLines={1}>
        {value}
      </Text>
      {hint && (
        <Text variant="caption" tone="subtle">
          {hint}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  compact: { gap: 8, paddingVertical: 10, paddingHorizontal: 8, borderRadius: 12 },
  full: { gap: 14, padding: 4, borderRadius: 14 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14 },
  estimate: { flexDirection: 'row', gap: 6, alignItems: 'flex-start' },
});
