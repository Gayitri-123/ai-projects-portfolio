import { Feather } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BudgetRow } from '@/components/finance/BudgetRow';
import { CategoryIcon } from '@/components/finance/CategoryIcon';
import { Col, Row, Screen } from '@/components/layout/Screen';
import { useLayout } from '@/components/layout/useLayout';
import { Button, PressableCard } from '@/components/ui/Button';
import { Card, Divider } from '@/components/ui/Card';
import { EmptyState, ErrorState, InlineNotice, Pill, ProgressBar, Skeleton, StatusPill } from '@/components/ui/Feedback';
import { SelectField } from '@/components/ui/Pickers';
import { ConfirmDialog, Sheet } from '@/components/ui/Sheet';
import { AmountInput } from '@/components/ui/TextField';
import { Text } from '@/components/ui/Text';
import { categoriesFor, getCategory } from '@/data/categories';
import { addMonths, currentMonth, daysInMonth, monthLabel, today } from '@/lib/dates';
import { budgetHistory, budgetSummary, type BudgetUsage } from '@/lib/finance';
import { floorDivToMajor, formatMoney, formatPercent, parseAmount, toInputString } from '@/lib/money';
import { forecastMonth } from '@/lib/forecast';
import { ForecastCard } from '@/components/finance/ForecastCard';
import { WarnThresholdControl } from '@/features/budgets/WarnThresholdControl';
import { useAppStore, useBudgetOptions } from '@/store/AppStore';
import { useTheme } from '@/theme/ThemeProvider';
import type { Budget, CategoryId, CurrencyCode } from '@/models/types';

type Editing = { budget: Budget | null; categoryId: CategoryId | null; amount: string } | null;

export function BudgetsScreen() {
  const { budgets, transactions, profile, selectedMonth: month, setSelectedMonth, status, error, reload, upsertBudget, deleteBudget } = useAppStore();
  const currency: CurrencyCode = profile?.currency ?? 'INR';
  const { isMobile } = useLayout();
  const [editing, setEditing] = useState<Editing>(null);
  const [amountError, setAmountError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copying, setCopying] = useState(false);

  const budgetOpts = useBudgetOptions();
  const s = useMemo(() => budgetSummary(budgets, transactions, month, budgetOpts), [budgets, transactions, month, budgetOpts]);
  const forecast = useMemo(() => forecastMonth(transactions, month, { currency }), [transactions, month, currency]);
  const history = useMemo(() => budgetHistory(budgets, transactions, month, 6, budgetOpts), [budgets, transactions, month, budgetOpts]);
  const prevMonthBudgets = budgets.filter((b) => b.month === addMonths(month, -1));
  const thisMonthBudgets = budgets.filter((b) => b.month === month);

  if (status === 'loading') {
    return (
      <Screen>
        <Skeleton height={160} radius={18} />
        <Skeleton height={320} radius={18} />
      </Screen>
    );
  }
  if (status === 'error') return <Screen><ErrorState message={error ?? ''} onRetry={reload} /></Screen>;

  const open = (u: { budget: Budget | null; categoryId: CategoryId | null; limit?: number }) => {
    setAmountError(undefined);
    setEditing({ budget: u.budget, categoryId: u.categoryId, amount: u.limit ? toInputString(u.limit, currency) : '' });
  };

  const save = async () => {
    if (!editing) return;
    const r = parseAmount(editing.amount, currency);
    if (!r.ok) return setAmountError(r.error);
    setSaving(true);
    const result = await upsertBudget({ month, categoryId: editing.categoryId, limit: r.value });
    setSaving(false);
    if (result.ok) setEditing(null);
    else if (result.fieldErrors) setAmountError(Object.values(result.fieldErrors)[0]);
  };

  const copyLastMonth = async () => {
    setCopying(true);
    for (const b of prevMonthBudgets) await upsertBudget({ month, categoryId: b.categoryId, limit: b.limit });
    setCopying(false);
  };

  const usedCategoryIds = new Set(s.categories.map((c) => c.categoryId));
  const available = categoriesFor('expense').filter((c) => !usedCategoryIds.has(c.id) || c.id === editing?.categoryId);

  return (
    <Screen>
      {thisMonthBudgets.length === 0 && prevMonthBudgets.length > 0 && (
        <InlineNotice tone="info" title={`No budgets for ${monthLabel(month)} yet`}>
          <View style={{ gap: 8, alignItems: 'flex-start' }}>
            <Text variant="caption" tone="muted">{`You had ${prevMonthBudgets.length} budgets in ${monthLabel(addMonths(month, -1))}.`}</Text>
            <Button label="Copy last month’s budgets" icon="copy" size="sm" variant="secondary" loading={copying} onPress={copyLastMonth} />
          </View>
        </InlineNotice>
      )}

      <OverallCard usage={s.overall} month={month} currency={currency} onEdit={() => open({ budget: s.overall?.budget ?? null, categoryId: null, limit: s.overall?.limit })} explicit={!!s.overall?.budget} />
      {forecast.kind === 'forecast' && <ForecastCard forecast={forecast} limit={s.overall?.limit ?? null} currency={currency} />}

      <Row stackBelow="desktop">
        <Col flex={1.6}>
          <Card title="Category budgets" subtitle={`${s.categories.length} limit${s.categories.length === 1 ? '' : 's'} · ${monthLabel(month)}`} action={<Button label={isMobile ? 'Add' : 'Add budget'} icon="plus" size="sm" onPress={() => open({ budget: null, categoryId: available[0]?.id ?? 'food' })} disabled={available.length === 0} />}>
            {s.categories.length === 0 ? (
              <EmptyState compact icon="pie-chart" title="No category limits yet" message="Set limits for the categories you want to keep an eye on. We’ll warn you at 80% and flag overspending." actionLabel="Add budget" onAction={() => open({ budget: null, categoryId: 'food' })} />
            ) : (
              <View style={{ gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <Legend warnAt={budgetOpts.warnAt ?? 80} />
                  <WarnThresholdControl compact />
                </View>
                {s.categories.map((u) => (
                  <BudgetRow key={u.categoryId} usage={u} currency={currency} onPress={() => open({ budget: u.budget, categoryId: u.categoryId, limit: u.limit })} />
                ))}
              </View>
            )}
          </Card>
          {s.unbudgeted.length > 0 && (
            <Card title="Spending without a limit" subtitle="Categories you spent on this month that have no budget">
              {s.unbudgeted.map((c) => (
                <View key={c.categoryId} style={styles.unbudgeted}>
                  <CategoryIcon categoryId={c.categoryId} size={32} />
                  <Text variant="body" style={{ flex: 1 }}>
                    {c.label}
                  </Text>
                  <Text variant="bodyStrong" numeric>
                    {formatMoney(c.amount, currency)}
                  </Text>
                  <Button label="Set limit" size="sm" variant="ghost" onPress={() => open({ budget: null, categoryId: c.categoryId })} />
                </View>
              ))}
            </Card>
          )}
        </Col>
        <Col flex={1}>
          <Card title="Budget history" subtitle="Overall spending vs. limit · tap a month to review it">
            <View style={{ gap: 14 }}>
              {history.map((h) => (
                <PressableCard key={h.month} onPress={() => setSelectedMonth(h.month)} style={{ gap: 6, padding: 6, borderRadius: 10 }} accessibilityLabel={`${monthLabel(h.month)}: spent ${formatMoney(h.spent, currency)}${h.limit ? ` of ${formatMoney(h.limit, currency)}` : ', no budget'}`} accessibilityHint="Shows this month's budgets">
                  <View style={styles.histRow}>
                    <Text variant="label" style={{ flex: 1 }}>
                      {monthLabel(h.month)}
                    </Text>
                    {h.status ? <StatusPill status={h.status} /> : <Text variant="caption" tone="subtle">No budget</Text>}
                  </View>
                  {h.limit ? <ProgressBar value={(h.spent * 100) / h.limit} status={h.status ?? 'ok'} accessibilityLabel={`${monthLabel(h.month)} budget used`} height={6} /> : null}
                  <Text variant="caption" tone="muted" numeric>
                    {h.limit ? `${formatMoney(h.spent, currency)} of ${formatMoney(h.limit, currency)} · ${formatPercent((h.spent * 100) / h.limit)}` : `${formatMoney(h.spent, currency)} spent`}
                  </Text>
                </PressableCard>
              ))}
            </View>
          </Card>
        </Col>
      </Row>

      <Sheet
        visible={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.budget ? 'Edit budget' : 'New budget'}
        subtitle={monthLabel(month)}
        footer={
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {editing?.budget ? <Button label="Remove" variant="dangerGhost" icon="trash-2" onPress={() => setConfirmDelete(true)} /> : null}
            <View style={{ flex: 1 }} />
            <Button label="Cancel" variant="secondary" onPress={() => setEditing(null)} />
            <Button label="Save budget" onPress={save} loading={saving} />
          </View>
        }
      >
        {editing && (
          <>
            {editing.categoryId === null ? (
              <Text variant="bodyStrong">Overall monthly budget</Text>
            ) : (
              <SelectField label="Category" value={editing.categoryId} options={available.map((c) => ({ id: c.id, label: c.label, icon: c.icon }))} onChange={(id) => setEditing({ ...editing, categoryId: id })} />
            )}
            <AmountInput label="Monthly limit" value={editing.amount} onChangeText={(t) => { setEditing({ ...editing, amount: t }); setAmountError(undefined); }} currency={currency} error={amountError} size="md" autoFocus />
            {editing.categoryId && (
              <Text variant="caption" tone="muted">{`Spent so far in ${monthLabel(month)}: ${formatMoney(s.categories.find((c) => c.categoryId === editing.categoryId)?.spent ?? s.unbudgeted.find((c) => c.categoryId === editing.categoryId)?.amount ?? 0, currency)}`}</Text>
            )}
          </>
        )}
      </Sheet>

      <ConfirmDialog
        visible={confirmDelete}
        title="Remove this budget?"
        message={editing ? `The ${editing.categoryId ? getCategory(editing.categoryId).label : 'overall'} limit for ${monthLabel(month)} will be removed. Your transactions are not affected.` : ''}
        confirmLabel="Remove"
        destructive
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          if (editing?.budget) await deleteBudget(editing.budget.id);
          setConfirmDelete(false);
          setEditing(null);
        }}
      />
    </Screen>
  );
}

function Legend({ warnAt }: { warnAt: number }) {
  const { colors } = useTheme();
  return (
    <View style={styles.legend}>
      <View style={styles.legendItem}>
        <Feather name="check-circle" size={12} color={colors.primary} />
        <Text variant="caption" tone="muted">
          {`Under ${warnAt}%`}
        </Text>
      </View>
      <View style={styles.legendItem}>
        <Feather name="alert-triangle" size={12} color={colors.warning} />
        <Text variant="caption" tone="muted">
          {`${warnAt}–100%`}
        </Text>
      </View>
      <View style={styles.legendItem}>
        <Feather name="alert-octagon" size={12} color={colors.expense} />
        <Text variant="caption" tone="muted">
          Over limit
        </Text>
      </View>
    </View>
  );
}

function OverallCard({ usage, month, currency, onEdit, explicit }: { usage: BudgetUsage | null; month: string; currency: CurrencyCode; onEdit: () => void; explicit: boolean }) {
  const { colors } = useTheme();
  const { isMobile } = useLayout();
  if (!usage) {
    return (
      <Card>
        <EmptyState compact icon="sliders" title="No overall budget" message={`Set one monthly limit for ${monthLabel(month)} to see how much you have left to spend.`} actionLabel="Set monthly budget" onAction={onEdit} />
      </Card>
    );
  }
  const isCurrent = month === currentMonth();
  const day = Number(today().slice(8));
  const daysLeft = isCurrent ? daysInMonth(month) - day + 1 : 0;
  const perDay = isCurrent && usage.remaining > 0 ? floorDivToMajor(usage.remaining, daysLeft, currency) : null;
  return (
    <Card>
      <View style={{ flexDirection: isMobile ? 'column' : 'row', gap: 20 }}>
        <View style={{ flex: 1, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text variant="label" tone="muted">{`Overall budget · ${monthLabel(month)}`}</Text>
            <StatusPill status={usage.status} />
          </View>
          <Text variant="display" numeric style={{ color: usage.remaining < 0 ? colors.expense : colors.text }}>
            {usage.remaining < 0 ? `${formatMoney(-usage.remaining, currency)} over` : `${formatMoney(usage.remaining, currency)} left`}
          </Text>
          <ProgressBar value={usage.used} status={usage.status} height={12} accessibilityLabel={`Overall budget ${formatPercent(usage.used)} used`} />
          <Text variant="caption" tone="muted" numeric>{`${formatMoney(usage.spent, currency)} spent of ${formatMoney(usage.limit, currency)} · ${formatPercent(usage.used)} used${explicit ? '' : ' · using your default budget'}`}</Text>
        </View>
        <Divider style={isMobile ? undefined : { width: StyleSheet.hairlineWidth, height: '100%' }} />
        <View style={{ gap: 12, minWidth: 220 }}>
          {perDay != null && <Metric label="Safe to spend per day" value={formatMoney(perDay, currency)} hint={`${daysLeft} day${daysLeft === 1 ? '' : 's'} left`} />}
          <Button label="Edit overall budget" icon="edit-2" variant="secondary" size="sm" onPress={onEdit} />
        </View>
      </View>
    </Card>
  );
}

function Metric({ label, value, hint, warn }: { label: string; value: string; hint?: string; warn?: boolean }) {
  return (
    <View>
      <Text variant="caption" tone="subtle">
        {label}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Text variant="heading" numeric tone={warn ? 'warning' : 'default'}>
          {value}
        </Text>
        {warn && <Pill label="Above limit" icon="alert-triangle" tone="warning" />}
      </View>
      {hint && (
        <Text variant="caption" tone="subtle">
          {hint}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  unbudgeted: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  histRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingHorizontal: 10, paddingBottom: 6 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
