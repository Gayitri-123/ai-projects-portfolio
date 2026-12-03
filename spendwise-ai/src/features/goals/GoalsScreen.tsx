import { Feather } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, Pressable, StyleSheet, View } from 'react-native';

import { estimateText, GoalCard } from '@/components/finance/GoalCard';
import { Screen } from '@/components/layout/Screen';
import { useLayout } from '@/components/layout/useLayout';
import { Button, focusRing, IconButton, type FeatherName, type InteractionState } from '@/components/ui/Button';
import { Card, Divider } from '@/components/ui/Card';
import { Chip, Segmented } from '@/components/ui/Controls';
import { EmptyState, ErrorState, InlineNotice, ProgressBar, Skeleton } from '@/components/ui/Feedback';
import { DateField } from '@/components/ui/Pickers';
import { ConfirmDialog, Sheet } from '@/components/ui/Sheet';
import { AmountInput, TextField } from '@/components/ui/TextField';
import { Text } from '@/components/ui/Text';
import { GOAL_ICONS } from '@/data/categories';
import { addDays, addMonths, currentMonth, formatDate, monthEnd, today } from '@/lib/dates';
import { goalProgress, type GoalProgress } from '@/lib/finance';
import { newId } from '@/lib/ids';
import { formatMoney, formatPercent, parseAmount, toInputString } from '@/lib/money';
import { validateGoal, type GoalFormValues } from '@/lib/validation';
import { useAppStore } from '@/store/AppStore';
import { useTheme } from '@/theme/ThemeProvider';
import type { CurrencyCode, GoalContribution, GoalContributionInput, SavingsGoal } from '@/models/types';

type GoalErrors = Partial<Record<keyof GoalFormValues, string>>;

export function GoalsScreen() {
  const { goals, contributions, profile, status, error, reload, createGoal, updateGoal, deleteGoal } = useAppStore();
  const currency: CurrencyCode = profile?.currency ?? 'INR';
  const { colors } = useTheme();
  const { isMobile, isDesktop } = useLayout();
  const [form, setForm] = useState<{ goal: SavingsGoal | null; values: GoalFormValues; ids: { goalId: string; openingId: string } } | null>(null);
  const [errors, setErrors] = useState<GoalErrors>({});
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<SavingsGoal | null>(null);
  const [celebrate, setCelebrate] = useState<SavingsGoal | null>(null);

  const progress = useMemo(() => goals.map((g) => goalProgress(g, contributions, currency)), [goals, contributions, currency]);
  const open = progress.filter((p) => p.status !== 'completed');
  const done = progress.filter((p) => p.status === 'completed');
  const totalSaved = progress.reduce((a, p) => a + p.saved, 0);
  const totalTarget = goals.reduce((a, g) => a + g.target, 0);
  const monthlyNeeded = open.reduce((a, p) => a + (p.suggestedMonthly ?? 0), 0);
  const detail = progress.find((p) => p.goal.id === detailId) ?? null;

  if (status === 'loading') return <Screen><Skeleton height={120} radius={18} /><Skeleton height={260} radius={18} /></Screen>;
  if (status === 'error') return <Screen><ErrorState message={error ?? ''} onRetry={reload} /></Screen>;

  const startNew = () => {
    setErrors({});
    setForm({ goal: null, values: { title: '', target: '', startingAmount: '', targetDate: monthEnd(addMonths(currentMonth(), 6)), icon: 'target' }, ids: { goalId: newId(), openingId: newId() } });
  };
  const startEdit = (g: SavingsGoal) => {
    setErrors({});
    setForm({ goal: g, values: { title: g.title, target: toInputString(g.target, currency), startingAmount: '', targetDate: g.targetDate ?? '', icon: g.icon }, ids: { goalId: g.id, openingId: '' } });
  };

  const save = async () => {
    if (!form || savingRef.current) return;
    const r = validateGoal(form.values, currency, { requireFutureDate: !form.goal || form.values.targetDate !== (form.goal.targetDate ?? '') });
    if (!r.ok) return setErrors(r.errors);
    savingRef.current = true;
    setSaving(true);
    const input = { title: r.data.title, target: r.data.target, targetDate: r.data.targetDate, icon: r.data.icon };
    const result = form.goal ? await updateGoal(form.goal.id, input) : await createGoal(form.ids, input, r.data.startingAmount);
    savingRef.current = false;
    setSaving(false);
    if (result.ok) {
      setForm(null);
      if (!form.goal && r.data.startingAmount >= r.data.target) setCelebrate(result.value);
    } else if (result.fieldErrors) setErrors(result.fieldErrors as GoalErrors);
  };

  return (
    <Screen>
      {goals.length === 0 ? (
        <Card>
          <EmptyState icon="target" title="Set your first savings goal" message="An emergency fund, a trip, a new laptop — give it a target (and a deadline if you like), then record deposits as you save." actionLabel="Create a goal" onAction={startNew} />
        </Card>
      ) : (
        <>
          <Card>
            <View style={{ flexDirection: isMobile ? 'column' : 'row', gap: 20, alignItems: isMobile ? 'stretch' : 'center' }}>
              <View style={{ flex: 1, gap: 6 }}>
                <Text variant="label" tone="muted">
                  Saved across all goals
                </Text>
                <Text variant="display" numeric>
                  {formatMoney(totalSaved, currency)}
                </Text>
                <ProgressBar value={(totalSaved * 100) / Math.max(1, totalTarget)} accessibilityLabel="Total progress across goals" />
                <Text variant="caption" tone="muted" numeric>{`${formatPercent((totalSaved * 100) / Math.max(1, totalTarget))} of ${formatMoney(totalTarget, currency)} · ${done.length} of ${goals.length} complete`}</Text>
              </View>
              <View style={{ gap: 4, minWidth: 220 }}>
                <Text variant="caption" tone="subtle">
                  To meet your deadlines, set aside
                </Text>
                <Text variant="title" numeric tone="primary">{`${formatMoney(monthlyNeeded, currency)} / month`}</Text>
                <Text variant="caption" tone="subtle">
                  Sum of per-month amounts for goals with deadlines
                </Text>
              </View>
              <Button label="New goal" icon="plus" onPress={startNew} />
            </View>
          </Card>
          <InlineNotice tone="info">Goal savings are tracked as deposits and withdrawals, separate from your income and expense transactions.</InlineNotice>
          <View style={[styles.grid, { gap: isMobile ? 16 : 24 }]}>
            {[...open, ...done].map((p) => (
              <Card key={p.goal.id} style={{ flexBasis: isDesktop ? '31%' : isMobile ? '100%' : '47%', flexGrow: 1 }} padding={16}>
                <GoalCard p={p} currency={currency} onPress={() => setDetailId(p.goal.id)} />
                <View style={styles.goalActions}>
                  <Button label="History & deposits" icon="list" size="sm" onPress={() => setDetailId(p.goal.id)} style={{ flex: 1 }} />
                  <IconButton icon="edit-2" label={`Edit ${p.goal.title}`} variant="outline" onPress={() => startEdit(p.goal)} />
                  <IconButton icon="trash-2" label={`Delete ${p.goal.title}`} variant="outline" color={colors.expense} onPress={() => setToDelete(p.goal)} />
                </View>
              </Card>
            ))}
          </View>
        </>
      )}

      <Sheet
        visible={!!form}
        onClose={() => setForm(null)}
        title={form?.goal ? 'Edit goal' : 'New savings goal'}
        footer={
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Button label="Cancel" variant="secondary" onPress={() => setForm(null)} style={{ flex: 1 }} />
            <Button label={form?.goal ? 'Save changes' : 'Create goal'} onPress={save} loading={saving} style={{ flex: 1 }} />
          </View>
        }
      >
        {form && <GoalForm values={form.values} errors={errors} currency={currency} isNew={!form.goal} onChange={(values) => setForm({ ...form, values })} />}
      </Sheet>

      {detail && <GoalDetailSheet key={detail.goal.id} p={detail} currency={currency} onClose={() => setDetailId(null)} onCompleted={(g) => setCelebrate(g)} />}

      <ConfirmDialog
        visible={!!toDelete}
        title="Delete this goal?"
        message={toDelete ? `“${toDelete.title}” and its full deposit and withdrawal history will be removed. Your transactions are not affected. This can’t be undone.` : ''}
        confirmLabel="Delete goal"
        destructive
        onCancel={() => setToDelete(null)}
        onConfirm={async () => {
          if (toDelete) await deleteGoal(toDelete.id);
          setToDelete(null);
        }}
      />

      <Celebration goal={celebrate} currency={currency} onDone={() => setCelebrate(null)} />
    </Screen>
  );
}

function GoalForm({ values, errors, currency, isNew, onChange }: { values: GoalFormValues; errors: GoalErrors; currency: CurrencyCode; isNew: boolean; onChange: (v: GoalFormValues) => void }) {
  const { colors, radius } = useTheme();
  const set = <K extends keyof GoalFormValues>(k: K, v: GoalFormValues[K]) => onChange({ ...values, [k]: v });
  const target = parseAmount(values.target, currency);
  const start = values.startingAmount.trim() ? parseAmount(values.startingAmount, currency) : ({ ok: true, value: 0 } as const);
  const preview =
    isNew && target.ok && start.ok && values.targetDate > today()
      ? goalProgress(
          { id: 'p', title: values.title, target: target.value, targetDate: values.targetDate, icon: values.icon, createdAt: '' },
          start.value > 0 ? [{ id: 'o', goalId: 'p', kind: 'deposit', amount: start.value, date: today(), createdAt: '' }] : [],
          currency,
        )
      : null;
  return (
    <>
      <TextField label="Goal name" value={values.title} onChangeText={(t) => set('title', t)} error={errors.title} placeholder="e.g. Emergency fund" maxLength={60} />
      <View style={{ gap: 8 }}>
        <Text variant="label" tone="muted">
          Icon
        </Text>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {GOAL_ICONS.map((icon) => {
            const selected = values.icon === icon;
            return (
              <Pressable
                key={icon}
                accessibilityRole="radio"
                accessibilityLabel={`${icon} icon`}
                accessibilityState={{ selected }}
                onPress={() => set('icon', icon)}
                style={(s) => [styles.iconPick, { borderRadius: radius.md, borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primarySoft : colors.surface }, focusRing((s as InteractionState).focused, colors.focus)]}
              >
                <Feather name={icon as FeatherName} size={18} color={selected ? colors.primary : colors.textMuted} />
              </Pressable>
            );
          })}
        </View>
      </View>
      <AmountInput label="Target amount" value={values.target} onChangeText={(t) => set('target', t)} currency={currency} error={errors.target} size="md" />
      {isNew && (
        <View style={{ gap: 4 }}>
          <AmountInput label="Already saved (optional)" value={values.startingAmount} onChangeText={(t) => set('startingAmount', t)} currency={currency} error={errors.startingAmount} size="md" />
          <Text variant="caption" tone="subtle">
            Recorded as an opening deposit dated today.
          </Text>
        </View>
      )}
      <View style={{ gap: 8 }}>
        {values.targetDate ? (
          <DateField label="Deadline (optional)" value={values.targetDate} onChange={(d) => set('targetDate', d)} error={errors.targetDate} min={addDays(today(), 1)} />
        ) : (
          <Text variant="label" tone="muted">
            Deadline (optional)
          </Text>
        )}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label="No deadline" selected={!values.targetDate} onPress={() => set('targetDate', '')} />
          {!values.targetDate && <Chip label="Add a deadline" icon="calendar" onPress={() => set('targetDate', monthEnd(addMonths(currentMonth(), 6)))} />}
        </View>
      </View>
      {preview && preview.suggestedMonthly != null && (
        <InlineNotice tone="success" icon="calendar" title={`Suggested: ${formatMoney(preview.suggestedMonthly, currency)} per month`}>
          {`${formatMoney(preview.remaining, currency)} to go over ${preview.monthsLeft} month${preview.monthsLeft === 1 ? '' : 's'}. An even split, rounded up — a guide, not a guarantee.`}
        </InlineNotice>
      )}
    </>
  );
}

function GoalDetailSheet({ p, currency, onClose, onCompleted }: { p: GoalProgress; currency: CurrencyCode; onClose: () => void; onCompleted: (g: SavingsGoal) => void }) {
  const { colors } = useTheme();
  const { contributions, addContribution, deleteContribution } = useAppStore();
  const [entry, setEntry] = useState<'deposit' | 'withdrawal' | null>(null);
  const [toRemove, setToRemove] = useState<GoalContribution | null>(null);
  const ledger = contributions.filter((c) => c.goalId === p.goal.id).sort((a, b) => (a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date)));

  return (
    <Sheet visible onClose={onClose} title={p.goal.title} subtitle={`${formatMoney(p.saved, currency)} of ${formatMoney(p.goal.target, currency)} saved`} width={560}>
      <ProgressBar value={p.progress} color={p.status === 'completed' ? colors.income : colors.primary} accessibilityLabel="Goal progress" />
      <View style={styles.detailStats}>
        <Mini label="Saved" value={formatMoney(p.saved, currency)} />
        <Mini label="Remaining" value={formatMoney(p.remaining, currency)} />
        <Mini label="Progress" value={formatPercent(p.progress)} />
      </View>
      {p.status !== 'completed' && (
        <InlineNotice tone="info" icon="calendar">
          {estimateText(p.estimate, currency)}
        </InlineNotice>
      )}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label="Add deposit" icon="plus" onPress={() => setEntry('deposit')} style={{ flex: 1 }} disabled={p.status === 'completed'} />
        <Button label="Withdraw" icon="minus" variant="secondary" onPress={() => setEntry('withdrawal')} style={{ flex: 1 }} disabled={p.saved <= 0} />
      </View>
      <Text variant="subheading">History</Text>
      {ledger.length === 0 ? (
        <Text tone="muted">No deposits yet. Record one when you move money toward this goal.</Text>
      ) : (
        <View>
          {ledger.map((c, i) => (
            <View key={c.id}>
              {i > 0 && <Divider />}
              <View style={styles.ledgerRow}>
                <Feather name={c.kind === 'deposit' ? 'arrow-down-left' : 'arrow-up-right'} size={16} color={c.kind === 'deposit' ? colors.income : colors.expense} />
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong">{c.kind === 'deposit' ? 'Deposit' : 'Withdrawal'}</Text>
                  <Text variant="caption" tone="muted">
                    {formatDate(c.date)}
                    {c.note ? ` · ${c.note}` : ''}
                  </Text>
                </View>
                <Text variant="bodyStrong" numeric tone={c.kind === 'deposit' ? 'income' : 'expense'}>
                  {formatMoney(c.kind === 'deposit' ? c.amount : -c.amount, currency, { sign: 'always' })}
                </Text>
                <IconButton icon="trash-2" label={`Remove ${c.kind} of ${formatMoney(c.amount, currency)} on ${formatDate(c.date)}`} size={16} onPress={() => setToRemove(c)} />
              </View>
            </View>
          ))}
        </View>
      )}
      {entry && (
        <ContributionSheet
          key={entry}
          kind={entry}
          p={p}
          currency={currency}
          onClose={() => setEntry(null)}
          onSave={async (id, input) => {
            const r = await addContribution(id, input);
            if (r.ok) {
              setEntry(null);
              if (input.kind === 'deposit' && p.saved + input.amount >= p.goal.target) onCompleted(p.goal);
            }
            return r;
          }}
        />
      )}
      <ConfirmDialog
        visible={!!toRemove}
        title="Remove this entry?"
        message={toRemove ? `The ${toRemove.kind} of ${formatMoney(toRemove.amount, currency)} on ${formatDate(toRemove.date)} will be removed and the saved total recalculated.` : ''}
        confirmLabel="Remove"
        destructive
        onCancel={() => setToRemove(null)}
        onConfirm={async () => {
          if (toRemove) await deleteContribution(p.goal.id, toRemove.id);
          setToRemove(null);
        }}
      />
    </Sheet>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text variant="caption" tone="subtle">
        {label}
      </Text>
      <Text variant="bodyStrong" numeric>
        {value}
      </Text>
    </View>
  );
}

function ContributionSheet({
  kind: initialKind,
  p,
  currency,
  onClose,
  onSave,
}: {
  kind: 'deposit' | 'withdrawal';
  p: GoalProgress;
  currency: CurrencyCode;
  onClose: () => void;
  onSave: (id: string, input: GoalContributionInput) => Promise<{ ok: boolean; fieldErrors?: Record<string, string> }>;
}) {
  const [kind, setKind] = useState(initialKind);
  const [amount, setAmount] = useState(() => (initialKind === 'deposit' && p.suggestedMonthly ? toInputString(Math.min(p.suggestedMonthly, p.remaining), currency) : ''));
  const [date, setDate] = useState(today());
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  // One id per entry, so a double-tap can't record it twice.
  const [entryId] = useState(newId);

  const submit = async () => {
    if (lock.current) return;
    const parsed = parseAmount(amount, currency);
    if (!parsed.ok) return setErrors({ amount: parsed.error });
    if (kind === 'withdrawal' && parsed.value > p.saved) return setErrors({ amount: `You can withdraw at most ${formatMoney(p.saved, currency)}.` });
    lock.current = true;
    setSaving(true);
    const r = await onSave(entryId, { goalId: p.goal.id, kind, amount: parsed.value, date, note: note.trim() || undefined });
    lock.current = false;
    setSaving(false);
    if (!r.ok && r.fieldErrors) setErrors(r.fieldErrors);
  };

  return (
    <Sheet
      visible
      onClose={onClose}
      title={kind === 'deposit' ? 'Add deposit' : 'Record withdrawal'}
      subtitle={p.goal.title}
      width={420}
      footer={
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Button label="Cancel" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
          <Button label={kind === 'deposit' ? 'Add deposit' : 'Withdraw'} onPress={submit} loading={saving} style={{ flex: 1 }} />
        </View>
      }
    >
      <Segmented
        accessibilityLabel="Entry type"
        value={kind}
        onChange={(k) => {
          setKind(k);
          setErrors({});
        }}
        options={[
          { value: 'deposit', label: 'Deposit', icon: 'arrow-down-left' },
          { value: 'withdrawal', label: 'Withdrawal', icon: 'arrow-up-right' },
        ]}
      />
      <AmountInput
        label="Amount"
        value={amount}
        onChangeText={(t) => {
          setAmount(t);
          setErrors({});
        }}
        currency={currency}
        error={errors.amount}
        autoFocus
      />
      <Text variant="caption" tone="muted" numeric>
        {kind === 'deposit' ? `${formatMoney(p.remaining, currency)} to go` : `${formatMoney(p.saved, currency)} available to withdraw`}
      </Text>
      <DateField value={date} onChange={setDate} max={today()} error={errors.date} />
      <TextField label="Note" optional value={note} onChangeText={setNote} maxLength={140} placeholder={kind === 'deposit' ? 'e.g. Monthly transfer' : 'e.g. Car repair'} error={errors.note} />
    </Sheet>
  );
}

/** Restrained completion moment: a single ring + check that scales in. Skipped when Reduce Motion is on. */
function Celebration({ goal, currency, onDone }: { goal: SavingsGoal | null; currency: CurrencyCode; onDone: () => void }) {
  const { colors, radius, shadow } = useTheme();
  const [scale] = useState(() => new Animated.Value(0.8));
  const [opacity] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!goal) return;
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled) return;
      AccessibilityInfo.announceForAccessibility?.(`Goal reached: ${goal.title}`);
      if (reduce) {
        scale.setValue(1);
        opacity.setValue(1);
      } else {
        scale.setValue(0.8);
        opacity.setValue(0);
        Animated.parallel([
          Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true }),
          Animated.timing(scale, { toValue: 1, duration: 420, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }),
        ]).start();
      }
    });
    const t = setTimeout(onDone, 3200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [goal, onDone, opacity, scale]);
  if (!goal) return null;
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onDone}>
      <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" onPress={onDone} style={[styles.celebrateRoot, { backgroundColor: colors.overlay }]}>
        <Animated.View style={[styles.celebrateCard, shadow.raised, { backgroundColor: colors.surface, borderRadius: radius.xl, opacity, transform: [{ scale }] }]}>
          <View style={[styles.celebrateIcon, { backgroundColor: colors.incomeSoft }]}>
            <Feather name="award" size={34} color={colors.income} />
          </View>
          <Text variant="title" align="center">
            Goal reached!
          </Text>
          <Text variant="body" tone="muted" align="center">{`You saved ${formatMoney(goal.target, currency)} for “${goal.title}”. Nicely done.`}</Text>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  goalActions: { flexDirection: 'row', gap: 8, marginTop: 14, alignItems: 'center' },
  iconPick: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  detailStats: { flexDirection: 'row', gap: 12 },
  ledgerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  celebrateRoot: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  celebrateCard: { padding: 28, alignItems: 'center', gap: 10, maxWidth: 360, width: '100%' },
  celebrateIcon: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
});
