/**
 * One handler per intent. Every number comes from lib/finance (exact integer
 * minor units). Handlers return:
 *   facts       — calculated from the user's records, nothing else
 *   suggestions — recommendations, clearly separate and phrased as guidance
 * and say so when the data can't support an answer.
 */
import { monthRange } from '@/assistant/dateRanges';
import type { AssistantContext, AssistantReply, Fact, ParsedQuestion } from '@/assistant/types';
import { getCategory } from '@/data/categories';
import { addMonths, formatDate, monthEnd, monthKeyOf, monthLabel } from '@/lib/dates';
import { availableBalance, budgetSummary, byCategory, goalProgress, inMonth, inRange, savingsRate, totals } from '@/lib/finance';
import { forecastMonth } from '@/lib/forecast';
import { ceilDivToMajor, formatMoney, formatPercent, sum } from '@/lib/money';
import type { CategoryId, Minor, MonthKey, Transaction } from '@/models/types';

type Handler = (q: ParsedQuestion, ctx: AssistantContext) => AssistantReply;

const money = (ctx: AssistantContext, v: Minor, sign = false) => formatMoney(v, ctx.profile.currency, sign ? { sign: 'always' } : undefined);
const catLabel = (id: CategoryId) => getCategory(id).label;

function reply(q: ParsedQuestion, period: string, text: string, facts: Fact[], suggestions: string[] = [], insufficientData = false): AssistantReply {
  return { intent: q.intent, period, text, facts, suggestions, insufficientData };
}

function noData(q: ParsedQuestion, what: string): AssistantReply {
  return reply(q, q.range.label, `I don’t have any ${what} recorded for ${q.range.label}, so I can’t answer that from your data.`, [], [], true);
}

function filtered(ctx: AssistantContext, q: ParsedQuestion): Transaction[] {
  let txs = inRange(ctx.transactions, q.range.from, q.range.to);
  if (q.categories.length) txs = txs.filter((t) => q.categories.includes(t.categoryId));
  return txs;
}

/** Last `n` complete months before today's month that contain any records. */
function completeMonths(ctx: AssistantContext, n: number): MonthKey[] {
  const out: MonthKey[] = [];
  const current = monthKeyOf(ctx.today);
  for (let i = 1; i <= 12 && out.length < n; i++) {
    const m = addMonths(current, -i);
    if (inMonth(ctx.transactions, m).length) out.push(m);
  }
  return out;
}

const catSuffix = (q: ParsedQuestion) => (q.categories.length ? ` on ${q.categories.map(catLabel).join(' and ').toLowerCase()}` : '');

export const spendingTotal: Handler = (q, ctx) => {
  const exp = filtered(ctx, q).filter((t) => t.type === 'expense');
  if (!exp.length) return noData(q, `expenses${catSuffix(q)}`);
  const total = sum(exp.map((t) => t.amount));
  const largest = exp.reduce((a, b) => (b.amount > a.amount ? b : a));
  const facts: Fact[] = [
    { label: `Spent${catSuffix(q)}`, value: money(ctx, total) },
    { label: 'Expense transactions', value: String(exp.length) },
    { label: 'Largest single expense', value: `${money(ctx, largest.amount)} (${catLabel(largest.categoryId)}, ${formatDate(largest.date, { withYear: false })})` },
  ];
  if (!q.categories.length) {
    const top = byCategory(exp)[0];
    facts.push({ label: 'Top category', value: `${top.label} — ${money(ctx, top.amount)}` });
  }
  return reply(q, q.range.label, `You spent **${money(ctx, total)}**${catSuffix(q)} in ${q.range.label} across ${exp.length} expense${exp.length === 1 ? '' : 's'}.`, facts);
};

export const incomeTotal: Handler = (q, ctx) => {
  const inc = filtered(ctx, q).filter((t) => t.type === 'income');
  if (!inc.length) return noData(q, 'income');
  const total = sum(inc.map((t) => t.amount));
  const facts = byCategory(inc, 'income').map((c) => ({ label: c.label, value: money(ctx, c.amount) }));
  return reply(q, q.range.label, `You recorded **${money(ctx, total)}** of income in ${q.range.label}.`, [{ label: 'Total income', value: money(ctx, total) }, ...facts]);
};

export const topCategory: Handler = (q, ctx) => {
  const slices = byCategory(inRange(ctx.transactions, q.range.from, q.range.to));
  if (!slices.length) return noData(q, 'expenses');
  const [first, second, third] = slices;
  const total = sum(slices.map((s) => s.amount));
  const facts = slices.slice(0, 5).map((s) => ({ label: s.label, value: `${money(ctx, s.amount)} · ${formatPercent(s.share)}` }));
  const rest = [second, third].filter(Boolean).map((s) => `${s.label} (${money(ctx, s.amount)})`);
  return reply(
    q,
    q.range.label,
    `**${first.label}** cost you the most in ${q.range.label}: ${money(ctx, first.amount)}, or ${formatPercent(first.share)} of the ${money(ctx, total)} you spent.${rest.length ? ` Next: ${rest.join(' and ')}.` : ''}`,
    facts,
  );
};

export const savings: Handler = (q, ctx) => {
  const t = totals(inRange(ctx.transactions, q.range.from, q.range.to));
  if (t.count === 0) return noData(q, 'transactions');
  if (t.income === 0) {
    return reply(q, q.range.label, `You recorded ${money(ctx, t.expense)} of expenses but no income in ${q.range.label}, so a savings figure can’t be calculated. If you were paid, add it as income.`, [{ label: 'Income', value: money(ctx, 0) }, { label: 'Expenses', value: money(ctx, t.expense) }], [], true);
  }
  const rate = savingsRate(t.income, t.expense);
  const facts: Fact[] = [
    { label: 'Income', value: money(ctx, t.income) },
    { label: 'Expenses', value: money(ctx, t.expense) },
    { label: 'Saved (income − expenses)', value: money(ctx, t.net, true) },
    { label: 'Savings rate', value: formatPercent(rate) },
  ];
  const text =
    t.net >= 0
      ? `You saved **${money(ctx, t.net)}** in ${q.range.label} — ${formatPercent(rate)} of your income.`
      : `You spent **${money(ctx, -t.net)} more than you earned** in ${q.range.label}.`;
  const inProgress = q.range.to === ctx.today && monthKeyOf(q.range.from) === monthKeyOf(ctx.today) ? ' The month isn’t over yet, so this will change.' : '';
  return reply(q, q.range.label, text + inProgress, facts);
};

export const budgetStatus: Handler = (q, ctx) => {
  const month = monthKeyOf(q.range.from);
  const period = monthRange(month, ctx.today, q.range.explicit).label;
  const s = budgetSummary(ctx.budgets, ctx.transactions, month, ctx.budgetOptions);
  if (!s.overall && !s.categories.length) {
    return reply(q, period, `You haven’t set any budgets for ${monthLabel(month)}, so there’s nothing to compare against. You can add one on the Budgets screen.`, [], [], true);
  }
  const warnAt = ctx.budgetOptions.warnAt ?? 80;
  const over = s.categories.filter((c) => c.status === 'over');
  const near = s.categories.filter((c) => c.status === 'warning');
  const facts: Fact[] = [];
  if (s.overall) facts.push({ label: 'Overall budget', value: `${money(ctx, s.overall.spent)} of ${money(ctx, s.overall.limit)} (${formatPercent(s.overall.used)})` });
  for (const c of [...over, ...near]) facts.push({ label: c.label, value: `${money(ctx, c.spent)} of ${money(ctx, c.limit)} (${formatPercent(c.used)})` });

  const parts: string[] = [];
  if (s.overall) {
    parts.push(
      s.overall.status === 'over'
        ? `You’re **over** your overall budget by ${money(ctx, -s.overall.remaining)}.`
        : s.overall.status === 'warning'
          ? `You’re **close** to your overall budget: ${formatPercent(s.overall.used)} used, ${money(ctx, s.overall.remaining)} left.`
          : `You’ve used ${formatPercent(s.overall.used)} of your overall budget, with ${money(ctx, s.overall.remaining)} left.`,
    );
  }
  if (over.length) parts.push(`Over budget: ${over.map((c) => c.label).join(', ')}.`);
  if (near.length) parts.push(`At or above your ${warnAt}% warning level: ${near.map((c) => c.label).join(', ')}.`);
  if (!over.length && !near.length && s.categories.length) parts.push('No category budget has reached your warning level.');

  const suggestions: string[] = [];
  if (month === monthKeyOf(ctx.today) && s.overall) {
    const f = forecastMonth(ctx.transactions, month, { currency: ctx.profile.currency, asOf: ctx.today });
    if (f.kind === 'forecast') {
      facts.push({ label: 'Estimated month total (forecast)', value: `${money(ctx, f.projectedTotal)} (range ${money(ctx, f.low)}–${money(ctx, f.high)}, ${f.confidence} confidence)` });
      if (f.projectedTotal > s.overall.limit && s.overall.status !== 'over') suggestions.push(`At your current pace you may pass the overall budget before month end. Slowing ${over[0]?.label ?? near[0]?.label ?? 'flexible'} spending is the quickest lever.`);
    }
  }
  for (const c of over) suggestions.push(`Consider pausing non-essential ${c.label.toLowerCase()} spending for the rest of ${monthLabel(month, { withYear: false })}.`);
  return reply(q, period, parts.join(' '), facts, suggestions);
};

export const compareMonths: Handler = (q, ctx) => {
  const cur = monthKeyOf(q.range.from);
  const prev = addMonths(cur, -1);
  const curRange = monthRange(cur, ctx.today, true);
  const sameDay = curRange.to < monthEnd(cur); // month still in progress
  // Compare like with like: if this month is in progress, compare to the same days of last month.
  const day = Number(curRange.to.slice(8));
  const prevTxs = inMonth(ctx.transactions, prev).filter((t) => !sameDay || Number(t.date.slice(8)) <= day);
  const curTxs = inRange(ctx.transactions, curRange.from, curRange.to);
  const filter = (txs: Transaction[]) => (q.categories.length ? txs.filter((t) => q.categories.includes(t.categoryId)) : txs).filter((t) => t.type === 'expense');
  const a = sum(filter(curTxs).map((t) => t.amount));
  const b = sum(filter(prevTxs).map((t) => t.amount));
  const prevLabel = sameDay ? `${monthLabel(prev)} (1–${day})` : monthLabel(prev);
  if (b === 0 && a === 0) return noData(q, 'expenses in either month');
  if (b === 0) return reply(q, `${curRange.label} vs ${prevLabel}`, `There are no expenses${catSuffix(q)} recorded for ${prevLabel}, so I can’t compare. This period: ${money(ctx, a)}.`, [{ label: curRange.label, value: money(ctx, a) }], [], true);
  const delta = a - b;
  const pct = Math.round((delta * 1000) / b) / 10;
  const facts: Fact[] = [
    { label: curRange.label, value: money(ctx, a) },
    { label: prevLabel, value: money(ctx, b) },
    { label: 'Difference', value: `${money(ctx, delta, true)} (${formatPercent(pct, { sign: true })})` },
  ];
  if (!q.categories.length) {
    const byCur = new Map(byCategory(curTxs).map((s) => [s.categoryId, s.amount]));
    const byPrev = new Map(byCategory(prevTxs).map((s) => [s.categoryId, s.amount]));
    const moves = [...new Set([...byCur.keys(), ...byPrev.keys()])]
      .map((id) => ({ id, d: (byCur.get(id) ?? 0) - (byPrev.get(id) ?? 0) }))
      .sort((x, y) => Math.abs(y.d) - Math.abs(x.d))
      .slice(0, 3);
    for (const m of moves) facts.push({ label: `Change in ${catLabel(m.id)}`, value: money(ctx, m.d, true) });
  }
  const dir = delta > 0 ? 'more' : 'less';
  return reply(q, `${curRange.label} vs ${prevLabel}`, `You spent **${money(ctx, Math.abs(delta))} ${dir}**${catSuffix(q)} in ${curRange.label} than in ${prevLabel} (${formatPercent(pct, { sign: true })}).`, facts);
};

const DISCRETIONARY: CategoryId[] = ['food', 'shopping', 'entertainment', 'subscriptions', 'transport', 'travel'];

export const reduceExpenses: Handler = (q, ctx) => {
  const months = completeMonths(ctx, 3);
  if (months.length < 2) {
    return reply(q, months.length ? monthLabel(months[0]) : 'No complete months', 'I need at least two complete months of recorded expenses to spot patterns worth cutting. Keep logging and ask again next month.', [{ label: 'Complete months with data', value: String(months.length) }], [], true);
  }
  const totalsBy = new Map<CategoryId, Minor>();
  for (const m of months) for (const s of byCategory(inMonth(ctx.transactions, m))) totalsBy.set(s.categoryId, (totalsBy.get(s.categoryId) ?? 0) + s.amount);
  const avg = (id: CategoryId) => Math.round((totalsBy.get(id) ?? 0) / months.length);
  const avgTotal = Math.round(sum([...totalsBy.values()]) / months.length);
  const ranked = DISCRETIONARY.filter((id) => totalsBy.has(id))
    .map((id) => ({ id, avg: avg(id) }))
    .sort((a, b) => b.avg - a.avg)
    .slice(0, 3);
  const period = `${monthLabel(months[months.length - 1])} – ${monthLabel(months[0])}`;
  const facts: Fact[] = [{ label: 'Average monthly expenses', value: money(ctx, avgTotal) }, ...ranked.map((r) => ({ label: `${catLabel(r.id)} (avg/month)`, value: money(ctx, r.avg) }))];
  const suggestions = ranked.map((r) => `Trimming ${catLabel(r.id).toLowerCase()} by 15% would free up about ${money(ctx, ceilDivToMajor(r.avg * 15, 100, ctx.profile.currency))} a month.`);
  const budget = budgetSummary(ctx.budgets, ctx.transactions, monthKeyOf(ctx.today), ctx.budgetOptions);
  for (const c of budget.categories.filter((x) => x.status === 'over')) suggestions.push(`${c.label} is already over its budget this month — a good place to start.`);
  if (totalsBy.has('subscriptions')) suggestions.push(`Review subscriptions (about ${money(ctx, avg('subscriptions'))}/month) and cancel any you rarely use.`);
  return reply(q, period, `Across ${months.length} recent months you spent about **${money(ctx, avgTotal)}** a month. Your largest flexible categories are ${ranked.map((r) => catLabel(r.id)).join(', ')}.`, facts, suggestions);
};

export const goalMonthly: Handler = (q, ctx) => {
  if (!ctx.goals.length) return reply(q, 'All goals', 'You don’t have any savings goals yet. Create one on the Savings Goals screen and I can work out a monthly amount.', [], [], true);
  const progress = ctx.goals.map((g) => goalProgress(g, ctx.contributions, ctx.profile.currency, ctx.today)).filter((p) => p.status !== 'completed');
  if (!progress.length) return reply(q, 'All goals', 'All of your savings goals are already complete.', ctx.goals.map((g) => ({ label: g.title, value: 'Complete' })));
  const hint = q.goalHint ?? '';
  const named = progress.filter((p) => p.goal.title.toLowerCase().split(/\s+/).some((w) => w.length > 3 && hint.includes(w)));
  const targets = named.length ? named : progress;
  const facts: Fact[] = [];
  const lines: string[] = [];
  for (const p of targets) {
    const months = q.months ?? p.monthsLeft;
    facts.push({ label: `${p.goal.title} — remaining`, value: money(ctx, p.remaining) });
    if (months && months > 0) {
      const perMonth = ceilDivToMajor(p.remaining, months, ctx.profile.currency);
      facts.push({ label: `${p.goal.title} — per month for ${months} month${months === 1 ? '' : 's'}`, value: money(ctx, perMonth) });
      lines.push(`**${p.goal.title}**: ${money(ctx, perMonth)} a month for ${months} month${months === 1 ? '' : 's'}${q.months ? '' : ` (deadline ${formatDate(p.goal.targetDate!)})`}.`);
    } else {
      lines.push(`**${p.goal.title}** has no deadline, so there’s no fixed monthly amount. ${money(ctx, p.remaining)} is left${p.estimate.kind === 'estimated' ? `; at your recent pace you’d finish around ${formatDate(p.estimate.date)}` : ''}. Add a deadline, or ask “…in 6 months?”.`);
    }
  }
  // Compare with what the user actually has left over each month.
  const months = completeMonths(ctx, 3);
  const suggestions: string[] = [];
  if (months.length) {
    const avgNet = Math.round(sum(months.map((m) => totals(inMonth(ctx.transactions, m)).net)) / months.length);
    facts.push({ label: `Average left over per month (${months.length} mo)`, value: money(ctx, avgNet, true) });
    const needed = sum(
      targets.map((p) => {
        const m = q.months ?? p.monthsLeft;
        return m && m > 0 ? ceilDivToMajor(p.remaining, m, ctx.profile.currency) : 0;
      }),
    );
    if (needed > 0) suggestions.push(needed <= avgNet ? `That fits within what you’ve typically had left over each month (${money(ctx, avgNet)}).` : `That’s more than you’ve typically had left over (${money(ctx, avgNet)}), so you may need to cut spending or extend the deadline.`);
  }
  return reply(q, 'Goals as of today', lines.join('\n'), facts, suggestions);
};

export const balance: Handler = (q, ctx) => {
  if (!ctx.transactions.length) return noData(q, 'transactions');
  const b = availableBalance(ctx.transactions, ctx.today);
  return reply(q, `All recorded transactions to ${formatDate(ctx.today)}`, `Your available balance is **${money(ctx, b)}** — all recorded income minus all recorded expenses up to today. It isn’t linked to a bank account.`, [{ label: 'Available balance', value: money(ctx, b) }]);
};

export const help: Handler = (q) =>
  reply(q, '—', 'I can answer questions about your recorded spending, income, savings, budgets and goals — for example “How much did I spend on food last month?” or “Am I close to exceeding my budget?”. Try one of the suggestions below.', []);

export const HANDLERS: Record<AssistantReply['intent'], Handler> = {
  spending_total: spendingTotal,
  income_total: incomeTotal,
  top_category: topCategory,
  savings,
  budget_status: budgetStatus,
  compare_months: compareMonths,
  reduce_expenses: reduceExpenses,
  goal_monthly: goalMonthly,
  balance,
  help,
};
