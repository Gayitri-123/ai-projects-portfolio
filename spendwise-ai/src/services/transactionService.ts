import type { TransactionRepository } from '@/data/repository';
import { transactionInputSchema } from '@/lib/validation';
import type { Transaction, TransactionInput } from '@/models/types';

/**
 * The one path every transaction change goes through, whatever the storage
 * backend:
 *
 * 1. Validate — the input is re-checked against `transactionInputSchema`
 *    (whole minor units, category matches type, valid date…) so no caller
 *    can store a fractional or malformed amount.
 * 2. Deduplicate — `add` is keyed by a caller-generated id. Concurrent calls
 *    with the same id share one in-flight request, and repositories treat a
 *    repeated id as "already saved", so double-clicking Save (or a network
 *    retry) can never create two transactions. Updates and deletes for the
 *    same id run one at a time.
 * 3. Persist — via the TransactionRepository.
 *
 * Failures come back as messages safe to show the user: they never echo
 * amounts, descriptions or backend error details.
 */

export type ServiceResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; fieldErrors?: Partial<Record<keyof TransactionInput, string>> };

export interface TransactionService {
  /** `id` should be generated once per form submission (see `newTransactionId`). */
  add(id: string, input: TransactionInput): Promise<ServiceResult<Transaction>>;
  update(id: string, input: TransactionInput): Promise<ServiceResult<Transaction>>;
  remove(id: string): Promise<ServiceResult<null>>;
}

const SAVE_FAILED = 'Couldn’t save the transaction. Please check your connection and try again.';
const DELETE_FAILED = 'Couldn’t delete the transaction. Please try again.';

function validate(input: TransactionInput): ServiceResult<TransactionInput> {
  const r = transactionInputSchema.safeParse(input);
  if (r.success) return { ok: true, value: r.data };
  const fieldErrors: Partial<Record<keyof TransactionInput, string>> = {};
  for (const issue of r.error.issues) {
    const key = issue.path[0] as keyof TransactionInput | undefined;
    if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return { ok: false, error: 'Some details need fixing before this can be saved.', fieldErrors };
}

export function createTransactionService(repo: TransactionRepository): TransactionService {
  /** In-flight adds, keyed by transaction id. */
  const pendingAdds = new Map<string, Promise<ServiceResult<Transaction>>>();
  /** Tail of the per-id queue for updates and deletes. */
  const queues = new Map<string, Promise<unknown>>();

  function serialize<T>(id: string, task: () => Promise<T>): Promise<T> {
    const prev = queues.get(id) ?? Promise.resolve();
    const next = prev.then(task, task);
    const tail = next.catch(() => undefined);
    queues.set(id, tail);
    void tail.then(() => {
      if (queues.get(id) === tail) queues.delete(id);
    });
    return next;
  }

  return {
    add(id, input) {
      const inFlight = pendingAdds.get(id);
      if (inFlight) return inFlight;
      const v = validate(input);
      if (!v.ok) return Promise.resolve(v);
      const request = repo
        .addTransaction(id, v.value)
        .then((value): ServiceResult<Transaction> => ({ ok: true, value }))
        .catch((): ServiceResult<Transaction> => ({ ok: false, error: SAVE_FAILED }))
        .finally(() => pendingAdds.delete(id));
      pendingAdds.set(id, request);
      return request;
    },

    update(id, input) {
      const v = validate(input);
      if (!v.ok) return Promise.resolve(v);
      return serialize(id, () =>
        repo
          .updateTransaction(id, v.value)
          .then((value): ServiceResult<Transaction> => ({ ok: true, value }))
          .catch((): ServiceResult<Transaction> => ({ ok: false, error: SAVE_FAILED })),
      );
    },

    remove(id) {
      return serialize(id, () =>
        repo
          .deleteTransaction(id)
          .then((): ServiceResult<null> => ({ ok: true, value: null }))
          .catch((): ServiceResult<null> => ({ ok: false, error: DELETE_FAILED })),
      );
    },
  };
}
