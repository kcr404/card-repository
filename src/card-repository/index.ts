import { createCardRepository, type CardRepository } from './cardRepository';
import { createLocalStorageAdapter } from './localStorageAdapter';
import { createMemoryStorageAdapter, type MemoryStorageOptions } from './memoryStorageAdapter';

export * from './cardRepository';
export * from './results';
export * from './storage';
export { loadWallet, type LoadWalletResult } from './loadWallet';
export { createLocalStorageAdapter } from './localStorageAdapter';
export {
  createMemoryStorageAdapter,
  type MemoryStorageOptions,
  type MemoryWalletStorage,
} from './memoryStorageAdapter';

/** The production repository, backed by this origin's localStorage. */
export function createLocalCardRepository(): CardRepository {
  return createCardRepository(createLocalStorageAdapter());
}

/** An in-memory repository for tests; nothing touches browser storage. */
export function createInMemoryCardRepository(options?: MemoryStorageOptions): CardRepository {
  return createCardRepository(createMemoryStorageAdapter(options));
}
