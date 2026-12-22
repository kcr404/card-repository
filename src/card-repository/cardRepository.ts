/**
 * The single storage module (card-repository). Screens call this async
 * interface; it is the only thing that reads or writes the card-wallet
 * document, so a future API can replace it without touching the screens.
 */
import type { Card } from '../card-rules';
import { loadWallet } from './loadWallet';
import type { GetCardResult, ListCardsResult } from './results';
import type { WalletStorage } from './storage';

export interface CardRepository {
  /** GET /cards: every card, newest first, or 409 when the wallet is unreadable. */
  listCards(): Promise<ListCardsResult>;
  /** GET /cards/{id}: one card, 404 for an unknown id, 409 when unreadable. */
  getCard(id: string): Promise<GetCardResult>;
}

/** createdAt descending; ties broken by id ascending, so edits never move a card. */
export function compareNewestFirst(a: Card, b: Card): number {
  const diff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
  if (diff !== 0) return diff;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function createCardRepository(storage: WalletStorage): CardRepository {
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
  };
}
