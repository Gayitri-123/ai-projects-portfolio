/**
 * Moving data saved on this device (demo / offline use) into a Supabase
 * account — safely repeatable, never duplicating.
 *
 * How duplicates are avoided:
 * - Every local record gets a deterministic UUID derived from
 *   SHA-1("<user id>:<kind>:<local id>"). Importing the same data again yields
 *   the same ids, and rows whose id already exists are skipped (the database
 *   insert ignores conflicts). Different users never collide because the
 *   user id is part of the hash.
 * - Budgets are matched by (month, category); existing server budgets are
 *   left untouched.
 * Records that fail validation are skipped and counted, never "fixed" silently.
 */
import type { FinanceSnapshotData } from '@/data/repository';
import { fromContribution, fromGoal, fromReceipt, fromTx } from '@/data/supabaseRepository';
import { ledgerIsValid } from '@/lib/finance';
import { budgetInputSchema, contributionInputSchema, goalInputSchema, transactionInputSchema } from '@/lib/validation';
import type { BudgetInput } from '@/models/types';

export type ImportTable = 'transactions' | 'savings_goals' | 'goal_contributions' | 'receipts';

export interface ImportTarget {
  /** Ids already stored for the signed-in user, per table, plus existing budget keys ("YYYY-MM|category|overall"). */
  existing(): Promise<Record<ImportTable, Set<string>> & { budgets: Set<string> }>;
  /** Inserts rows, ignoring ids that already exist; returns how many were inserted. */
  insert(table: ImportTable, rows: (Record<string, unknown> & { id: string })[]): Promise<number>;
  upsertBudget(input: BudgetInput): Promise<void>;
}

export type Hasher = (input: string) => Promise<string>;

/** RFC 4122 name-based (v5-style) UUID from a SHA-1 hex digest. */
export function uuidFromSha1(hex: string): string {
  const h = hex.toLowerCase().slice(0, 32).split('');
  h[12] = '5';
  h[16] = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  const s = h.join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20, 32)}`;
}

export interface ImportPlan {
  transactions: (Record<string, unknown> & { id: string })[];
  goals: (Record<string, unknown> & { id: string })[];
  contributions: (Record<string, unknown> & { id: string })[];
  receipts: (Record<string, unknown> & { id: string })[];
  budgets: BudgetInput[];
  invalid: { kind: string; localId: string; reason: string }[];
}

export async function planImport(local: FinanceSnapshotData, userId: string, sha1: Hasher): Promise<ImportPlan> {
  const id = async (kind: string, localId: string) => uuidFromSha1(await sha1(`${userId}:${kind}:${localId}`));
  const plan: ImportPlan = { transactions: [], goals: [], contributions: [], receipts: [], budgets: [], invalid: [] };
  const txIds = new Map<string, string>();
  const goalIds = new Map<string, string>();

  for (const t of local.transactions) {
    const { id: localId, createdAt: _c, updatedAt: _u, ...input } = t;
    const v = transactionInputSchema.safeParse(input);
    if (!v.success) {
      plan.invalid.push({ kind: 'transaction', localId, reason: v.error.issues[0]?.message ?? 'invalid' });
      continue;
    }
    const newId = await id('tx', localId);
    txIds.set(localId, newId);
    plan.transactions.push({ id: newId, ...fromTx(v.data) });
  }

  for (const g of local.goals) {
    const v = goalInputSchema.safeParse({ title: g.title, target: g.target, targetDate: g.targetDate ?? null, icon: g.icon });
    if (!v.success) {
      plan.invalid.push({ kind: 'goal', localId: g.id, reason: v.error.issues[0]?.message ?? 'invalid' });
      continue;
    }
    const gid = await id('goal', g.id);
    goalIds.set(g.id, gid);
    plan.goals.push({ id: gid, ...fromGoal(v.data) });
  }

  // Contributions: only for imported goals, and only if the goal's ledger is valid.
  const contribsByGoal = new Map<string, typeof local.contributions>();
  for (const c of local.contributions) contribsByGoal.set(c.goalId, [...(contribsByGoal.get(c.goalId) ?? []), c]);
  for (const [goalId, list] of contribsByGoal) {
    const gid = goalIds.get(goalId);
    if (!gid) {
      for (const c of list) plan.invalid.push({ kind: 'contribution', localId: c.id, reason: 'Its goal wasn’t imported.' });
      continue;
    }
    if (!ledgerIsValid(goalId, list)) {
      for (const c of list) plan.invalid.push({ kind: 'contribution', localId: c.id, reason: 'Goal history has withdrawals larger than its deposits.' });
      continue;
    }
    for (const c of list) {
      const v = contributionInputSchema.safeParse({ goalId: c.goalId, kind: c.kind, amount: c.amount, date: c.date, note: c.note });
      if (!v.success) {
        plan.invalid.push({ kind: 'contribution', localId: c.id, reason: v.error.issues[0]?.message ?? 'invalid' });
        continue;
      }
      plan.contributions.push({ id: await id('contribution', c.id), ...fromContribution({ ...v.data, goalId: gid }), created_at: c.createdAt });
    }
  }

  for (const r of local.receipts ?? []) {
    plan.receipts.push({ id: await id('receipt', r.id), ...fromReceipt({ ...r, transactionId: r.transactionId ? (txIds.get(r.transactionId) ?? null) : null }) });
  }

  for (const b of local.budgets) {
    const v = budgetInputSchema.safeParse({ month: b.month, categoryId: b.categoryId, limit: b.limit });
    if (!v.success) plan.invalid.push({ kind: 'budget', localId: b.id, reason: v.error.issues[0]?.message ?? 'invalid' });
    else plan.budgets.push(v.data);
  }
  return plan;
}

export interface ImportReport {
  added: Record<'transactions' | 'goals' | 'contributions' | 'receipts' | 'budgets', number>;
  alreadyPresent: number;
  skippedInvalid: number;
}

export const budgetKey = (b: { month: string; categoryId: string | null }) => `${b.month}|${b.categoryId ?? 'overall'}`;

export async function runImport(plan: ImportPlan, target: ImportTarget): Promise<ImportReport> {
  const existing = await target.existing();
  const fresh = <T extends { id: string }>(rows: T[], table: ImportTable) => rows.filter((r) => !existing[table].has(r.id));
  // Order matters for foreign keys: goals before contributions, transactions before receipts.
  const goals = await target.insert('savings_goals', fresh(plan.goals, 'savings_goals'));
  const contributions = await target.insert('goal_contributions', fresh(plan.contributions, 'goal_contributions'));
  const transactions = await target.insert('transactions', fresh(plan.transactions, 'transactions'));
  const receipts = await target.insert('receipts', fresh(plan.receipts, 'receipts'));
  let budgets = 0;
  for (const b of plan.budgets) {
    if (existing.budgets.has(budgetKey(b))) continue;
    await target.upsertBudget(b);
    budgets++;
  }
  const total = plan.goals.length + plan.contributions.length + plan.transactions.length + plan.receipts.length + plan.budgets.length;
  const added = { transactions, goals, contributions, receipts, budgets };
  return { added, alreadyPresent: total - Object.values(added).reduce((a, n) => a + n, 0), skippedInvalid: plan.invalid.length };
}
