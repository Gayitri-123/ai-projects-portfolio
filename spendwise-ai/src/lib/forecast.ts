/**
 * Expense forecasting — simple, explainable, and honest about uncertainty.
 *
 * Projected month total = actual spending so far
 *                       + recurring expenses still expected this month
 *                       + variable spending for the remaining days.
 *
 * Variable spending per day comes from the current month's run rate, blended
 * with the average of recent complete months when at least two exist. The
 * low/high band comes from the spread of those months (or ±25 % when there's
 * no history). Every result lists its assumptions and date ranges. Amounts
 * are rounded to whole currency units because they are estimates, never
 * authoritative totals.
 */
import { addMonths, daysInMonth, monthEnd, monthStart, today } from '@/lib/dates';
import { inMonth } from '@/lib/finance';
import { formatMoney, roundToMajor, sum } from '@/lib/money';
import type { CategoryId, CurrencyCode, ISODate, Minor, MonthKey, Transaction } from '@/models/types';

// ——— Recurring expenses ———

export interface RecurringExpense {
  key: string;
  categoryId: CategoryId;
  description: string;
  /** Median amount across the months it appeared. */
  typicalAmount: Minor;
  /** Typical day of month it is charged. */
  dayOfMonth: number;
  monthsSeen: MonthKey[];
}

export interface RecurringOptions {
  lookbackMonths?: number;
  minMonths?: number;
  /** Max deviation from the median amount, in percent. */
  tolerancePct?: number;
}

/** Groups "Netflix" / "NETFLIX 249" / "Netflix." together, per category. */
export function recurringKey(t: Pick<Transaction, 'description' | 'categoryId'>): string {
  const name = t.description
    .toLowerCase()
    .replace(/[0-9]+/g, '')
    .replace(/[^a-zÀ-ɏऀ-ॿ]+/g, ' ')
    .trim();
  return `${t.categoryId}|${name}`;
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

/**
 * Finds expenses that repeat once a month with a stable amount: the same
 * description and category in at least `minMonths` of the last
 * `lookbackMonths` complete months, each within `tolerancePct` of the median.
 * Only reliable patterns qualify; anything irregular is treated as variable.
 */
export function detectRecurring(txs: readonly Transaction[], month: MonthKey, { lookbackMonths = 4, minMonths = 3, tolerancePct = 10 }: RecurringOptions = {}): RecurringExpense[] {
  const months = Array.from({ length: lookbackMonths }, (_, i) => addMonths(month, -(i + 1)));
  const groups = new Map<string, Map<MonthKey, Transaction[]>>();
  for (const m of months) {
    for (const t of inMonth(txs, m)) {
      if (t.type !== 'expense') continue;
      const key = recurringKey(t);
      const byMonth = groups.get(key) ?? new Map<MonthKey, Transaction[]>();
      const list = byMonth.get(m);
      if (list) list.push(t);
      else byMonth.set(m, [t]);
      groups.set(key, byMonth);
    }
  }
  const out: RecurringExpense[] = [];
  for (const [key, byMonth] of groups) {
    // Exactly one charge per month — several a month is a habit, not a bill.
    if (byMonth.size < minMonths || [...byMonth.values()].some((list) => list.length !== 1)) continue;
    const items = [...byMonth.values()].map((l) => l[0]);
    const amounts = items.map((t) => t.amount);
    const mid = median(amounts);
    if (amounts.some((a) => Math.abs(a - mid) * 100 > mid * tolerancePct)) continue;
    out.push({
      key,
      categoryId: items[0].categoryId,
      description: items.sort((a, b) => b.date.localeCompare(a.date))[0].description,
      typicalAmount: mid,
      dayOfMonth: median(items.map((t) => Number(t.date.slice(8, 10)))),
      monthsSeen: [...byMonth.keys()].sort(),
    });
  }
  return out.sort((a, b) => b.typicalAmount - a.typicalAmount);
}

/** How far (in days) a real entry may land from a bill's usual day and still count as that bill. */
export const RECURRING_MATCH_WINDOW_DAYS = 7;

export interface RecurringMatch {
  recurring: RecurringExpense;
  transaction: Transaction;
  /** `name` = same normalised description; `amount` = same category, similar amount, near the usual day. */
  by: 'name' | 'amount';
}

/**
 * Decides which detected recurring expenses have already been charged this
 * month, so a bill is never counted twice (once as "expected", once as the
 * real entry). A bill is charged when a real expense has the same normalised
 * description, or — when the real entry was named differently ("NFLX*Sub"
 * vs "Netflix") — the same category, an amount within `tolerancePct` of the
 * usual one, and a date within RECURRING_MATCH_WINDOW_DAYS of the usual day.
 * Each real entry can settle at most one bill.
 */
export function matchRecurring(recurring: readonly RecurringExpense[], expenses: readonly Transaction[], tolerancePct = 10): RecurringMatch[] {
  const matches: RecurringMatch[] = [];
  const claimed = new Set<string>();
  const unmatched: RecurringExpense[] = [];

  for (const r of recurring) {
    const t = expenses.find((x) => !claimed.has(x.id) && recurringKey(x) === r.key);
    if (t) {
      claimed.add(t.id);
      matches.push({ recurring: r, transaction: t, by: 'name' });
    } else unmatched.push(r);
  }

  for (const r of unmatched) {
    let best: { t: Transaction; score: number } | null = null;
    for (const t of expenses) {
      if (claimed.has(t.id) || t.categoryId !== r.categoryId) continue;
      if (Math.abs(t.amount - r.typicalAmount) * 100 > r.typicalAmount * tolerancePct) continue;
      const dayGap = Math.abs(Number(t.date.slice(8, 10)) - r.dayOfMonth);
      if (dayGap > RECURRING_MATCH_WINDOW_DAYS) continue;
      // Prefer the closest amount, then the closest day.
      const score = Math.abs(t.amount - r.typicalAmount) * 100 + dayGap;
      if (!best || score < best.score) best = { t, score };
    }
    if (best) {
      claimed.add(best.t.id);
      matches.push({ recurring: r, transaction: best.t, by: 'amount' });
    }
  }
  return matches;
}

// ——— Month forecast ———

export type Confidence = 'low' | 'medium' | 'high';

export interface MonthForecast {
  kind: 'forecast';
  month: MonthKey;
  asOf: ISODate;
  daysElapsed: number;
  daysInMonth: number;
  /** Actual recorded expenses from the 1st to `asOf` — a fact, not an estimate. */
  actualToDate: Minor;
  /** Recurring expenses not yet seen this month but expected before month end. */
  recurringExpected: { items: RecurringExpense[]; total: Minor };
  /** Estimated variable spending for the remaining days. */
  variableRemaining: Minor;
  projectedTotal: Minor;
  low: Minor;
  high: Minor;
  method: 'run_rate' | 'run_rate_with_history';
  confidence: Confidence;
  historyMonths: MonthKey[];
  assumptions: string[];
}

export interface CompletedMonth {
  kind: 'complete';
  month: MonthKey;
  actual: Minor;
}

export interface FutureMonth {
  kind: 'future';
  month: MonthKey;
}

export interface ForecastOptions {
  currency?: CurrencyCode;
  asOf?: ISODate;
  /** Complete months of history to use (most recent first). */
  historyMonths?: number;
  /** A month needs at least this many expenses to count as history. */
  minExpensesPerMonth?: number;
}

/** Spread used when there is no history to measure variability from. */
export const NO_HISTORY_BAND_PCT = 25;

export function forecastMonth(txs: readonly Transaction[], month: MonthKey, opts: ForecastOptions = {}): MonthForecast | CompletedMonth | FutureMonth {
  const { currency = 'INR', asOf = today(), historyMonths = 3, minExpensesPerMonth = 5 } = opts;
  if (monthStart(month) > asOf) return { kind: 'future', month };
  if (monthEnd(month) <= asOf) {
    return { kind: 'complete', month, actual: sum(inMonth(txs, month).filter((t) => t.type === 'expense').map((t) => t.amount)) };
  }

  const dim = daysInMonth(month);
  const elapsed = Number(asOf.slice(8, 10));
  const remainingDays = dim - elapsed;
  const fmt = (v: Minor) => formatMoney(v, currency);

  const expensesSoFar = inMonth(txs, month).filter((t) => t.type === 'expense' && t.date <= asOf);
  const actualToDate = sum(expensesSoFar.map((t) => t.amount));

  // Recurring: what's already been charged this month vs. still to come.
  const recurring = detectRecurring(txs, month);
  const recurringKeys = new Set(recurring.map((r) => r.key));
  const matches = matchRecurring(recurring, expensesSoFar);
  const charged = new Set(matches.map((m) => m.recurring.key));
  const billTxIds = new Set(matches.map((m) => m.transaction.id));
  const expected = recurring.filter((r) => !charged.has(r.key));
  const recurringExpectedTotal = sum(expected.map((r) => r.typicalAmount));

  // Variable spending = everything that isn't a recurring charge (including
  // bills recognised by amount), so a bill doesn't also inflate the daily pace.
  const variableSoFar = sum(expensesSoFar.filter((t) => !billTxIds.has(t.id) && !recurringKeys.has(recurringKey(t))).map((t) => t.amount));
  const runRate = variableSoFar / elapsed; // per day, estimate only

  const history: { month: MonthKey; daily: number }[] = [];
  for (let i = 1; i <= 12 && history.length < historyMonths; i++) {
    const m = addMonths(month, -i);
    const exp = inMonth(txs, m).filter((t) => t.type === 'expense');
    if (exp.length < minExpensesPerMonth) continue;
    const variable = sum(exp.filter((t) => !recurringKeys.has(recurringKey(t))).map((t) => t.amount));
    history.push({ month: m, daily: variable / daysInMonth(m) });
  }

  let rate: number;
  let lowRate: number;
  let highRate: number;
  let method: MonthForecast['method'];
  const assumptions: string[] = [`Actual spending counted from ${monthStart(month)} to ${asOf} (${elapsed} of ${dim} days).`];

  if (history.length >= 2) {
    const histAvg = history.reduce((a, h) => a + h.daily, 0) / history.length;
    // Lean on this month's pace more as the month goes on.
    const w = elapsed / dim;
    rate = w * runRate + (1 - w) * histAvg;
    lowRate = Math.min(runRate, ...history.map((h) => h.daily));
    highRate = Math.max(runRate, ...history.map((h) => h.daily));
    method = 'run_rate_with_history';
    assumptions.push(
      `Remaining ${remainingDays} days use a blend of this month's pace (${fmt(roundToMajor(runRate * 30, currency))}/30 days) and the average of ${history.length} recent months (${fmt(roundToMajor(histAvg * 30, currency))}/30 days), weighted ${Math.round(w * 100)}% / ${100 - Math.round(w * 100)}%.`,
    );
    assumptions.push('The range uses the lowest and highest daily pace among those months and this month.');
  } else {
    rate = runRate;
    lowRate = (runRate * (100 - NO_HISTORY_BAND_PCT)) / 100;
    highRate = (runRate * (100 + NO_HISTORY_BAND_PCT)) / 100;
    method = 'run_rate';
    assumptions.push(`Not enough history (needs 2 months with ${minExpensesPerMonth}+ expenses), so the remaining days assume this month's pace continues, ±${NO_HISTORY_BAND_PCT}%.`);
  }
  if (expected.length) {
    assumptions.push(`${expected.length} recurring expense${expected.length === 1 ? '' : 's'} not yet charged this month are added at their usual amount (${fmt(recurringExpectedTotal)}).`);
  } else if (recurring.length) {
    assumptions.push('All detected recurring expenses have already been charged this month.');
  } else {
    assumptions.push('No reliable recurring expenses detected (needs the same charge in 3 of the last 4 months, within 10%).');
  }
  const byAmount = matches.filter((m) => m.by === 'amount');
  if (byAmount.length) {
    assumptions.push(
      `Counted as already charged (same category, similar amount, near the usual day): ${byAmount.map((m) => `${m.recurring.description} → “${m.transaction.description}” on ${m.transaction.date}`).join('; ')}.`,
    );
  }
  assumptions.push('One-off large purchases or unrecorded spending can make the actual total differ.');

  const variableRemaining = roundToMajor(rate * remainingDays, currency);
  const projectedTotal = actualToDate + recurringExpectedTotal + variableRemaining;
  const low = actualToDate + recurringExpectedTotal + roundToMajor(lowRate * remainingDays, currency);
  const high = actualToDate + recurringExpectedTotal + roundToMajor(highRate * remainingDays, currency);

  let confidence: Confidence = 'low';
  if (elapsed >= 5) {
    if (history.length >= 3 && elapsed >= 10) confidence = 'high';
    else if (history.length >= 2 || elapsed >= 15) confidence = 'medium';
  }

  return {
    kind: 'forecast',
    month,
    asOf,
    daysElapsed: elapsed,
    daysInMonth: dim,
    actualToDate,
    recurringExpected: { items: expected, total: recurringExpectedTotal },
    variableRemaining,
    projectedTotal,
    low: Math.min(low, projectedTotal),
    high: Math.max(high, projectedTotal),
    method,
    confidence,
    historyMonths: history.map((h) => h.month),
    assumptions,
  };
}

export type BudgetOutlook = 'already_over' | 'projected_over' | 'at_risk' | 'on_track';

/**
 * Compares a forecast with a budget limit:
 * already over (actual) → projected over (central estimate) → at risk (only the
 * high end exceeds) → on track.
 */
export function budgetOutlook(f: MonthForecast, limit: Minor): BudgetOutlook {
  if (f.actualToDate > limit) return 'already_over';
  if (f.projectedTotal > limit) return 'projected_over';
  if (f.high > limit) return 'at_risk';
  return 'on_track';
}
