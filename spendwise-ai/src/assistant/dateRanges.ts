import type { DateRange } from '@/assistant/types';
import { addDays, addMonths, daysInMonth, formatDate, monthEnd, monthKeyOf, monthLabel, monthStart, weekStart } from '@/lib/dates';
import type { ISODate } from '@/models/types';

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const SHORT = MONTHS.map((m) => m.slice(0, 3));
const NUM_WORDS: Record<string, number> = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };

const clampTo = (to: ISODate, today: ISODate) => (to > today ? today : to);

export function monthRange(key: string, today: ISODate, explicit: boolean): DateRange {
  const to = clampTo(monthEnd(key), today);
  const partial = to < monthEnd(key);
  return { from: monthStart(key), to, label: partial ? `${monthLabel(key)} (to ${formatDate(to, { withYear: false })})` : monthLabel(key), explicit };
}

/**
 * Finds a date range in a question. Supports: today, yesterday, this/last
 * week, this/last month, last/past N days|weeks|months, this/last year,
 * and named months ("in September", "Aug 2026"). Defaults to this month.
 */
export function parseDateRange(q: string, today: ISODate): DateRange {
  const s = q.toLowerCase();
  const thisMonth = monthKeyOf(today);

  if (/\btoday\b/.test(s)) return { from: today, to: today, label: `Today (${formatDate(today)})`, explicit: true };
  if (/\byesterday\b/.test(s)) {
    const d = addDays(today, -1);
    return { from: d, to: d, label: `Yesterday (${formatDate(d)})`, explicit: true };
  }
  if (/\b(this|current) week\b/.test(s)) {
    const from = weekStart(today);
    return { from, to: today, label: `This week (${formatDate(from, { withYear: false })} – ${formatDate(today, { withYear: false })})`, explicit: true };
  }
  if (/\b(last|previous) week\b/.test(s)) {
    const from = addDays(weekStart(today), -7);
    const to = addDays(from, 6);
    return { from, to, label: `Last week (${formatDate(from, { withYear: false })} – ${formatDate(to, { withYear: false })})`, explicit: true };
  }
  const lastN = s.match(/\b(?:last|past|previous)\s+(\d{1,3}|a|one|two|three|four|five|six|seven|eight|nine|ten|twelve)\s+(day|week|month)s?\b/);
  if (lastN) {
    const n = /^\d+$/.test(lastN[1]) ? Number(lastN[1]) : NUM_WORDS[lastN[1]];
    const unit = lastN[2];
    let from: ISODate;
    if (unit === 'month') {
      // Same day n months ago (clamped to that month's length), then the day after.
      const key = addMonths(thisMonth, -n);
      const day = Math.min(Number(today.slice(8)), daysInMonth(key));
      from = addDays(`${key}-${String(day).padStart(2, '0')}`, 1);
    } else {
      from = addDays(today, -(unit === 'week' ? n * 7 : n) + 1);
    }
    return { from, to: today, label: `Last ${n} ${unit}${n === 1 ? '' : 's'} (${formatDate(from, { withYear: false })} – ${formatDate(today, { withYear: false })})`, explicit: true };
  }
  if (/\b(last|previous) month\b/.test(s)) return monthRange(addMonths(thisMonth, -1), today, true);
  if (/\b(this|current) year\b|\bso far this year\b|\bytd\b/.test(s)) {
    const from = `${today.slice(0, 4)}-01-01`;
    return { from, to: today, label: `This year (to ${formatDate(today, { withYear: false })})`, explicit: true };
  }
  if (/\blast year\b/.test(s)) {
    const y = Number(today.slice(0, 4)) - 1;
    return { from: `${y}-01-01`, to: `${y}-12-31`, label: String(y), explicit: true };
  }
  // Named month, optionally with a year: "in september", "sep 2026".
  const named = s.match(new RegExp(`\\b(${MONTHS.join('|')}|${SHORT.join('|')})\\b(?:\\s+(\\d{4}))?`));
  // "may" is usually a verb — only read it as a month after in/for/during/of or before a year.
  const isVerbMay = named?.[1] === 'may' && !named[2] && !/\b(in|for|during|of)\s+may\b/.test(s);
  if (named && !isVerbMay) {
    const idx = (MONTHS.indexOf(named[1]) + 1 || SHORT.indexOf(named[1]) + 1) - 1;
    let year = named[2] ? Number(named[2]) : Number(today.slice(0, 4));
    const key = `${year}-${String(idx + 1).padStart(2, '0')}`;
    // "in December" asked in October means last December.
    if (!named[2] && key > thisMonth) year -= 1;
    return monthRange(`${year}-${String(idx + 1).padStart(2, '0')}`, today, true);
  }
  return monthRange(thisMonth, today, false);
}
