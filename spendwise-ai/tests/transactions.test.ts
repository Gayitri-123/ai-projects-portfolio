import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// In-memory stand-in for AsyncStorage so LocalRepository runs exactly as in the app.
const store = new Map<string, string>();
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => store.get(k) ?? null,
    setItem: async (k: string, v: string) => void store.set(k, v),
    removeItem: async (k: string) => void store.delete(k),
  },
}));

import { LocalRepository } from '@/data/localRepository';
import type { TransactionRepository } from '@/data/repository';
import { budgetSummary, queryTransactions, totals } from '@/lib/finance';
import { validateTransaction } from '@/lib/validation';
import { createTransactionService } from '@/services/transactionService';
import type { Budget, Transaction, TransactionInput } from '@/models/types';

function emptyRepo() {
  return new LocalRepository({ email: 'test@example.com', displayName: 'Test', seed: false });
}

const groceries: TransactionInput = { type: 'expense', amount: 124950, categoryId: 'groceries', date: '2026-10-20', description: 'DMart', paymentMethod: 'upi' };
const salary: TransactionInput = { type: 'income', amount: 8500000, categoryId: 'salary', date: '2026-10-01', description: 'Acme salary', paymentMethod: 'bank_transfer' };
const rent: TransactionInput = { type: 'expense', amount: 1800000, categoryId: 'rent', date: '2026-10-03', description: 'Monthly rent', paymentMethod: 'bank_transfer' };

beforeEach(() => store.clear());

describe('transaction service — add', () => {
  it('adds a transaction and persists it across repository instances', async () => {
    const svc = createTransactionService(emptyRepo());
    const id = randomUUID();
    const r = await svc.add(id, groceries);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toMatchObject({ id, amount: 124950, categoryId: 'groceries', description: 'DMart' });

    const reloaded = await emptyRepo().listTransactions(); // fresh instance reads storage
    expect(reloaded.map((t) => t.id)).toEqual([id]);
  });

  it('trims text and drops empty notes', async () => {
    const svc = createTransactionService(emptyRepo());
    const r = await svc.add(randomUUID(), { ...groceries, description: '  DMart  ', notes: '   ' });
    expect(r.ok && r.value).toMatchObject({ description: 'DMart', notes: undefined });
  });

  it('rejects fractional, negative, zero and oversized minor-unit amounts', async () => {
    const svc = createTransactionService(emptyRepo());
    for (const amount of [1249.5, -100, 0, Number.MAX_SAFE_INTEGER, Number.NaN]) {
      const r = await svc.add(randomUUID(), { ...groceries, amount });
      expect(r.ok, `amount ${amount}`).toBe(false);
      if (!r.ok) expect(r.fieldErrors?.amount).toBeTruthy();
    }
    expect(await emptyRepo().listTransactions()).toHaveLength(0);
  });

  it('rejects a category that does not match the type, missing fields and bad dates', async () => {
    const svc = createTransactionService(emptyRepo());
    const wrongCat = await svc.add(randomUUID(), { ...salary, categoryId: 'food' });
    expect(!wrongCat.ok && wrongCat.fieldErrors?.categoryId).toMatch(/expense category/);
    const noDesc = await svc.add(randomUUID(), { ...groceries, description: '   ' });
    expect(!noDesc.ok && noDesc.fieldErrors?.description).toBeTruthy();
    const badDate = await svc.add(randomUUID(), { ...groceries, date: '2026-02-30' });
    expect(!badDate.ok && badDate.fieldErrors?.date).toBeTruthy();
    const extra = await svc.add(randomUUID(), { ...groceries, userId: 'someone-else' } as TransactionInput);
    expect(extra.ok).toBe(false); // unknown fields are refused, not silently stored
  });
});

describe('transaction service — duplicate submission', () => {
  it('creates one transaction when Save is pressed many times at once', async () => {
    const repo = emptyRepo();
    const spy = vi.spyOn(repo, 'addTransaction');
    const svc = createTransactionService(repo);
    const id = randomUUID();
    const results = await Promise.all(Array.from({ length: 5 }, () => svc.add(id, groceries)));
    expect(results.every((r) => r.ok)).toBe(true);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(await repo.listTransactions()).toHaveLength(1);
  });

  it('treats a retry with the same id after completion as the same save', async () => {
    const repo = emptyRepo();
    const svc = createTransactionService(repo);
    const id = randomUUID();
    const first = await svc.add(id, groceries);
    const retry = await svc.add(id, groceries);
    expect(first.ok && retry.ok && first.value.id === retry.value.id).toBe(true);
    expect(await repo.listTransactions()).toHaveLength(1);
  });

  it('still allows two genuinely separate transactions with identical details', async () => {
    const repo = emptyRepo();
    const svc = createTransactionService(repo);
    await svc.add(randomUUID(), groceries);
    await svc.add(randomUUID(), groceries);
    expect(await repo.listTransactions()).toHaveLength(2);
  });
});

describe('transaction service — edit and delete', () => {
  it('edits fields and keeps the id and creation time', async () => {
    const repo = emptyRepo();
    const svc = createTransactionService(repo);
    const id = randomUUID();
    const added = await svc.add(id, groceries);
    const edited = await svc.update(id, { ...groceries, amount: 99900, categoryId: 'food', description: 'Dinner out', notes: 'birthday' });
    expect(edited.ok).toBe(true);
    if (added.ok && edited.ok) {
      expect(edited.value).toMatchObject({ id, amount: 99900, categoryId: 'food', description: 'Dinner out', notes: 'birthday', createdAt: added.value.createdAt });
    }
    expect((await repo.listTransactions())[0].amount).toBe(99900);
  });

  it('validates edits too', async () => {
    const svc = createTransactionService(emptyRepo());
    const id = randomUUID();
    await svc.add(id, groceries);
    expect((await svc.update(id, { ...groceries, amount: 10.5 })).ok).toBe(false);
  });

  it('reports editing a missing transaction without leaking details', async () => {
    const svc = createTransactionService(emptyRepo());
    const r = await svc.update(randomUUID(), groceries);
    expect(r).toEqual({ ok: false, error: expect.stringMatching(/Couldn’t save/) });
    if (!r.ok) expect(r.error).not.toContain('DMart');
  });

  it('runs overlapping edits to the same transaction in order', async () => {
    const repo = emptyRepo();
    const svc = createTransactionService(repo);
    const id = randomUUID();
    await svc.add(id, groceries);
    await Promise.all([svc.update(id, { ...groceries, amount: 100 }), svc.update(id, { ...groceries, amount: 200 }), svc.update(id, { ...groceries, amount: 300 })]);
    expect((await repo.listTransactions())[0].amount).toBe(300);
  });

  it('deletes a transaction, and deleting twice is harmless', async () => {
    const repo = emptyRepo();
    const svc = createTransactionService(repo);
    const id = randomUUID();
    await svc.add(id, groceries);
    await svc.add(randomUUID(), salary);
    const [a, b] = await Promise.all([svc.remove(id), svc.remove(id)]);
    expect(a.ok && b.ok).toBe(true);
    expect((await repo.listTransactions()).map((t) => t.categoryId)).toEqual(['salary']);
  });

  it('surfaces storage failures as a safe message', async () => {
    const failing: TransactionRepository = {
      listTransactions: async () => [],
      addTransaction: async () => {
        throw new Error('db exploded: row {"description":"DMart","amount":124950}');
      },
      updateTransaction: async () => {
        throw new Error('x');
      },
      deleteTransaction: async () => {
        throw new Error('x');
      },
    };
    const r = await createTransactionService(failing).add(randomUUID(), groceries);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).not.toMatch(/DMart|124950|exploded/);
    }
    expect((await createTransactionService(failing).remove('x')).ok).toBe(false);
  });
});

describe('totals, budgets and filters follow changes', () => {
  async function seeded() {
    const repo = emptyRepo();
    const svc = createTransactionService(repo);
    const ids = { salary: randomUUID(), rent: randomUUID(), groceries: randomUUID() };
    await svc.add(ids.salary, salary);
    await svc.add(ids.rent, rent);
    await svc.add(ids.groceries, groceries);
    return { repo, svc, ids };
  }

  it('recomputes totals exactly after add, edit and delete', async () => {
    const { repo, svc, ids } = await seeded();
    expect(totals(await repo.listTransactions())).toEqual({ income: 8500000, expense: 1924950, net: 6575050, count: 3 });

    await svc.update(ids.groceries, { ...groceries, amount: 125001 }); // ₹1,250.01
    expect(totals(await repo.listTransactions()).expense).toBe(1925001);

    await svc.remove(ids.rent);
    expect(totals(await repo.listTransactions())).toEqual({ income: 8500000, expense: 125001, net: 8374999, count: 2 });
  });

  it('keeps sums exact where floating point would drift', async () => {
    const repo = emptyRepo();
    const svc = createTransactionService(repo);
    // 0.10 + 0.20 in floating point is 0.30000000000000004; in paise it's exactly 30.
    for (const amount of [10, 20]) await svc.add(randomUUID(), { ...groceries, amount });
    // ₹0.01 a thousand times is exactly ₹10.00.
    for (let i = 0; i < 1000; i++) await svc.add(randomUUID(), { ...groceries, amount: 1 });
    expect(totals(await repo.listTransactions()).expense).toBe(1030);
  });

  it('updates budget usage when a transaction changes category', async () => {
    const { repo, svc, ids } = await seeded();
    const budgets: Budget[] = [{ id: 'b', month: '2026-10', categoryId: 'food', limit: 100000 }];
    expect(budgetSummary(budgets, await repo.listTransactions(), '2026-10').categories[0].spent).toBe(0);
    await svc.update(ids.groceries, { ...groceries, categoryId: 'food' });
    const after = budgetSummary(budgets, await repo.listTransactions(), '2026-10').categories[0];
    expect(after).toMatchObject({ spent: 124950, status: 'over', remaining: -24950 });
  });

  it('filters by type, category, date range and search, and sorts by date and amount', async () => {
    const { repo, svc } = await seeded();
    await svc.add(randomUUID(), { ...groceries, date: '2026-09-28', description: 'Zepto', amount: 50000, notes: 'Weekly SHOP' });
    const all: Transaction[] = await repo.listTransactions();

    expect(queryTransactions(all, { type: 'income' }).map((t) => t.categoryId)).toEqual(['salary']);
    expect(queryTransactions(all, { type: 'expense', categoryIds: ['groceries'] })).toHaveLength(2);
    expect(queryTransactions(all, { from: '2026-10-01', to: '2026-10-31' })).toHaveLength(3);
    expect(queryTransactions(all, { search: 'weekly shop' }).map((t) => t.description)).toEqual(['Zepto']); // notes, case-insensitive
    expect(queryTransactions(all, { search: 'dmart', from: '2026-10-21' })).toHaveLength(0);

    expect(queryTransactions(all, { sort: 'date_desc' }).map((t) => t.date)).toEqual(['2026-10-20', '2026-10-03', '2026-10-01', '2026-09-28']);
    expect(queryTransactions(all, { sort: 'date_asc' })[0].date).toBe('2026-09-28');
    expect(queryTransactions(all, { sort: 'amount_desc' }).map((t) => t.amount)).toEqual([8500000, 1800000, 124950, 50000]);
    expect(queryTransactions(all, { sort: 'amount_asc' })[0].amount).toBe(50000);
  });
});

describe('form validation (text → minor units)', () => {
  const base = { type: 'expense' as const, amount: '', categoryId: 'groceries' as const, date: '2026-10-20', description: 'DMart', paymentMethod: 'upi' as const, notes: '' };

  it('converts typed amounts without floating point', () => {
    const r = validateTransaction({ ...base, amount: '1,249.50' }, 'INR');
    expect(r.ok && r.data.amount).toBe(124950);
    const tricky = validateTransaction({ ...base, amount: '0.29' }, 'INR'); // 0.29 * 100 = 28.999999999999996 in floats
    expect(tricky.ok && tricky.data.amount).toBe(29);
  });

  it('requires amount, category and description', () => {
    const r = validateTransaction({ ...base, amount: '', categoryId: '', description: '' }, 'INR');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(['amount', 'categoryId', 'description']);
  });
});
