import { loyaltyCard, paymentCard } from '../test/fixtures';
import {
  DEFAULT_COLOUR,
  FIELD_MESSAGES,
  parseExpiry,
  stripForType,
  validateCard,
  validateLast4,
  validateLoyaltyNumber,
  type CardInput,
} from './cardValidation';
import { findDuplicate, isDuplicateCard } from './duplicates';

const payment: CardInput = {
  type: 'payment',
  nickname: '  Travel  ',
  issuer: ' Acme Bank ',
  colour: 'blue',
  note: '',
  kind: 'credit',
  network: 'visa',
  last4: '0042',
  expiryMonth: 3,
  expiryYear: 2027,
  nameOnCard: '',
};

const loyalty: CardInput = {
  type: 'loyalty',
  nickname: 'Coffee',
  issuer: 'Bean Shop',
  loyaltyNumber: 'CAR-1001',
};

describe('validateCard', () => {
  it('trims a valid payment card and nulls empty optional fields', () => {
    expect(validateCard(payment)).toEqual({
      ok: true,
      card: {
        type: 'payment',
        nickname: 'Travel',
        issuer: 'Acme Bank',
        colour: 'blue',
        note: null,
        kind: 'credit',
        network: 'visa',
        last4: '0042',
        expiryMonth: 3,
        expiryYear: 2027,
        nameOnCard: null,
      },
    });
  });

  it('keeps leading zeros in last4', () => {
    const result = validateCard(payment);
    expect(result.ok && result.card.type === 'payment' && result.card.last4).toBe('0042');
  });

  it.each(['123', '12345', '12a4', '1234567812345678', ''])('rejects last4 %j', (value) => {
    expect(validateLast4(value)).toBe(FIELD_MESSAGES.last4);
    expect(validateCard({ ...payment, last4: value })).toEqual({
      ok: false,
      errors: { last4: FIELD_MESSAGES.last4 },
    });
  });

  it('reports every failing field with its message', () => {
    const result = validateCard({ type: 'payment', nickname: 'x'.repeat(31), note: 'n'.repeat(201) });
    expect(result).toEqual({
      ok: false,
      errors: {
        nickname: FIELD_MESSAGES.nickname,
        issuer: FIELD_MESSAGES.issuer,
        note: FIELD_MESSAGES.note,
        kind: FIELD_MESSAGES.kind,
        network: FIELD_MESSAGES.network,
        last4: FIELD_MESSAGES.last4,
        expiry: FIELD_MESSAGES.expiry,
      },
    });
  });

  it('rejects an unknown or missing type', () => {
    expect(validateCard({ ...loyalty, type: 'gift' })).toEqual({
      ok: false,
      errors: { type: FIELD_MESSAGES.type },
    });
  });

  it('strips and ignores fields of the other type', () => {
    const input = { ...loyalty, last4: 'bad', kind: 'nope', expiryMonth: 99 };
    expect(stripForType(input)).not.toHaveProperty('last4');
    const result = validateCard(input);
    expect(result).toEqual({
      ok: true,
      card: {
        type: 'loyalty',
        nickname: 'Coffee',
        issuer: 'Bean Shop',
        colour: DEFAULT_COLOUR,
        note: null,
        loyaltyNumber: 'CAR-1001',
      },
    });
    expect(result.ok && Object.keys(result.card)).not.toContain('last4');
  });

  it('keeps an unknown colour key as-is and defaults an empty one', () => {
    const ok = validateCard({ ...loyalty, colour: '#10B981' });
    expect(ok.ok && ok.card.colour).toBe('#10B981');
  });

  it.each([
    ['abcd', true],
    ['ABC-123 45', true],
    ['x'.repeat(30), true],
    ['abc', false],
    ['abcd_1', false],
    ['x'.repeat(31), false],
  ])('loyalty number %j valid=%s', (value, valid) => {
    expect(validateLoyaltyNumber(value) === null).toBe(valid);
  });

  it('accepts a stored card as input', () => {
    expect(validateCard(paymentCard()).ok).toBe(true);
    expect(validateCard(loyaltyCard()).ok).toBe(true);
  });
});

describe('parseExpiry', () => {
  it('parses MM/YY into month and 20YY, accepting past years', () => {
    expect(parseExpiry('03/19')).toEqual({ ok: true, expiryMonth: 3, expiryYear: 2019 });
  });
  it.each(['13/27', '00/27', '3/27', '0327', ''])('rejects %j', (value) => {
    expect(parseExpiry(value)).toEqual({ ok: false, message: FIELD_MESSAGES.expiry });
  });
});

describe('duplicate matching', () => {
  const stored = paymentCard({ issuer: 'Acme Bank', last4: '0042' });

  it('matches payment cards on issuer ignoring case and surrounding whitespace, plus last4', () => {
    expect(isDuplicateCard({ ...payment, issuer: '  ACME bank ' }, stored)).toBe(true);
    expect(isDuplicateCard({ ...payment, last4: '0043' }, stored)).toBe(false);
    expect(isDuplicateCard({ ...payment, issuer: 'Other' }, stored)).toBe(false);
  });

  it('never matches a card of the other type', () => {
    const storedLoyalty = loyaltyCard({ issuer: 'Acme Bank', loyaltyNumber: '0042' });
    expect(isDuplicateCard({ ...payment }, storedLoyalty)).toBe(false);
    expect(
      isDuplicateCard({ ...loyalty, issuer: 'Acme Bank', loyaltyNumber: '0042' }, stored),
    ).toBe(false);
  });

  it('matches loyalty numbers ignoring spaces, hyphens and case', () => {
    const storedLoyalty = loyaltyCard({ issuer: 'Bean Shop', loyaltyNumber: 'CAR-1001' });
    expect(isDuplicateCard({ ...loyalty, loyaltyNumber: 'car 1001' }, storedLoyalty)).toBe(true);
    expect(isDuplicateCard({ ...loyalty, loyaltyNumber: 'CAR-1002' }, storedLoyalty)).toBe(false);
  });

  it('does not report a card as its own duplicate', () => {
    expect(findDuplicate({ ...payment, id: stored.id }, [stored])).toBeUndefined();
    expect(findDuplicate(payment, [stored])).toBe(stored);
  });
});
