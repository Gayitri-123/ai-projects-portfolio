import { parseDateRange } from '@/assistant/dateRanges';
import type { IntentId, ParsedQuestion } from '@/assistant/types';
import type { CategoryId, ISODate } from '@/models/types';

/**
 * Rule-based intent detection. Each intent has weighted patterns; the
 * highest total wins (ties go to the earlier intent in the list). No
 * network, no model — deterministic and testable.
 */
const RULES: { intent: IntentId; patterns: [RegExp, number][] }[] = [
  {
    intent: 'goal_monthly',
    patterns: [
      [/\bgoals?\b/, 3],
      [/\b(each|per|every|a)\s+month\b|\bmonthly\b/, 1],
      [/\breach\b|\bhit\b|\bafford\b/, 2],
      [/\bhow much should i (save|put|set aside)\b/, 3],
    ],
  },
  {
    intent: 'budget_status',
    patterns: [
      [/\bbudgets?\b/, 3],
      [/\b(exceed|exceeding|exceeded|over|overspen\w*|close to|left|remaining|limit)\b/, 1],
    ],
  },
  {
    intent: 'reduce_expenses',
    patterns: [
      [/\b(reduce|cut|cut back|lower|trim|spend less|save money|cheaper)\b/, 3],
      [/\bwhat expenses\b|\bwhere can i\b/, 2],
    ],
  },
  {
    intent: 'compare_months',
    patterns: [
      [/\bcompare[sd]?\b|\bcomparison\b|\bvs\.?\b|\bversus\b/, 3],
      [/\b(than|from) (last|previous) month\b|\bmonth[- ]over[- ]month\b/, 3],
      [/\b(more|less|higher|lower|up|down)\b/, 1],
    ],
  },
  {
    intent: 'top_category',
    patterns: [
      [/\b(which|what) category\b/, 3],
      [/\b(most|biggest|largest|highest|top)\b/, 2],
      [/\bcost me\b|\bwhere did (my money|i spend)\b|\bwhere does my money\b/, 2],
    ],
  },
  {
    intent: 'savings',
    patterns: [
      [/\b(how much )?did i save\b|\bsaved\b|\bsavings?\b|\bsavings rate\b/, 3],
      [/\bnet\b|\bleft over\b|\bcash ?flow\b/, 2],
    ],
  },
  {
    intent: 'income_total',
    patterns: [
      [/\b(earn|earned|income|salary|got paid|received)\b/, 3],
    ],
  },
  {
    intent: 'spending_total',
    patterns: [
      [/\b(spend|spent|spending|expenses?|paid for|cost)\b/, 2],
      [/\bhow much\b|\btotal\b/, 1],
    ],
  },
  {
    intent: 'balance',
    patterns: [
      [/\bbalance\b|\bhow much (money )?do i have\b/, 3],
    ],
  },
];

/** Keywords → categories, for "how much did I spend on food?" style filters. */
const CATEGORY_WORDS: [RegExp, CategoryId][] = [
  [/\b(food|dining|restaurants?|eating out|swiggy|zomato|takeaway)\b/, 'food'],
  [/\bgrocer(y|ies)\b/, 'groceries'],
  [/\b(transport|travel to work|uber|ola|cabs?|taxi|fuel|petrol|metro|commute|bus)\b/, 'transport'],
  [/\b(rent|housing)\b/, 'rent'],
  [/\b(bills?|utilit(y|ies)|electricity|internet|broadband|phone)\b/, 'utilities'],
  [/\bshopping\b|\bclothes\b/, 'shopping'],
  [/\b(entertainment|movies?|cinema|concerts?)\b/, 'entertainment'],
  [/\bsubscriptions?\b|\bnetflix\b|\bspotify\b/, 'subscriptions'],
  [/\b(health|healthcare|medical|doctor|pharmacy|medicine|gym)\b/, 'health'],
  [/\b(education|courses?|books?|tuition)\b/, 'education'],
  [/\b(travel|trips?|holidays?|vacation|flights?|hotels?)\b/, 'travel'],
  [/\bsalary\b/, 'salary'],
  [/\bfreelanc\w*\b/, 'freelance'],
];

export function detectCategories(q: string): CategoryId[] {
  const s = q.toLowerCase();
  const out: CategoryId[] = [];
  for (const [re, id] of CATEGORY_WORDS) if (re.test(s) && !out.includes(id)) out.push(id);
  return out;
}

const NUM_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };

export function detectMonths(q: string): number | null {
  const s = q.toLowerCase();
  const m = s.match(/\b(?:in|within|over|by)\s+(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+months?\b/);
  if (m) return /^\d+$/.test(m[1]) ? Number(m[1]) : NUM_WORDS[m[1]];
  if (/\b(in|within) a year\b/.test(s)) return 12;
  return null;
}

export function scoreIntents(q: string): { intent: IntentId; score: number }[] {
  const s = q.toLowerCase();
  return RULES.map(({ intent, patterns }) => ({ intent, score: patterns.reduce((acc, [re, w]) => acc + (re.test(s) ? w : 0), 0) })).sort((a, b) => b.score - a.score);
}

export function parseQuestion(q: string, today: ISODate): ParsedQuestion {
  const scores = scoreIntents(q);
  const best = scores[0];
  const categories = detectCategories(q);
  let intent: IntentId = best && best.score >= 2 ? best.intent : 'help';
  // "How much did I spend on food?" is a spending question even though "food" matched nothing else.
  if (intent === 'help' && categories.length) intent = 'spending_total';
  const goalHint = q
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 3 && !['goal', 'goals', 'save', 'each', 'month', 'should', 'reach', 'much', 'with', 'from', 'what'].includes(w))
    .join(' ');
  return { intent, range: parseDateRange(q, today), categories, goalHint: goalHint || null, months: detectMonths(q) };
}
