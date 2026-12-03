/**
 * Domain models. All monetary values are integers in the currency's minor
 * unit (paise for INR, cents for USD) so arithmetic is exact.
 */

export type Minor = number;

/** ISO calendar date, `YYYY-MM-DD`. */
export type ISODate = string;
/** Calendar month key, `YYYY-MM`. */
export type MonthKey = string;

export type TransactionType = 'income' | 'expense';

export type PaymentMethod = 'upi' | 'card' | 'cash' | 'bank_transfer' | 'wallet' | 'other';

export type CategoryId =
  | 'salary'
  | 'freelance'
  | 'investments'
  | 'gifts'
  | 'other_income'
  | 'food'
  | 'groceries'
  | 'transport'
  | 'rent'
  | 'utilities'
  | 'shopping'
  | 'entertainment'
  | 'health'
  | 'education'
  | 'travel'
  | 'subscriptions'
  | 'other_expense';

export interface Category {
  id: CategoryId;
  label: string;
  type: TransactionType;
  /** Feather icon name. */
  icon: string;
  /**
   * Fixed slot in the theme's categorical chart palette, so a category keeps
   * its colour across every chart. `null` = folded into "Other" (neutral).
   */
  colorIndex: number | null;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: Minor;
  categoryId: CategoryId;
  date: ISODate;
  description: string;
  paymentMethod: PaymentMethod;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type TransactionInput = Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>;

export interface Budget {
  id: string;
  month: MonthKey;
  /** `null` = overall monthly budget. */
  categoryId: CategoryId | null;
  limit: Minor;
}

export type BudgetInput = Omit<Budget, 'id'>;

export interface SavingsGoal {
  id: string;
  title: string;
  target: Minor;
  /** Optional deadline. */
  targetDate: ISODate | null;
  icon: string;
  createdAt: string;
}

export type SavingsGoalInput = Omit<SavingsGoal, 'id' | 'createdAt'>;

/**
 * A movement of money into (deposit) or out of (withdrawal) a savings goal.
 * A goal's saved amount is always the sum of its contributions — it is never
 * stored separately, so it can't drift out of sync.
 */
export interface GoalContribution {
  id: string;
  goalId: string;
  kind: 'deposit' | 'withdrawal';
  /** Always positive; `kind` gives the direction. */
  amount: Minor;
  date: ISODate;
  note?: string;
  createdAt: string;
}

export type GoalContributionInput = Omit<GoalContribution, 'id' | 'createdAt'>;

/** Fields kept from a scanned receipt (the image and raw OCR text are not stored). */
export interface Receipt {
  id: string;
  transactionId: string | null;
  merchant: string | null;
  date: ISODate | null;
  total: Minor | null;
  tax: Minor | null;
  createdAt: string;
}

export type ReceiptInput = Omit<Receipt, 'id' | 'createdAt'>;

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'SGD' | 'JPY';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface Profile {
  id: string;
  email: string;
  displayName: string;
  currency: CurrencyCode;
  /** Default overall budget applied to months without an explicit one. */
  defaultMonthlyBudget: Minor | null;
  theme: ThemePreference;
  notifications: {
    budgetAlerts: boolean;
    weeklySummary: boolean;
    goalMilestones: boolean;
  };
  onboarded: boolean;
  /**
   * Percentage of a budget at which it is flagged "near limit" (e.g. 80).
   * At or above 100 % it is always "over budget".
   */
  budgetWarnThreshold: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  /** Data period and figures the answer was computed from. */
  basis?: { period: string; facts: string[] };
  /** Recommendations, kept apart from calculated facts. */
  suggestions?: string[];
  insufficientData?: boolean;
  /** Which assistant provider produced the reply (e.g. "rules"). */
  source?: string;
}
