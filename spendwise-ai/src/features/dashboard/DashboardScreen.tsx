import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { DonutChart, Legend, SpendingLineChart, type DonutSlice } from '@/components/charts/Charts';
import { BudgetRow } from '@/components/finance/BudgetRow';
import { categoryColor } from '@/components/finance/CategoryIcon';
import { GoalCard } from '@/components/finance/GoalCard';
import { TransactionRow } from '@/components/finance/TransactionRow';
import { Col, Row, Screen } from '@/components/layout/Screen';
import { useLayout } from '@/components/layout/useLayout';
import { Button, PressableCard, type FeatherName } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Text } from '@/components/ui/Text';
import { addMonths, currentMonth, formatDate, greeting, monthEnd, monthLabel, today } from '@/lib/dates';
import { availableBalance, budgetSummary, byCategory, dailySpending, goalProgress, inMonth, totals } from '@/lib/finance';
import { formatMoney, formatPercent } from '@/lib/money';
import { useAppStore, useBudgetOptions } from '@/store/AppStore';
import { useTheme } from '@/theme/ThemeProvider';
import { palette } from '@/theme/tokens';
import type { CurrencyCode } from '@/models/types';

export function DashboardScreen() {
  const store = useAppStore();
  const { transactions, budgets, goals, contributions, profile, selectedMonth: month, status } = store;
  const budgetOpts = useBudgetOptions();
  const { isMobile } = useLayout();
  const router = useRouter();
  const currency: CurrencyCode = profile?.currency ?? 'INR';

  const d = useMemo(() => {
    const asOf = month === currentMonth() ? today() : monthEnd(month);
    const monthTx = inMonth(transactions, month);
    const t = totals(monthTx);
    const prev = totals(inMonth(transactions, addMonths(month, -1)));
    const budget = budgetSummary(budgets, transactions, month, budgetOpts);
    return {
      asOf,
      t,
      prev,
      balance: availableBalance(transactions, asOf),
      budget,
      daily: dailySpending(transactions, month),
      prevDaily: dailySpending(transactions, addMonths(month, -1)),
      categories: byCategory(monthTx),
      recent: transactions.filter((x) => x.date <= asOf).slice(0, 6),
      goals: goals.map((g) => goalProgress(g, contributions, profile?.currency)),
    };
  }, [transactions, budgets, goals, contributions, budgetOpts, profile?.currency, month]);

  if (status === 'loading' || (status === 'idle' && !profile)) return <DashboardSkeleton />;
  if (status === 'error') return <Screen><ErrorState message={store.error ?? 'Please check your connection.'} onRetry={store.reload} /></Screen>;

  const name = profile?.displayName ?? '';
  const hasAny = transactions.length > 0;

  const header = (
    <View style={{ gap: 2 }}>
      <Text variant={isMobile ? 'heading' : 'title'}>{`${greeting()}${name && name !== 'there' ? `, ${name}` : ''}`}</Text>
      <Text variant="caption" tone="muted">
        {month === currentMonth() ? `Here’s your money so far in ${monthLabel(month)}.` : `Viewing ${monthLabel(month)}.`}
      </Text>
    </View>
  );

  if (!hasAny) {
    return (
      <Screen>
        {header}
        <Card>
          <EmptyState icon="plus-circle" title="Record your first transaction" message="Add an income or expense and your balance, budgets and charts will build themselves from it." actionLabel="Add transaction" onAction={() => router.push('/transaction/new')} secondaryLabel="Set a budget" onSecondary={() => router.navigate('/budgets')} />
        </Card>
      </Screen>
    );
  }

  const balanceCard = <BalanceCard balance={d.balance} asOf={d.asOf} currency={currency} t={d.t} prevExpense={d.prev.expense} month={month} mobile={isMobile} />;
  const trend = (
    <Card title="Spending this month" subtitle={`Cumulative, ${monthLabel(month)} vs. ${monthLabel(addMonths(month, -1), { withYear: false })}`}>
      <SpendingLineChart
        points={d.daily.map((p) => p.cumulative)}
        comparison={d.prevDaily.map((p) => p.cumulative)}
        budget={d.budget.overall?.limit}
        currency={currency}
        totalDays={Number(monthEnd(month).slice(8))}
        labelFor={(i) => formatDate(`${month}-${String(i + 1).padStart(2, '0')}`, { withYear: false })}
        height={isMobile ? 170 : 210}
      />
      <TrendLegend hasBudget={!!d.budget.overall} />
    </Card>
  );
  const breakdown = <CategoryBreakdown categories={d.categories} currency={currency} total={d.t.expense} />;
  const recent = (
    <Card title="Recent transactions" action={<Button label="View all" variant="ghost" size="sm" iconRight="arrow-right" onPress={() => router.navigate('/transactions')} />} padding={isMobile ? 12 : 20}>
      {d.recent.map((tx) => (
        <TransactionRow key={tx.id} tx={tx} currency={currency} onPress={() => router.push(`/transaction/${tx.id}`)} />
      ))}
    </Card>
  );
  const budgetCard = (
    <Card title="Budgets" subtitle={d.budget.overall ? `${formatMoney(d.budget.overall.spent, currency)} of ${formatMoney(d.budget.overall.limit, currency)} overall` : 'No overall budget set'} action={<Button label="Manage" variant="ghost" size="sm" onPress={() => router.navigate('/budgets')} />}>
      {d.budget.categories.length === 0 ? (
        <EmptyState compact icon="pie-chart" title="No category budgets" message="Set limits for categories like food or shopping to get early warnings." actionLabel="Create budget" onAction={() => router.navigate('/budgets')} />
      ) : (
        <View style={{ gap: 4 }}>
          {d.budget.categories.slice(0, isMobile ? 4 : 5).map((u) => (
            <BudgetRow key={u.categoryId} usage={u} currency={currency} dense />
          ))}
        </View>
      )}
    </Card>
  );
  const goalsCard = (
    <Card title="Savings goals" action={<Button label="All goals" variant="ghost" size="sm" onPress={() => router.navigate('/goals')} />} padding={isMobile ? 12 : 20}>
      {d.goals.length === 0 ? (
        <EmptyState compact icon="target" title="No goals yet" message="Create a goal and we’ll suggest a monthly amount to reach it." actionLabel="New goal" onAction={() => router.navigate('/goals')} />
      ) : (
        d.goals.slice(0, 3).map((g) => <GoalCard key={g.goal.id} p={g} currency={currency} compact onPress={() => router.navigate('/goals')} />)
      )}
    </Card>
  );
  const insights = <InsightsCard budget={d.budget} categories={d.categories} t={d.t} currency={currency} />;

  if (isMobile) {
    return (
      <Screen onRefresh={store.reload}>
        {header}
        {balanceCard}
        <QuickAdd />
        {budgetCard}
        {recent}
        {goalsCard}
        {insights}
        {trend}
        {breakdown}
      </Screen>
    );
  }

  return (
    <Screen>
      {header}
      {balanceCard}
      <Row stackBelow="desktop">
        <Col flex={1.7}>{trend}</Col>
        <Col flex={1}>{breakdown}</Col>
      </Row>
      <Row stackBelow="desktop">
        <Col flex={1.7}>{recent}</Col>
        <Col flex={1}>{budgetCard}</Col>
      </Row>
      <Row stackBelow="desktop">
        <Col flex={1.7}>{goalsCard}</Col>
        <Col flex={1}>{insights}</Col>
      </Row>
    </Screen>
  );
}

function BalanceCard({ balance, asOf, currency, t, prevExpense, month, mobile }: { balance: number; asOf: string; currency: CurrencyCode; t: ReturnType<typeof totals>; prevExpense: number; month: string; mobile: boolean }) {
  const { colors, radius, scheme } = useTheme();
  const change = prevExpense > 0 ? Math.round(((t.expense - prevExpense) * 1000) / prevExpense) / 10 : null;
  return (
    <View style={[styles.balance, { backgroundColor: scheme === 'light' ? palette.navy800 : colors.surfaceRaised, borderRadius: radius.xl, borderColor: colors.border, padding: mobile ? 20 : 28, flexDirection: mobile ? 'column' : 'row' }]}>
      <View style={{ flex: mobile ? undefined : 1.2, gap: 6 }}>
        <View style={styles.inline}>
          <Text variant="label" style={{ color: '#B9C7DA' }}>
            Available balance
          </Text>
        </View>
        <Text variant={mobile ? 'display' : 'hero'} numeric style={{ color: balance < 0 ? '#F49A9E' : '#FFFFFF' }} accessibilityLabel={`Available balance ${formatMoney(balance, currency)}`}>
          {formatMoney(balance, currency)}
        </Text>
        <Text variant="caption" style={{ color: '#9FB0C6' }}>
          {`All recorded income minus expenses up to ${formatDate(asOf)}. Not linked to a bank account.`}
        </Text>
      </View>
      <View style={[styles.stats, mobile ? { marginTop: 18 } : { flex: 2 }]}>
        <HeroStat icon="arrow-down-left" label={`Income · ${monthLabel(month, { short: true, withYear: false })}`} value={formatMoney(t.income, currency)} tone="#4FD1A5" />
        <HeroStat icon="arrow-up-right" label={`Expenses · ${monthLabel(month, { short: true, withYear: false })}`} value={formatMoney(t.expense, currency)} tone="#F49A9E" hint={change != null ? `${formatPercent(change, { sign: true })} vs last month` : undefined} />
        <HeroStat icon="activity" label="Net this month" value={formatMoney(t.net, currency, { sign: 'always' })} tone={t.net >= 0 ? '#4FD1A5' : '#F49A9E'} />
      </View>
    </View>
  );
}

function HeroStat({ icon, label, value, tone, hint }: { icon: FeatherName; label: string; value: string; tone: string; hint?: string }) {
  return (
    <View style={[styles.heroStat]}>
      <View style={styles.inline}>
        <Feather name={icon} size={14} color={tone} />
        <Text variant="caption" style={{ color: '#B9C7DA' }}>
          {label}
        </Text>
      </View>
      <Text variant="title" numeric style={{ color: '#FFFFFF', fontSize: 20 }} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {hint && (
        <Text variant="caption" style={{ color: '#9FB0C6' }}>
          {hint}
        </Text>
      )}
    </View>
  );
}

function QuickAdd() {
  const router = useRouter();
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Button label="Add expense" icon="minus-circle" onPress={() => router.push('/transaction/new?type=expense')} style={{ flex: 1 }} size="lg" />
      <Button label="Add income" icon="plus-circle" variant="secondary" onPress={() => router.push('/transaction/new?type=income')} style={{ flex: 1 }} size="lg" />
    </View>
  );
}

function TrendLegend({ hasBudget }: { hasBudget: boolean }) {
  const { colors } = useTheme();
  return <Legend items={[{ label: 'This month', color: colors.primary }, { label: 'Last month', color: colors.textSubtle, dashed: true }, ...(hasBudget ? [{ label: 'Monthly budget', color: colors.warning, dashed: true }] : [])]} />;
}

export function CategoryBreakdown({ categories, currency, total, title = 'Where it went' }: { categories: ReturnType<typeof byCategory>; currency: CurrencyCode; total: number; title?: string }) {
  const { colors } = useTheme();
  // Categories with a fixed palette slot keep their colour; the rest fold into "Other".
  const slices = useMemo(() => {
    const named = categories.filter((c) => categoryColor(c.categoryId, colors) !== colors.chartOther);
    const other = categories.filter((c) => !named.includes(c));
    const out: (DonutSlice & { share: number })[] = named.map((c) => ({ key: c.categoryId, label: c.label, value: c.amount, color: categoryColor(c.categoryId, colors), share: c.share }));
    if (other.length) {
      const v = other.reduce((a, c) => a + c.amount, 0);
      out.push({ key: 'other', label: `Other (${other.length})`, value: v, color: colors.chartOther, share: Math.round((v * 1000) / Math.max(1, total)) / 10 });
    }
    return out;
  }, [categories, colors, total]);

  return (
    <Card title={title} subtitle="Expenses by category">
      {categories.length === 0 ? (
        <EmptyState compact icon="pie-chart" title="No expenses yet" message="Spending for this period will be broken down here." />
      ) : (
        <View style={{ alignItems: 'center', gap: 16 }}>
          <DonutChart slices={slices} currency={currency} centerLabel="Total spent" centerValue={formatMoney(total, currency, { compact: total >= 10_000_000 })} />
          <View style={{ alignSelf: 'stretch', gap: 8 }}>
            {slices.map((s) => (
              <View key={s.key} style={styles.legendRow}>
                <View style={[styles.swatch, { backgroundColor: s.color }]} />
                <Text variant="caption" style={{ flex: 1 }} numberOfLines={1}>
                  {s.label}
                </Text>
                <Text variant="caption" tone="muted" numeric style={{ width: 48, textAlign: 'right' }}>
                  {formatPercent(s.share)}
                </Text>
                <Text variant="caption" numeric style={{ fontWeight: '600', minWidth: 76, textAlign: 'right' }}>
                  {formatMoney(s.value, currency)}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </Card>
  );
}

function InsightsCard({ budget, categories, t, currency }: { budget: ReturnType<typeof budgetSummary>; categories: ReturnType<typeof byCategory>; t: ReturnType<typeof totals>; currency: CurrencyCode }) {
  const router = useRouter();
  const { colors } = useTheme();
  const over = budget.categories.filter((c) => c.status === 'over');
  const items: { icon: FeatherName; color: string; text: string }[] = [];
  if (categories[0]) items.push({ icon: 'trending-up', color: colors.primary, text: `${categories[0].label} is your top category at ${formatMoney(categories[0].amount, currency)} (${formatPercent(categories[0].share)} of spending).` });
  if (over.length) items.push({ icon: 'alert-octagon', color: colors.expense, text: `${over.map((o) => o.label).join(', ')} ${over.length === 1 ? 'is' : 'are'} over budget this month.` });
  if (t.income > 0) items.push({ icon: 'percent', color: colors.income, text: `You’ve kept ${formatPercent(Math.round(((t.income - t.expense) * 1000) / t.income) / 10)} of this month’s income so far.` });

  return (
    <Card title="AI insights" subtitle="Computed from your recorded transactions">
      <View style={{ gap: 12 }}>
        {items.map((i) => (
          <View key={i.text} style={styles.insight}>
            <Feather name={i.icon} size={16} color={i.color} style={{ marginTop: 2 }} />
            <Text variant="body" style={{ flex: 1 }}>
              {i.text}
            </Text>
          </View>
        ))}
        <PressableCard onPress={() => router.navigate('/assistant')} accessibilityLabel="Ask the AI assistant" style={[styles.ask, { borderColor: colors.border }]}>
          <Feather name="message-circle" size={16} color={colors.primary} />
          <Text variant="label" tone="primary" style={{ flex: 1 }}>
            Ask “How can I reduce my monthly expenses?”
          </Text>
          <Feather name="arrow-right" size={16} color={colors.primary} />
        </PressableCard>
      </View>
    </Card>
  );
}

function DashboardSkeleton() {
  const { isMobile } = useLayout();
  return (
    <Screen>
      <Skeleton width={220} height={24} />
      <Skeleton height={isMobile ? 220 : 150} radius={18} />
      <Row>
        <Col flex={1.7}>
          <Card>
            <Skeleton width={160} height={16} />
            <Skeleton height={180} style={{ marginTop: 16 }} />
          </Card>
        </Col>
        <Col>
          <Card>
            <Skeleton width={120} height={16} />
            <Skeleton width={160} height={160} radius={80} style={{ marginTop: 16, alignSelf: 'center' }} />
          </Card>
        </Col>
      </Row>
      <Card>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 10 }}>
            <Skeleton width={40} height={40} radius={12} />
            <View style={{ flex: 1, gap: 6 }}>
              <Skeleton width="60%" height={12} />
              <Skeleton width="35%" height={10} />
            </View>
            <Skeleton width={70} height={14} />
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  balance: { gap: 20, borderWidth: StyleSheet.hairlineWidth },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  heroStat: { flex: 1, minWidth: 140, gap: 4, padding: 14, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.12)' },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  insight: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  ask: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1 },
});
