/**
 * WalletStore schema guard: parses the raw card-wallet string and checks that
 * it is a valid version-1 document. Pure: no storage, DOM or routing.
 *
 * This checks the stored shape (REQ-044, REQ-045, REQ-052). Field-level form
 * validation with user-facing messages lives in the card-rules validators.
 */
import {
  CARD_TYPES,
  PAYMENT_KINDS,
  PAYMENT_NETWORKS,
  WALLET_VERSION,
  emptyWallet,
  type Card,
  type WalletStore,
} from './types';

export type UnreadableReason =
  | 'invalid-json'
  | 'schema'
  | 'unknown-card-type'
  | 'unsupported-version';

export type ParseWalletResult =
  | { ok: true; wallet: WalletStore }
  | { ok: false; reason: UnreadableReason };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_8601_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const LAST4_RE = /^\d{4}$/;

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isOptionalString(value: unknown): boolean {
  return value === undefined || value === null || typeof value === 'string';
}

function isAbsent(value: unknown): boolean {
  return value === undefined || value === null;
}

function isIsoTimestamp(value: unknown): boolean {
  return isString(value) && ISO_8601_RE.test(value) && !Number.isNaN(Date.parse(value));
}

function isInteger(value: unknown, min: number, max: number): boolean {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}

const PAYMENT_ONLY = ['kind', 'network', 'last4', 'expiryMonth', 'expiryYear', 'nameOnCard'];
const LOYALTY_ONLY = ['loyaltyNumber'];

/** Returns null when the card is valid, otherwise the reason it is not. */
export function checkStoredCard(value: unknown): UnreadableReason | null {
  if (!isObject(value)) return 'schema';
  if (!CARD_TYPES.includes(value.type as Card['type'])) return 'unknown-card-type';

  const baseOk =
    isString(value.id) &&
    UUID_RE.test(value.id) &&
    isString(value.nickname) &&
    isString(value.issuer) &&
    isString(value.colour) &&
    isOptionalString(value.note) &&
    isIsoTimestamp(value.createdAt) &&
    isIsoTimestamp(value.updatedAt);
  if (!baseOk) return 'schema';

  if (value.type === 'payment') {
    const ok =
      PAYMENT_KINDS.includes(value.kind as never) &&
      PAYMENT_NETWORKS.includes(value.network as never) &&
      isString(value.last4) &&
      LAST4_RE.test(value.last4) &&
      isInteger(value.expiryMonth, 1, 12) &&
      isInteger(value.expiryYear, 1000, 9999) &&
      isOptionalString(value.nameOnCard) &&
      LOYALTY_ONLY.every((key) => isAbsent(value[key]));
    return ok ? null : 'schema';
  }

  const ok =
    isString(value.loyaltyNumber) && PAYMENT_ONLY.every((key) => isAbsent(value[key]));
  return ok ? null : 'schema';
}

/**
 * Parses the raw value of the card-wallet key. `null` (key absent) is an empty
 * version-1 wallet. Anything else must be a valid version-1 document.
 */
export function parseWalletStore(raw: string | null): ParseWalletResult {
  if (raw === null) return { ok: true, wallet: emptyWallet() };

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'invalid-json' };
  }

  if (!isObject(data)) return { ok: false, reason: 'schema' };
  if (data.version !== WALLET_VERSION) {
    return {
      ok: false,
      reason: typeof data.version === 'number' ? 'unsupported-version' : 'schema',
    };
  }
  if (!Array.isArray(data.cards)) return { ok: false, reason: 'schema' };

  const seen = new Set<string>();
  for (const card of data.cards) {
    const reason = checkStoredCard(card);
    if (reason) return { ok: false, reason };
    const id = (card as Card).id;
    if (seen.has(id)) return { ok: false, reason: 'schema' };
    seen.add(id);
  }

  return { ok: true, wallet: { version: WALLET_VERSION, cards: data.cards as Card[] } };
}
