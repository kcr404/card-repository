import type { Card, LoyaltyCard, PaymentCard, WalletStore } from '../card-rules';

let counter = 0;

/** Deterministic UUIDs for fixtures. */
export function uuid(n = ++counter): string {
  return `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
}

export function paymentCard(overrides: Partial<PaymentCard> = {}): PaymentCard {
  return {
    id: uuid(),
    type: 'payment',
    nickname: 'Daily card',
    issuer: 'Acme Bank',
    colour: 'slate',
    note: null,
    kind: 'debit',
    network: 'visa',
    last4: '0123',
    expiryMonth: 9,
    expiryYear: 2028,
    nameOnCard: null,
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    ...overrides,
  };
}

export function loyaltyCard(overrides: Partial<LoyaltyCard> = {}): LoyaltyCard {
  return {
    id: uuid(),
    type: 'loyalty',
    nickname: 'Coffee',
    issuer: 'Bean Shop',
    colour: 'green',
    loyaltyNumber: 'CAR-1001',
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    ...overrides,
  };
}

export function walletJson(cards: Card[], extra: Partial<WalletStore> = {}): string {
  return JSON.stringify({ version: 1, cards, ...extra });
}
