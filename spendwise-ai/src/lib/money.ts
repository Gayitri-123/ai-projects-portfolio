import type { CurrencyCode, Minor } from '@/models/types';

/**
 * Exact money handling. Amounts live as integers in minor units; parsing and
 * formatting work on strings so no binary floating point ever touches a value
 * that gets stored or summed.
 */

export interface CurrencyInfo {
  code: CurrencyCode;
  symbol: string;
  name: string;
  minorDigits: number;
  /** `indian` = 12,34,567 grouping; `western` = 1,234,567. */
  grouping: 'indian' | 'western';
}

export const CURRENCIES: Record<CurrencyCode, CurrencyInfo> = {
  INR: { code: 'INR', symbol: '₹', name: 'Indian Rupee', minorDigits: 2, grouping: 'indian' },
  USD: { code: 'USD', symbol: '$', name: 'US Dollar', minorDigits: 2, grouping: 'western' },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', minorDigits: 2, grouping: 'western' },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound', minorDigits: 2, grouping: 'western' },
  AED: { code: 'AED', symbol: 'AED ', name: 'UAE Dirham', minorDigits: 2, grouping: 'western' },
  SGD: { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', minorDigits: 2, grouping: 'western' },
  JPY: { code: 'JPY', symbol: '¥', name: 'Japanese Yen', minorDigits: 0, grouping: 'western' },
};

export const MAX_AMOUNT_MAJOR = 1_000_000_000; // 100 crore — sanity ceiling for a single entry

function pow10(n: number): number {
  return 10 ** n;
}

/** Major-unit integer to minor units, e.g. 1500 → 150000 paise. */
export function fromMajor(major: number, currency: CurrencyCode = 'INR'): Minor {
  return Math.round(major * pow10(CURRENCIES[currency].minorDigits));
}

export type ParseResult = { ok: true; value: Minor } | { ok: false; error: string };

/**
 * Parses user input like "1,250.50" into minor units without floats.
 * Rejects negatives, more decimals than the currency allows, and absurd sizes.
 */
export function parseAmount(input: string, currency: CurrencyCode = 'INR'): ParseResult {
  const digits = CURRENCIES[currency].minorDigits;
  const cleaned = input.replace(/[\s,]/g, '').replace(/^[^\d.-]+/, '');
  if (cleaned === '') return { ok: false, error: 'Enter an amount.' };
  if (cleaned.startsWith('-')) return { ok: false, error: 'Amount must be positive. Use the income/expense toggle instead.' };
  const re = digits > 0 ? new RegExp(`^(\\d+)(?:\\.(\\d{0,${digits}}))?$`) : /^(\d+)$/;
  const m = cleaned.match(re);
  if (!m) {
    if (/^\d+\.\d+$/.test(cleaned)) {
      return { ok: false, error: digits === 0 ? 'This currency has no decimal places.' : `Use at most ${digits} decimal places.` };
    }
    return { ok: false, error: 'Enter a valid number, e.g. 1250 or 1250.50.' };
  }
  const whole = m[1].replace(/^0+(?=\d)/, '');
  if (whole.length > String(MAX_AMOUNT_MAJOR).length || Number(whole) > MAX_AMOUNT_MAJOR) {
    return { ok: false, error: 'That amount is too large for a single entry.' };
  }
  const frac = (m[2] ?? '').padEnd(digits, '0');
  const value = Number(whole) * pow10(digits) + (digits > 0 ? Number(frac) : 0);
  if (value <= 0) return { ok: false, error: 'Amount must be greater than zero.' };
  return { ok: true, value };
}

/** Minor units back to an editable string, e.g. 125050 → "1250.50". */
export function toInputString(minor: Minor, currency: CurrencyCode = 'INR'): string {
  const digits = CURRENCIES[currency].minorDigits;
  const abs = Math.abs(minor);
  const p = pow10(digits);
  const whole = Math.floor(abs / p);
  const frac = abs % p;
  if (digits === 0 || frac === 0) return String(whole);
  return `${whole}.${String(frac).padStart(digits, '0')}`;
}

function group(intStr: string, style: 'indian' | 'western'): string {
  if (intStr.length <= 3) return intStr;
  if (style === 'western') return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const last3 = intStr.slice(-3);
  const rest = intStr.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${rest},${last3}`;
}

export interface FormatOptions {
  /** `always` prefixes + / −; `negative` only marks negatives (default). */
  sign?: 'always' | 'negative' | 'never';
  /** Hide the fraction when it is zero (₹1,200 instead of ₹1,200.00). */
  trimZeroFraction?: boolean;
  /** Abbreviate large values: ₹1.2L, ₹3.4Cr, $1.2M. For charts and tight spaces only. */
  compact?: boolean;
}

const MINUS = '−'; // U+2212 reads better than a hyphen next to digits

export function formatMoney(minor: Minor, currency: CurrencyCode = 'INR', opts: FormatOptions = {}): string {
  const info = CURRENCIES[currency];
  const { sign = 'negative', trimZeroFraction = true, compact = false } = opts;
  const negative = minor < 0;
  const abs = Math.abs(minor);
  const p = pow10(info.minorDigits);
  const whole = Math.floor(abs / p);
  const frac = abs % p;

  let body: string;
  if (compact && whole >= 1000) {
    body = compactMajor(whole, info.grouping);
  } else {
    body = group(String(whole), info.grouping);
    if (info.minorDigits > 0 && !(trimZeroFraction && frac === 0)) {
      body += `.${String(frac).padStart(info.minorDigits, '0')}`;
    }
  }

  let prefix = '';
  if (negative && sign !== 'never') prefix = MINUS;
  else if (!negative && sign === 'always' && minor !== 0) prefix = '+';
  return `${prefix}${info.symbol}${body}`;
}

function compactMajor(whole: number, style: 'indian' | 'western'): string {
  const steps =
    style === 'indian'
      ? [
          { v: 10_000_000, s: 'Cr' },
          { v: 100_000, s: 'L' },
          { v: 1_000, s: 'K' },
        ]
      : [
          { v: 1_000_000_000, s: 'B' },
          { v: 1_000_000, s: 'M' },
          { v: 1_000, s: 'K' },
        ];
  for (const { v, s } of steps) {
    if (whole >= v) {
      // One decimal, computed with integers: tenths = round(whole * 10 / v)
      const tenths = Math.round((whole * 10) / v);
      const str = tenths % 10 === 0 ? String(tenths / 10) : `${Math.floor(tenths / 10)}.${tenths % 10}`;
      return `${str}${s}`;
    }
  }
  return String(whole);
}

export function sum(values: readonly Minor[]): Minor {
  let total = 0;
  for (const v of values) total += v;
  return total;
}

/** Percentage of `part` in `whole`, rounded to one decimal. Display only. */
export function percentOf(part: Minor, whole: Minor): number {
  if (whole <= 0) return 0;
  return Math.round((part * 1000) / whole) / 10;
}

export function formatPercent(value: number, opts: { sign?: boolean } = {}): string {
  const rounded = Math.round(value * 10) / 10;
  const str = Number.isInteger(rounded) ? String(Math.abs(rounded)) : Math.abs(rounded).toFixed(1);
  const prefix = rounded < 0 ? MINUS : opts.sign && rounded > 0 ? '+' : '';
  return `${prefix}${str}%`;
}

/** Rounds to the nearest whole major unit (e.g. whole rupees) — for estimates only. */
export function roundToMajor(minor: Minor, currency: CurrencyCode = 'INR'): Minor {
  const p = pow10(CURRENCIES[currency].minorDigits);
  return Math.round(minor / p) * p;
}

/** True for a whole number of minor units that arithmetic can handle exactly. */
export function isMinor(value: unknown): value is Minor {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

/**
 * Splits `minor` into `parts`, rounding UP to a whole major unit, so following
 * the suggestion never falls short. Integer-only: for non-negative safe
 * integers below 2^53, Math.floor(a / b) is exact.
 */
export function ceilDivToMajor(minor: Minor, parts: number, currency: CurrencyCode = 'INR'): Minor {
  if (parts <= 0) return minor;
  const unit = parts * pow10(CURRENCIES[currency].minorDigits);
  return Math.floor((minor + unit - 1) / unit) * pow10(CURRENCIES[currency].minorDigits);
}

/** Splits `minor` into `parts`, rounding DOWN to a whole major unit, so an allowance never overshoots. */
export function floorDivToMajor(minor: Minor, parts: number, currency: CurrencyCode = 'INR'): Minor {
  if (parts <= 0) return minor;
  const unit = parts * pow10(CURRENCIES[currency].minorDigits);
  return Math.floor(minor / unit) * pow10(CURRENCIES[currency].minorDigits);
}
