import { daysBetween } from '@/lib/dates';
import type { ISODate, Minor, Transaction, TransactionType } from '@/models/types';

const words = (s: string) => new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2));

/**
 * Existing transactions that look like the same purchase: same type and
 * exact amount, within a day, and (when both have one) a shared word in the
 * description. Used to warn — never to block — before saving a scanned
 * receipt, because scanning the same receipt twice is an easy mistake.
 */
export function findPossibleDuplicates(txs: readonly Transaction[], candidate: { type: TransactionType; amount: Minor; date: ISODate; description: string }): Transaction[] {
  const cw = words(candidate.description);
  return txs.filter((t) => {
    if (t.type !== candidate.type || t.amount !== candidate.amount) return false;
    if (Math.abs(daysBetween(t.date, candidate.date)) > 1) return false;
    const tw = words(t.description);
    if (!cw.size || !tw.size) return true;
    return [...cw].some((w) => tw.has(w));
  });
}
