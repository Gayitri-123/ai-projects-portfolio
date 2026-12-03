import AsyncStorage from '@react-native-async-storage/async-storage';

import { generateMockBudgets, generateMockContributions, generateMockGoals, generateMockTransactions, mockProfile } from '@/data/mock';
import type { FinanceRepository, FinanceSnapshotData } from '@/data/repository';
import { newId } from '@/lib/ids';
import type { Budget, BudgetInput, GoalContribution, GoalContributionInput, Profile, Receipt, ReceiptInput, SavingsGoal, SavingsGoalInput, TransactionInput } from '@/models/types';

/** v2: goals keep a contribution ledger instead of a stored "saved" amount. */
const KEY = 'spendwise:local:v2';
const LEGACY_KEYS = ['spendwise:demo:v1'];

type Snapshot = FinanceSnapshotData;

/**
 * On-device repository used when Supabase isn't configured (demo mode).
 * Stores everything in AsyncStorage (localStorage on web). Seeded with
 * sample data on first run, or empty when `seed` is false.
 */
export class LocalRepository implements FinanceRepository {
  readonly kind = 'local' as const;
  private cache: Snapshot | null = null;

  constructor(private readonly opts: { email: string; displayName: string; seed: boolean }) {}

  private async read(): Promise<Snapshot> {
    if (this.cache) return this.cache;
    try {
      const raw = await AsyncStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<Snapshot>;
        this.cache = {
          transactions: parsed.transactions ?? [],
          budgets: parsed.budgets ?? [],
          goals: parsed.goals ?? [],
          contributions: parsed.contributions ?? [],
          receipts: parsed.receipts ?? [],
          profile: { ...mockProfile(this.opts.email, this.opts.displayName), ...parsed.profile },
        };
        return this.cache;
      }
    } catch {
      // Corrupt or unavailable storage: fall through and reseed.
    }
    const seed = this.opts.seed;
    this.cache = {
      transactions: seed ? generateMockTransactions() : [],
      budgets: seed ? generateMockBudgets() : [],
      goals: seed ? generateMockGoals() : [],
      contributions: seed ? generateMockContributions() : [],
      receipts: [],
      profile: { ...mockProfile(this.opts.email, this.opts.displayName), onboarded: seed },
    };
    await this.write();
    return this.cache;
  }

  private async write(): Promise<void> {
    if (!this.cache) return;
    await AsyncStorage.setItem(KEY, JSON.stringify(this.cache));
  }

  async loadAll(): Promise<FinanceSnapshotData> {
    const s = await this.read();
    return { transactions: [...s.transactions], budgets: [...s.budgets], goals: [...s.goals], contributions: [...s.contributions], receipts: [...s.receipts], profile: { ...s.profile } };
  }

  // ——— Transactions ———

  async listTransactions() {
    return [...(await this.read()).transactions];
  }

  async addTransaction(id: string, input: TransactionInput) {
    const s = await this.read();
    const existing = s.transactions.find((t) => t.id === id);
    if (existing) return existing; // idempotent: same id → same transaction
    const now = new Date().toISOString();
    const tx = { ...input, id, createdAt: now, updatedAt: now };
    s.transactions = [tx, ...s.transactions];
    await this.write();
    return tx;
  }

  async updateTransaction(id: string, input: TransactionInput) {
    const s = await this.read();
    const existing = s.transactions.find((t) => t.id === id);
    if (!existing) throw new Error('Transaction not found.');
    const tx = { ...existing, ...input, notes: input.notes, updatedAt: new Date().toISOString() };
    s.transactions = s.transactions.map((t) => (t.id === id ? tx : t));
    await this.write();
    return tx;
  }

  async deleteTransaction(id: string) {
    const s = await this.read();
    s.transactions = s.transactions.filter((t) => t.id !== id);
    // A receipt outlives its transaction only as an unlinked record.
    s.receipts = s.receipts.map((r) => (r.transactionId === id ? { ...r, transactionId: null } : r));
    await this.write();
  }

  // ——— Budgets ———

  async upsertBudget(input: BudgetInput) {
    const s = await this.read();
    const existing = s.budgets.find((b) => b.month === input.month && b.categoryId === input.categoryId);
    const budget: Budget = { ...input, id: existing?.id ?? newId() };
    s.budgets = existing ? s.budgets.map((b) => (b.id === existing.id ? budget : b)) : [...s.budgets, budget];
    await this.write();
    return budget;
  }

  async deleteBudget(id: string) {
    const s = await this.read();
    s.budgets = s.budgets.filter((b) => b.id !== id);
    await this.write();
  }

  // ——— Goals and contributions ———

  async addGoal(id: string, input: SavingsGoalInput) {
    const s = await this.read();
    const existing = s.goals.find((g) => g.id === id);
    if (existing) return existing;
    const goal: SavingsGoal = { ...input, id, createdAt: new Date().toISOString() };
    s.goals = [...s.goals, goal];
    await this.write();
    return goal;
  }

  async updateGoal(id: string, input: SavingsGoalInput) {
    const s = await this.read();
    const existing = s.goals.find((g) => g.id === id);
    if (!existing) throw new Error('Goal not found.');
    const goal: SavingsGoal = { ...existing, ...input };
    s.goals = s.goals.map((g) => (g.id === id ? goal : g));
    await this.write();
    return goal;
  }

  async deleteGoal(id: string) {
    const s = await this.read();
    s.goals = s.goals.filter((g) => g.id !== id);
    s.contributions = s.contributions.filter((c) => c.goalId !== id);
    await this.write();
  }

  async listContributions(goalId: string) {
    return (await this.read()).contributions.filter((c) => c.goalId === goalId);
  }

  async addContribution(id: string, input: GoalContributionInput) {
    const s = await this.read();
    const existing = s.contributions.find((c) => c.id === id);
    if (existing) return existing;
    if (!s.goals.some((g) => g.id === input.goalId)) throw new Error('Goal not found.');
    const c: GoalContribution = { ...input, id, createdAt: new Date().toISOString() };
    s.contributions = [...s.contributions, c];
    await this.write();
    return c;
  }

  async deleteContribution(id: string) {
    const s = await this.read();
    s.contributions = s.contributions.filter((c) => c.id !== id);
    await this.write();
  }

  // ——— Receipts ———

  async addReceipt(id: string, input: ReceiptInput) {
    const s = await this.read();
    const existing = s.receipts.find((r) => r.id === id);
    if (existing) return existing;
    const r: Receipt = { ...input, id, createdAt: new Date().toISOString() };
    s.receipts = [...s.receipts, r];
    await this.write();
    return r;
  }

  // ——— Profile and account ———

  async updateProfile(patch: Partial<Omit<Profile, 'id' | 'email'>>) {
    const s = await this.read();
    s.profile = { ...s.profile, ...patch };
    await this.write();
    return { ...s.profile };
  }

  async deleteAccount() {
    this.cache = null;
    await AsyncStorage.removeItem(KEY);
  }

  /** Wipes local data so the next load reseeds. */
  static async reset() {
    await AsyncStorage.multiRemove([KEY, ...LEGACY_KEYS]);
  }

  /** Raw local data, for migrating into Supabase. Null when nothing is stored. */
  static async readStored(): Promise<FinanceSnapshotData | null> {
    try {
      const raw = await AsyncStorage.getItem(KEY);
      return raw ? (JSON.parse(raw) as FinanceSnapshotData) : null;
    } catch {
      return null;
    }
  }
}
