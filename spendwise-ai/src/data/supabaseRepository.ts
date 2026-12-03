import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';

import type { FinanceRepository, FinanceSnapshotData } from '@/data/repository';
import type { Budget, BudgetInput, CategoryId, GoalContribution, GoalContributionInput, Profile, Receipt, ReceiptInput, SavingsGoal, SavingsGoalInput, Transaction, TransactionInput } from '@/models/types';

/**
 * Supabase-backed repository. Row Level Security (supabase/migrations)
 * restricts every query to the signed-in user's rows, so this class never
 * filters by user itself and couldn't read anyone else's data if it tried.
 * Amounts are BIGINT minor units.
 */

type TxRow = {
  id: string;
  type: 'income' | 'expense';
  amount_minor: number;
  category_id: CategoryId;
  occurred_on: string;
  description: string;
  payment_method: Transaction['paymentMethod'];
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export const toTx = (r: TxRow): Transaction => ({
  id: r.id,
  type: r.type,
  amount: Number(r.amount_minor),
  categoryId: r.category_id,
  date: r.occurred_on,
  description: r.description,
  paymentMethod: r.payment_method,
  notes: r.notes ?? undefined,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export const fromTx = (t: TransactionInput) => ({
  type: t.type,
  amount_minor: t.amount,
  category_id: t.categoryId,
  occurred_on: t.date,
  description: t.description,
  payment_method: t.paymentMethod,
  notes: t.notes ?? null,
});

type BudgetRow = { id: string; month: string; category_id: CategoryId | null; limit_minor: number };
const toBudget = (r: BudgetRow): Budget => ({ id: r.id, month: r.month.slice(0, 7), categoryId: r.category_id, limit: Number(r.limit_minor) });

type GoalRow = { id: string; title: string; target_minor: number; target_date: string | null; icon: string; created_at: string };
const toGoal = (r: GoalRow): SavingsGoal => ({ id: r.id, title: r.title, target: Number(r.target_minor), targetDate: r.target_date, icon: r.icon, createdAt: r.created_at });
export const fromGoal = (g: SavingsGoalInput) => ({ title: g.title, target_minor: g.target, target_date: g.targetDate, icon: g.icon });

type ContributionRow = { id: string; goal_id: string; kind: 'deposit' | 'withdrawal'; amount_minor: number; occurred_on: string; note: string | null; created_at: string };
const toContribution = (r: ContributionRow): GoalContribution => ({ id: r.id, goalId: r.goal_id, kind: r.kind, amount: Number(r.amount_minor), date: r.occurred_on, note: r.note ?? undefined, createdAt: r.created_at });
export const fromContribution = (c: GoalContributionInput) => ({ goal_id: c.goalId, kind: c.kind, amount_minor: c.amount, occurred_on: c.date, note: c.note ?? null });

type ReceiptRow = { id: string; transaction_id: string | null; merchant: string | null; receipt_date: string | null; total_minor: number | null; tax_minor: number | null; created_at: string };
const toReceipt = (r: ReceiptRow): Receipt => ({
  id: r.id,
  transactionId: r.transaction_id,
  merchant: r.merchant,
  date: r.receipt_date,
  total: r.total_minor == null ? null : Number(r.total_minor),
  tax: r.tax_minor == null ? null : Number(r.tax_minor),
  createdAt: r.created_at,
});
export const fromReceipt = (r: ReceiptInput) => ({ transaction_id: r.transactionId, merchant: r.merchant, receipt_date: r.date, total_minor: r.total, tax_minor: r.tax });

type ProfileRow = {
  id: string;
  display_name: string;
  currency: Profile['currency'];
  default_monthly_budget_minor: number | null;
  theme: Profile['theme'];
  notify_budget_alerts: boolean;
  notify_weekly_summary: boolean;
  notify_goal_milestones: boolean;
  budget_warn_threshold: number;
  onboarded: boolean;
};

/** Error carrying the Postgres code, so callers (and tests) can tell causes apart without parsing text. */
export class DataError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'DataError';
  }
}

/** Maps database errors to messages that are safe to show — no row data or SQL. */
export function friendlyDbError(e: PostgrestError | null): DataError {
  const code = e?.code;
  if (code === '23514' || code === '22P02' || code === '23502') return new DataError('Some details were rejected by the server. Please check the values and try again.', code);
  if (code === '23503') return new DataError('That item refers to something that no longer exists.', code);
  if (code === '42501' || code === 'PGRST301') return new DataError('You don’t have access to that item. Please sign in again.', code);
  if (code === 'P0001') return new DataError(e?.message ?? 'That change isn’t allowed.', code); // our own trigger messages
  return new DataError('The server couldn’t complete that request. Please try again.', code);
}

function check<T>(res: { data: T | null; error: PostgrestError | null }): T {
  if (res.error) throw friendlyDbError(res.error);
  if (res.data == null) throw new DataError('Not found.');
  return res.data;
}

/** Inserts a row with a client-chosen id; if that id already exists (a retry), returns the stored row. */
async function insertIdempotent<R>(db: SupabaseClient, table: string, row: Record<string, unknown> & { id: string }): Promise<R> {
  const res = await db.from(table).insert(row).select().single();
  if (res.error?.code === '23505') return check(await db.from(table).select('*').eq('id', row.id).single()) as R;
  return check(res) as R;
}

export class SupabaseRepository implements FinanceRepository {
  readonly kind = 'supabase' as const;

  constructor(
    private readonly db: SupabaseClient,
    private readonly user: { id: string; email: string },
  ) {}

  private toProfile(r: ProfileRow): Profile {
    return {
      id: r.id,
      email: this.user.email,
      displayName: r.display_name,
      currency: r.currency,
      defaultMonthlyBudget: r.default_monthly_budget_minor == null ? null : Number(r.default_monthly_budget_minor),
      theme: r.theme,
      notifications: { budgetAlerts: r.notify_budget_alerts, weeklySummary: r.notify_weekly_summary, goalMilestones: r.notify_goal_milestones },
      budgetWarnThreshold: r.budget_warn_threshold,
      onboarded: r.onboarded,
    };
  }

  async loadAll(): Promise<FinanceSnapshotData> {
    const [tx, budgets, goals, contributions, receipts, profile] = await Promise.all([
      this.db.from('transactions').select('*').order('occurred_on', { ascending: false }).order('created_at', { ascending: false }),
      this.db.from('budgets').select('*'),
      this.db.from('savings_goals').select('*').order('created_at'),
      this.db.from('goal_contributions').select('*').order('occurred_on'),
      this.db.from('receipts').select('*'),
      this.db.from('profiles').select('*').eq('id', this.user.id).single(),
    ]);
    return {
      transactions: check(tx).map((r) => toTx(r as TxRow)),
      budgets: check(budgets).map((r) => toBudget(r as BudgetRow)),
      goals: check(goals).map((r) => toGoal(r as GoalRow)),
      contributions: check(contributions).map((r) => toContribution(r as ContributionRow)),
      receipts: check(receipts).map((r) => toReceipt(r as ReceiptRow)),
      profile: this.toProfile(check(profile) as ProfileRow),
    };
  }

  // ——— Transactions ———

  async listTransactions() {
    const res = await this.db.from('transactions').select('*').order('occurred_on', { ascending: false }).order('created_at', { ascending: false });
    return check(res).map((r) => toTx(r as TxRow));
  }

  async addTransaction(id: string, input: TransactionInput) {
    return toTx(await insertIdempotent<TxRow>(this.db, 'transactions', { ...fromTx(input), id, user_id: this.user.id }));
  }

  async updateTransaction(id: string, input: TransactionInput) {
    return toTx(check(await this.db.from('transactions').update(fromTx(input)).eq('id', id).select().single()) as TxRow);
  }

  async deleteTransaction(id: string) {
    const { error } = await this.db.from('transactions').delete().eq('id', id);
    if (error) throw friendlyDbError(error);
  }

  // ——— Budgets ———

  async upsertBudget(input: BudgetInput) {
    // A NULL category means "overall"; plain upsert can't target that unique
    // key, so an RPC (security invoker, RLS still applies) does it atomically.
    const res = await this.db.rpc('upsert_budget', { p_month: `${input.month}-01`, p_category_id: input.categoryId, p_limit_minor: input.limit }).single();
    return toBudget(check(res) as BudgetRow);
  }

  async deleteBudget(id: string) {
    const { error } = await this.db.from('budgets').delete().eq('id', id);
    if (error) throw friendlyDbError(error);
  }

  // ——— Goals and contributions ———

  async addGoal(id: string, input: SavingsGoalInput) {
    return toGoal(await insertIdempotent<GoalRow>(this.db, 'savings_goals', { ...fromGoal(input), id, user_id: this.user.id }));
  }

  async updateGoal(id: string, input: SavingsGoalInput) {
    return toGoal(check(await this.db.from('savings_goals').update(fromGoal(input)).eq('id', id).select().single()) as GoalRow);
  }

  async deleteGoal(id: string) {
    // goal_contributions cascade in the database.
    const { error } = await this.db.from('savings_goals').delete().eq('id', id);
    if (error) throw friendlyDbError(error);
  }

  async listContributions(goalId: string) {
    return check(await this.db.from('goal_contributions').select('*').eq('goal_id', goalId).order('occurred_on')).map((r) => toContribution(r as ContributionRow));
  }

  async addContribution(id: string, input: GoalContributionInput) {
    return toContribution(await insertIdempotent<ContributionRow>(this.db, 'goal_contributions', { ...fromContribution(input), id, user_id: this.user.id }));
  }

  async deleteContribution(id: string) {
    const { error } = await this.db.from('goal_contributions').delete().eq('id', id);
    if (error) throw friendlyDbError(error);
  }

  // ——— Receipts ———

  async addReceipt(id: string, input: ReceiptInput) {
    return toReceipt(await insertIdempotent<ReceiptRow>(this.db, 'receipts', { ...fromReceipt(input), id, user_id: this.user.id }));
  }

  // ——— Profile and account ———

  async updateProfile(patch: Partial<Omit<Profile, 'id' | 'email'>>) {
    const row: Partial<ProfileRow> = {};
    if (patch.displayName !== undefined) row.display_name = patch.displayName;
    if (patch.currency !== undefined) row.currency = patch.currency;
    if (patch.defaultMonthlyBudget !== undefined) row.default_monthly_budget_minor = patch.defaultMonthlyBudget;
    if (patch.theme !== undefined) row.theme = patch.theme;
    if (patch.onboarded !== undefined) row.onboarded = patch.onboarded;
    if (patch.budgetWarnThreshold !== undefined) row.budget_warn_threshold = patch.budgetWarnThreshold;
    if (patch.notifications) {
      row.notify_budget_alerts = patch.notifications.budgetAlerts;
      row.notify_weekly_summary = patch.notifications.weeklySummary;
      row.notify_goal_milestones = patch.notifications.goalMilestones;
    }
    return this.toProfile(check(await this.db.from('profiles').update(row).eq('id', this.user.id).select().single()) as ProfileRow);
  }

  async deleteAccount() {
    // Deleting the auth user needs the service role, so it runs server-side.
    const { error } = await this.db.functions.invoke('delete-account', { method: 'POST' });
    if (error) throw new DataError('Couldn’t delete your account. Please try again.');
  }

  /** Bulk import helper for local → Supabase migration: inserts rows, skipping ids that already exist. */
  async insertIgnoringExisting(table: 'transactions' | 'savings_goals' | 'goal_contributions' | 'receipts', rows: Record<string, unknown>[]): Promise<number> {
    if (rows.length === 0) return 0;
    const res = await this.db.from(table).upsert(rows.map((r) => ({ ...r, user_id: this.user.id })), { onConflict: 'id', ignoreDuplicates: true }).select('id');
    return check(res).length;
  }
}

