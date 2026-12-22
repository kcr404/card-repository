/**
 * One fresh read of card-wallet, parsed and checked. Shared by every
 * operation (reads now, writes re-use it for their fresh read before setItem).
 * Never writes and never throws.
 */
import { emptyWallet, parseWalletStore, type UnreadableReason, type WalletStore } from '../card-rules';
import type { StorageErrorName, WalletStorage } from './storage';

export type LoadWalletResult =
  /** Valid version-1 document, or the key is absent. */
  | { kind: 'ok'; wallet: WalletStore }
  /** Read access threw: an empty in-memory wallet stands in. */
  | { kind: 'blocked'; wallet: WalletStore; error: StorageErrorName }
  /** Stored value is unreadable; it must be left untouched. */
  | { kind: 'unreadable'; reason: UnreadableReason };

export function loadWallet(storage: WalletStorage): LoadWalletResult {
  const read = storage.read();
  if (!read.ok) return { kind: 'blocked', wallet: emptyWallet(), error: read.error };

  const parsed = parseWalletStore(read.value);
  if (!parsed.ok) return { kind: 'unreadable', reason: parsed.reason };
  return { kind: 'ok', wallet: parsed.wallet };
}
