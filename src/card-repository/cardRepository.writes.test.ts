import { FIELD_MESSAGES, type CardInput, type PaymentCard } from '../card-rules';
import { loyaltyCard, paymentCard, uuid, walletJson } from '../test/fixtures';
import { createCardRepository, type CardRepositoryOptions } from './cardRepository';
import { createMemoryStorageAdapter, type MemoryStorageOptions } from './memoryStorageAdapter';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

function setup(storageOptions: MemoryStorageOptions = {}, options: CardRepositoryOptions = {}) {
  const storage = createMemoryStorageAdapter(storageOptions);
  return { storage, repo: createCardRepository(storage, options) };
}

function clock(...isoTimes: string[]) {
  let i = 0;
  return () => new Date(isoTimes[Math.min(i++, isoTimes.length - 1)] as string);
}

const newPayment: CardInput = {
  type: 'payment',
  nickname: 'Travel',
  issuer: 'Acme Bank',
  colour: 'blue',
  kind: 'credit',
  network: 'visa',
  last4: '0042',
  expiryMonth: 3,
  expiryYear: 2027,
};

const unreadableValues = [
  ['invalid JSON', '{not json', 'invalid-json'],
  ['a newer version', JSON.stringify({ version: 2, cards: [] }), 'unsupported-version'],
] as const;

describe('findDuplicateCard (POST /cards/duplicates)', () => {
  it('returns 200 with the matching stored payment card', async () => {
    const existing = paymentCard({ issuer: 'Acme Bank', last4: '0042' });
    const { repo, storage } = setup({ initial: walletJson([existing]) });
    await expect(
      repo.findDuplicateCard({ ...newPayment, issuer: '  ACME BANK ' }),
    ).resolves.toEqual({ status: 200, card: existing });
    expect(storage.writes).toBe(0);
  });

  it('returns 204 for the same issuer and digits on a different card type', async () => {
    const existing = loyaltyCard({ issuer: 'Acme Bank', loyaltyNumber: '0042' });
    const { repo } = setup({ initial: walletJson([existing]) });
    await expect(repo.findDuplicateCard(newPayment)).resolves.toEqual({ status: 204 });
  });

  it('returns 204 on an empty or blocked wallet', async () => {
    await expect(setup().repo.findDuplicateCard(newPayment)).resolves.toEqual({ status: 204 });
    await expect(
      setup({ readError: 'SecurityError' }).repo.findDuplicateCard(newPayment),
    ).resolves.toEqual({ status: 204 });
  });

  it('returns 409 when the wallet is unreadable', async () => {
    const { repo } = setup({ initial: '{' });
    await expect(repo.findDuplicateCard(newPayment)).resolves.toEqual({
      status: 409,
      reason: 'invalid-json',
    });
  });
});

describe('createCard (POST /cards)', () => {
  it('stores a valid card with a UUID and ISO 8601 timestamps, then returns 201', async () => {
    const { repo, storage } = setup({}, { now: clock('2026-05-01T09:30:00.000Z') });
    const result = await repo.createCard({ ...newPayment, nickname: '  Travel ' });
    expect(result.status).toBe(201);
    if (result.status !== 201) return;
    expect(result.card.id).toMatch(UUID_RE);
    expect(result.card.createdAt).toMatch(ISO_RE);
    expect(result.card.createdAt).toBe('2026-05-01T09:30:00.000Z');
    expect(result.card.updatedAt).toBe(result.card.createdAt);
    expect(result.card.nickname).toBe('Travel');
    expect(storage.writes).toBe(1);
    expect(JSON.parse(storage.peek() as string)).toEqual({ version: 1, cards: [result.card] });
  });

  it('puts the new card at the top of the list and keeps existing cards', async () => {
    const existing = loyaltyCard({ createdAt: '2026-01-01T00:00:00.000Z' });
    const { repo } = setup(
      { initial: walletJson([existing]) },
      { now: clock('2026-05-01T00:00:00.000Z') },
    );
    const created = await repo.createCard(newPayment);
    const list = await repo.listCards();
    expect(list.status === 200 && list.cards.map((c) => c.id)).toEqual([
      created.status === 201 && created.card.id,
      existing.id,
    ]);
  });

  it('stores a loyalty card with no payment keys', async () => {
    const { repo, storage } = setup();
    const result = await repo.createCard({
      type: 'loyalty',
      nickname: 'Coffee',
      issuer: 'Bean Shop',
      loyaltyNumber: 'CAR-1001',
      last4: '9999',
      kind: 'credit',
    });
    expect(result.status).toBe(201);
    const stored = JSON.parse(storage.peek() as string).cards[0];
    for (const key of ['kind', 'network', 'last4', 'expiryMonth', 'expiryYear', 'nameOnCard']) {
      expect(stored).not.toHaveProperty(key);
    }
  });

  it.each(['123', '12345'])('returns 400 for last4 %j and writes nothing', async (last4) => {
    const { repo, storage } = setup();
    await expect(repo.createCard({ ...newPayment, last4 })).resolves.toEqual({
      status: 400,
      errors: { last4: FIELD_MESSAGES.last4 },
    });
    expect(storage.writes).toBe(0);
  });

  it('allows saving a duplicate after the warning (createCard does not block it)', async () => {
    const { repo } = setup();
    await repo.createCard(newPayment);
    expect((await repo.findDuplicateCard(newPayment)).status).toBe(200);
    expect((await repo.createCard(newPayment)).status).toBe(201);
    const list = await repo.listCards();
    expect(list.status === 200 && list.cards).toHaveLength(2);
  });

  it.each(unreadableValues)('returns 409 on %s and leaves it unchanged', async (_, raw, reason) => {
    const { repo, storage } = setup({ initial: raw });
    await expect(repo.createCard(newPayment)).resolves.toEqual({ status: 409, reason });
    expect(storage.peek()).toBe(raw);
    expect(storage.writes).toBe(0);
  });

  it.each(['QuotaExceededError', 'SecurityError'] as const)(
    'returns 507 when the write throws %s, storing nothing',
    async (error) => {
      const before = walletJson([paymentCard()]);
      const { repo, storage } = setup({ initial: before, writeError: error });
      await expect(repo.createCard(newPayment)).resolves.toEqual({ status: 507, error });
      expect(storage.peek()).toBe(before);
    },
  );

  it('returns 507 without writing when the fresh read is blocked', async () => {
    const { repo, storage } = setup({ initial: walletJson([paymentCard()]), readError: 'SecurityError' });
    await expect(repo.createCard(newPayment)).resolves.toEqual({
      status: 507,
      error: 'SecurityError',
    });
    expect(storage.writes).toBe(0);
  });

  it('re-reads storage before writing, so a change made elsewhere is kept', async () => {
    const { repo, storage } = setup();
    await repo.createCard(newPayment);
    const other = loyaltyCard();
    const current = JSON.parse(storage.peek() as string);
    storage.write(JSON.stringify({ ...current, cards: [...current.cards, other] }));
    await repo.createCard({ ...newPayment, nickname: 'Second' });
    expect(JSON.parse(storage.peek() as string).cards).toHaveLength(3);
  });

  it('requests persistent storage once, after the first successful save only', async () => {
    const requestPersistence = vi.fn();
    const { repo, storage } = setup({ writeError: 'QuotaExceededError' }, { requestPersistence });
    await repo.createCard(newPayment);
    expect(requestPersistence).not.toHaveBeenCalled();
    storage.writeError = undefined;
    await repo.createCard(newPayment);
    await repo.createCard(newPayment);
    expect(requestPersistence).toHaveBeenCalledTimes(1);
  });
});

describe('updateCard (PUT /cards/{id})', () => {
  const travel = paymentCard({
    nickname: 'Travel',
    last4: '0042',
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
  });

  it('saves the edit, keeps createdAt and type, refreshes updatedAt', async () => {
    const { repo } = setup(
      { initial: walletJson([travel]) },
      { now: clock('2026-06-01T12:00:00.000Z') },
    );
    const result = await repo.updateCard(travel.id, { ...travel, nickname: 'Holiday' });
    expect(result).toEqual({
      status: 200,
      card: { ...travel, nickname: 'Holiday', updatedAt: '2026-06-01T12:00:00.000Z' },
    });
    const reread = await repo.getCard(travel.id);
    expect(reread.status === 200 && reread.card).toMatchObject({
      nickname: 'Holiday',
      type: 'payment',
      last4: '0042',
      createdAt: travel.createdAt,
    });
  });

  it('ignores an id, createdAt or updatedAt in the request', async () => {
    const { repo } = setup({ initial: walletJson([travel]) }, { now: clock('2026-06-01T12:00:00.000Z') });
    const result = await repo.updateCard(travel.id, {
      ...travel,
      id: uuid(),
      createdAt: '2020-01-01T00:00:00.000Z',
    } as CardInput);
    expect(result.status === 200 && result.card.id).toBe(travel.id);
    expect(result.status === 200 && result.card.createdAt).toBe(travel.createdAt);
  });

  it('returns 400 when the type differs from the stored type', async () => {
    const { repo, storage } = setup({ initial: walletJson([travel]) });
    await expect(
      repo.updateCard(travel.id, { type: 'loyalty', nickname: 'X', issuer: 'Y', loyaltyNumber: 'ABCD' }),
    ).resolves.toEqual({ status: 400, errors: { type: FIELD_MESSAGES.typeLocked } });
    expect(storage.writes).toBe(0);
  });

  it('returns 400 for an invalid field', async () => {
    const { repo } = setup({ initial: walletJson([travel]) });
    await expect(repo.updateCard(travel.id, { ...travel, last4: '12345' })).resolves.toEqual({
      status: 400,
      errors: { last4: FIELD_MESSAGES.last4 },
    });
  });

  it('returns 404 for an unknown id', async () => {
    const { repo } = setup({ initial: walletJson([travel]) });
    await expect(repo.updateCard('does-not-exist', travel)).resolves.toEqual({ status: 404 });
  });

  it.each(unreadableValues)('returns 409 on %s and leaves it unchanged', async (_, raw, reason) => {
    const { repo, storage } = setup({ initial: raw });
    await expect(repo.updateCard(travel.id, travel)).resolves.toEqual({ status: 409, reason });
    expect(storage.peek()).toBe(raw);
  });

  it('returns 507 when the write fails and leaves the stored card unchanged', async () => {
    const before = walletJson([travel]);
    const { repo, storage } = setup({ initial: before, writeError: 'SecurityError' });
    await expect(repo.updateCard(travel.id, { ...travel, nickname: 'Holiday' })).resolves.toEqual({
      status: 507,
      error: 'SecurityError',
    });
    expect(storage.peek()).toBe(before);
  });

  it('keeps the card position in the stored array', async () => {
    const other = loyaltyCard();
    const { repo, storage } = setup({ initial: walletJson([other, travel]) });
    await repo.updateCard(travel.id, { ...travel, nickname: 'Holiday' });
    const cards = JSON.parse(storage.peek() as string).cards as PaymentCard[];
    expect(cards.map((c) => c.id)).toEqual([other.id, travel.id]);
  });
});

describe('deleteCard (DELETE /cards/{id})', () => {
  it('removes the card permanently and returns 204', async () => {
    const keep = loyaltyCard();
    const gone = paymentCard();
    const { repo, storage } = setup({ initial: walletJson([keep, gone]) });
    await expect(repo.deleteCard(gone.id)).resolves.toEqual({ status: 204 });
    expect(JSON.parse(storage.peek() as string)).toEqual({ version: 1, cards: [keep] });
    await expect(repo.getCard(gone.id)).resolves.toEqual({ status: 404 });
  });

  it('returns 404 for an unknown id', async () => {
    const { repo, storage } = setup({ initial: walletJson([paymentCard()]) });
    await expect(repo.deleteCard('does-not-exist')).resolves.toEqual({ status: 404 });
    expect(storage.writes).toBe(0);
  });

  it.each(unreadableValues)('returns 409 on %s and leaves it unchanged', async (_, raw, reason) => {
    const { repo, storage } = setup({ initial: raw });
    await expect(repo.deleteCard(uuid())).resolves.toEqual({ status: 409, reason });
    expect(storage.peek()).toBe(raw);
  });

  it('returns 507 when the write fails, and the card remains', async () => {
    const card = paymentCard();
    const { repo } = setup({ initial: walletJson([card]), writeError: 'QuotaExceededError' });
    await expect(repo.deleteCard(card.id)).resolves.toEqual({
      status: 507,
      error: 'QuotaExceededError',
    });
    await expect(repo.getCard(card.id)).resolves.toEqual({ status: 200, card });
  });
});

describe('resetWallet (POST /wallet/reset)', () => {
  it('overwrites unreadable data with an empty version-1 wallet', async () => {
    const { repo, storage } = setup({ initial: '{not json' });
    await expect(repo.resetWallet()).resolves.toEqual({
      status: 200,
      wallet: { version: 1, cards: [] },
    });
    expect(JSON.parse(storage.peek() as string)).toEqual({ version: 1, cards: [] });
    await expect(repo.listCards()).resolves.toEqual({
      status: 200,
      cards: [],
      storageAvailable: true,
    });
  });

  it('returns 507 when the write fails, leaving the previous value', async () => {
    const { repo, storage } = setup({ initial: '{not json', writeError: 'SecurityError' });
    await expect(repo.resetWallet()).resolves.toEqual({ status: 507, error: 'SecurityError' });
    expect(storage.peek()).toBe('{not json');
  });
});
