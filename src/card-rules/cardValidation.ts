/**
 * Field validators for a card's editable fields, with the user-facing
 * messages from the field table. Shared by the form (blur and save) and the
 * repository (before every write). Pure: no storage, DOM or routing.
 */
import {
  CARD_TYPES,
  PAYMENT_KINDS,
  PAYMENT_NETWORKS,
  type CardType,
  type LoyaltyCard,
  type PaymentCard,
  type PaymentKind,
  type PaymentNetwork,
} from './types';

/** The six colour presets; the first is the default. */
export const COLOUR_PRESETS = ['slate', 'blue', 'green', 'amber', 'rose', 'violet'] as const;
export const DEFAULT_COLOUR: string = COLOUR_PRESETS[0];

export const FIELD_MESSAGES = {
  type: 'Choose a card type',
  typeLocked: 'The card type cannot be changed',
  nickname: 'Enter a nickname of up to 30 characters',
  issuer: 'Enter the bank or store name',
  note: 'Use up to 200 characters',
  kind: 'Choose credit or debit',
  network: 'Choose a card network',
  last4: 'Enter only the last 4 digits',
  expiry: 'Enter expiry as MM/YY',
  nameOnCard: 'Use up to 40 characters',
  loyaltyNumber: 'Enter a valid loyalty number',
} as const;

/**
 * Unvalidated card values, as sent by the form or the API. Every field is
 * optional and loosely typed; a stored Card is also a valid CardInput.
 */
export interface CardInput {
  type?: CardType | string | null;
  nickname?: string | null;
  issuer?: string | null;
  colour?: string | null;
  note?: string | null;
  kind?: PaymentKind | string | null;
  network?: PaymentNetwork | string | null;
  last4?: string | null;
  expiryMonth?: number | null;
  expiryYear?: number | null;
  nameOnCard?: string | null;
  loyaltyNumber?: string | null;
}

/** Field keys that can carry an error. Expiry month and year share `expiry`. */
export type CardField =
  | 'type'
  | 'nickname'
  | 'issuer'
  | 'note'
  | 'kind'
  | 'network'
  | 'last4'
  | 'expiry'
  | 'nameOnCard'
  | 'loyaltyNumber';

export type FieldErrors = Partial<Record<CardField, string>>;

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** A validated card without the fields the repository assigns. */
export type CardFields = DistributiveOmit<PaymentCard | LoyaltyCard, 'id' | 'createdAt' | 'updatedAt'>;

export type ValidateCardResult =
  | { ok: true; card: CardFields }
  | { ok: false; errors: FieldErrors };

const LAST4_RE = /^\d{4}$/;
const LOYALTY_NUMBER_RE = /^[A-Za-z0-9 -]{4,30}$/;
const EXPIRY_RE = /^(\d{2})\s*\/\s*(\d{2})$/;

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function optionalText(value: unknown): string | null {
  const trimmed = text(value);
  return trimmed === '' ? null : trimmed;
}

export function isCardType(value: unknown): value is CardType {
  return CARD_TYPES.includes(value as CardType);
}

// --- Per-field validators: return the error message, or null when valid. ---

export function validateNickname(value: unknown): string | null {
  const v = text(value);
  return v.length >= 1 && v.length <= 30 ? null : FIELD_MESSAGES.nickname;
}

export function validateIssuer(value: unknown): string | null {
  const v = text(value);
  return v.length >= 1 && v.length <= 40 ? null : FIELD_MESSAGES.issuer;
}

export function validateNote(value: unknown): string | null {
  return text(value).length <= 200 ? null : FIELD_MESSAGES.note;
}

export function validateKind(value: unknown): string | null {
  return PAYMENT_KINDS.includes(value as PaymentKind) ? null : FIELD_MESSAGES.kind;
}

export function validateNetwork(value: unknown): string | null {
  return PAYMENT_NETWORKS.includes(value as PaymentNetwork) ? null : FIELD_MESSAGES.network;
}

/** Exactly 4 digits. Longer input is rejected, never truncated. */
export function validateLast4(value: unknown): string | null {
  return LAST4_RE.test(text(value)) ? null : FIELD_MESSAGES.last4;
}

export function validateExpiryParts(month: unknown, year: unknown): string | null {
  const ok =
    Number.isInteger(month) &&
    (month as number) >= 1 &&
    (month as number) <= 12 &&
    Number.isInteger(year) &&
    (year as number) >= 1000 &&
    (year as number) <= 9999;
  return ok ? null : FIELD_MESSAGES.expiry;
}

/** Parses MM/YY into month 1-12 and a four-digit year (YY -> 20YY). Past years are accepted. */
export function parseExpiry(
  value: string,
): { ok: true; expiryMonth: number; expiryYear: number } | { ok: false; message: string } {
  const match = EXPIRY_RE.exec(value.trim());
  const month = match ? Number(match[1]) : NaN;
  if (!match || month < 1 || month > 12) return { ok: false, message: FIELD_MESSAGES.expiry };
  return { ok: true, expiryMonth: month, expiryYear: 2000 + Number(match[2]) };
}

export function validateNameOnCard(value: unknown): string | null {
  return text(value).length <= 40 ? null : FIELD_MESSAGES.nameOnCard;
}

/** 4-30 letters, digits, spaces or hyphens. */
export function validateLoyaltyNumber(value: unknown): string | null {
  return LOYALTY_NUMBER_RE.test(text(value)) ? null : FIELD_MESSAGES.loyaltyNumber;
}

// --- Whole-card operations. ---

/**
 * Keeps only the fields that apply to the card's type, so fields for the other
 * type are neither validated nor stored.
 */
export function stripForType(input: CardInput): CardInput {
  const base: CardInput = {
    type: input.type,
    nickname: input.nickname,
    issuer: input.issuer,
    colour: input.colour,
    note: input.note,
  };
  if (input.type === 'payment') {
    return {
      ...base,
      kind: input.kind,
      network: input.network,
      last4: input.last4,
      expiryMonth: input.expiryMonth,
      expiryYear: input.expiryYear,
      nameOnCard: input.nameOnCard,
    };
  }
  if (input.type === 'loyalty') return { ...base, loyaltyNumber: input.loyaltyNumber };
  return base;
}

/**
 * Strips other-type fields, trims, and validates. On success returns the
 * normalised fields ready to store: empty optional fields become null and an
 * empty colour becomes the first preset (an unknown colour key is kept as-is).
 */
export function validateCard(raw: CardInput): ValidateCardResult {
  const input = stripForType(raw);
  if (!isCardType(input.type)) return { ok: false, errors: { type: FIELD_MESSAGES.type } };

  const errors: FieldErrors = {};
  const check = (field: CardField, message: string | null) => {
    if (message) errors[field] = message;
  };

  check('nickname', validateNickname(input.nickname));
  check('issuer', validateIssuer(input.issuer));
  check('note', validateNote(input.note));

  const base = {
    nickname: text(input.nickname),
    issuer: text(input.issuer),
    colour: optionalText(input.colour) ?? DEFAULT_COLOUR,
    note: optionalText(input.note),
  };

  if (input.type === 'payment') {
    check('kind', validateKind(input.kind));
    check('network', validateNetwork(input.network));
    check('last4', validateLast4(input.last4));
    check('expiry', validateExpiryParts(input.expiryMonth, input.expiryYear));
    check('nameOnCard', validateNameOnCard(input.nameOnCard));
    if (Object.keys(errors).length > 0) return { ok: false, errors };
    return {
      ok: true,
      card: {
        type: 'payment',
        ...base,
        kind: input.kind as PaymentKind,
        network: input.network as PaymentNetwork,
        last4: text(input.last4),
        expiryMonth: input.expiryMonth as number,
        expiryYear: input.expiryYear as number,
        nameOnCard: optionalText(input.nameOnCard),
      },
    };
  }

  check('loyaltyNumber', validateLoyaltyNumber(input.loyaltyNumber));
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    card: { type: 'loyalty', ...base, loyaltyNumber: text(input.loyaltyNumber) },
  };
}
