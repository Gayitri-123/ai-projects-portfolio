import * as Crypto from 'expo-crypto';

/** Random UUID for new records — valid as a Postgres uuid, so local data can move to Supabase. */
export function newId(): string {
  return Crypto.randomUUID();
}

/**
 * A fresh id for one transaction submission. Generate it once per form
 * session and reuse it if the same submission is retried — that's what lets
 * the transaction service recognise a duplicate Save.
 */
export const newTransactionId = newId;
