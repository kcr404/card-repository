/**
 * Typed results that mirror the HTTP statuses of the card-repository
 * contract. The status codes are notional until a real API replaces the
 * localStorage adapter.
 */
import type { Card, UnreadableReason } from '../card-rules';

/** 409: the stored wallet is unreadable or has a newer version. Nothing was changed. */
export interface UnreadableResult {
  status: 409;
  reason: UnreadableReason;
}

/** 404: no card has this id. */
export interface NotFoundResult {
  status: 404;
}

export interface ListCardsOk {
  status: 200;
  /** Every card, newest createdAt first (ties broken by id). */
  cards: Card[];
  /**
   * false when localStorage could not be read (blocked). The list is an empty
   * in-memory wallet and saves will fail.
   */
  storageAvailable: boolean;
}

export type ListCardsResult = ListCardsOk | UnreadableResult;

export interface GetCardOk {
  status: 200;
  card: Card;
}

export type GetCardResult = GetCardOk | NotFoundResult | UnreadableResult;
