/**
 * In-memory WalletStorage for tests and component tests. Can simulate blocked
 * reads and blocked/full writes.
 */
import type { StorageErrorName, WalletStorage } from './storage';

export interface MemoryStorageOptions {
  /** Initial raw value under card-wallet (null = key absent). */
  initial?: string | null;
  /** Make every read fail with this error. */
  readError?: StorageErrorName;
  /** Make every write fail with this error. */
  writeError?: StorageErrorName;
}

export interface MemoryWalletStorage extends WalletStorage {
  /** Current raw value, bypassing simulated failures. */
  peek(): string | null;
  /** Number of successful writes. */
  readonly writes: number;
  readError: StorageErrorName | undefined;
  writeError: StorageErrorName | undefined;
}

export function createMemoryStorageAdapter(
  options: MemoryStorageOptions = {},
): MemoryWalletStorage {
  let value: string | null = options.initial ?? null;
  let writes = 0;

  return {
    readError: options.readError,
    writeError: options.writeError,
    get writes() {
      return writes;
    },
    peek: () => value,
    read() {
      if (this.readError) return { ok: false, error: this.readError };
      return { ok: true, value };
    },
    write(next) {
      if (this.writeError) return { ok: false, error: this.writeError };
      value = next;
      writes += 1;
      return { ok: true };
    },
  };
}
