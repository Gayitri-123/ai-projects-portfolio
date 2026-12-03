import type { ISODate, MonthKey } from '@/models/types';

/**
 * Calendar helpers that operate on `YYYY-MM-DD` strings in the user's local
 * calendar. Transactions are dated by calendar day, not instant, so we avoid
 * timezone-shifting `Date` parsing of ISO strings.
 */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_SHORT = MONTHS.map((m) => m.slice(0, 3));
const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const pad = (n: number) => String(n).padStart(2, '0');

export function toISODate(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function today(): ISODate {
  return toISODate(new Date());
}

export function parseISODate(iso: ISODate): { y: number; m: number; d: number } {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d };
}

/** Local-midnight Date for an ISO date (safe for weekday / arithmetic). */
export function dateFromISO(iso: ISODate): Date {
  const { y, m, d } = parseISODate(iso);
  return new Date(y, m - 1, d);
}

export function isValidISODate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const { y, m, d } = parseISODate(iso);
  if (m < 1 || m > 12 || d < 1) return false;
  return d <= daysInMonth(`${y}-${pad(m)}`);
}

export function monthKeyOf(iso: ISODate): MonthKey {
  return iso.slice(0, 7);
}

export function currentMonth(): MonthKey {
  return monthKeyOf(today());
}

export function addMonths(key: MonthKey, n: number): MonthKey {
  const [y, m] = key.split('-').map(Number);
  const idx = y * 12 + (m - 1) + n;
  return `${Math.floor(idx / 12)}-${pad((idx % 12) + 1)}`;
}

export function addDays(iso: ISODate, n: number): ISODate {
  const d = dateFromISO(iso);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

export function daysInMonth(key: MonthKey): number {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

export function monthStart(key: MonthKey): ISODate {
  return `${key}-01`;
}

export function monthEnd(key: MonthKey): ISODate {
  return `${key}-${pad(daysInMonth(key))}`;
}

export function monthLabel(key: MonthKey, opts: { short?: boolean; withYear?: boolean } = {}): string {
  const [y, m] = key.split('-').map(Number);
  const name = opts.short ? MONTHS_SHORT[m - 1] : MONTHS[m - 1];
  return opts.withYear === false ? name : `${name} ${y}`;
}

/** `24 Oct 2026` */
export function formatDate(iso: ISODate, opts: { withYear?: boolean } = {}): string {
  const { y, m, d } = parseISODate(iso);
  return opts.withYear === false ? `${d} ${MONTHS_SHORT[m - 1]}` : `${d} ${MONTHS_SHORT[m - 1]} ${y}`;
}

/** `Today`, `Yesterday`, `Mon, 19 Oct`, or `19 Oct 2025` for other years. */
export function formatRelativeDay(iso: ISODate, ref: ISODate = today()): string {
  if (iso === ref) return 'Today';
  if (iso === addDays(ref, -1)) return 'Yesterday';
  const { y } = parseISODate(iso);
  const { y: ry } = parseISODate(ref);
  if (y !== ry) return formatDate(iso);
  const wd = WEEKDAYS_SHORT[dateFromISO(iso).getDay()];
  return `${wd}, ${formatDate(iso, { withYear: false })}`;
}

export function weekdayShort(i: number): string {
  return WEEKDAYS_SHORT[i];
}

export function compareISO(a: ISODate, b: ISODate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function isWithin(iso: ISODate, from: ISODate, to: ISODate): boolean {
  return iso >= from && iso <= to;
}

/**
 * Monthly contributions left before `target`: calendar months from this month
 * to the target month (Oct → Apr = 6). At least 1 while the target is ahead.
 */
export function monthsUntil(target: ISODate, from: ISODate = today()): number {
  if (target <= from) return 0;
  const a = parseISODate(from);
  const b = parseISODate(target);
  return Math.max(1, (b.y - a.y) * 12 + (b.m - a.m));
}

export function daysBetween(from: ISODate, to: ISODate): number {
  const ms = dateFromISO(to).getTime() - dateFromISO(from).getTime();
  return Math.round(ms / 86_400_000);
}

/** Monday-start week key `YYYY-MM-DD` of the week containing `iso`. */
export function weekStart(iso: ISODate): ISODate {
  const d = dateFromISO(iso);
  const dow = (d.getDay() + 6) % 7; // 0 = Monday
  d.setDate(d.getDate() - dow);
  return toISODate(d);
}

export function greeting(now: Date = new Date()): string {
  const h = now.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export function calendarGrid(key: MonthKey): (ISODate | null)[] {
  const first = dateFromISO(monthStart(key));
  const lead = (first.getDay() + 6) % 7;
  const cells: (ISODate | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= daysInMonth(key); d++) cells.push(`${key}-${pad(d)}`);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}
