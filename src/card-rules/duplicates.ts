/**
 * Duplicate matching (FR-9): same type plus normalised issuer plus normalised
 * digits. Payment cards compare last4; loyalty cards compare the loyalty
 * number with spaces and hyphens removed, case-folded. Pure.
 */
import type { CardInput } from './cardValidation';
import type { Card } from './types';

/** Trimmed and case-folded. */
export function normaliseIssuer(issuer: unknown): string {
  return typeof issuer === 'string' ? issuer.trim().toLowerCase() : '';
}

/** Spaces and hyphens removed, case-folded. */
export function normaliseLoyaltyNumber(value: unknown): string {
  return typeof value === 'string' ? value.replace(/[\s-]/g, '').toLowerCase() : '';
}

/** True when `stored` would be reported as a duplicate of `candidate`. */
export function isDuplicateCard(candidate: CardInput, stored: Card): boolean {
  if (candidate.type !== stored.type) return false;
  const issuer = normaliseIssuer(candidate.issuer);
  if (issuer === '' || issuer !== normaliseIssuer(stored.issuer)) return false;

  if (stored.type === 'payment') {
    const last4 = typeof candidate.last4 === 'string' ? candidate.last4.trim() : '';
    return last4 !== '' && last4 === stored.last4;
  }
  const number = normaliseLoyaltyNumber(candidate.loyaltyNumber);
  return number !== '' && number === normaliseLoyaltyNumber(stored.loyaltyNumber);
}

/**
 * The first stored card (in the given order) that duplicates the candidate.
 * A stored card with the candidate's own id is never its duplicate.
 */
export function findDuplicate(
  candidate: CardInput & { id?: string },
  cards: readonly Card[],
): Card | undefined {
  return cards.find((card) => card.id !== candidate.id && isDuplicateCard(candidate, card));
}
