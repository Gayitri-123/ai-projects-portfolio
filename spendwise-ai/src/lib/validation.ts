/**
 * Shared validation schemas. Used by forms on the client and mirrored by
 * CHECK constraints in supabase/migrations so bad data is rejected twice.
 */
import { z } from 'zod';

import { CATEGORIES } from '@/data/categories';
import { addDays, isValidISODate, today } from '@/lib/dates';
import { isMinor, MAX_AMOUNT_MAJOR, parseAmount } from '@/lib/money';
import type { CategoryId, CurrencyCode, Minor } from '@/models/types';

const categoryIds = CATEGORIES.map((c) => c.id) as [CategoryId, ...CategoryId[]];

export type FieldErrors<K extends string> = Partial<Record<K, string>>;

function collect<K extends string>(error: z.ZodError): FieldErrors<K> {
  const out: FieldErrors<K> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form') as K;
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

function amountField(currency: CurrencyCode) {
  return z.string().transform((v, ctx): Minor => {
    const r = parseAmount(v, currency);
    if (!r.ok) {
      ctx.addIssue({ code: 'custom', message: r.error });
      return z.NEVER;
    }
    return r.value;
  });
}

const isoDate = z
  .string()
  .refine(isValidISODate, 'Pick a valid date.')
  .refine((d) => d >= '2000-01-01', 'Date is too far in the past.');

export function transactionSchema(currency: CurrencyCode) {
  return z
    .object({
      type: z.enum(['income', 'expense']),
      amount: amountField(currency),
      categoryId: z.enum(categoryIds, { error: 'Choose a category.' }),
      date: isoDate.refine((d) => d <= addDays(today(), 365), 'Date can be at most a year ahead.'),
      description: z.string().trim().min(1, 'Add a short description.').max(80, 'Keep it under 80 characters.'),
      paymentMethod: z.enum(['upi', 'card', 'cash', 'bank_transfer', 'wallet', 'other']),
      notes: z
        .string()
        .trim()
        .max(280, 'Notes can be up to 280 characters.')
        .optional()
        .transform((v) => (v ? v : undefined)),
    })
    .superRefine((v, ctx) => {
      const cat = CATEGORIES.find((c) => c.id === v.categoryId);
      if (cat && cat.type !== v.type) {
        ctx.addIssue({ code: 'custom', path: ['categoryId'], message: `“${cat.label}” is an ${cat.type} category.` });
      }
    });
}

/**
 * Authoritative check on a TransactionInput (amount already in minor units)
 * before it reaches storage. The form schema above converts user text into
 * this shape; the transaction service re-validates here so no other caller
 * can store a fractional, negative or mismatched transaction.
 */
export const transactionInputSchema = z
  .object({
    type: z.enum(['income', 'expense']),
    amount: z
      .number()
      .refine(isMinor, 'Amount must be a whole number of minor units (e.g. paise).')
      .refine((v) => v > 0, 'Amount must be greater than zero.')
      .refine((v) => v <= MAX_AMOUNT_MAJOR * 100, 'That amount is too large for a single entry.'),
    categoryId: z.enum(categoryIds),
    date: isoDate,
    description: z.string().trim().min(1, 'Add a short description.').max(80, 'Keep it under 80 characters.'),
    paymentMethod: z.enum(['upi', 'card', 'cash', 'bank_transfer', 'wallet', 'other']),
    notes: z
      .string()
      .trim()
      .max(280, 'Notes can be up to 280 characters.')
      .optional()
      .transform((v) => (v ? v : undefined)),
  })
  .strict()
  .superRefine((v, ctx) => {
    const cat = CATEGORIES.find((c) => c.id === v.categoryId);
    if (cat && cat.type !== v.type) ctx.addIssue({ code: 'custom', path: ['categoryId'], message: `“${cat.label}” is an ${cat.type} category.` });
  });

export type TransactionFormValues = {
  type: 'income' | 'expense';
  amount: string;
  categoryId: CategoryId | '';
  date: string;
  description: string;
  paymentMethod: 'upi' | 'card' | 'cash' | 'bank_transfer' | 'wallet' | 'other';
  notes: string;
};

export function validateTransaction(values: TransactionFormValues, currency: CurrencyCode) {
  const r = transactionSchema(currency).safeParse(values);
  return r.success ? ({ ok: true, data: r.data } as const) : ({ ok: false, errors: collect<keyof TransactionFormValues>(r.error) } as const);
}

export function validateBudgetLimit(text: string, currency: CurrencyCode) {
  return parseAmount(text, currency);
}

function optionalAmountField(currency: CurrencyCode) {
  return z.string().transform((v, ctx): Minor => {
    if (v.trim() === '' || /^0+([.,]0*)?$/.test(v.trim())) return 0;
    const r = parseAmount(v, currency);
    if (!r.ok) {
      ctx.addIssue({ code: 'custom', message: r.error });
      return z.NEVER;
    }
    return r.value;
  });
}

/**
 * Goal form. `startingAmount` is only offered when creating a goal and is
 * recorded as an opening deposit, so the saved total stays a pure sum of
 * contributions. The deadline is optional.
 */
export function goalSchema(currency: CurrencyCode, opts: { requireFutureDate: boolean }) {
  return z
    .object({
      title: z.string().trim().min(1, 'Give your goal a name.').max(60, 'Keep it under 60 characters.'),
      target: amountField(currency),
      startingAmount: optionalAmountField(currency),
      targetDate: z
        .string()
        .transform((v) => v.trim())
        .refine((d) => d === '' || isValidISODate(d), 'Pick a valid date.')
        .refine((d) => d === '' || !opts.requireFutureDate || d > today(), 'Deadline must be in the future.')
        .transform((d) => (d === '' ? null : d)),
      icon: z.string().min(1),
    })
    .superRefine((v, ctx) => {
      if (v.startingAmount > v.target) ctx.addIssue({ code: 'custom', path: ['startingAmount'], message: 'Starting amount can’t exceed the target.' });
    });
}

export type GoalFormValues = { title: string; target: string; startingAmount: string; targetDate: string; icon: string };

/** New goals need a future deadline; edits may keep an existing (possibly past) one. */
export function validateGoal(values: GoalFormValues, currency: CurrencyCode, opts: { requireFutureDate: boolean }) {
  const r = goalSchema(currency, opts).safeParse(values);
  return r.success ? ({ ok: true, data: r.data } as const) : ({ ok: false, errors: collect<keyof GoalFormValues>(r.error) } as const);
}

const minorAmount = z
  .number()
  .refine(isMinor, 'Amount must be a whole number of minor units.')
  .refine((v) => v > 0, 'Amount must be greater than zero.')
  .refine((v) => v <= MAX_AMOUNT_MAJOR * 100, 'That amount is too large.');

/** Authoritative goal input (service-side). */
export const goalInputSchema = z
  .object({
    title: z.string().trim().min(1, 'Give your goal a name.').max(60, 'Keep it under 60 characters.'),
    target: minorAmount,
    targetDate: isoDate.nullable(),
    icon: z.string().min(1).max(40),
  })
  .strict();

/** Authoritative contribution input (service-side). */
export const contributionInputSchema = z
  .object({
    goalId: z.string().min(1),
    kind: z.enum(['deposit', 'withdrawal']),
    amount: minorAmount,
    date: isoDate.refine((d) => d <= today(), 'Contributions can’t be dated in the future.'),
    note: z
      .string()
      .trim()
      .max(140, 'Keep the note under 140 characters.')
      .optional()
      .transform((v) => (v ? v : undefined)),
  })
  .strict();

/** Authoritative budget input (service-side). */
export const budgetInputSchema = z
  .object({
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Pick a valid month.'),
    categoryId: z
      .enum(categoryIds)
      .nullable()
      .refine((c) => c === null || CATEGORIES.find((x) => x.id === c)?.type === 'expense', 'Budgets apply to expense categories only.'),
    limit: minorAmount,
  })
  .strict();

/** Budget warning threshold: whole percent between 50 and 99. */
export const warnThresholdSchema = z.number().int('Use a whole percentage.').min(50, 'Use at least 50%.').max(99, 'Use at most 99% — 100% is the limit itself.');

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address.'));

export const passwordSchema = z
  .string()
  .min(8, 'Use at least 8 characters.')
  .regex(/[A-Za-z]/, 'Include at least one letter.')
  .regex(/\d/, 'Include at least one number.');

export function validateSignUp(v: { name: string; email: string; password: string; confirm: string }) {
  const r = z
    .object({
      name: z.string().trim().min(1, 'Tell us what to call you.').max(40),
      email: emailSchema,
      password: passwordSchema,
      confirm: z.string(),
    })
    .refine((x) => x.password === x.confirm, { path: ['confirm'], message: 'Passwords don’t match.' })
    .safeParse(v);
  return r.success ? ({ ok: true, data: r.data } as const) : ({ ok: false, errors: collect<'name' | 'email' | 'password' | 'confirm'>(r.error) } as const);
}

export function validateSignIn(v: { email: string; password: string }) {
  const r = z.object({ email: emailSchema, password: z.string().min(1, 'Enter your password.') }).safeParse(v);
  return r.success ? ({ ok: true, data: r.data } as const) : ({ ok: false, errors: collect<'email' | 'password'>(r.error) } as const);
}
