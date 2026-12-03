import type { FinanceRepository } from '@/data/repository';
import { goalSaved, ledgerIsValid } from '@/lib/finance';
import { budgetInputSchema, contributionInputSchema, goalInputSchema } from '@/lib/validation';
import type { ServiceResult } from '@/services/transactionService';
import type { Budget, BudgetInput, GoalContribution, GoalContributionInput, SavingsGoal, SavingsGoalInput } from '@/models/types';

/**
 * Budgets and savings goals: validation, ledger rules and duplicate
 * protection in one place, mirroring transactionService.
 *
 * Goal balances are never stored — they're the sum of contributions — so
 * there's nothing to keep in sync. The rules enforced here (and again by
 * database triggers in Supabase):
 * - a withdrawal can't exceed what's saved;
 * - deleting a deposit can't leave later withdrawals "overdrawn".
 */

type FieldErrors = Record<string, string>;
const invalid = (fieldErrors: FieldErrors): { ok: false; error: string; fieldErrors: FieldErrors } => ({ ok: false, error: 'Some details need fixing before this can be saved.', fieldErrors });

function issues(error: { issues: { path: PropertyKey[]; message: string }[] }): FieldErrors {
  const out: FieldErrors = {};
  for (const i of error.issues) {
    const k = String(i.path[0] ?? 'form');
    if (!out[k]) out[k] = i.message;
  }
  return out;
}

const SAVE_FAILED = 'Couldn’t save that change. Please check your connection and try again.';

/** Passes through our own safe messages (e.g. "Goal not found."), otherwise a generic one. */
function failure(e: unknown, fallback = SAVE_FAILED) {
  const msg = e instanceof Error && e.name === 'DataError' ? e.message : fallback;
  return { ok: false as const, error: msg };
}

export function createPlanningService(repo: FinanceRepository) {
  const inFlight = new Map<string, Promise<unknown>>();
  function once<T>(key: string, task: () => Promise<T>): Promise<T> {
    const existing = inFlight.get(key) as Promise<T> | undefined;
    if (existing) return existing;
    const p = task().finally(() => inFlight.delete(key));
    inFlight.set(key, p);
    return p;
  }

  return {
    async upsertBudget(input: BudgetInput): Promise<ServiceResult<Budget>> {
      const v = budgetInputSchema.safeParse(input);
      if (!v.success) return invalid(issues(v.error));
      return once(`budget:${input.month}:${input.categoryId ?? 'overall'}`, async () => {
        try {
          return { ok: true, value: await repo.upsertBudget(v.data) };
        } catch (e) {
          return failure(e);
        }
      });
    },

    async deleteBudget(id: string): Promise<ServiceResult<null>> {
      return once(`budget-del:${id}`, async () => {
        try {
          await repo.deleteBudget(id);
          return { ok: true, value: null };
        } catch (e) {
          return failure(e);
        }
      });
    },

    /**
     * Creates a goal, plus an opening deposit when `startingAmount` > 0.
     * Both use caller-supplied ids so a repeated submission is a no-op.
     */
    async createGoal(ids: { goalId: string; openingId: string }, input: SavingsGoalInput, startingAmount: number, date: string): Promise<ServiceResult<{ goal: SavingsGoal; opening: GoalContribution | null }>> {
      const v = goalInputSchema.safeParse(input);
      if (!v.success) return invalid(issues(v.error));
      if (startingAmount > v.data.target) return invalid({ startingAmount: 'Starting amount can’t exceed the target.' });
      return once(`goal:${ids.goalId}`, async () => {
        try {
          const goal = await repo.addGoal(ids.goalId, v.data);
          const opening = startingAmount > 0 ? await repo.addContribution(ids.openingId, { goalId: goal.id, kind: 'deposit', amount: startingAmount, date, note: 'Starting amount' }) : null;
          return { ok: true, value: { goal, opening } };
        } catch (e) {
          return failure(e);
        }
      });
    },

    async updateGoal(id: string, input: SavingsGoalInput): Promise<ServiceResult<SavingsGoal>> {
      const v = goalInputSchema.safeParse(input);
      if (!v.success) return invalid(issues(v.error));
      return once(`goal-upd:${id}`, async () => {
        try {
          return { ok: true, value: await repo.updateGoal(id, v.data) };
        } catch (e) {
          return failure(e);
        }
      });
    },

    async deleteGoal(id: string): Promise<ServiceResult<null>> {
      return once(`goal-del:${id}`, async () => {
        try {
          await repo.deleteGoal(id);
          return { ok: true, value: null };
        } catch (e) {
          return failure(e);
        }
      });
    },

    /** Records a deposit or withdrawal. Withdrawals can't exceed the saved balance. */
    async addContribution(id: string, input: GoalContributionInput): Promise<ServiceResult<GoalContribution>> {
      const v = contributionInputSchema.safeParse(input);
      if (!v.success) return invalid(issues(v.error));
      return once(`contrib:${id}`, async () => {
        try {
          const existing = await repo.listContributions(v.data.goalId);
          if (existing.some((c) => c.id === id)) return { ok: true, value: existing.find((c) => c.id === id)! };
          if (v.data.kind === 'withdrawal') {
            const draft: GoalContribution = { ...v.data, id, createdAt: new Date().toISOString() };
            if (!ledgerIsValid(v.data.goalId, [...existing, draft])) {
              const balance = goalSaved(v.data.goalId, existing, v.data.date);
              return invalid({ amount: balance > 0 ? 'That’s more than was saved by this date.' : 'Nothing had been saved by this date to withdraw.' });
            }
          }
          return { ok: true, value: await repo.addContribution(id, v.data) };
        } catch (e) {
          return failure(e);
        }
      });
    },

    /** Deletes a contribution unless that would leave a later withdrawal overdrawn. */
    async deleteContribution(goalId: string, id: string): Promise<ServiceResult<null>> {
      return once(`contrib-del:${id}`, async () => {
        try {
          const existing = await repo.listContributions(goalId);
          if (!ledgerIsValid(goalId, existing.filter((c) => c.id !== id))) {
            return { ok: false, error: 'Removing this deposit would leave a later withdrawal larger than the savings. Remove that withdrawal first.' };
          }
          await repo.deleteContribution(id);
          return { ok: true, value: null };
        } catch (e) {
          return failure(e);
        }
      });
    },
  };
}

export type PlanningService = ReturnType<typeof createPlanningService>;
