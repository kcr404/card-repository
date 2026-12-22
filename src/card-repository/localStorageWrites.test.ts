// @vitest-environment jsdom
/* eslint-disable no-restricted-globals -- this test inspects real browser storage */
import type { CardInput } from '../card-rules';
import { createLocalCardRepository } from './index';
import { requestPersistentStorage } from './persistence';

function domError(name: string): Error {
  const error = new Error(name);
  error.name = name;
  return error;
}

const card: CardInput = {
  type: 'payment',
  nickname: 'Travel',
  issuer: 'Acme Bank',
  kind: 'debit',
  network: 'visa',
  last4: '0042',
  expiryMonth: 1,
  expiryYear: 2030,
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('writes through localStorage', () => {
  it('create, edit and delete survive a new repository instance (a refresh)', async () => {
    const created = await createLocalCardRepository().createCard(card);
    if (created.status !== 201) throw new Error('create failed');
    const id = created.card.id;

    await createLocalCardRepository().updateCard(id, { ...created.card, nickname: 'Holiday' });
    const afterEdit = await createLocalCardRepository().getCard(id);
    expect(afterEdit.status === 200 && afterEdit.card.nickname).toBe('Holiday');
    expect(afterEdit.status === 200 && afterEdit.card.type === 'payment' && afterEdit.card.last4).toBe('0042');

    await createLocalCardRepository().deleteCard(id);
    await expect(createLocalCardRepository().getCard(id)).resolves.toEqual({ status: 404 });
    expect(Object.keys(localStorage)).toEqual(['card-wallet']);
    expect(JSON.parse(localStorage.getItem('card-wallet') as string)).toEqual({
      version: 1,
      cards: [],
    });
  });

  it('maps setItem throwing SecurityError to 507 and stores nothing', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw domError('SecurityError');
    });
    await expect(createLocalCardRepository().createCard(card)).resolves.toEqual({
      status: 507,
      error: 'SecurityError',
    });
    expect(localStorage.getItem('card-wallet')).toBeNull();
  });

  it('maps a full store to 507 and keeps the previous value', async () => {
    const repo = createLocalCardRepository();
    await repo.createCard(card);
    const before = localStorage.getItem('card-wallet');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw domError('QuotaExceededError');
    });
    await expect(repo.createCard(card)).resolves.toEqual({
      status: 507,
      error: 'QuotaExceededError',
    });
    expect(localStorage.getItem('card-wallet')).toBe(before);
  });

  it('never overwrites unreadable data except by reset', async () => {
    localStorage.setItem('card-wallet', '{oops');
    const repo = createLocalCardRepository();
    expect((await repo.createCard(card)).status).toBe(409);
    expect((await repo.listCards()).status).toBe(409);
    expect(localStorage.getItem('card-wallet')).toBe('{oops');
    expect((await repo.resetWallet()).status).toBe(200);
    expect(localStorage.getItem('card-wallet')).toBe('{"version":1,"cards":[]}');
  });

  it('calls navigator.storage.persist() after the first save', async () => {
    const persist = vi.fn().mockResolvedValue(true);
    vi.stubGlobal('navigator', { storage: { persist } });
    const repo = createLocalCardRepository();
    await repo.listCards();
    expect(persist).not.toHaveBeenCalled();
    await repo.createCard(card);
    await repo.createCard(card);
    expect(persist).toHaveBeenCalledTimes(1);
  });
});

describe('requestPersistentStorage', () => {
  it('ignores a missing API and a rejection', async () => {
    vi.stubGlobal('navigator', {});
    expect(() => requestPersistentStorage()).not.toThrow();
    vi.stubGlobal('navigator', { storage: { persist: () => Promise.reject(new Error('no')) } });
    expect(() => requestPersistentStorage()).not.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
});
