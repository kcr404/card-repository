/**
 * The only file in the app that touches browser storage (enforced by ESLint).
 * Every access, including reading the `localStorage` property itself (which
 * throws SecurityError when storage is blocked), is wrapped in try/catch.
 */
import { STORAGE_KEY, toStorageErrorName, type WalletStorage } from './storage';

function getStorage(): Storage {
  // Accessing the property can throw in blocked/sandboxed contexts.
  const storage = globalThis.localStorage;
  if (!storage) {
    const error = new Error('localStorage is not available');
    error.name = 'SecurityError';
    throw error;
  }
  return storage;
}

export function createLocalStorageAdapter(): WalletStorage {
  return {
    read() {
      try {
        return { ok: true, value: getStorage().getItem(STORAGE_KEY) };
      } catch (error) {
        return { ok: false, error: toStorageErrorName(error) };
      }
    },
    write(value) {
      try {
        getStorage().setItem(STORAGE_KEY, value);
        return { ok: true };
      } catch (error) {
        return { ok: false, error: toStorageErrorName(error) };
      }
    },
  };
}
