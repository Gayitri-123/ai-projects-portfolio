/**
 * Finance calculations. Every figure shown in the app is derived here from
 * source transactions, budgets and goals — nothing is cached or hand-entered.
 * All arithmetic is on integer minor units.
 */
import { getCategory } from '@/data/categories';
import { addDays, addMonths, compareISO, daysBetween, daysInMonth, isWithin, monthKeyOf, monthsUntil, today, weekStart } from '@/lib/dates';
import { ceilDivToMajor, percentOf, roundToMajor, sum } from '@/lib/money';
import type { Budget, CategoryId, CurrencyCode, GoalContribution, ISODate, Minor, MonthKey, SavingsGoal, Transaction, TransactionType } from '@/models/types';

export interface Totals {
  income: Minor;
  expense: Minor;
  /** income − expense */
  net: Minor;
  count: number;
}

export function totals(txs: readonly Transaction[]): Totals {
  let income = 0;
  let expense = 0;
  for (const t of txs) {
    if (t.type === 'income') income += t.amount;
    else expense += t.amount;
  }
  return { income, expense, net: income - expense, count: txs.length };
}

/**
 * Transactions grouped by month, built in one pass and cached per array.
 * The store replaces the array on every change (never mutates it), so a new
 * array gets a fresh index and stale figures are impossible. This is an
 * index over source rows, not stored totals: every sum is still recomputed.
 */
const monthIndexCache = new WeakMap<readonly Transaction[], Map<MonthKey, Transaction[]>>();

function monthIndex(txs: readonly Transaction[]): Map<MonthKey, Transaction[]> {
  let index = monthIndexCache.get(txs);
  if (!index) {
    index = new Map();
    for (const t of txs) {
      const key = monthKeyOf(t.date);
      const list = index.get(key);
      if (list) list.push(t);
      else index.set(key, [t]);
    }
    monthIndexCache.set(txs, index);
  }
  return index;
}

export function inMonth(txs: readonly Transaction[], month: MonthKey): Transaction[] {
  // Copy so callers can sort or filter without touching the cached list.
  return monthIndex(txs).get(month)?.slice() ?? [];
}

export function inRange(txs: readonly Transaction[], from: ISODate, to: ISODate): Transaction[] {
  return txs.filter((t) => isWithin(t.date, from, to));
}

/**
 * Available balance = every recorded income minus every recorded expense
 * dated on or before `asOf`. It reflects only what the user has logged in
 * SpendWise, not a bank balance.
 */
export function availableBalance(txs: readonly Transaction[], asOf: ISODate = today()): Minor {
  return totals(txs.filter((t) => t.date <= asOf)).net;
}

export interface CategorySlice {
  categoryId: CategoryId;
  label: string;
  amount: Minor;
  count: number;
  /** Share of the total for this type, one decimal. */
  share: number;
}

export function byCategory(txs: readonly Transaction[], type: TransactionType = 'expense'): CategorySlice[] {
  const map = new Map<CategoryId, { amount: Minor; count: number }>();
  for (const t of txs) {
    if (t.type !== type) continue;
    const cur = map.get(t.categoryId) ?? { amount: 0, count: 0 };
    cur.amount += t.amount;
    cur.count += 1;
    map.set(t.categoryId, cur);
  }
  const total = sum([...map.values()].map((v) => v.amount));
  return [...map.entries()]
    .map(([categoryId, v]) => ({ categoryId, label: getCategory(categoryId).label, amount: v.amount, count: v.count, share: percentOf(v.amount, total) }))
    .sort((a, b) => b.amount - a.amount);
}

export type BudgetStatus = 'ok' | 'warning' | 'over';

/** Default "near limit" warning point, as a percentage of the budget. */
export const DEFAULT_WARN_AT = 80;

/**
 * `warning` from `warnAt` % used (including exactly 100 % — limit reached),
 * `over` once spending exceeds the limit. Integer comparison, no division.
 */
export function budgetStatus(spent: Minor, limit: Minor, warnAt: number = DEFAULT_WARN_AT): BudgetStatus {
  if (limit <= 0) return spent > 0 ? 'over' : 'ok';
  if (spent > limit) return 'over';
  if (spent * 100 >= limit * warnAt) return 'warning';
  return 'ok';
}

export interface BudgetOptions {
  /** Overall limit for months without their own overall budget. */
  defaultOverall?: Minor | null;
  /** Warning threshold percentage (see `budgetStatus`). */
  warnAt?: number;
}

export interface BudgetUsage {
  budget: Budget | null;
  categoryId: CategoryId | null;
  label: string;
  limit: Minor;
  spent: Minor;
  /** Negative when overspent. */
  remaining: Minor;
  /** Percent used, one decimal (can exceed 100). */
  used: number;
  status: BudgetStatus;
}

function usage(budget: Budget | null, categoryId: CategoryId | null, limit: Minor, spent: Minor, warnAt: number): BudgetUsage {
  return {
    budget,
    categoryId,
    label: categoryId ? getCategory(categoryId).label : 'Overall budget',
    limit,
    spent,
    remaining: limit - spent,
    used: percentOf(spent, limit),
    status: budgetStatus(spent, limit, warnAt),
  };
}

export interface MonthBudgetSummary {
  month: MonthKey;
  overall: BudgetUsage | null;
  categories: BudgetUsage[];
  /** Expense categories with spending this month but no limit set. */
  unbudgeted: CategorySlice[];
}

export function budgetSummary(
  budgets: readonly Budget[],
  txs: readonly Transaction[],
  month: MonthKey,
  { defaultOverall = null, warnAt = DEFAULT_WARN_AT }: BudgetOptions = {},
): MonthBudgetSummary {
  const monthTx = inMonth(txs, month);
  const expenses = byCategory(monthTx, 'expense');
  const spentBy = new Map(expenses.map((s) => [s.categoryId, s.amount]));
  const monthBudgets = budgets.filter((b) => b.month === month);
  const overallBudget = monthBudgets.find((b) => b.categoryId === null) ?? null;
  const overallLimit = overallBudget?.limit ?? defaultOverall;
  const totalSpent = totals(monthTx).expense;

  const categories = monthBudgets
    .filter((b): b is Budget & { categoryId: CategoryId } => b.categoryId !== null)
    .map((b) => usage(b, b.categoryId, b.limit, spentBy.get(b.categoryId) ?? 0, warnAt))
    .sort((a, b) => b.used - a.used);
  const budgeted = new Set(categories.map((c) => c.categoryId));

  return {
    month,
    overall: overallLimit != null ? usage(overallBudget, null, overallLimit, totalSpent, warnAt) : null,
    categories,
    unbudgeted: expenses.filter((e) => !budgeted.has(e.categoryId)),
  };
}

export interface MonthPoint {
  month: MonthKey;
  income: Minor;
  expense: Minor;
  net: Minor;
  savingsRate: number;
}

export function monthlySeries(txs: readonly Transaction[], endMonth: MonthKey, count: number): MonthPoint[] {
  const points: MonthPoint[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const month = addMonths(endMonth, -i);
    const t = totals(inMonth(txs, month));
    points.push({ month, income: t.income, expense: t.expense, net: t.net, savingsRate: savingsRate(t.income, t.expense) });
  }
  return points;
}

export interface DayPoint {
  date: ISODate;
  day: number;
  expense: Minor;
  cumulative: Minor;
}

/** Daily and cumulative spending for a month, up to today for the current month. */
export function dailySpending(txs: readonly Transaction[], month: MonthKey, asOf: ISODate = today()): DayPoint[] {
  const monthTx = inMonth(txs, month).filter((t) => t.type === 'expense');
  const byDay = new Map<number, Minor>();
  for (const t of monthTx) {
    const d = Number(t.date.slice(8, 10));
    byDay.set(d, (byDay.get(d) ?? 0) + t.amount);
  }
  const lastDay = monthKeyOf(asOf) === month ? Number(asOf.slice(8, 10)) : daysInMonth(month);
  const points: DayPoint[] = [];
  let running = 0;
  for (let d = 1; d <= lastDay; d++) {
    const expense = byDay.get(d) ?? 0;
    running += expense;
    points.push({ date: `${month}-${String(d).padStart(2, '0')}`, day: d, expense, cumulative: running });
  }
  return points;
}

export interface WeekPoint {
  weekStart: ISODate;
  income: Minor;
  expense: Minor;
}

export function weeklySeries(txs: readonly Transaction[], from: ISODate, to: ISODate): WeekPoint[] {
  const map = new Map<ISODate, WeekPoint>();
  for (const t of inRange(txs, from, to)) {
    const w = weekStart(t.date);
    const p = map.get(w) ?? { weekStart: w, income: 0, expense: 0 };
    if (t.type === 'income') p.income += t.amount;
    else p.expense += t.amount;
    map.set(w, p);
  }
  return [...map.values()].sort((a, b) => compareISO(a.weekStart, b.weekStart));
}

/** (income − expense) / income as a percentage; 0 when there is no income. */
export function savingsRate(income: Minor, expense: Minor): number {
  if (income <= 0) return 0;
  return percentOf(income - expense, income);
}

export interface CategoryChange {
  categoryId: CategoryId;
  label: string;
  current: Minor;
  previous: Minor;
  delta: Minor;
  /** null when there was no previous spending to compare against. */
  changePct: number | null;
}

export function monthOverMonth(txs: readonly Transaction[], month: MonthKey): CategoryChange[] {
  const cur = new Map(byCategory(inMonth(txs, month)).map((s) => [s.categoryId, s.amount]));
  const prev = new Map(byCategory(inMonth(txs, addMonths(month, -1))).map((s) => [s.categoryId, s.amount]));
  const ids = new Set<CategoryId>([...cur.keys(), ...prev.keys()]);
  return [...ids]
    .map((id) => {
      const c = cur.get(id) ?? 0;
      const p = prev.get(id) ?? 0;
      return {
        categoryId: id,
        label: getCategory(id).label,
        current: c,
        previous: p,
        delta: c - p,
        changePct: p > 0 ? Math.round(((c - p) * 1000) / p) / 10 : null,
      };
    })
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
}

// ——— Savings goals ———

/** Net saved for a goal: deposits minus withdrawals, up to `asOf`. */
export function goalSaved(goalId: string, contributions: readonly GoalContribution[], asOf?: ISODate): Minor {
  let total = 0;
  for (const c of contributions) {
    if (c.goalId !== goalId || (asOf && c.date > asOf)) continue;
    total += c.kind === 'deposit' ? c.amount : -c.amount;
  }
  return total;
}

function ledgerOrder(a: GoalContribution, b: GoalContribution) {
  return a.date === b.date ? a.createdAt.localeCompare(b.createdAt) : a.date.localeCompare(b.date);
}

/**
 * A goal's ledger is valid when its running balance never dips below zero
 * (you can't withdraw money that wasn't saved yet). Used before adding a
 * withdrawal or deleting a deposit.
 */
export function ledgerIsValid(goalId: string, contributions: readonly GoalContribution[]): boolean {
  let balance = 0;
  for (const c of contributions.filter((x) => x.goalId === goalId).sort(ledgerOrder)) {
    balance += c.kind === 'deposit' ? c.amount : -c.amount;
    if (balance < 0) return false;
  }
  return true;
}

/** Look-back window and minimum history for completion estimates. */
export const ESTIMATE_WINDOW_DAYS = 180;
export const ESTIMATE_MIN_SPAN_DAYS = 28;
export const ESTIMATE_MIN_DEPOSITS = 2;

export type CompletionEstimate =
  | { kind: 'complete' }
  | { kind: 'insufficient'; reason: string }
  | { kind: 'not_progressing'; from: ISODate; to: ISODate }
  | {
      kind: 'estimated';
      /** Projected date the target is reached at the recent pace. */
      date: ISODate;
      /** Recent net saving pace, rounded to whole currency units (display only). */
      monthlyPace: Minor;
      from: ISODate;
      to: ISODate;
      deposits: number;
    };

/**
 * Projects when a goal will be reached from its recent net contributions.
 * Uses deposits minus withdrawals over the last ESTIMATE_WINDOW_DAYS, and
 * needs at least two deposits spread over ESTIMATE_MIN_SPAN_DAYS; otherwise
 * it says there isn't enough history rather than guessing.
 */
export function estimateCompletion(goal: SavingsGoal, contributions: readonly GoalContribution[], currency: CurrencyCode = 'INR', asOf: ISODate = today()): CompletionEstimate {
  const saved = goalSaved(goal.id, contributions, asOf);
  const remaining = goal.target - saved;
  if (remaining <= 0) return { kind: 'complete' };
  const windowStart = addDays(asOf, -ESTIMATE_WINDOW_DAYS);
  const recent = contributions.filter((c) => c.goalId === goal.id && c.date >= windowStart && c.date <= asOf).sort(ledgerOrder);
  const deposits = recent.filter((c) => c.kind === 'deposit');
  if (deposits.length < ESTIMATE_MIN_DEPOSITS) {
    return { kind: 'insufficient', reason: `Needs at least ${ESTIMATE_MIN_DEPOSITS} deposits in the last ${ESTIMATE_WINDOW_DAYS / 30} months.` };
  }
  const from = recent[0].date;
  const span = daysBetween(from, asOf);
  if (span < ESTIMATE_MIN_SPAN_DAYS) {
    return { kind: 'insufficient', reason: `Needs contributions spread over at least ${ESTIMATE_MIN_SPAN_DAYS} days.` };
  }
  const net = recent.reduce((a, c) => a + (c.kind === 'deposit' ? c.amount : -c.amount), 0);
  if (net <= 0) return { kind: 'not_progressing', from, to: asOf };
  // days needed = remaining ÷ (net / span), rounded up — integer arithmetic.
  const daysNeeded = Math.floor((remaining * span + net - 1) / net);
  return {
    kind: 'estimated',
    date: addDays(asOf, daysNeeded),
    monthlyPace: roundToMajor((net * 30) / span, currency),
    from,
    to: asOf,
    deposits: deposits.length,
  };
}

export type GoalStatus = 'completed' | 'in_progress' | 'behind' | 'due' | 'overdue';

export interface GoalProgress {
  goal: SavingsGoal;
  saved: Minor;
  remaining: Minor;
  /** Percent of target saved, one decimal, capped at 100. */
  progress: number;
  /** Months until the deadline; null when the goal has no deadline. */
  monthsLeft: number | null;
  /** Amount to set aside each month to meet the deadline; null when not applicable. */
  suggestedMonthly: Minor | null;
  status: GoalStatus;
  estimate: CompletionEstimate;
}

export function goalProgress(goal: SavingsGoal, contributions: readonly GoalContribution[], currency: CurrencyCode = 'INR', asOf: ISODate = today()): GoalProgress {
  const saved = goalSaved(goal.id, contributions, asOf);
  const remaining = Math.max(0, goal.target - saved);
  const progress = Math.min(100, percentOf(saved, goal.target));
  const monthsLeft = goal.targetDate ? monthsUntil(goal.targetDate, asOf) : null;
  const estimate = estimateCompletion(goal, contributions, currency, asOf);
  let status: GoalStatus;
  if (remaining === 0) status = 'completed';
  else if (goal.targetDate && goal.targetDate < asOf) status = 'overdue';
  else if (goal.targetDate && monthsLeft !== null && monthsLeft <= 1) status = 'due';
  else if (goal.targetDate && (estimate.kind === 'not_progressing' || (estimate.kind === 'estimated' && estimate.date > goal.targetDate))) status = 'behind';
  else status = 'in_progress';
  return {
    goal,
    saved,
    remaining,
    progress,
    monthsLeft,
    suggestedMonthly: remaining > 0 && monthsLeft ? ceilDivToMajor(remaining, monthsLeft, currency) : null,
    status,
    estimate,
  };
}

export interface BudgetHistoryRow {
  month: MonthKey;
  limit: Minor | null;
  spent: Minor;
  status: BudgetStatus | null;
}

export function budgetHistory(budgets: readonly Budget[], txs: readonly Transaction[], endMonth: MonthKey, count: number, opts: BudgetOptions = {}): BudgetHistoryRow[] {
  const rows: BudgetHistoryRow[] = [];
  for (let i = 0; i < count; i++) {
    const month = addMonths(endMonth, -i);
    const s = budgetSummary(budgets, txs, month, opts);
    const spent = s.overall?.spent ?? totals(inMonth(txs, month)).expense;
    rows.push({ month, limit: s.overall?.limit ?? null, spent, status: s.overall?.status ?? null });
  }
  return rows;
}

// ——— Transaction list querying ———

export interface TransactionQuery {
  search?: string;
  type?: TransactionType | 'all';
  categoryIds?: CategoryId[];
  from?: ISODate;
  to?: ISODate;
  sort?: 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc';
}

export function queryTransactions(txs: readonly Transaction[], q: TransactionQuery): Transaction[] {
  const needle = q.search?.trim().toLowerCase();
  const cats = q.categoryIds?.length ? new Set(q.categoryIds) : null;
  const out = txs.filter((t) => {
    if (q.type && q.type !== 'all' && t.type !== q.type) return false;
    if (cats && !cats.has(t.categoryId)) return false;
    if (q.from && t.date < q.from) return false;
    if (q.to && t.date > q.to) return false;
    if (needle && !t.description.toLowerCase().includes(needle) && !(t.notes ?? '').toLowerCase().includes(needle)) return false;
    return true;
  });
  const sort = q.sort ?? 'date_desc';
  out.sort((a, b) => {
    switch (sort) {
      case 'date_asc':
        return a.date === b.date ? a.createdAt.localeCompare(b.createdAt) : a.date.localeCompare(b.date);
      case 'amount_desc':
        return b.amount - a.amount;
      case 'amount_asc':
        return a.amount - b.amount;
      default:
        return a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date);
    }
  });
  return out;
}

export function groupByDate(txs: readonly Transaction[]): { date: ISODate; items: Transaction[]; net: Minor }[] {
  const groups: { date: ISODate; items: Transaction[]; net: Minor }[] = [];
  for (const t of txs) {
    let g = groups[groups.length - 1];
    if (!g || g.date !== t.date) {
      g = { date: t.date, items: [], net: 0 };
      groups.push(g);
    }
    g.items.push(t);
    g.net += t.type === 'income' ? t.amount : -t.amount;
  }
  return groups;
}
