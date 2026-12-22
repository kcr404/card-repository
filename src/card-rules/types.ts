/**
 * Card data model (stored JSON shape). Field names are the camelCase JSON keys
 * written to localStorage; the API contract lists the same fields in
 * snake_case (expiry_month -> expiryMonth, created_at -> createdAt, ...).
 */

export type CardType = 'payment' | 'loyalty';
export type PaymentKind = 'credit' | 'debit';
export type PaymentNetwork = 'visa' | 'mastercard' | 'rupay' | 'amex' | 'other';

export const CARD_TYPES: readonly CardType[] = ['payment', 'loyalty'];
export const PAYMENT_KINDS: readonly PaymentKind[] = ['credit', 'debit'];
export const PAYMENT_NETWORKS: readonly PaymentNetwork[] = [
  'visa',
  'mastercard',
  'rupay',
  'amex',
  'other',
];

export interface BaseCard {
  /** UUID assigned by the repository on create. */
  id: string;
  type: CardType;
  nickname: string;
  issuer: string;
  colour: string;
  note?: string | null;
  /** ISO 8601, set on create, never changed. List sort key (descending). */
  createdAt: string;
  /** ISO 8601, set on create and on every successful edit. */
  updatedAt: string;
}

export interface PaymentCard extends BaseCard {
  type: 'payment';
  kind: PaymentKind;
  network: PaymentNetwork;
  /** Exactly 4 digits, kept as a string so leading zeros survive. */
  last4: string;
  /** 1-12 */
  expiryMonth: number;
  /** Four digits. */
  expiryYear: number;
  nameOnCard?: string | null;
}

export interface LoyaltyCard extends BaseCard {
  type: 'loyalty';
  loyaltyNumber: string;
}

export type Card = PaymentCard | LoyaltyCard;

export const WALLET_VERSION = 1;

export interface WalletStore {
  version: typeof WALLET_VERSION;
  cards: Card[];
}

export function emptyWallet(): WalletStore {
  return { version: WALLET_VERSION, cards: [] };
}
