import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { LocalRepository } from '@/data/localRepository';
import type { FinanceRepository } from '@/data/repository';
import { SupabaseRepository } from '@/data/supabaseRepository';
import { currentMonth } from '@/lib/dates';
import { getSupabase } from '@/services/supabase';
import { createPlanningService } from '@/services/planningService';
import { createTransactionService, type ServiceResult } from '@/services/transactionService';
import { today } from '@/lib/dates';
import { DEFAULT_WARN_AT, type BudgetOptions } from '@/lib/finance';
import { useAuth } from '@/store/AuthProvider';
import { useToast } from '@/store/ToastProvider';
import type { Budget, BudgetInput, ChatMessage, GoalContribution, GoalContributionInput, MonthKey, Profile, Receipt, ReceiptInput, SavingsGoal, SavingsGoalInput, Transaction, TransactionInput } from '@/models/types';

/**
 * Central app state: the signed-in user's transactions, budgets, goals,
 * contributions, receipts and profile, plus the actions that change them. Screens read derived figures
 * through `lib/finance` rather than storing totals.
 */

type Status = 'idle' | 'loading' | 'ready' | 'error';

interface AppData {
  transactions: Transaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
  contributions: GoalContribution[];
  receipts: Receipt[];
  profile: Profile | null;
}

interface AppStoreValue extends AppData {
  status: Status;
  error: string | null;
  mode: 'demo' | 'supabase' | null;
  selectedMonth: MonthKey;
  setSelectedMonth(m: MonthKey): void;
  /** Assistant conversation for this session (not persisted). */
  chat: ChatMessage[];
  setChat: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  reload(): Promise<void>;
  /** `id` is generated once per submission so repeated saves can't duplicate. */
  addTransaction(id: string, input: TransactionInput): Promise<ServiceResult<Transaction>>;
  updateTransaction(id: string, input: TransactionInput): Promise<ServiceResult<Transaction>>;
  deleteTransaction(id: string): Promise<boolean>;
  upsertBudget(input: BudgetInput): Promise<ServiceResult<Budget>>;
  deleteBudget(id: string): Promise<boolean>;
  /** Ids are generated once per form so a repeated submission can't duplicate. */
  createGoal(ids: { goalId: string; openingId: string }, input: SavingsGoalInput, startingAmount: number): Promise<ServiceResult<SavingsGoal>>;
  updateGoal(id: string, input: SavingsGoalInput): Promise<ServiceResult<SavingsGoal>>;
  deleteGoal(id: string): Promise<boolean>;
  addContribution(id: string, input: GoalContributionInput): Promise<ServiceResult<GoalContribution>>;
  deleteContribution(goalId: string, id: string): Promise<boolean>;
  /** Saves a transaction from a scanned receipt plus the receipt's key fields. */
  addReceiptTransaction(ids: { transactionId: string; receiptId: string }, input: TransactionInput, receipt: Omit<ReceiptInput, 'transactionId'>): Promise<ServiceResult<Transaction>>;
  updateProfile(patch: Partial<Omit<Profile, 'id' | 'email'>>): Promise<boolean>;
  deleteAccount(): Promise<boolean>;
}

const NOT_READY = { ok: false, error: 'Your data is still loading. Please try again in a moment.' } as const;
const EMPTY: AppData = { transactions: [], budgets: [], goals: [], contributions: [], receipts: [], profile: null };
const Ctx = createContext<AppStoreValue | null>(null);

const sortTx = (a: Transaction, b: Transaction) => (a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date));

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const { state: auth, signOut } = useAuth();
  const toast = useToast();
  const [data, setData] = useState<AppData>(EMPTY);
  const [selectedMonth, setSelectedMonth] = useState<MonthKey>(currentMonth());
  const [chat, setChat] = useState<ChatMessage[]>([]);

  const user = auth.status === 'signedIn' ? auth.user : null;
  const repo = useMemo<FinanceRepository | null>(() => {
    if (!user) return null;
    if (user.mode === 'demo') return new LocalRepository({ email: user.email, displayName: user.displayName, seed: user.seed });
    return new SupabaseRepository(getSupabase(), { id: user.id, email: user.email });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.mode, user?.id, user && user.mode === 'demo' ? user.seed : null]);

  // Which repository the current data/status belongs to, plus a counter that
  // re-triggers loading for "Try again" / pull-to-refresh.
  const [loaded, setLoaded] = useState<{ repo: FinanceRepository | null; ok: boolean; error: string | null }>({ repo: null, ok: false, error: null });
  const [reloadCount, setReloadCount] = useState(0);
  const status: Status = !repo ? 'idle' : loaded.repo !== repo ? 'loading' : loaded.ok ? 'ready' : 'error';
  const error = loaded.repo === repo ? loaded.error : null;

  const reload = useCallback(async () => {
    setLoaded((l) => ({ ...l, repo: null }));
    setReloadCount((n) => n + 1);
  }, []);

  // New user/session: drop the previous conversation…
  const [chatOwner, setChatOwner] = useState(repo);
  if (chatOwner !== repo) {
    setChatOwner(repo);
    setChat([]);
    setData(EMPTY);
  }
  // …and load their data. State is only set once the load settles, and a
  // superseded load (account switched mid-flight) is ignored.
  useEffect(() => {
    if (!repo) return;
    let cancelled = false;
    repo
      .loadAll()
      .then((all) => {
        if (cancelled) return;
        setData({ ...all, transactions: all.transactions.sort(sortTx) });
        setLoaded({ repo, ok: true, error: null });
      })
      .catch((e: unknown) => {
        if (!cancelled) setLoaded({ repo, ok: false, error: e instanceof Error ? e.message : 'Something went wrong loading your data.' });
      });
    return () => {
      cancelled = true;
    };
  }, [repo, reloadCount]);

  /** Runs a mutation, surfaces failures as a toast, and reports success. */
  const run = useCallback(
    async <T,>(fn: (r: FinanceRepository) => Promise<T>, success?: string): Promise<T | null> => {
      if (!repo) return null;
      try {
        const out = await fn(repo);
        if (success) toast.show(success, 'success');
        return out;
      } catch (e) {
        toast.show(e instanceof Error ? e.message : 'That didn’t save. Please try again.', 'error');
        return null;
      }
    },
    [repo, toast],
  );

  // All transaction writes go through the shared service (validation + duplicate protection).
  const txService = useMemo(() => (repo ? createTransactionService(repo) : null), [repo]);

  /** Shows the outcome of a transaction write; field errors are left for the form to display. */
  const report = useCallback(
    <T,>(r: ServiceResult<T>, success: string) => {
      if (r.ok) toast.show(success, 'success');
      else if (!r.fieldErrors) toast.show(r.error, 'error');
      return r;
    },
    [toast],
  );

  const upsertTx = (tx: Transaction) => setData((d) => ({ ...d, transactions: [tx, ...d.transactions.filter((t) => t.id !== tx.id)].sort(sortTx) }));

  const addTransaction = useCallback<AppStoreValue['addTransaction']>(
    async (id, input) => {
      if (!txService) return NOT_READY;
      const r = report(await txService.add(id, input), input.type === 'income' ? 'Income added' : 'Expense added');
      if (r.ok) upsertTx(r.value);
      return r;
    },
    [txService, report],
  );

  const updateTransaction = useCallback<AppStoreValue['updateTransaction']>(
    async (id, input) => {
      if (!txService) return NOT_READY;
      const r = report(await txService.update(id, input), 'Transaction updated');
      if (r.ok) upsertTx(r.value);
      return r;
    },
    [txService, report],
  );

  const deleteTransaction = useCallback<AppStoreValue['deleteTransaction']>(
    async (id) => {
      if (!txService) return false;
      const removed = data.transactions.find((t) => t.id === id);
      const r = await txService.remove(id);
      if (!r.ok) {
        toast.show(r.error, 'error');
        return false;
      }
      setData((d) => ({ ...d, transactions: d.transactions.filter((t) => t.id !== id) }));
      if (removed) {
        const { id: originalId, createdAt: _c, updatedAt: _u, ...input } = removed;
        toast.show('Transaction deleted', 'success', {
          label: 'Undo',
          onPress: () => {
            // Restoring with the original id keeps it idempotent if Undo is tapped twice.
            void addTransaction(originalId, input);
          },
        });
      }
      return true;
    },
    [txService, data.transactions, toast, addTransaction],
  );

  const planning = useMemo(() => (repo ? createPlanningService(repo) : null), [repo]);

  const upsertBudget = useCallback<AppStoreValue['upsertBudget']>(
    async (input) => {
      if (!planning) return NOT_READY;
      const r = report(await planning.upsertBudget(input), 'Budget saved');
      if (r.ok) setData((d) => ({ ...d, budgets: [...d.budgets.filter((x) => x.id !== r.value.id && !(x.month === r.value.month && x.categoryId === r.value.categoryId)), r.value] }));
      return r;
    },
    [planning, report],
  );

  const deleteBudget = useCallback<AppStoreValue['deleteBudget']>(
    async (id) => {
      if (!planning) return false;
      const r = report(await planning.deleteBudget(id), 'Budget removed');
      if (r.ok) setData((d) => ({ ...d, budgets: d.budgets.filter((b) => b.id !== id) }));
      return r.ok;
    },
    [planning, report],
  );

  const createGoal = useCallback<AppStoreValue['createGoal']>(
    async (ids, input, startingAmount) => {
      if (!planning) return NOT_READY;
      const r = report(await planning.createGoal(ids, input, startingAmount, today()), 'Goal created');
      if (!r.ok) return r;
      const { goal, opening } = r.value;
      setData((d) => ({
        ...d,
        goals: [...d.goals.filter((g) => g.id !== goal.id), goal],
        contributions: opening ? [...d.contributions.filter((c) => c.id !== opening.id), opening] : d.contributions,
      }));
      return { ok: true, value: goal };
    },
    [planning, report],
  );

  const updateGoal = useCallback<AppStoreValue['updateGoal']>(
    async (id, input) => {
      if (!planning) return NOT_READY;
      const r = report(await planning.updateGoal(id, input), 'Goal updated');
      if (r.ok) setData((d) => ({ ...d, goals: d.goals.map((x) => (x.id === id ? r.value : x)) }));
      return r;
    },
    [planning, report],
  );

  const deleteGoal = useCallback<AppStoreValue['deleteGoal']>(
    async (id) => {
      if (!planning) return false;
      const r = report(await planning.deleteGoal(id), 'Goal deleted');
      if (r.ok) setData((d) => ({ ...d, goals: d.goals.filter((g) => g.id !== id), contributions: d.contributions.filter((c) => c.goalId !== id) }));
      return r.ok;
    },
    [planning, report],
  );

  const addContribution = useCallback<AppStoreValue['addContribution']>(
    async (id, input) => {
      if (!planning) return NOT_READY;
      const r = report(await planning.addContribution(id, input), input.kind === 'deposit' ? 'Deposit recorded' : 'Withdrawal recorded');
      if (r.ok) setData((d) => ({ ...d, contributions: [...d.contributions.filter((c) => c.id !== r.value.id), r.value] }));
      return r;
    },
    [planning, report],
  );

  const deleteContribution = useCallback<AppStoreValue['deleteContribution']>(
    async (goalId, id) => {
      if (!planning) return false;
      const r = report(await planning.deleteContribution(goalId, id), 'Entry removed');
      if (r.ok) setData((d) => ({ ...d, contributions: d.contributions.filter((c) => c.id !== id) }));
      return r.ok;
    },
    [planning, report],
  );

  const addReceiptTransaction = useCallback<AppStoreValue['addReceiptTransaction']>(
    async (ids, input, receipt) => {
      if (!txService || !repo) return NOT_READY;
      const r = report(await txService.add(ids.transactionId, input), 'Expense saved from receipt');
      if (!r.ok) return r;
      upsertTx(r.value);
      try {
        // Metadata only — the image and raw OCR text are never stored.
        const saved = await repo.addReceipt(ids.receiptId, { ...receipt, transactionId: r.value.id });
        setData((d) => ({ ...d, receipts: [...d.receipts.filter((x) => x.id !== saved.id), saved] }));
      } catch {
        // The transaction is saved; losing the receipt summary isn't worth failing the save.
      }
      return r;
    },
    [txService, repo, report],
  );

  const updateProfile = useCallback<AppStoreValue['updateProfile']>(
    async (patch) => {
      const p = await run((r) => r.updateProfile(patch));
      if (p) setData((d) => ({ ...d, profile: p }));
      return Boolean(p);
    },
    [run],
  );

  const deleteAccount = useCallback(async () => {
    const ok = await run((r) => r.deleteAccount().then(() => true));
    if (ok) {
      setData(EMPTY);
      await signOut();
      toast.show('Your account and data were deleted', 'info');
    }
    return Boolean(ok);
  }, [run, signOut, toast]);

  const value: AppStoreValue = {
    ...data,
    status,
    error,
    mode: user?.mode ?? null,
    selectedMonth,
    setSelectedMonth,
    chat,
    setChat,
    reload,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    upsertBudget,
    deleteBudget,
    createGoal,
    updateGoal,
    deleteGoal,
    addContribution,
    deleteContribution,
    addReceiptTransaction,
    updateProfile,
    deleteAccount,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppStore(): AppStoreValue {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAppStore must be used inside AppStoreProvider');
  return ctx;
}

/** Budget settings from the profile, applied the same way on every screen. */
export function useBudgetOptions(): BudgetOptions {
  const profile = useAppStore().profile;
  return useMemo(() => ({ defaultOverall: profile?.defaultMonthlyBudget ?? null, warnAt: profile?.budgetWarnThreshold ?? DEFAULT_WARN_AT }), [profile?.defaultMonthlyBudget, profile?.budgetWarnThreshold]);
}

/** Profile with a safe fallback for components rendered before data loads. */
export function useCurrency() {
  return useAppStore().profile?.currency ?? 'INR';
}
