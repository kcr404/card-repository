import {
  createCardRepository,
  type CardRepository,
  type CardRepositoryOptions,
} from './cardRepository';
import { createLocalStorageAdapter } from './localStorageAdapter';
import { createMemoryStorageAdapter, type MemoryStorageOptions } from './memoryStorageAdapter';
import { requestPersistentStorage } from './persistence';

export * from './cardRepository';
export * from './results';
export * from './storage';
export { loadWallet, type LoadWalletResult } from './loadWallet';
export { createLocalStorageAdapter } from './localStorageAdapter';
export { requestPersistentStorage } from './persistence';
export {
  createMemoryStorageAdapter,
  type MemoryStorageOptions,
  type MemoryWalletStorage,
} from './memoryStorageAdapter';

/**
 * The production repository, backed by this origin's localStorage. Calls
 * navigator.storage.persist() after the first successful save.
 */
export function createLocalCardRepository(options: CardRepositoryOptions = {}): CardRepository {
  return createCardRepository(createLocalStorageAdapter(), {
    requestPersistence: requestPersistentStorage,
    ...options,
  });
}

/** An in-memory repository for tests; nothing touches browser storage. */
export function createInMemoryCardRepository(
  options?: MemoryStorageOptions & CardRepositoryOptions,
): CardRepository {
  return createCardRepository(createMemoryStorageAdapter(options), options);
}
