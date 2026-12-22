// @vitest-environment jsdom
/* eslint-disable no-restricted-globals, no-restricted-properties -- this test inspects real browser storage */
import { paymentCard, walletJson } from '../test/fixtures';
import { createLocalCardRepository } from './index';
import { createLocalStorageAdapter } from './localStorageAdapter';
import { STORAGE_KEY } from './storage';

function domError(name: string): Error {
  const error = new Error(name);
  error.name = name;
  return error;
}

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('localStorage adapter', () => {
  it('reads null when the card-wallet key is absent', () => {
    expect(createLocalStorageAdapter().read()).toEqual({ ok: true, value: null });
  });

  it('writes and reads the whole document under the card-wallet key only', () => {
    const adapter = createLocalStorageAdapter();
    const raw = walletJson([paymentCard()]);
    expect(adapter.write(raw)).toEqual({ ok: true });
    expect(localStorage.getItem('card-wallet')).toBe(raw);
    expect(Object.keys(localStorage)).toEqual([STORAGE_KEY]);
    expect(adapter.read()).toEqual({ ok: true, value: raw });
  });

  it('turns a blocked getItem into a typed error instead of throwing', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw domError('SecurityError');
    });
    expect(createLocalStorageAdapter().read()).toEqual({ ok: false, error: 'SecurityError' });
  });

  it.each(['QuotaExceededError', 'SecurityError'] as const)(
    'turns a setItem %s into a typed error instead of throwing',
    (name) => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw domError(name);
      });
      expect(createLocalStorageAdapter().write('{}')).toEqual({ ok: false, error: name });
    },
  );

  it('handles the localStorage property itself throwing (blocked storage)', () => {
    vi.spyOn(globalThis, 'localStorage', 'get').mockImplementation(() => {
      throw domError('SecurityError');
    });
    const adapter = createLocalStorageAdapter();
    expect(adapter.read()).toEqual({ ok: false, error: 'SecurityError' });
    expect(adapter.write('{}')).toEqual({ ok: false, error: 'SecurityError' });
  });
});

describe('local card repository', () => {
  it('lists cards stored in localStorage', async () => {
    const card = paymentCard();
    localStorage.setItem(STORAGE_KEY, walletJson([card]));
    await expect(createLocalCardRepository().listCards()).resolves.toEqual({
      status: 200,
      cards: [card],
      storageAvailable: true,
    });
  });

  it('reports invalid JSON as unreadable and leaves it in place', async () => {
    localStorage.setItem(STORAGE_KEY, 'not json');
    await expect(createLocalCardRepository().listCards()).resolves.toEqual({
      status: 409,
      reason: 'invalid-json',
    });
    expect(localStorage.getItem(STORAGE_KEY)).toBe('not json');
  });

  it('returns an empty wallet rather than crashing when reads are blocked', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw domError('SecurityError');
    });
    await expect(createLocalCardRepository().listCards()).resolves.toEqual({
      status: 200,
      cards: [],
      storageAvailable: false,
    });
  });

  it('never touches sessionStorage or cookies when reading', async () => {
    await createLocalCardRepository().listCards();
    expect(sessionStorage.length).toBe(0);
    expect(document.cookie).toBe('');
  });
});
