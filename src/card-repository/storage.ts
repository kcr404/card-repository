/**
 * Storage port used by the card repository. Adapters never throw: every
 * access is wrapped and comes back as a typed result.
 */

/** The single app key in localStorage. */
export const STORAGE_KEY = 'card-wallet';

export type StorageErrorName = 'SecurityError' | 'QuotaExceededError' | 'UnknownError';

export type StorageReadResult =
  | { ok: true; value: string | null }
  | { ok: false; error: StorageErrorName };

export type StorageWriteResult = { ok: true } | { ok: false; error: StorageErrorName };

export interface WalletStorage {
  /** Raw value under STORAGE_KEY, or null when the key is absent. */
  read(): StorageReadResult;
  /** Writes the raw value under STORAGE_KEY, replacing the whole document. */
  write(value: string): StorageWriteResult;
}

export function toStorageErrorName(error: unknown): StorageErrorName {
  const name = (error as { name?: unknown } | null)?.name;
  if (name === 'SecurityError' || name === 'QuotaExceededError') return name;
  // Older Firefox reports a full store as NS_ERROR_DOM_QUOTA_REACHED.
  if (name === 'NS_ERROR_DOM_QUOTA_REACHED') return 'QuotaExceededError';
  return 'UnknownError';
}
