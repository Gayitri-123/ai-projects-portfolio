import { Feather } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { GroupedBarChart, Legend } from '@/components/charts/Charts';
import { CategoryIcon } from '@/components/finance/CategoryIcon';
import { Col, Row, Screen } from '@/components/layout/Screen';
import { useLayout } from '@/components/layout/useLayout';
import { Button, type FeatherName } from '@/components/ui/Button';
import { Card, Divider } from '@/components/ui/Card';
import { Chip, Segmented } from '@/components/ui/Controls';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { DateField } from '@/components/ui/Pickers';
import { Text } from '@/components/ui/Text';
import { CategoryBreakdown } from '@/features/dashboard/DashboardScreen';
import { addMonths, currentMonth, formatDate, monthKeyOf, monthLabel, monthStart, today } from '@/lib/dates';
import { transactionsToCSV } from '@/lib/csv';
import { budgetSummary, byCategory, inRange, monthlySeries, monthOverMonth, savingsRate, totals, weeklySeries } from '@/lib/finance';
import { formatMoney, formatPercent } from '@/lib/money';
import { exportTextFile } from '@/services/exportFile';
import { useAppStore, useBudgetOptions } from '@/store/AppStore';
import { ForecastCard } from '@/components/finance/ForecastCard';
import { forecastMonth } from '@/lib/forecast';
import { useToast } from '@/store/ToastProvider';
import { useTheme } from '@/theme/ThemeProvider';
import type { CurrencyCode, ISODate } from '@/models/types';

type Preset = 'this_month' | 'last_3' | 'last_6' | 'this_year' | 'custom';
const PRESETS: { id: Preset; label: string }[] = [
  { id: 'this_month', label: 'This month' },
  { id: 'last_3', label: 'Last 3 months' },
  { id: 'last_6', label: 'Last 6 months' },
  { id: 'this_year', label: 'This year' },
  { id: 'custom', label: 'Custom' },
];

function presetRange(p: Preset, custom: { from: ISODate; to: ISODate }): { from: ISODate; to: ISODate } {
  const m = currentMonth();
  switch (p) {
    case 'this_month':
      return { from: monthStart(m), to: today() };
    case 'last_3':
      return { from: monthStart(addMonths(m, -2)), to: today() };
    case 'last_6':
      return { from: monthStart(addMonths(m, -5)), to: today() };
    case 'this_year':
      return { from: `${m.slice(0, 4)}-01-01`, to: today() };
    default:
      return custom;
  }
}

export function ReportsScreen() {
  const { transactions, budgets, profile, status, error, reload } = useAppStore();
  const currency: CurrencyCode = profile?.currency ?? 'INR';
  const { colors } = useTheme();
  const { isMobile } = useLayout();
  const toast = useToast();
  const [preset, setPreset] = useState<Preset>('last_6');
  const [custom, setCustom] = useState({ from: monthStart(addMonths(currentMonth(), -2)), to: today() });
  const [granularity, setGranularity] = useState<'month' | 'week'>('month');
  const [asTable, setAsTable] = useState(false);
  const budgetOpts = useBudgetOptions();
  const forecast = useMemo(() => forecastMonth(transactions, currentMonth(), { currency }), [transactions, currency]);
  const currentLimit = budgetSummary(budgets, transactions, currentMonth(), budgetOpts).overall?.limit ?? null;
  const { from, to } = presetRange(preset, custom);

  const r = useMemo(() => {
    const txs = inRange(transactions, from, to);
    const t = totals(txs);
    const endMonth = monthKeyOf(to);
    const startMonth = monthKeyOf(from);
    const months = Math.max(1, (Number(endMonth.slice(0, 4)) - Number(startMonth.slice(0, 4))) * 12 + Number(endMonth.slice(5)) - Number(startMonth.slice(5)) + 1);
    return {
      txs,
      t,
      monthly: monthlySeries(txs, endMonth, Math.min(months, 24)),
      weekly: weeklySeries(txs, from, to),
      categories: byCategory(txs),
      mom: monthOverMonth(transactions, endMonth),
      endMonth,
    };
  }, [transactions, from, to]);

  if (status === 'loading') return <Screen><Skeleton height={44} /><Skeleton height={280} radius={18} /></Screen>;
  if (status === 'error') return <Screen><ErrorState message={error ?? ''} onRetry={reload} /></Screen>;

  const exportCSV = async () => {
    try {
      await exportTextFile(`spendwise-${from}-to-${to}.csv`, transactionsToCSV(r.txs, currency));
      toast.show(`Exported ${r.txs.length} transactions`, 'success');
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Export failed', 'error');
    }
  };

  const rate = savingsRate(r.t.income, r.t.expense);
  const barData =
    granularity === 'month'
      ? r.monthly.map((p) => ({ key: p.month, label: monthLabel(p.month, { short: true, withYear: false }), fullLabel: monthLabel(p.month), values: [p.income, p.expense] }))
      : r.weekly.map((w) => ({ key: w.weekStart, label: formatDate(w.weekStart, { withYear: false }), fullLabel: `Week of ${formatDate(w.weekStart)}`, values: [w.income, w.expense] }));

  return (
    <Screen>
      <View style={{ gap: 12 }}>
        <View style={styles.controls}>
          {PRESETS.map((p) => (
            <Chip key={p.id} label={p.label} selected={preset === p.id} onPress={() => setPreset(p.id)} />
          ))}
          <View style={{ flex: 1 }} />
          <Button label="Export CSV" icon="download" variant="secondary" size="sm" onPress={exportCSV} disabled={r.txs.length === 0} />
        </View>
        {preset === 'custom' && (
          <View style={{ flexDirection: 'row', gap: 12, maxWidth: 520 }}>
            <View style={{ flex: 1 }}>
              <DateField label="From" value={custom.from} max={custom.to} onChange={(d) => setCustom((c) => ({ ...c, from: d }))} />
            </View>
            <View style={{ flex: 1 }}>
              <DateField label="To" value={custom.to} min={custom.from} onChange={(d) => setCustom((c) => ({ ...c, to: d }))} />
            </View>
          </View>
        )}
        <Text variant="caption" tone="muted">{`Showing ${formatDate(from)} – ${formatDate(to)} · ${r.txs.length} transactions`}</Text>
      </View>

      {r.txs.length === 0 ? (
        <Card>
          <EmptyState icon="bar-chart-2" title="Nothing to report for this range" message="Pick a wider date range, or record some transactions first." />
        </Card>
      ) : (
        <>
          <View style={[styles.kpis, { gap: isMobile ? 12 : 16 }]}>
            <Kpi icon="arrow-down-left" label="Income" value={formatMoney(r.t.income, currency)} tone="income" />
            <Kpi icon="arrow-up-right" label="Expenses" value={formatMoney(r.t.expense, currency)} tone="expense" />
            <Kpi icon="activity" label="Net" value={formatMoney(r.t.net, currency, { sign: 'always' })} tone={r.t.net >= 0 ? 'income' : 'expense'} />
            <Kpi icon="percent" label="Savings rate" value={r.t.income > 0 ? formatPercent(rate) : '—'} hint={r.t.income > 0 ? 'Share of income not spent' : 'No income in range'} tone="default" />
          </View>

          <Card
            title="Income vs. expenses"
            subtitle={granularity === 'month' ? 'Monthly totals' : 'Weekly totals (weeks start Monday)'}
            action={
              <View style={{ width: 180 }}>
                <Segmented size="sm" accessibilityLabel="Chart granularity" value={granularity} onChange={setGranularity} options={[{ value: 'month', label: 'Monthly' }, { value: 'week', label: 'Weekly' }]} />
              </View>
            }
          >
            {asTable ? (
              <SummaryTable rows={barData.map((d) => ({ label: d.fullLabel, income: d.values[0], expense: d.values[1] }))} currency={currency} />
            ) : (
              <>
                <GroupedBarChart data={barData} series={[{ label: 'Income', color: colors.income }, { label: 'Expenses', color: colors.expense }]} currency={currency} height={isMobile ? 200 : 240} />
                <Legend items={[{ label: 'Income', color: colors.income }, { label: 'Expenses', color: colors.expense }]} />
              </>
            )}
            <Button label={asTable ? 'Show chart' : 'Show as table'} icon={asTable ? 'bar-chart-2' : 'list'} variant="ghost" size="sm" onPress={() => setAsTable((v) => !v)} style={{ alignSelf: 'flex-start', marginTop: 6 }} />
          </Card>

          {forecast.kind === 'forecast' && <ForecastCard forecast={forecast} limit={currentLimit} currency={currency} />}

          <Row stackBelow="desktop">
            <Col flex={1}>
              <CategoryBreakdown categories={r.categories} currency={currency} total={r.t.expense} title="Category breakdown" />
            </Col>
            <Col flex={1.4}>
              <Card title="Month-over-month" subtitle={`${monthLabel(r.endMonth)} vs. ${monthLabel(addMonths(r.endMonth, -1))}`}>
                <View style={styles.tableHead}>
                  <Text variant="overline" tone="subtle" style={{ flex: 2 }}>
                    Category
                  </Text>
                  {!isMobile && (
                    <Text variant="overline" tone="subtle" style={styles.num}>
                      Previous
                    </Text>
                  )}
                  <Text variant="overline" tone="subtle" style={styles.num}>
                    Current
                  </Text>
                  <Text variant="overline" tone="subtle" style={styles.num}>
                    Change
                  </Text>
                </View>
                <Divider />
                {r.mom.slice(0, 10).map((c) => {
                  const up = c.delta > 0;
                  return (
                    <View key={c.categoryId} style={styles.tableRow} accessible accessibilityLabel={`${c.label}: ${formatMoney(c.current, currency)} this month, ${formatMoney(c.previous, currency)} last month, ${up ? 'up' : 'down'} ${formatMoney(Math.abs(c.delta), currency)}`}>
                      <View style={{ flex: 2, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <CategoryIcon categoryId={c.categoryId} size={28} />
                        <Text variant="body" numberOfLines={1} style={{ flex: 1 }}>
                          {c.label}
                        </Text>
                      </View>
                      {!isMobile && (
                        <Text variant="body" tone="muted" numeric style={styles.num}>
                          {formatMoney(c.previous, currency)}
                        </Text>
                      )}
                      <Text variant="body" numeric style={styles.num}>
                        {formatMoney(c.current, currency)}
                      </Text>
                      <View style={[styles.num, { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 4 }]}>
                        {c.delta !== 0 && <Feather name={up ? 'arrow-up' : 'arrow-down'} size={12} color={up ? colors.expense : colors.income} />}
                        <Text variant="caption" numeric style={{ color: c.delta === 0 ? colors.textMuted : up ? colors.expense : colors.income, fontWeight: '600' }}>
                          {c.changePct == null ? 'New' : formatPercent(c.changePct, { sign: true })}
                        </Text>
                      </View>
                    </View>
                  );
                })}
                <Text variant="caption" tone="subtle" style={{ marginTop: 8 }}>
                  Higher spending is marked with an up arrow; lower with a down arrow.
                </Text>
              </Card>
            </Col>
          </Row>

          <Card title="Savings rate by month" subtitle="(Income − expenses) ÷ income">
            <View style={{ gap: 10 }}>
              {r.monthly.map((p) => (
                <View key={p.month} style={styles.rateRow}>
                  <Text variant="label" style={{ width: isMobile ? 70 : 120 }}>
                    {monthLabel(p.month, { short: isMobile })}
                  </Text>
                  <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.surfaceMuted, overflow: 'hidden' }}>
                    <View style={{ width: `${Math.max(0, Math.min(100, p.savingsRate))}%`, height: '100%', backgroundColor: p.savingsRate >= 0 ? colors.income : colors.expense, borderRadius: 4 }} />
                  </View>
                  <Text variant="label" numeric style={{ width: 64, textAlign: 'right', color: p.income === 0 ? colors.textSubtle : p.savingsRate >= 0 ? colors.income : colors.expense }}>
                    {p.income === 0 ? '—' : formatPercent(p.savingsRate)}
                  </Text>
                </View>
              ))}
            </View>
          </Card>
        </>
      )}
    </Screen>
  );
}

/** Accessible tabular version of the income/expense chart. */
function SummaryTable({ rows, currency }: { rows: { label: string; income: number; expense: number }[]; currency: CurrencyCode }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="summary" aria-label="Income and expenses by period">
      <View style={[styles.tableHead, { borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth }]}>
        {['Period', 'Income', 'Expenses', 'Net'].map((h, i) => (
          <Text key={h} variant="overline" tone="subtle" style={i === 0 ? { flex: 2 } : styles.num}>
            {h}
          </Text>
        ))}
      </View>
      {rows.map((r) => (
        <View key={r.label} style={styles.tableRow}>
          <Text variant="body" style={{ flex: 2 }}>
            {r.label}
          </Text>
          <Text variant="body" numeric tone="income" style={styles.num}>
            {formatMoney(r.income, currency)}
          </Text>
          <Text variant="body" numeric tone="expense" style={styles.num}>
            {formatMoney(r.expense, currency)}
          </Text>
          <Text variant="bodyStrong" numeric style={styles.num}>
            {formatMoney(r.income - r.expense, currency, { sign: 'always' })}
          </Text>
        </View>
      ))}
    </View>
  );
}

function Kpi({ icon, label, value, tone, hint }: { icon: FeatherName; label: string; value: string; tone: 'income' | 'expense' | 'default'; hint?: string }) {
  const { colors } = useTheme();
  const c = tone === 'income' ? colors.income : tone === 'expense' ? colors.expense : colors.primary;
  return (
    <Card style={{ flex: 1, minWidth: 150 }} padding={16}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Feather name={icon} size={14} color={c} />
        <Text variant="caption" tone="muted">
          {label}
        </Text>
      </View>
      <Text variant="title" numeric style={{ marginTop: 6, fontSize: 21 }} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {hint && (
        <Text variant="caption" tone="subtle">
          {hint}
        </Text>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  controls: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  kpis: { flexDirection: 'row', flexWrap: 'wrap' },
  tableHead: { flexDirection: 'row', gap: 8, paddingVertical: 8 },
  tableRow: { flexDirection: 'row', gap: 8, alignItems: 'center', paddingVertical: 8 },
  num: { flex: 1, textAlign: 'right' },
  rateRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});

