import { loyaltyCard, paymentCard, uuid, walletJson } from '../test/fixtures';
import { createCardRepository } from './cardRepository';
import { createInMemoryCardRepository } from './index';
import { createMemoryStorageAdapter } from './memoryStorageAdapter';

function setup(initial: string | null = null) {
  const storage = createMemoryStorageAdapter({ initial });
  return { storage, repo: createCardRepository(storage) };
}

describe('listCards (GET /cards)', () => {
  it('returns an empty wallet when the key is absent', async () => {
    const { repo, storage } = setup();
    await expect(repo.listCards()).resolves.toEqual({
      status: 200,
      cards: [],
      storageAvailable: true,
    });
    expect(storage.writes).toBe(0);
  });

  it('lists a card created after another above it (newest first)', async () => {
    const older = paymentCard({ createdAt: '2026-01-01T10:00:00.000Z' });
    const newer = loyaltyCard({ createdAt: '2026-01-02T10:00:00.000Z' });
    const { repo } = setup(walletJson([older, newer]));
    const result = await repo.listCards();
    expect(result.status === 200 && result.cards.map((c) => c.id)).toEqual([newer.id, older.id]);
  });

  it('orders by createdAt, so an edited older card stays below newer cards', async () => {
    const older = paymentCard({
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-03-01T10:00:00.000Z',
    });
    const newer = paymentCard({
      createdAt: '2026-02-01T10:00:00.000Z',
      updatedAt: '2026-02-01T10:00:00.000Z',
    });
    const { repo } = setup(walletJson([older, newer]));
    const result = await repo.listCards();
    expect(result.status === 200 && result.cards.map((c) => c.id)).toEqual([newer.id, older.id]);
  });

  it('compares timestamps as instants, not strings, and breaks ties by id', async () => {
    const a = loyaltyCard({ id: uuid(9001), createdAt: '2026-01-01T12:00:00+02:00' });
    const b = loyaltyCard({ id: uuid(9000), createdAt: '2026-01-01T10:00:00.000Z' });
    const c = loyaltyCard({ id: uuid(9002), createdAt: '2026-01-01T10:30:00Z' });
    const { repo } = setup(walletJson([a, b, c]));
    const result = await repo.listCards();
    // a == b in time (10:00Z); c is newest.
    expect(result.status === 200 && result.cards.map((x) => x.id)).toEqual([c.id, b.id, a.id]);
  });

  it('returns all 100 cards of a 100-card wallet', async () => {
    const cards = Array.from({ length: 100 }, (_, i) =>
      paymentCard({ createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString() }),
    );
    const { repo } = setup(walletJson(cards));
    const result = await repo.listCards();
    expect(result.status).toBe(200);
    if (result.status !== 200) return;
    expect(result.cards).toHaveLength(100);
    expect(result.cards[0]!.id).toBe(cards[99]!.id);
    expect(result.cards[99]!.id).toBe(cards[0]!.id);
  });

  it('does not mutate the order of the stored document', async () => {
    const older = paymentCard({ createdAt: '2026-01-01T10:00:00.000Z' });
    const newer = paymentCard({ createdAt: '2026-01-02T10:00:00.000Z' });
    const raw = walletJson([older, newer]);
    const { repo, storage } = setup(raw);
    await repo.listCards();
    expect(storage.peek()).toBe(raw);
  });

  it.each([
    ['invalid JSON', '{"version":1,"cards":[', 'invalid-json'],
    ['a newer version', JSON.stringify({ version: 2, cards: [] }), 'unsupported-version'],
    [
      'a schema failure',
      JSON.stringify({ version: 1, cards: [{ type: 'payment', id: 'x' }] }),
      'schema',
    ],
    [
      'a card without a type',
      JSON.stringify({ version: 1, cards: [{ nope: true }] }),
      'unknown-card-type',
    ],
    [
      'an unknown card type',
      walletJson([{ ...paymentCard(), type: 'gift' } as never]),
      'unknown-card-type',
    ],
  ])('reports 409 for %s and leaves the stored value unchanged', async (_l, raw, reason) => {
    const { repo, storage } = setup(raw);
    await expect(repo.listCards()).resolves.toEqual({ status: 409, reason });
    expect(storage.peek()).toBe(raw);
    expect(storage.writes).toBe(0);
  });

  it('falls back to an empty in-memory wallet when the read is blocked', async () => {
    const storage = createMemoryStorageAdapter({
      initial: walletJson([paymentCard()]),
      readError: 'SecurityError',
    });
    const repo = createCardRepository(storage);
    await expect(repo.listCards()).resolves.toEqual({
      status: 200,
      cards: [],
      storageAvailable: false,
    });
  });
});

describe('getCard (GET /cards/{id})', () => {
  it('returns the card with this id', async () => {
    const card = loyaltyCard();
    const { repo } = setup(walletJson([paymentCard(), card]));
    await expect(repo.getCard(card.id)).resolves.toEqual({ status: 200, card });
  });

  it('returns a loyalty card without payment fields', async () => {
    const card = loyaltyCard();
    const { repo } = setup(walletJson([card]));
    const result = await repo.getCard(card.id);
    expect(result.status === 200 && Object.keys(result.card)).not.toContain('last4');
  });

  it.each([
    ['an unknown UUID', uuid(424242)],
    ['a non-UUID string', 'does-not-exist'],
    ['an empty string', ''],
  ])('returns 404 for %s', async (_l, id) => {
    const { repo } = setup(walletJson([paymentCard()]));
    await expect(repo.getCard(id)).resolves.toEqual({ status: 404 });
  });

  it('returns 404 for a card no longer in the stored wallet (deleted)', async () => {
    const kept = paymentCard();
    const deleted = paymentCard();
    const { repo } = setup(walletJson([kept]));
    await expect(repo.getCard(deleted.id)).resolves.toEqual({ status: 404 });
  });

  it('returns 409 when the wallet has a newer version, without writing', async () => {
    const card = paymentCard();
    const raw = walletJson([card], { version: 3 as never });
    const { repo, storage } = setup(raw);
    await expect(repo.getCard(card.id)).resolves.toEqual({
      status: 409,
      reason: 'unsupported-version',
    });
    expect(storage.peek()).toBe(raw);
  });

  it('returns 404 when the read is blocked (empty in-memory wallet)', async () => {
    const card = paymentCard();
    const repo = createInMemoryCardRepository({
      initial: walletJson([card]),
      readError: 'SecurityError',
    });
    await expect(repo.getCard(card.id)).resolves.toEqual({ status: 404 });
  });

  it('reads storage fresh on every call', async () => {
    const card = paymentCard();
    const storage = createMemoryStorageAdapter();
    const repo = createCardRepository(storage);
    await expect(repo.getCard(card.id)).resolves.toEqual({ status: 404 });
    storage.write(walletJson([card]));
    await expect(repo.getCard(card.id)).resolves.toEqual({ status: 200, card });
  });
});
