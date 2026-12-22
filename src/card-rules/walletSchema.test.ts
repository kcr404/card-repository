import { loyaltyCard, paymentCard, walletJson } from '../test/fixtures';
import { parseWalletStore } from './walletSchema';

describe('parseWalletStore', () => {
  it('treats an absent key as an empty version-1 wallet', () => {
    expect(parseWalletStore(null)).toEqual({ ok: true, wallet: { version: 1, cards: [] } });
  });

  it('accepts a valid version-1 wallet with both card types', () => {
    const cards = [paymentCard(), loyaltyCard()];
    const result = parseWalletStore(walletJson(cards));
    expect(result).toEqual({ ok: true, wallet: { version: 1, cards } });
  });

  it('keeps last4 as a string with its leading zero', () => {
    const result = parseWalletStore(walletJson([paymentCard({ last4: '0007' })]));
    expect(result.ok && result.wallet.cards[0]).toMatchObject({ last4: '0007' });
  });

  it.each([
    ['invalid JSON', '{not json', 'invalid-json'],
    ['empty string', '', 'invalid-json'],
    ['a JSON array', '[]', 'schema'],
    ['JSON null', 'null', 'schema'],
    ['a missing version', JSON.stringify({ cards: [] }), 'schema'],
    ['a string version', JSON.stringify({ version: '1', cards: [] }), 'schema'],
    ['version 2', JSON.stringify({ version: 2, cards: [] }), 'unsupported-version'],
    ['version 0', JSON.stringify({ version: 0, cards: [] }), 'unsupported-version'],
    ['cards not an array', JSON.stringify({ version: 1, cards: {} }), 'schema'],
  ])('rejects %s', (_label, raw, reason) => {
    expect(parseWalletStore(raw)).toEqual({ ok: false, reason });
  });

  it('rejects a card type other than payment or loyalty', () => {
    const raw = walletJson([paymentCard(), { ...loyaltyCard(), type: 'gift' } as never]);
    expect(parseWalletStore(raw)).toEqual({ ok: false, reason: 'unknown-card-type' });
  });

  it.each([
    ['a numeric last4', { last4: 123 }],
    ['a 5-digit last4', { last4: '12345' }],
    ['expiryMonth 13', { expiryMonth: 13 }],
    ['expiryMonth 0', { expiryMonth: 0 }],
    ['a two-digit expiryYear', { expiryYear: 28 }],
    ['an unknown network', { network: 'diners' }],
    ['an unknown kind', { kind: 'prepaid' }],
    ['a non-UUID id', { id: 'does-not-exist' }],
    ['a non-ISO createdAt', { createdAt: 'yesterday' }],
    ['a loyalty number', { loyaltyNumber: 'ABC-1234' }],
    ['a missing nickname', { nickname: undefined }],
  ])('rejects a payment card with %s', (_label, overrides) => {
    const raw = walletJson([paymentCard(overrides as never)]);
    expect(parseWalletStore(raw)).toEqual({ ok: false, reason: 'schema' });
  });

  it.each([
    ['payment fields', { last4: '1234' }],
    ['a missing loyalty number', { loyaltyNumber: undefined }],
  ])('rejects a loyalty card with %s', (_label, overrides) => {
    const raw = walletJson([loyaltyCard(overrides as never)]);
    expect(parseWalletStore(raw)).toEqual({ ok: false, reason: 'schema' });
  });

  it('rejects duplicate card ids', () => {
    const card = loyaltyCard();
    expect(parseWalletStore(walletJson([card, { ...card }]))).toEqual({
      ok: false,
      reason: 'schema',
    });
  });
});
