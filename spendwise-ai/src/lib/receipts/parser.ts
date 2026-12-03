/**
 * Turns raw OCR text from a receipt into *suggested* fields. OCR is often
 * wrong, so every field carries a confidence level and the reason it was
 * chosen; the user must review everything before saving. Amounts are parsed
 * from text straight into integer minor units (never floats).
 */
import { isValidISODate, today as todayISO } from '@/lib/dates';
import { parseAmount } from '@/lib/money';
import type { CurrencyCode, ISODate, Minor } from '@/models/types';

export type FieldConfidence = 'high' | 'medium' | 'low';

export interface Suggested<T> {
  value: T;
  confidence: FieldConfidence;
  /** The receipt line it came from, so the user can sanity-check it. */
  source: string;
}

export interface ParsedReceipt {
  merchant: Suggested<string> | null;
  date: Suggested<ISODate> | null;
  total: Suggested<Minor> | null;
  tax: Suggested<Minor> | null;
  warnings: string[];
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const NOT_MERCHANT = /\b(tax invoice|invoice|receipt|bill no|bill|gstin|gst no|cin|fssai|tel|phone|ph[:.]|mob|www\.|http|date|time|cashier|order|table|token|thank|welcome|customer|copy)\b|@/i;

/** Common OCR slips inside numbers: O→0, l/I→1, S→5 when surrounded by digits. */
function fixDigits(s: string): string {
  return s
    .replace(/(?<=\d)[oO](?=[\d.,])|(?<=[\d.,])[oO](?=\d)/g, '0')
    .replace(/(?<=\d)[lI](?=\d)/g, '1')
    .replace(/(?<=\d)S(?=\d)/g, '5');
}

/** Money-looking tokens on a line, e.g. "₹1,249.50", "Rs. 99", "1249.00". */
export function amountsInLine(line: string, currency: CurrencyCode = 'INR'): Minor[] {
  const cleaned = fixDigits(line).replace(/(rs\.?|inr|₹|\$|€|£|aed|sgd)\s*/gi, ' ');
  const tokens = cleaned.match(/\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+\.\d{1,2}|\d+/g) ?? [];
  const out: Minor[] = [];
  for (const t of tokens) {
    // Skip things that look like years, phone numbers or long ids.
    if (/^\d{5,}$/.test(t.replace(/,/g, '')) && !t.includes('.') && !t.includes(',')) continue;
    const r = parseAmount(t, currency);
    if (r.ok) out.push(r.value);
  }
  return out;
}

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function toISO(y: number, m: number, d: number): ISODate | null {
  if (y < 100) y += 2000;
  const iso = `${y}-${pad(m)}-${pad(d)}`;
  return isValidISODate(iso) ? iso : null;
}

/** Finds a plausible transaction date (not in the future, not before 2000). */
export function findDate(lines: string[], today: ISODate = todayISO()): Suggested<ISODate> | null {
  const candidates: Suggested<ISODate>[] = [];
  for (const raw of lines) {
    const line = fixDigits(raw);
    const labelled = /\b(date|dt|dated)\b/i.test(line);
    // 24/10/2026, 24-10-26, 24.10.2026 — read as day/month (India, UK), month/day only if day > 12.
    for (const m of line.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/g)) {
      const a = Number(m[1]);
      const b = Number(m[2]);
      const y = Number(m[3]);
      const iso = b > 12 && a <= 12 ? toISO(y, a, b) : toISO(y, b, a);
      if (iso) candidates.push({ value: iso, confidence: labelled ? 'high' : 'medium', source: raw.trim() });
    }
    // 2026-10-24
    for (const m of line.matchAll(/\b(20\d{2})[/.-](\d{1,2})[/.-](\d{1,2})\b/g)) {
      const iso = toISO(Number(m[1]), Number(m[2]), Number(m[3]));
      if (iso) candidates.push({ value: iso, confidence: labelled ? 'high' : 'medium', source: raw.trim() });
    }
    // 24 Oct 2026 / 24-Oct-26 / Oct 24, 2026
    const mon = MONTHS.join('|');
    for (const m of line.matchAll(new RegExp(`\\b(\\d{1,2})[\\s-]*(${mon})[a-z]*[\\s,-]*(\\d{2,4})\\b`, 'gi'))) {
      const iso = toISO(Number(m[3]), MONTHS.indexOf(m[2].toLowerCase().slice(0, 3)) + 1, Number(m[1]));
      if (iso) candidates.push({ value: iso, confidence: labelled ? 'high' : 'medium', source: raw.trim() });
    }
    for (const m of line.matchAll(new RegExp(`\\b(${mon})[a-z]*\\s+(\\d{1,2}),?\\s+(\\d{4})\\b`, 'gi'))) {
      const iso = toISO(Number(m[3]), MONTHS.indexOf(m[1].toLowerCase().slice(0, 3)) + 1, Number(m[2]));
      if (iso) candidates.push({ value: iso, confidence: labelled ? 'high' : 'medium', source: raw.trim() });
    }
  }
  const valid = candidates.filter((c) => c.value >= '2000-01-01' && c.value <= today);
  return valid.find((c) => c.confidence === 'high') ?? valid[0] ?? null;
}

/** First line near the top that looks like a business name. */
export function findMerchant(lines: string[]): Suggested<string> | null {
  for (const raw of lines.slice(0, 6)) {
    const line = raw.replace(/[|*_=~#]+/g, ' ').replace(/\s+/g, ' ').trim();
    const letters = (line.match(/[A-Za-z]/g) ?? []).length;
    if (letters < 3 || NOT_MERCHANT.test(line)) continue;
    if ((line.match(/\d/g) ?? []).length > letters) continue; // mostly digits → address/phone
    const name = line
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .slice(0, 60);
    return { value: name, confidence: letters >= 5 ? 'medium' : 'low', source: raw.trim() };
  }
  return null;
}

const TOTAL_LABELS: [RegExp, FieldConfidence][] = [
  [/\b(grand\s*total|net\s*amount|amount\s*payable|net\s*payable|total\s*amount|amount\s*due|bill\s*amount|to\s*pay)\b/i, 'high'],
  [/\btotal\b/i, 'medium'],
];
const NOT_TOTAL = /\b(sub\s*-?\s*total|total\s*(qty|quantity|items?|savings?|discount|tax|gst)|savings|you saved|round\s*off|change|tendered|cash paid)\b/i;

/** The receipt total: the last labelled total line, falling back to the largest amount. */
export function findTotal(lines: string[], currency: CurrencyCode = 'INR'): Suggested<Minor> | null {
  for (const [re, confidence] of TOTAL_LABELS) {
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i];
      if (!re.test(line) || NOT_TOTAL.test(line)) continue;
      let amounts = amountsInLine(line, currency);
      // Label and amount sometimes land on separate OCR lines.
      if (!amounts.length && lines[i + 1]) amounts = amountsInLine(lines[i + 1], currency);
      if (amounts.length) return { value: amounts[amounts.length - 1], confidence, source: line.trim() };
    }
  }
  const all = lines.flatMap((l) => amountsInLine(l, currency).map((v) => ({ v, l })));
  if (!all.length) return null;
  const max = all.reduce((a, b) => (b.v > a.v ? b : a));
  return { value: max.v, confidence: 'low', source: max.l.trim() };
}

/** Tax: sums CGST + SGST (+ IGST) lines when itemised, else a single GST/VAT/tax line. */
export function findTax(lines: string[], currency: CurrencyCode = 'INR'): Suggested<Minor> | null {
  const split = lines.filter((l) => /\b(cgst|sgst|utgst|igst)\b/i.test(l));
  if (split.length) {
    const parts = split.map((l) => amountsInLine(l.replace(/\d+(\.\d+)?\s*%/g, ''), currency).pop()).filter((v): v is Minor => v != null);
    if (parts.length) return { value: parts.reduce((a, b) => a + b, 0), confidence: parts.length === split.length ? 'medium' : 'low', source: split.map((l) => l.trim()).join(' + ') };
  }
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i];
    if (!/\b(total\s*tax|tax\s*amount|gst|vat|tax)\b/i.test(l) || /\b(tax invoice|gstin|incl\w*|inclusive)\b/i.test(l)) continue;
    const v = amountsInLine(l.replace(/\d+(\.\d+)?\s*%/g, ''), currency).pop();
    if (v != null) return { value: v, confidence: 'medium', source: l.trim() };
  }
  return null;
}

export function parseReceiptText(text: string, opts: { currency?: CurrencyCode; today?: ISODate } = {}): ParsedReceipt {
  const currency = opts.currency ?? 'INR';
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const merchant = findMerchant(lines);
  const date = findDate(lines, opts.today);
  const total = findTotal(lines, currency);
  let tax = findTax(lines, currency);
  const warnings: string[] = [];
  if (tax && total && tax.value >= total.value) {
    warnings.push('The detected tax was not less than the total, so it was discarded.');
    tax = null;
  }
  if (!total) warnings.push('No total amount was found.');
  else if (total.confidence === 'low') warnings.push('No “Total” line was found; the largest amount on the receipt was used. Please check it.');
  if (!date) warnings.push('No valid date was found — today’s date is used instead.');
  if (!merchant) warnings.push('The merchant name couldn’t be identified.');
  return { merchant, date, total, tax, warnings };
}
