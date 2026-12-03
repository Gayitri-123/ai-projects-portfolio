import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Pill } from '@/components/ui/Feedback';
import { Text } from '@/components/ui/Text';
import { formatDate, monthLabel } from '@/lib/dates';
import { budgetOutlook, type BudgetOutlook, type MonthForecast } from '@/lib/forecast';
import { formatMoney } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import type { CurrencyCode, Minor } from '@/models/types';

const OUTLOOK: Record<BudgetOutlook, { label: string; tone: 'income' | 'warning' | 'expense'; icon: 'check-circle' | 'alert-triangle' | 'alert-octagon' }> = {
  on_track: { label: 'Likely within budget', tone: 'income', icon: 'check-circle' },
  at_risk: { label: 'Could exceed budget', tone: 'warning', icon: 'alert-triangle' },
  projected_over: { label: 'Projected over budget', tone: 'expense', icon: 'alert-octagon' },
  already_over: { label: 'Already over budget', tone: 'expense', icon: 'alert-octagon' },
};

const CONFIDENCE_TEXT = { low: 'Low confidence', medium: 'Medium confidence', high: 'Higher confidence' } as const;

/**
 * End-of-month spending forecast. Actual spending (fact) and the estimate are
 * shown as separate figures and separate bar segments, the estimate always as
 * a range, with its assumptions one tap away.
 */
export function ForecastCard({ forecast: f, limit, currency }: { forecast: MonthForecast; limit: Minor | null; currency: CurrencyCode }) {
  const { colors, radius } = useTheme();
  const [showAssumptions, setShowAssumptions] = useState(false);
  const outlook = limit != null ? budgetOutlook(f, limit) : null;
  const scale = Math.max(f.high, limit ?? 0, 1);
  const pct = (v: Minor) => `${Math.min(100, (v * 100) / scale)}%` as DimensionValue;
  const estimateOnly = f.projectedTotal - f.actualToDate;

  return (
    <Card title="Month-end forecast" subtitle={`${monthLabel(f.month)} · based on data to ${formatDate(f.asOf)}`} action={<Pill label={CONFIDENCE_TEXT[f.confidence]} icon="bar-chart" tone={f.confidence === 'low' ? 'warning' : 'neutral'} />}>
      <View style={styles.figures}>
        <View style={{ flex: 1, minWidth: 140 }}>
          <View style={styles.inline}>
            <View style={[styles.swatch, { backgroundColor: colors.expense }]} />
            <Text variant="caption" tone="muted">
              Actual so far
            </Text>
          </View>
          <Text variant="title" numeric>
            {formatMoney(f.actualToDate, currency)}
          </Text>
          <Text variant="caption" tone="subtle">{`${f.daysElapsed} of ${f.daysInMonth} days · recorded expenses`}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 140 }}>
          <View style={styles.inline}>
            <View style={[styles.swatch, styles.hatched, { borderColor: colors.expense }]} />
            <Text variant="caption" tone="muted">
              Estimated month total
            </Text>
          </View>
          <Text variant="title" numeric>
            {`≈ ${formatMoney(f.projectedTotal, currency)}`}
          </Text>
          <Text variant="caption" tone="subtle" numeric>{`Likely range ${formatMoney(f.low, currency)} – ${formatMoney(f.high, currency)}`}</Text>
        </View>
      </View>

      <View
        accessible
        accessibilityLabel={`Actual ${formatMoney(f.actualToDate, currency)}, estimated total ${formatMoney(f.projectedTotal, currency)}${limit != null ? `, budget ${formatMoney(limit, currency)}` : ''}`}
        style={[styles.track, { backgroundColor: colors.surfaceMuted, borderRadius: radius.pill }]}
      >
        <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: pct(f.projectedTotal), borderRadius: radius.pill, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.expense }} />
        <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: pct(f.actualToDate), backgroundColor: colors.expense, borderRadius: radius.pill }} />
        {limit != null && <View style={[styles.limit, { left: pct(limit), backgroundColor: colors.text }]} />}
      </View>
      {limit != null && outlook && (
        <View style={[styles.inline, { marginTop: 10, flexWrap: 'wrap' }]}>
          <Pill label={OUTLOOK[outlook].label} icon={OUTLOOK[outlook].icon} tone={OUTLOOK[outlook].tone} />
          <Text variant="caption" tone="muted" numeric>{`Budget ${formatMoney(limit, currency)} · estimate leaves ${formatMoney(limit - f.projectedTotal, currency)}`}</Text>
        </View>
      )}

      <View style={[styles.breakdown, { borderTopColor: colors.border }]}>
        <Row label="Actual spending so far" value={formatMoney(f.actualToDate, currency)} tag="Actual" />
        <Row label={`Recurring still expected (${f.recurringExpected.items.length})`} value={formatMoney(f.recurringExpected.total, currency)} tag="Estimate" />
        <Row label={`Other spending, next ${f.daysInMonth - f.daysElapsed} days`} value={formatMoney(f.variableRemaining, currency)} tag="Estimate" />
        <Row label="Estimated month total" value={formatMoney(f.projectedTotal, currency)} strong />
        {estimateOnly > 0 && f.recurringExpected.items.length > 0 && (
          <Text variant="caption" tone="subtle">
            {`Expected recurring: ${f.recurringExpected.items.map((r) => `${r.description} (${formatMoney(r.typicalAmount, currency)}, usually around day ${r.dayOfMonth})`).join(', ')}.`}
          </Text>
        )}
      </View>

      <Button label={showAssumptions ? 'Hide assumptions' : 'How this is estimated'} variant="ghost" size="sm" icon={showAssumptions ? 'chevron-up' : 'info'} onPress={() => setShowAssumptions((v) => !v)} style={{ alignSelf: 'flex-start', marginTop: 4 }} />
      {showAssumptions && (
        <View style={{ gap: 6 }}>
          {f.assumptions.map((a) => (
            <View key={a} style={styles.inline}>
              <Feather name="corner-down-right" size={12} color={colors.textSubtle} />
              <Text variant="caption" tone="muted" style={{ flex: 1 }}>
                {a}
              </Text>
            </View>
          ))}
          <Text variant="caption" tone="subtle">
            {f.historyMonths.length ? `History used: ${f.historyMonths.map((m) => monthLabel(m, { short: true })).join(', ')}.` : 'No complete months of history used.'} This is an estimate, not a guaranteed outcome.
          </Text>
        </View>
      )}
    </Card>
  );
}

function Row({ label, value, tag, strong }: { label: string; value: string; tag?: 'Actual' | 'Estimate'; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <Text variant={strong ? 'bodyStrong' : 'body'} style={{ flex: 1 }}>
        {label}
      </Text>
      {tag && <Pill label={tag} tone={tag === 'Actual' ? 'neutral' : 'primary'} />}
      <Text variant={strong ? 'bodyStrong' : 'body'} numeric style={{ minWidth: 96, textAlign: 'right' }}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  figures: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginBottom: 14 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  hatched: { borderWidth: 1.5, borderStyle: 'dashed' },
  track: { height: 14, position: 'relative', overflow: 'visible' },
  limit: { position: 'absolute', top: -4, bottom: -4, width: 2, marginLeft: -1 },
  breakdown: { gap: 8, marginTop: 14, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
