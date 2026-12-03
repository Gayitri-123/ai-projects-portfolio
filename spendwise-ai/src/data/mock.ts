/**
 * MOCK DATA — demo mode only.
 *
 * Generates a deterministic, realistic six-month history relative to today so
 * the prototype always looks current. Nothing here is used when a Supabase
 * backend is configured and the user is signed in with a real account.
 */
import { addMonths, currentMonth, daysInMonth, monthKeyOf, today } from '@/lib/dates';
import { fromMajor } from '@/lib/money';
import type { Budget, CategoryId, GoalContribution, PaymentMethod, Profile, SavingsGoal, Transaction, TransactionType } from '@/models/types';

export const DEMO_USER_ID = 'demo-user';
export const DEMO_EMAIL = 'demo@spendwise.app';

/** Small seeded PRNG (mulberry32) so the demo is identical on every device. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Template {
  type: TransactionType;
  categoryId: CategoryId;
  descriptions: string[];
  /** Major-unit range [min, max]. */
  range: [number, number];
  perMonth: [number, number];
  methods: PaymentMethod[];
  fixedDay?: number;
}

const TEMPLATES: Template[] = [
  { type: 'income', categoryId: 'salary', descriptions: ['Salary — Acme Technologies'], range: [85000, 85000], perMonth: [1, 1], methods: ['bank_transfer'], fixedDay: 1 },
  { type: 'income', categoryId: 'freelance', descriptions: ['Logo design project', 'Website copy edit', 'UI audit for client'], range: [4000, 12000], perMonth: [0, 2], methods: ['bank_transfer', 'upi'] },
  { type: 'income', categoryId: 'investments', descriptions: ['Mutual fund dividend', 'FD interest'], range: [600, 1800], perMonth: [0, 1], methods: ['bank_transfer'] },
  { type: 'expense', categoryId: 'rent', descriptions: ['Monthly rent'], range: [18000, 18000], perMonth: [1, 1], methods: ['bank_transfer'], fixedDay: 3 },
  { type: 'expense', categoryId: 'utilities', descriptions: ['Electricity bill', 'Broadband — ACT Fibernet', 'Mobile recharge', 'Water bill'], range: [399, 2400], perMonth: [2, 4], methods: ['upi', 'card'] },
  { type: 'expense', categoryId: 'groceries', descriptions: ['BigBasket order', 'Zepto groceries', 'Local kirana store', 'DMart'], range: [450, 2600], perMonth: [4, 7], methods: ['upi', 'card', 'cash'] },
  { type: 'expense', categoryId: 'food', descriptions: ['Swiggy order', 'Zomato order', 'Café with friends', 'Office canteen', 'Dinner out'], range: [180, 1900], perMonth: [6, 11], methods: ['upi', 'card'] },
  { type: 'expense', categoryId: 'transport', descriptions: ['Uber ride', 'Metro card recharge', 'Petrol', 'Rapido bike taxi'], range: [90, 1800], perMonth: [5, 9], methods: ['upi', 'card', 'cash'] },
  { type: 'expense', categoryId: 'shopping', descriptions: ['Amazon order', 'Myntra — clothing', 'Decathlon', 'Flipkart order'], range: [499, 3800], perMonth: [1, 4], methods: ['card', 'upi'] },
  { type: 'expense', categoryId: 'entertainment', descriptions: ['Movie tickets — PVR', 'Concert tickets', 'Bowling night', 'Gaming top-up'], range: [250, 1800], perMonth: [1, 3], methods: ['card', 'upi'] },
  { type: 'expense', categoryId: 'subscriptions', descriptions: ['Netflix', 'Spotify Premium', 'iCloud storage', 'YouTube Premium'], range: [75, 649], perMonth: [2, 4], methods: ['card'] },
  { type: 'expense', categoryId: 'health', descriptions: ['Pharmacy', 'Gym membership', 'Doctor consultation'], range: [300, 2500], perMonth: [0, 2], methods: ['upi', 'card'] },
  { type: 'expense', categoryId: 'education', descriptions: ['Online course', 'Books'], range: [399, 2999], perMonth: [0, 1], methods: ['card'] },
];

function pick<T>(r: () => number, arr: readonly T[]): T {
  return arr[Math.floor(r() * arr.length)];
}

function between(r: () => number, [min, max]: [number, number]): number {
  return Math.floor(min + r() * (max - min + 1));
}

/** Rounds a major amount to a natural-looking price (₹1,249 / ₹1,250 / ₹87). */
function natural(r: () => number, n: number): number {
  if (n >= 5000) return Math.round(n / 100) * 100;
  if (n >= 1000) return r() < 0.5 ? Math.round(n / 50) * 50 : Math.round(n / 10) * 10 - 1;
  return Math.round(n);
}

export function generateMockTransactions(months = 6): Transaction[] {
  const r = rng(20261024);
  const now = today();
  const thisMonth = currentMonth();
  const out: Transaction[] = [];
  let seq = 0;
  for (let i = months - 1; i >= 0; i--) {
    const key = addMonths(thisMonth, -i);
    const lastDay = key === thisMonth ? Number(now.slice(8, 10)) : daysInMonth(key);
    for (const t of TEMPLATES) {
      const count = between(r, t.perMonth);
      for (let n = 0; n < count; n++) {
        const day = t.fixedDay ?? 1 + Math.floor(r() * lastDay);
        if (day > lastDay) continue;
        const date = `${key}-${String(day).padStart(2, '0')}`;
        let major = natural(r, between(r, t.range));
        // Make the current month tell a story: shopping runs over budget.
        if (key === thisMonth && t.categoryId === 'shopping' && n === 0) major = 4299;
        const stamp = `${date}T${String(8 + Math.floor(r() * 13)).padStart(2, '0')}:${String(Math.floor(r() * 60)).padStart(2, '0')}:00.000Z`;
        out.push({
          id: `mock-${++seq}`,
          type: t.type,
          amount: fromMajor(major),
          categoryId: t.categoryId,
          date,
          description: pick(r, t.descriptions),
          paymentMethod: pick(r, t.methods),
          notes: undefined,
          createdAt: stamp,
          updatedAt: stamp,
        });
      }
    }
  }
  return out.sort((a, b) => (a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date)));
}

export function generateMockBudgets(): Budget[] {
  const m = currentMonth();
  const budgets: Budget[] = [];
  const limits: [CategoryId | null, number][] = [
    [null, 60000],
    ['food', 8000],
    ['groceries', 7000],
    ['transport', 4000],
    ['shopping', 5000],
    ['entertainment', 2500],
    ['subscriptions', 1500],
    ['utilities', 4500],
  ];
  for (let i = 0; i < 4; i++) {
    const month = addMonths(m, -i);
    for (const [categoryId, limit] of limits) {
      budgets.push({ id: `mock-b-${month}-${categoryId ?? 'overall'}`, month, categoryId, limit: fromMajor(limit) });
    }
  }
  return budgets;
}

export function generateMockGoals(): SavingsGoal[] {
  const now = today();
  const y = Number(now.slice(0, 4));
  const created = (monthsAgo: number) => `${addMonths(monthKeyOf(now), -monthsAgo)}-01T09:00:00.000Z`;
  return [
    { id: 'mock-g-1', title: 'Emergency fund', target: fromMajor(150000), targetDate: `${y + 1}-06-30`, icon: 'shield', createdAt: created(5) },
    { id: 'mock-g-2', title: 'Goa trip with friends', target: fromMajor(40000), targetDate: `${y + 1}-03-15`, icon: 'map', createdAt: created(2) },
    { id: 'mock-g-3', title: 'New laptop', target: fromMajor(85000), targetDate: `${y}-12-31`, icon: 'monitor', createdAt: created(5) },
    { id: 'mock-g-4', title: 'Road bike', target: fromMajor(60000), targetDate: null, icon: 'star', createdAt: created(0) },
  ];
}

/**
 * Contribution history consistent with the goals above:
 * - Emergency fund: ₹50,000 opening + ₹8,000/month, one ₹6,000 withdrawal → ₹92,000
 * - Goa trip: three deposits → ₹18,500
 * - New laptop: deposits reaching the full ₹85,000
 * - Road bike: a single recent deposit (too little history for an estimate)
 */
export function generateMockContributions(): GoalContribution[] {
  const m = currentMonth();
  const day = (monthsAgo: number, d: number) => `${addMonths(m, -monthsAgo)}-${String(Math.min(d, monthsAgo === 0 ? Number(today().slice(8, 10)) : 28)).padStart(2, '0')}`;
  let seq = 0;
  const c = (goalId: string, kind: 'deposit' | 'withdrawal', major: number, date: string, note?: string): GoalContribution => ({
    id: `mock-c-${++seq}`,
    goalId,
    kind,
    amount: fromMajor(major),
    date,
    note,
    createdAt: `${date}T12:00:00.000Z`,
  });
  return [
    c('mock-g-1', 'deposit', 50000, day(5, 2), 'Opening balance'),
    ...[5, 4, 3, 2, 1, 0].map((ago) => c('mock-g-1', 'deposit', 8000, day(ago, 5), 'Monthly transfer')),
    c('mock-g-1', 'withdrawal', 6000, day(2, 18), 'Dental treatment'),
    c('mock-g-2', 'deposit', 5000, day(2, 10)),
    c('mock-g-2', 'deposit', 6000, day(1, 10)),
    c('mock-g-2', 'deposit', 7500, day(0, 10)),
    c('mock-g-3', 'deposit', 40000, day(5, 1), 'Opening balance'),
    c('mock-g-3', 'deposit', 15000, day(4, 1)),
    c('mock-g-3', 'deposit', 15000, day(3, 1)),
    c('mock-g-3', 'deposit', 15000, day(2, 1)),
    c('mock-g-4', 'deposit', 5000, day(0, 3)),
  ];
}

export function mockProfile(email = DEMO_EMAIL, displayName = 'Aarav'): Profile {
  return {
    id: DEMO_USER_ID,
    email,
    displayName,
    currency: 'INR',
    defaultMonthlyBudget: fromMajor(60000),
    theme: 'system',
    notifications: { budgetAlerts: true, weeklySummary: true, goalMilestones: true },
    onboarded: true,
    budgetWarnThreshold: 80,
  };
}
