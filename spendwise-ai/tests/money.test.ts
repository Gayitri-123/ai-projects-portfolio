import { describe, expect, it } from 'vitest';

import { ceilDivToMajor, floorDivToMajor, formatMoney, formatPercent, parseAmount, roundToMajor, toInputString } from '@/lib/money';

describe('parseAmount', () => {
  it('parses whole and decimal amounts into minor units without float error', () => {
    expect(parseAmount('1250')).toEqual({ ok: true, value: 125000 });
    expect(parseAmount('1,250.5')).toEqual({ ok: true, value: 125050 });
    expect(parseAmount('0.1')).toEqual({ ok: true, value: 10 });
    // 0.1 + 0.2 style inputs stay exact
    expect(parseAmount('19.99')).toEqual({ ok: true, value: 1999 });
    expect(parseAmount('₹ 1,00,000.00')).toEqual({ ok: true, value: 10000000 });
  });

  it('rejects bad input with a helpful message', () => {
    expect(parseAmount('').ok).toBe(false);
    expect(parseAmount('-5').ok).toBe(false);
    expect(parseAmount('0').ok).toBe(false);
    expect(parseAmount('12.345')).toEqual({ ok: false, error: 'Use at most 2 decimal places.' });
    expect(parseAmount('abc').ok).toBe(false);
    expect(parseAmount('99999999999').ok).toBe(false);
  });

  it('respects zero-decimal currencies', () => {
    expect(parseAmount('500', 'JPY')).toEqual({ ok: true, value: 500 });
    expect(parseAmount('500.5', 'JPY').ok).toBe(false);
  });
});

describe('formatMoney', () => {
  it('uses Indian grouping for INR and western grouping elsewhere', () => {
    expect(formatMoney(12345678900)).toBe('₹12,34,56,789');
    expect(formatMoney(123456789, 'USD')).toBe('$1,234,567.89');
  });

  it('marks signs explicitly', () => {
    expect(formatMoney(-150050)).toBe('−₹1,500.50');
    expect(formatMoney(150000, 'INR', { sign: 'always' })).toBe('+₹1,500');
    expect(formatMoney(0, 'INR', { sign: 'always' })).toBe('₹0');
  });

  it('compacts large values with lakh/crore suffixes', () => {
    expect(formatMoney(34000000, 'INR', { compact: true })).toBe('₹3.4L');
    expect(formatMoney(250000000, 'INR', { compact: true })).toBe('₹25L');
    expect(formatMoney(2500000000, 'INR', { compact: true })).toBe('₹2.5Cr');
    expect(formatMoney(120000000, 'USD', { compact: true })).toBe('$1.2M');
  });

  it('round-trips through the input string', () => {
    expect(toInputString(125050)).toBe('1250.50');
    expect(toInputString(125000)).toBe('1250');
  });
});

describe('rounding helpers', () => {
  it('rounds estimates to whole units', () => {
    expect(roundToMajor(7190579)).toBe(7190600);
  });
  it('splits a remainder so the parts always cover it', () => {
    const part = ceilDivToMajor(5800000, 6); // ₹58,000 over 6 months
    expect(part).toBe(966700);
    expect(part * 6).toBeGreaterThanOrEqual(5800000);
  });
  it('splits an allowance so the parts never exceed it', () => {
    expect(floorDivToMajor(433100, 8)).toBe(54100); // ₹4,331 over 8 days → ₹541/day
  });
});

describe('formatPercent', () => {
  it('formats with one decimal and a real minus sign', () => {
    expect(formatPercent(12.345)).toBe('12.3%');
    expect(formatPercent(-4)).toBe('−4%');
    expect(formatPercent(5, { sign: true })).toBe('+5%');
  });
});
