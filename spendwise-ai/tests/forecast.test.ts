import { describe, expect, it } from 'vitest';
import { inMonth } from '@/lib/finance';
import { detectRecurring, forecastMonth, matchRecurring } from '@/lib/forecast';
import type { CategoryId, Transaction } from '@/models/types';

let seq = 0;
function tx(date: string, amount: number, description: string, categoryId: CategoryId = 'subscriptions'): Transaction {
  seq += 1;
  return { id: `t${seq}`, type: 'expense', amount, categoryId, date, description, paymentMethod: 'card', createdAt: '', updatedAt: '' };
}

// Netflix ₹649 on the 5th of Jun–Sep, plus some groceries for history.
const history: Transaction[] = ['2026-06', '2026-07', '2026-08', '2026-09'].flatMap((m) => [
  tx(`${m}-05`, 64900, 'Netflix'),
  ...[3, 9, 14, 20, 26].map((d) => tx(`${m}-${String(d).padStart(2, '0')}`, 150000, 'Groceries', 'groceries')),
]);

describe('recurring expenses', () => {
  it('detects a monthly bill', () => {
    const r = detectRecurring(history, '2026-10');
    expect(r.map((x) => x.description)).toEqual(['Netflix']);
  });

  it('expects the bill before the real entry arrives', () => {
    const f = forecastMonth(history, '2026-10', { asOf: '2026-10-04' });
    expect(f.kind === 'forecast' && f.recurringExpected.total).toBe(64900);
  });

  it('does not double count when the real entry has the same name', () => {
    const real = tx('2026-10-05', 64900, 'NETFLIX 649');
    const f = forecastMonth([...history, real], '2026-10', { asOf: '2026-10-10' });
    expect(f.kind === 'forecast' && f.recurringExpected.total).toBe(0);
  });

  it('does not double count when the real entry is named differently', () => {
    const real = tx('2026-10-07', 66900, 'NFLX*Subscription');
    const f = forecastMonth([...history, real], '2026-10', { asOf: '2026-10-10' });
    if (f.kind !== 'forecast') throw new Error('expected forecast');
    expect(f.recurringExpected.total).toBe(0);
    expect(f.actualToDate).toBe(66900);
    expect(f.assumptions.some((a) => a.includes('NFLX*Subscription'))).toBe(true);
  });

  it('ignores lookalikes in another category, far from the usual day, or with a different amount', () => {
    const r = detectRecurring(history, '2026-10');
    expect(matchRecurring(r, [tx('2026-10-05', 64900, 'Cinema', 'entertainment')])).toEqual([]);
    expect(matchRecurring(r, [tx('2026-10-25', 64900, 'Other sub')])).toEqual([]);
    expect(matchRecurring(r, [tx('2026-10-05', 99900, 'Other sub')])).toEqual([]);
  });

  it('lets one real entry settle only one bill', () => {
    const bills = [
      { key: 'a', categoryId: 'subscriptions' as const, description: 'A', typicalAmount: 50000, dayOfMonth: 5, monthsSeen: [] },
      { key: 'b', categoryId: 'subscriptions' as const, description: 'B', typicalAmount: 50000, dayOfMonth: 5, monthsSeen: [] },
    ];
    expect(matchRecurring(bills, [tx('2026-10-05', 50000, 'Unknown')])).toHaveLength(1);
  });
});

describe('month index', () => {
  it('returns a fresh copy each call, so callers cannot corrupt the cache', () => {
    const a = inMonth(history, '2026-06');
    a.length = 0;
    expect(inMonth(history, '2026-06')).toHaveLength(6);
  });

  it('reflects a new transaction once the array is replaced', () => {
    const next = [...history, tx('2026-06-30', 100, 'Late')];
    expect(inMonth(next, '2026-06')).toHaveLength(7);
    expect(inMonth(history, '2026-06')).toHaveLength(6);
  });
});
