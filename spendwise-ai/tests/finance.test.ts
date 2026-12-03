import { describe, expect, it } from 'vitest';

import { answerQuestion } from '@/assistant/engine';
import { addMonths, isValidISODate, monthsUntil } from '@/lib/dates';
import { availableBalance, budgetStatus, budgetSummary, byCategory, goalProgress, monthOverMonth, queryTransactions, savingsRate, totals } from '@/lib/finance';
import { transactionsToCSV } from '@/lib/csv';
import { validateTransaction } from '@/lib/validation';
import type { AssistantContext } from '@/assistant/types';
import type { Budget, GoalContribution, Profile, SavingsGoal, Transaction } from '@/models/types';

let seq = 0;
function tx(p: Partial<Transaction> & Pick<Transaction, 'type' | 'amount' | 'categoryId' | 'date'>): Transaction {
  seq += 1;
  return { id: `t${seq}`, description: `Item ${seq}`, paymentMethod: 'upi', createdAt: `${p.date}T10:00:00Z`, updatedAt: `${p.date}T10:00:00Z`, ...p };
}

const TXS: Transaction[] = [
  tx({ type: 'income', amount: 8500000, categoryId: 'salary', date: '2026-09-01' }),
  tx({ type: 'expense', amount: 1800000, categoryId: 'rent', date: '2026-09-03' }),
  tx({ type: 'expense', amount: 450000, categoryId: 'food', date: '2026-09-10' }),
  tx({ type: 'income', amount: 8500000, categoryId: 'salary', date: '2026-10-01' }),
  tx({ type: 'expense', amount: 1800000, categoryId: 'rent', date: '2026-10-03' }),
  tx({ type: 'expense', amount: 610050, categoryId: 'shopping', date: '2026-10-05', description: 'Myntra order', notes: 'Diwali clothes' }),
  tx({ type: 'expense', amount: 90010, categoryId: 'food', date: '2026-10-06', description: 'Swiggy' }),
];

describe('totals and balance', () => {
  it('sums exactly in minor units', () => {
    const t = totals(TXS.filter((x) => x.date.startsWith('2026-10')));
    expect(t).toEqual({ income: 8500000, expense: 2500060, net: 5999940, count: 4 });
  });

  it('computes available balance from transactions up to a date', () => {
    expect(availableBalance(TXS, '2026-09-30')).toBe(8500000 - 1800000 - 450000);
    expect(availableBalance(TXS, '2026-10-31')).toBe(8500000 * 2 - 1800000 * 2 - 450000 - 610050 - 90010);
  });

  it('computes savings rate and handles zero income', () => {
    expect(savingsRate(10000, 7500)).toBe(25);
    expect(savingsRate(0, 500)).toBe(0);
  });
});

describe('categories and budgets', () => {
  it('ranks categories with shares', () => {
    const s = byCategory(TXS.filter((x) => x.date.startsWith('2026-10')));
    expect(s.map((x) => x.categoryId)).toEqual(['rent', 'shopping', 'food']);
    expect(s[0].share).toBe(72);
  });

  it('flags warning at 80% and over above 100%', () => {
    expect(budgetStatus(7999, 10000)).toBe('ok');
    expect(budgetStatus(8000, 10000)).toBe('warning');
    expect(budgetStatus(10000, 10000)).toBe('warning');
    expect(budgetStatus(10001, 10000)).toBe('over');
  });

  it('summarises a month with overall, category and unbudgeted spending', () => {
    const budgets: Budget[] = [
      { id: 'b1', month: '2026-10', categoryId: null, limit: 3000000 },
      { id: 'b2', month: '2026-10', categoryId: 'shopping', limit: 500000 },
    ];
    const s = budgetSummary(budgets, TXS, '2026-10');
    expect(s.overall?.spent).toBe(2500060);
    expect(s.overall?.remaining).toBe(499940);
    expect(s.categories[0]).toMatchObject({ categoryId: 'shopping', status: 'over', remaining: -110050 });
    expect(s.unbudgeted.map((u) => u.categoryId)).toEqual(['rent', 'food']);
  });

  it('falls back to the default overall budget', () => {
    expect(budgetSummary([], TXS, '2026-10', { defaultOverall: 2000000 }).overall?.status).toBe('over');
    expect(budgetSummary([], TXS, '2026-10', { defaultOverall: null }).overall).toBeNull();
  });

  it('compares month over month', () => {
    const mom = monthOverMonth(TXS, '2026-10');
    const food = mom.find((m) => m.categoryId === 'food');
    expect(food).toMatchObject({ current: 90010, previous: 450000, delta: -359990 });
    expect(mom.find((m) => m.categoryId === 'shopping')?.changePct).toBeNull();
  });
});

describe('goals', () => {
  const goal: SavingsGoal = { id: 'g', title: 'Emergency fund', target: 15000000, targetDate: '2027-04-30', icon: 'shield', createdAt: '' };
  const deposit = (amount: number): GoalContribution => ({ id: `c${amount}`, goalId: 'g', kind: 'deposit', amount, date: '2026-09-01', createdAt: '2026-09-01T10:00:00Z' });
  const contributions = [deposit(9200000)];
  it('suggests a monthly contribution that reaches the target', () => {
    const p = goalProgress(goal, contributions, 'INR', '2026-10-24');
    expect(p.saved).toBe(9200000);
    expect(p.remaining).toBe(5800000);
    expect(p.monthsLeft).toBe(6);
    expect(p.suggestedMonthly).toBe(966700);
    expect(p.status).toBe('in_progress');
  });
  it('marks completed and overdue goals', () => {
    expect(goalProgress(goal, [deposit(goal.target)], 'INR', '2026-10-24').status).toBe('completed');
    expect(goalProgress({ ...goal, targetDate: '2026-01-01' }, contributions, 'INR', '2026-10-24').status).toBe('overdue');
  });
});

describe('querying', () => {
  it('searches descriptions and notes, filters and sorts', () => {
    expect(queryTransactions(TXS, { search: 'diwali' }).map((t) => t.description)).toEqual(['Myntra order']);
    expect(queryTransactions(TXS, { type: 'income' })).toHaveLength(2);
    expect(queryTransactions(TXS, { from: '2026-10-01', to: '2026-10-31', categoryIds: ['food'] })).toHaveLength(1);
    expect(queryTransactions(TXS, { sort: 'amount_desc' })[0].amount).toBe(8500000);
  });
});

describe('dates', () => {
  it('validates calendar dates', () => {
    expect(isValidISODate('2026-02-29')).toBe(false);
    expect(isValidISODate('2028-02-29')).toBe(true);
    expect(isValidISODate('2026-13-01')).toBe(false);
  });
  it('steps months across years', () => {
    expect(addMonths('2026-11', 3)).toBe('2027-02');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(monthsUntil('2027-04-30', '2026-10-24')).toBe(6);
  });
});

describe('validation', () => {
  it('rejects a category of the wrong type', () => {
    const r = validateTransaction({ type: 'income', amount: '100', categoryId: 'food', date: '2026-10-01', description: 'x', paymentMethod: 'upi', notes: '' }, 'INR');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.categoryId).toMatch(/expense category/);
  });
  it('accepts a valid expense and converts the amount', () => {
    const r = validateTransaction({ type: 'expense', amount: '1,299.50', categoryId: 'shopping', date: '2026-10-01', description: ' Shoes ', paymentMethod: 'card', notes: '' }, 'INR');
    expect(r.ok && r.data).toMatchObject({ amount: 129950, description: 'Shoes', notes: undefined });
  });
});

describe('assistant engine', () => {
  const profile: Profile = { id: 'u', email: 'a@b.c', displayName: 'A', currency: 'INR', defaultMonthlyBudget: null, theme: 'system', notifications: { budgetAlerts: true, weeklySummary: true, goalMilestones: true }, onboarded: true, budgetWarnThreshold: 80 };
  const ctx = (transactions: Transaction[]): AssistantContext => ({ transactions, budgets: [], goals: [], contributions: [], profile, budgetOptions: {}, today: '2026-10-24' });

  it('says when there is not enough data instead of guessing', () => {
    const a = answerQuestion('How can I reduce my monthly expenses?', ctx([]));
    expect(a.insufficientData).toBe(true);
  });

  it('reports budgets as unset rather than inventing limits', () => {
    const a = answerQuestion('Which categories exceeded my budget?', ctx(TXS));
    expect(a.insufficientData).toBe(true);
    expect(a.text).toMatch(/haven’t set any budgets/);
  });
});

describe('csv', () => {
  it('escapes quotes and neutralises formula injection', () => {
    const csv = transactionsToCSV([tx({ type: 'expense', amount: 100, categoryId: 'food', date: '2026-10-01', description: '=HYPERLINK("x")', notes: 'a, "b"' })], 'INR');
    const row = csv.split('\r\n')[1];
    expect(row).toContain(`"'=HYPERLINK(""x"")"`);
    expect(row).toContain('"a, ""b"""');
    expect(row).toContain(',-1,');
  });
});
