import type { BudgetOptions } from '@/lib/finance';
import type { Budget, CategoryId, GoalContribution, ISODate, Profile, SavingsGoal, Transaction } from '@/models/types';

/** Everything the assistant may read. It never sees anything outside this. */
export interface AssistantContext {
  transactions: readonly Transaction[];
  budgets: readonly Budget[];
  goals: readonly SavingsGoal[];
  contributions: readonly GoalContribution[];
  profile: Profile;
  budgetOptions: BudgetOptions;
  /** "Today" for date phrases — injectable so tests are deterministic. */
  today: ISODate;
}

export interface DateRange {
  from: ISODate;
  to: ISODate;
  /** Human label, e.g. "October 2026 (to 24 Oct)". */
  label: string;
  /** True when the user named the range; false when we defaulted to this month. */
  explicit: boolean;
}

export type IntentId =
  | 'spending_total'
  | 'income_total'
  | 'top_category'
  | 'savings'
  | 'budget_status'
  | 'compare_months'
  | 'reduce_expenses'
  | 'goal_monthly'
  | 'balance'
  | 'help';

export interface ParsedQuestion {
  intent: IntentId;
  range: DateRange;
  categories: CategoryId[];
  /** Words that might name a savings goal. */
  goalHint: string | null;
  /** "in 6 months" style horizon, if given. */
  months: number | null;
}

/** A calculated figure, shown separately from recommendations. */
export interface Fact {
  label: string;
  value: string;
}

export interface AssistantReply {
  /** Plain-language answer built only from `facts`. */
  text: string;
  facts: Fact[];
  /** Recommendations — opinions, kept apart from facts. */
  suggestions: string[];
  /** Period the facts cover. */
  period: string;
  insufficientData: boolean;
  intent: IntentId;
}
