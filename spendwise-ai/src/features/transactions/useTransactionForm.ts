import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useRef, useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';

import { newTransactionId } from '@/lib/ids';
import { today } from '@/lib/dates';
import { toInputString } from '@/lib/money';
import { transactionSchema, type TransactionFormValues } from '@/lib/validation';
import type { ServiceResult } from '@/services/transactionService';
import type { CurrencyCode, Transaction, TransactionInput, TransactionType } from '@/models/types';

export function formValuesFrom(tx: Transaction | undefined, currency: CurrencyCode, defaultType: TransactionType): TransactionFormValues {
  if (tx) {
    return {
      type: tx.type,
      amount: toInputString(tx.amount, currency),
      categoryId: tx.categoryId,
      date: tx.date,
      description: tx.description,
      paymentMethod: tx.paymentMethod,
      notes: tx.notes ?? '',
    };
  }
  return { type: defaultType, amount: '', categoryId: '', date: today(), description: '', paymentMethod: 'upi', notes: '' };
}

interface Options {
  existing?: Transaction;
  currency: CurrencyCode;
  defaultType: TransactionType;
  /** Pre-filled values for a new transaction (e.g. from a scanned receipt). */
  initial?: Partial<TransactionFormValues>;
  /** Persists the validated input; for edits `id` is the existing transaction's id. */
  save: (id: string, input: TransactionInput) => Promise<ServiceResult<Transaction>>;
}

/**
 * Shared add/edit transaction form logic (React Hook Form + the zod schema
 * from lib/validation).
 *
 * Duplicate protection on this side:
 * - a synchronous lock ignores further Save presses while one is running
 *   (React state alone can't stop two clicks in the same frame);
 * - each new transaction gets one id for its whole submission, reused on
 *   retry, so the service/repository recognise a repeat as the same save.
 */
export function useTransactionForm({ existing, currency, defaultType, initial, save }: Options) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const defaults = useMemo(() => ({ ...formValuesFrom(existing, currency, defaultType), ...(existing ? {} : initial) }), [existing, currency, defaultType]);
  const resolver = useMemo(() => zodResolver(transactionSchema(currency)) as unknown as Resolver<TransactionFormValues, unknown, TransactionInput>, [currency]);
  const form = useForm<TransactionFormValues, unknown, TransactionInput>({ defaultValues: defaults, resolver, mode: 'onSubmit', reValidateMode: 'onChange' });

  const lock = useRef(false);
  const submissionId = useRef<string | null>(null);
  const [saving, setSaving] = useState(false);

  /** Resolves to the saved transaction, or null if validation or saving failed. */
  const submit = async (opts: { addAnother?: boolean } = {}): Promise<Transaction | null> => {
    if (lock.current) return null;
    lock.current = true;
    setSaving(true);
    let saved: Transaction | null = null;
    try {
      await form.handleSubmit(async (input) => {
        const id = existing?.id ?? (submissionId.current ??= newTransactionId());
        const r = await save(id, input);
        if (!r.ok) {
          // Field-level problems found by the service go back onto the matching inputs.
          for (const [field, message] of Object.entries(r.fieldErrors ?? {})) {
            form.setError(field as keyof TransactionFormValues, { type: 'server', message });
          }
          return; // keep the same submission id so a retry can't double-save
        }
        saved = r.value;
        submissionId.current = null;
        if (opts.addAnother) {
          const { type, date, paymentMethod } = form.getValues();
          form.reset({ ...formValuesFrom(undefined, currency, type), date, paymentMethod });
        } else {
          form.reset(form.getValues());
        }
      })();
    } finally {
      lock.current = false;
      setSaving(false);
    }
    return saved;
  };

  return { form, submit, saving, defaults };
}
