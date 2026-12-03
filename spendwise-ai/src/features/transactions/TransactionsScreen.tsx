import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { TransactionRow } from '@/components/finance/TransactionRow';
import { Screen } from '@/components/layout/Screen';
import { useLayout } from '@/components/layout/useLayout';
import { Button, IconButton } from '@/components/ui/Button';
import { Card, Divider } from '@/components/ui/Card';
import { Chip, Segmented } from '@/components/ui/Controls';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { DateField } from '@/components/ui/Pickers';
import { ConfirmDialog, Sheet } from '@/components/ui/Sheet';
import { TextField } from '@/components/ui/TextField';
import { Text } from '@/components/ui/Text';
import { CATEGORIES } from '@/data/categories';
import { addMonths, currentMonth, formatDate, formatRelativeDay, monthEnd, monthStart, today } from '@/lib/dates';
import { transactionsToCSV } from '@/lib/csv';
import { groupByDate, queryTransactions, totals, type TransactionQuery } from '@/lib/finance';
import { formatMoney } from '@/lib/money';
import { exportTextFile } from '@/services/exportFile';
import { useAppStore } from '@/store/AppStore';
import { useToast } from '@/store/ToastProvider';
import { useTheme } from '@/theme/ThemeProvider';
import type { CategoryId, ISODate, Transaction } from '@/models/types';

const PAGE = 25;

type RangeId = 'this_month' | 'last_month' | 'last_3' | 'this_year' | 'all' | 'custom';

export function rangeFor(id: RangeId, custom?: { from?: ISODate; to?: ISODate }): { from?: ISODate; to?: ISODate; label: string } {
  const m = currentMonth();
  switch (id) {
    case 'this_month':
      return { from: monthStart(m), to: monthEnd(m), label: 'This month' };
    case 'last_month':
      return { from: monthStart(addMonths(m, -1)), to: monthEnd(addMonths(m, -1)), label: 'Last month' };
    case 'last_3':
      return { from: monthStart(addMonths(m, -2)), to: monthEnd(m), label: 'Last 3 months' };
    case 'this_year':
      return { from: `${m.slice(0, 4)}-01-01`, to: `${m.slice(0, 4)}-12-31`, label: 'This year' };
    case 'custom':
      return { ...custom, label: custom?.from || custom?.to ? `${custom.from ? formatDate(custom.from) : '…'} – ${custom.to ? formatDate(custom.to) : '…'}` : 'Custom range' };
    default:
      return { label: 'All time' };
  }
}

export const RANGE_OPTIONS: { id: RangeId; label: string }[] = [
  { id: 'this_month', label: 'This month' },
  { id: 'last_month', label: 'Last month' },
  { id: 'last_3', label: 'Last 3 months' },
  { id: 'this_year', label: 'This year' },
  { id: 'all', label: 'All time' },
  { id: 'custom', label: 'Custom' },
];

const SORTS = [
  { id: 'date_desc', label: 'Newest first', icon: 'arrow-down' },
  { id: 'date_asc', label: 'Oldest first', icon: 'arrow-up' },
  { id: 'amount_desc', label: 'Largest amount', icon: 'trending-down' },
  { id: 'amount_asc', label: 'Smallest amount', icon: 'trending-up' },
] as const;

export function TransactionsScreen() {
  const router = useRouter();
  const toast = useToast();
  const { colors } = useTheme();
  const { isMobile, isDesktop } = useLayout();
  const { transactions, profile, status, error, reload, deleteTransaction } = useAppStore();
  const currency = profile?.currency ?? 'INR';

  const [search, setSearch] = useState('');
  const [type, setType] = useState<'all' | 'income' | 'expense'>('all');
  const [cats, setCats] = useState<CategoryId[]>([]);
  const [range, setRange] = useState<RangeId>('all');
  const [custom, setCustom] = useState<{ from?: ISODate; to?: ISODate }>({});
  const [sort, setSort] = useState<NonNullable<TransactionQuery['sort']>>('date_desc');
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState(false);

  const r = rangeFor(range, custom);
  const results = useMemo(() => queryTransactions(transactions, { search, type, categoryIds: cats, from: r.from, to: r.to, sort }), [transactions, search, type, cats, r.from, r.to, sort]);
  const sum = totals(results);
  const pageCount = Math.max(1, Math.ceil(results.length / PAGE));
  const current = Math.min(page, pageCount);
  const visible = isMobile ? results.slice(0, current * PAGE) : results.slice((current - 1) * PAGE, current * PAGE);
  const activeFilters = cats.length + (range !== 'all' ? 1 : 0);

  const resetPage = () => setPage(1);
  const clearAll = () => {
    setSearch('');
    setType('all');
    setCats([]);
    setRange('all');
    setCustom({});
    resetPage();
  };

  const exportCSV = async () => {
    try {
      await exportTextFile(`spendwise-transactions-${today()}.csv`, transactionsToCSV(results, currency));
      toast.show(`Exported ${results.length} transactions`, 'success');
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Export failed', 'error');
    }
  };

  if (status === 'loading') {
    return (
      <Screen>
        <Skeleton height={44} />
        <Card>
          {Array.from({ length: 8 }).map((_, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 10 }}>
              <Skeleton width={40} height={40} radius={12} />
              <View style={{ flex: 1, gap: 6 }}>
                <Skeleton width="50%" height={12} />
                <Skeleton width="30%" height={10} />
              </View>
              <Skeleton width={80} height={14} />
            </View>
          ))}
        </Card>
      </Screen>
    );
  }
  if (status === 'error') return <Screen><ErrorState message={error ?? ''} onRetry={reload} /></Screen>;

  if (transactions.length === 0) {
    return (
      <Screen>
        <Card>
          <EmptyState icon="list" title="No transactions yet" message="Every income and expense you record shows up here. Start with your salary or a recent purchase." actionLabel="Add transaction" onAction={() => router.push('/transaction/new')} />
        </Card>
      </Screen>
    );
  }

  const toolbar = (
    <View style={{ gap: 12 }}>
      <View style={[styles.toolbar, isMobile && { flexWrap: 'wrap' }]}>
        <TextField
          label="Search transactions"
          value={search}
          onChangeText={(t) => {
            setSearch(t);
            resetPage();
          }}
          placeholder="Search by description or note"
          left={<Feather name="search" size={16} color={colors.textSubtle} />}
          right={search ? <IconButton icon="x" label="Clear search" size={16} onPress={() => setSearch('')} style={{ width: 32, height: 32 }} /> : undefined}
          returnKeyType="search"
          containerStyle={{ flex: 1, minWidth: isMobile ? '100%' : 260 }}
        />
        {!isMobile && (
          <View style={{ width: 300, paddingTop: 24 }}>
            <Segmented accessibilityLabel="Transaction type" value={type} onChange={(v) => { setType(v); resetPage(); }} options={[{ value: 'all', label: 'All' }, { value: 'income', label: 'Income', tint: colors.income }, { value: 'expense', label: 'Expenses', tint: colors.expense }]} />
          </View>
        )}
      </View>
      {isMobile && <Segmented accessibilityLabel="Transaction type" value={type} onChange={(v) => { setType(v); resetPage(); }} options={[{ value: 'all', label: 'All' }, { value: 'income', label: 'Income', tint: colors.income }, { value: 'expense', label: 'Expenses', tint: colors.expense }]} />}
      <View style={styles.chips}>
        <Chip label={activeFilters ? `Filters · ${activeFilters}` : 'Filters'} icon="sliders" selected={activeFilters > 0} onPress={() => setFiltersOpen(true)} />
        <Chip label={r.label} icon="calendar" selected={range !== 'all'} onPress={() => setFiltersOpen(true)} />
        <SortMenu value={sort} onChange={(v) => { setSort(v); resetPage(); }} />
        <View style={{ flex: 1 }} />
        <Button label={isMobile ? 'CSV' : 'Export CSV'} icon="download" variant="secondary" size="sm" onPress={exportCSV} disabled={results.length === 0} accessibilityHint="Exports the filtered transactions" />
        <Button label={isMobile ? 'Scan' : 'Scan receipt'} icon="camera" variant="secondary" size="sm" onPress={() => router.push('/receipt')} />
        {isDesktop && <Button label="Add transaction" icon="plus" size="sm" onPress={() => router.push('/transaction/new')} />}
      </View>
    </View>
  );

  return (
    <Screen maxWidth={1200}>
      {toolbar}
      <View style={styles.summary} accessibilityLiveRegion="polite">
        <Text variant="caption" tone="muted">{`${results.length} transaction${results.length === 1 ? '' : 's'}`}</Text>
        <Text variant="caption" tone="income" numeric>{`In ${formatMoney(sum.income, currency)}`}</Text>
        <Text variant="caption" tone="expense" numeric>{`Out ${formatMoney(sum.expense, currency)}`}</Text>
        <Text variant="caption" tone="muted" numeric>{`Net ${formatMoney(sum.net, currency, { sign: 'always' })}`}</Text>
      </View>

      <Card padding={isMobile ? 8 : 12}>
        {results.length === 0 ? (
          <EmptyState icon="search" title="No matching transactions" message="Try a different search term, or clear the filters to see everything." secondaryLabel="Clear filters" onSecondary={clearAll} />
        ) : isMobile ? (
          groupByDate(visible).map((g) => (
            <View key={g.date}>
              <View style={styles.groupHead}>
                <Text variant="overline" tone="subtle">
                  {formatRelativeDay(g.date)}
                </Text>
                <Text variant="caption" tone="subtle" numeric>
                  {formatMoney(g.net, currency, { sign: 'always' })}
                </Text>
              </View>
              {g.items.map((tx) => (
                <TransactionRow key={tx.id} tx={tx} currency={currency} showDate={false} onPress={() => router.push(`/transaction/${tx.id}`)} />
              ))}
            </View>
          ))
        ) : (
          <View>
            <View style={styles.tableHead}>
              {[
                ['Description', 3],
                ['Category', 2],
                ['Date', 1.4],
                ['Method', 1.4],
              ].map(([l, f]) => (
                <Text key={l as string} variant="overline" tone="subtle" style={{ flex: f as number }}>
                  {l}
                </Text>
              ))}
              <Text variant="overline" tone="subtle" style={{ flex: 1.6, textAlign: 'right' }}>
                Amount
              </Text>
              <View style={{ width: 88 }} />
            </View>
            <Divider />
            {visible.map((tx) => (
              <TransactionRow key={tx.id} tx={tx} currency={currency} layout="table" onPress={() => router.push(`/transaction/${tx.id}`)} onDelete={() => setToDelete(tx)} />
            ))}
          </View>
        )}
      </Card>

      {results.length > PAGE &&
        (isMobile ? (
          current < pageCount && <Button label={`Load more (${results.length - visible.length} left)`} variant="secondary" onPress={() => setPage(current + 1)} />
        ) : (
          <View style={styles.pager} accessibilityRole="toolbar" aria-label="Pagination">
            <Text variant="caption" tone="muted">{`Showing ${(current - 1) * PAGE + 1}–${Math.min(current * PAGE, results.length)} of ${results.length}`}</Text>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <IconButton icon="chevron-left" label="Previous page" variant="outline" disabled={current === 1} onPress={() => setPage(current - 1)} />
              <Text variant="label" numeric>{`Page ${current} of ${pageCount}`}</Text>
              <IconButton icon="chevron-right" label="Next page" variant="outline" disabled={current === pageCount} onPress={() => setPage(current + 1)} />
            </View>
          </View>
        ))}

      <Sheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filter transactions"
        footer={
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Button label="Reset" variant="secondary" onPress={() => { setCats([]); setRange('all'); setCustom({}); resetPage(); }} style={{ flex: 1 }} />
            <Button label={`Show ${results.length}`} onPress={() => setFiltersOpen(false)} style={{ flex: 1 }} />
          </View>
        }
      >
        <Text variant="subheading">Date range</Text>
        <View style={styles.chips}>
          {RANGE_OPTIONS.map((o) => (
            <Chip key={o.id} label={o.label} selected={range === o.id} onPress={() => { setRange(o.id); resetPage(); }} />
          ))}
        </View>
        {range === 'custom' && (
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <DateField label="From" value={custom.from ?? ''} max={custom.to} onChange={(d) => setCustom((c) => ({ ...c, from: d }))} />
            </View>
            <View style={{ flex: 1 }}>
              <DateField label="To" value={custom.to ?? ''} min={custom.from} onChange={(d) => setCustom((c) => ({ ...c, to: d }))} />
            </View>
          </View>
        )}
        <Text variant="subheading">Categories</Text>
        <View style={styles.chips}>
          {CATEGORIES.filter((c) => type === 'all' || c.type === type).map((c) => (
            <Chip
              key={c.id}
              label={c.label}
              selected={cats.includes(c.id)}
              onPress={() => {
                setCats((s) => (s.includes(c.id) ? s.filter((x) => x !== c.id) : [...s, c.id]));
                resetPage();
              }}
            />
          ))}
        </View>
      </Sheet>

      <ConfirmDialog
        visible={!!toDelete}
        title="Delete this transaction?"
        message={toDelete ? `“${toDelete.description}” (${formatMoney(toDelete.amount, currency)}, ${formatDate(toDelete.date)}) will be removed and your totals recalculated. You can undo right after.` : ''}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onCancel={() => setToDelete(null)}
        onConfirm={async () => {
          if (!toDelete || deleting) return;
          setDeleting(true);
          await deleteTransaction(toDelete.id);
          setDeleting(false);
          setToDelete(null);
        }}
      />
    </Screen>
  );
}

function SortMenu({ value, onChange }: { value: NonNullable<TransactionQuery['sort']>; onChange: (v: NonNullable<TransactionQuery['sort']>) => void }) {
  const [open, setOpen] = useState(false);
  const current = SORTS.find((s) => s.id === value) ?? SORTS[0];
  return (
    <>
      <Chip label={`Sort: ${current.label}`} icon="bar-chart" onPress={() => setOpen(true)} />
      <Sheet visible={open} onClose={() => setOpen(false)} title="Sort by" width={360}>
        <View style={{ gap: 8 }}>
          {SORTS.map((o) => (
            <Chip
              key={o.id}
              label={o.label}
              selected={o.id === value}
              onPress={() => {
                onChange(o.id);
                setOpen(false);
              }}
            />
          ))}
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  toolbar: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  summary: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: -8 },
  groupHead: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 8, paddingTop: 14, paddingBottom: 4 },
  tableHead: { flexDirection: 'row', gap: 12, paddingHorizontal: 12, paddingVertical: 10 },
  pager: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
