/**
 * Typed results that mirror the HTTP statuses of the card-repository
 * contract. The status codes are notional until a real API replaces the
 * localStorage adapter.
 */
import type { Card, FieldErrors, UnreadableReason, WalletStore } from '../card-rules';
import type { StorageErrorName } from './storage';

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

/** 400: a field fails validation (or, on update, the type differs from the stored type). */
export interface ValidationFailedResult {
  status: 400;
  /** Field key -> user-facing message from the field table. */
  errors: FieldErrors;
}

/**
 * 507: storage is full or blocked (setItem threw, or the fresh read before
 * the write was blocked). Nothing was written; the stored value is unchanged.
 */
export interface StorageFailedResult {
  status: 507;
  error: StorageErrorName;
}

/** POST /cards/duplicates */
export type FindDuplicateCardResult =
  | { status: 200; card: Card }
  | { status: 204 }
  | UnreadableResult;

/** POST /cards */
export type CreateCardResult =
  | { status: 201; card: Card }
  | ValidationFailedResult
  | UnreadableResult
  | StorageFailedResult;

/** PUT /cards/{id} */
export type UpdateCardResult =
  | { status: 200; card: Card }
  | ValidationFailedResult
  | NotFoundResult
  | UnreadableResult
  | StorageFailedResult;

/** DELETE /cards/{id} */
export type DeleteCardResult =
  | { status: 204 }
  | NotFoundResult
  | UnreadableResult
  | StorageFailedResult;

/** POST /wallet/reset */
export type ResetWalletResult = { status: 200; wallet: WalletStore } | StorageFailedResult;
