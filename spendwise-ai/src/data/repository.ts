import type { Budget, BudgetInput, GoalContribution, GoalContributionInput, Profile, Receipt, ReceiptInput, SavingsGoal, SavingsGoalInput, Transaction, TransactionInput } from '@/models/types';

/**
 * Transaction persistence. Implementations store exactly what they're given;
 * validation and duplicate protection live in `services/transactionService`.
 */
export interface TransactionRepository {
  listTransactions(): Promise<Transaction[]>;
  /**
   * Creates a transaction with a caller-chosen id. Must be idempotent: if a
   * transaction with this id already exists, return it instead of inserting
   * a second copy (this is what makes a repeated "Save" harmless).
   */
  addTransaction(id: string, input: TransactionInput): Promise<Transaction>;
  updateTransaction(id: string, input: TransactionInput): Promise<Transaction>;
  /** Deleting an id that no longer exists is not an error. */
  deleteTransaction(id: string): Promise<void>;
}

/**
 * Persistence boundary. Screens never talk to storage directly; they go
 * through the app store, which talks to one of these implementations:
 *
 * - `LocalRepository`    — demo mode, device storage, seeded with mock data
 * - `SupabaseRepository` — real accounts, Postgres with Row Level Security
 */
export interface FinanceRepository extends TransactionRepository {
  readonly kind: 'local' | 'supabase';
  loadAll(): Promise<FinanceSnapshotData>;

  upsertBudget(input: BudgetInput): Promise<Budget>;
  deleteBudget(id: string): Promise<void>;

  /** Idempotent on `id`, like addTransaction. */
  addGoal(id: string, input: SavingsGoalInput): Promise<SavingsGoal>;
  updateGoal(id: string, input: SavingsGoalInput): Promise<SavingsGoal>;
  /** Also removes the goal's contributions. */
  deleteGoal(id: string): Promise<void>;

  listContributions(goalId: string): Promise<GoalContribution[]>;
  /** Idempotent on `id`. */
  addContribution(id: string, input: GoalContributionInput): Promise<GoalContribution>;
  deleteContribution(id: string): Promise<void>;

  /** Stores receipt metadata only (no image, no raw OCR text). Idempotent on `id`. */
  addReceipt(id: string, input: ReceiptInput): Promise<Receipt>;

  updateProfile(patch: Partial<Omit<Profile, 'id' | 'email'>>): Promise<Profile>;
  /** Removes all of the user's financial data (and, for Supabase, the account). */
  deleteAccount(): Promise<void>;
}

export interface FinanceSnapshotData {
  transactions: Transaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
  contributions: GoalContribution[];
  receipts: Receipt[];
  profile: Profile;
}

