/**
 * The single storage module (card-repository). Screens call this async
 * interface; it is the only thing that reads or writes the card-wallet
 * document, so a future API can replace it without touching the screens.
 *
 * Every write is a fresh read-modify-write of the whole document: read with
 * loadWallet, refuse on unreadable (409) or blocked (507) data, apply the
 * change, then one storage.write of the full JSON. Success is returned only
 * after that write returned ok.
 */
import {
  FIELD_MESSAGES,
  emptyWallet,
  findDuplicate,
  validateCard,
  type Card,
  type CardInput,
  type WalletStore,
} from '../card-rules';
import { loadWallet } from './loadWallet';
import type {
  CreateCardResult,
  DeleteCardResult,
  FindDuplicateCardResult,
  GetCardResult,
  ListCardsResult,
  ResetWalletResult,
  StorageFailedResult,
  UnreadableResult,
  UpdateCardResult,
} from './results';
import type { WalletStorage } from './storage';

export interface CardRepository {
  /** GET /cards: every card, newest first, or 409 when the wallet is unreadable. */
  listCards(): Promise<ListCardsResult>;
  /** GET /cards/{id}: one card, 404 for an unknown id, 409 when unreadable. */
  getCard(id: string): Promise<GetCardResult>;
  /**
   * POST /cards/duplicates: 200 with the first stored card (newest first) of
   * the same type matching the candidate's normalised issuer and digits, 204
   * when none matches, 409 when unreadable. Never writes.
   */
  findDuplicateCard(candidate: CardInput & { id?: string }): Promise<FindDuplicateCardResult>;
  /** POST /cards: validate, assign id and timestamps, write. 201 | 400 | 409 | 507. */
  createCard(input: CardInput): Promise<CreateCardResult>;
  /** PUT /cards/{id}: replace editable fields, keep type and createdAt. 200 | 400 | 404 | 409 | 507. */
  updateCard(id: string, input: CardInput): Promise<UpdateCardResult>;
  /** DELETE /cards/{id}: remove permanently. 204 | 404 | 409 | 507. */
  deleteCard(id: string): Promise<DeleteCardResult>;
  /** POST /wallet/reset: overwrite with an empty version-1 wallet. 200 | 507. */
  resetWallet(): Promise<ResetWalletResult>;
}

export interface CardRepositoryOptions {
  /** Current time; defaults to `new Date()`. */
  now?: () => Date;
  /** New card id; defaults to `crypto.randomUUID()`. */
  randomId?: () => string;
  /**
   * Called once, after the first successful card save of this repository
   * (used to call navigator.storage.persist()). Must not throw.
   */
  requestPersistence?: () => void;
}

/** createdAt descending; ties broken by id ascending, so edits never move a card. */
export function compareNewestFirst(a: Card, b: Card): number {
  const diff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
  if (diff !== 0) return diff;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

type WritableWallet =
  | { ok: true; wallet: WalletStore }
  | { ok: false; result: UnreadableResult | StorageFailedResult };

/**
 * Fresh read before a write. A blocked read is refused with 507: writing an
 * empty stand-in wallet could overwrite cards we could not see.
 */
function loadForWrite(storage: WalletStorage): WritableWallet {
  const loaded = loadWallet(storage);
  if (loaded.kind === 'unreadable') {
    return { ok: false, result: { status: 409, reason: loaded.reason } };
  }
  if (loaded.kind === 'blocked') {
    return { ok: false, result: { status: 507, error: loaded.error } };
  }
  return { ok: true, wallet: loaded.wallet };
}

/** One write of the whole document. */
function saveWallet(storage: WalletStorage, wallet: WalletStore): StorageFailedResult | null {
  const written = storage.write(JSON.stringify(wallet));
  return written.ok ? null : { status: 507, error: written.error };
}

export function createCardRepository(
  storage: WalletStorage,
  options: CardRepositoryOptions = {},
): CardRepository {
  const now = options.now ?? (() => new Date());
  const randomId = options.randomId ?? (() => globalThis.crypto.randomUUID());
  let persistenceRequested = false;

  function afterSave() {
    if (persistenceRequested || !options.requestPersistence) return;
    persistenceRequested = true;
    options.requestPersistence();
  }

  return {
    async listCards() {
      const loaded = loadWallet(storage);
      if (loaded.kind === 'unreadable') return { status: 409, reason: loaded.reason };
      return {
        status: 200,
        cards: [...loaded.wallet.cards].sort(compareNewestFirst),
        storageAvailable: loaded.kind === 'ok',
      };
    },

    async getCard(id) {
      const loaded = loadWallet(storage);
      if (loaded.kind === 'unreadable') return { status: 409, reason: loaded.reason };
      const card = loaded.wallet.cards.find((c) => c.id === id);
      return card ? { status: 200, card } : { status: 404 };
    },

    async findDuplicateCard(candidate) {
      const loaded = loadWallet(storage);
      if (loaded.kind === 'unreadable') return { status: 409, reason: loaded.reason };
      const sorted = [...loaded.wallet.cards].sort(compareNewestFirst);
      const match = findDuplicate(candidate, sorted);
      return match ? { status: 200, card: match } : { status: 204 };
    },

    async createCard(input) {
      const valid = validateCard(input);
      if (!valid.ok) return { status: 400, errors: valid.errors };

      const loaded = loadForWrite(storage);
      if (!loaded.ok) return loaded.result;

      const timestamp = now().toISOString();
      const card = {
        id: randomId(),
        ...valid.card,
        createdAt: timestamp,
        updatedAt: timestamp,
      } as Card;
      const failed = saveWallet(storage, {
        ...loaded.wallet,
        cards: [...loaded.wallet.cards, card],
      });
      if (failed) return failed;

      afterSave();
      return { status: 201, card };
    },

    async updateCard(id, input) {
      const loaded = loadForWrite(storage);
      if (!loaded.ok) return loaded.result;

      const cards = loaded.wallet.cards;
      const index = cards.findIndex((c) => c.id === id);
      const existing = cards[index];
      if (!existing) return { status: 404 };

      if (input.type !== existing.type) {
        return { status: 400, errors: { type: FIELD_MESSAGES.typeLocked } };
      }
      const valid = validateCard(input);
      if (!valid.ok) return { status: 400, errors: valid.errors };

      const card = {
        ...valid.card,
        id: existing.id,
        type: existing.type,
        createdAt: existing.createdAt,
        updatedAt: now().toISOString(),
      } as Card;
      const next = [...cards];
      next[index] = card;
      const failed = saveWallet(storage, { ...loaded.wallet, cards: next });
      if (failed) return failed;

      afterSave();
      return { status: 200, card };
    },

    async deleteCard(id) {
      const loaded = loadForWrite(storage);
      if (!loaded.ok) return loaded.result;

      const cards = loaded.wallet.cards;
      if (!cards.some((c) => c.id === id)) return { status: 404 };

      const failed = saveWallet(storage, {
        ...loaded.wallet,
        cards: cards.filter((c) => c.id !== id),
      });
      return failed ?? { status: 204 };
    },

    async resetWallet() {
      // No read: reset is the one write allowed over unreadable data.
      const wallet = emptyWallet();
      const failed = saveWallet(storage, wallet);
      return failed ?? { status: 200, wallet };
    },
  };
}
