# Card Wallet

A browser-only wallet for keeping reference records of your payment and
loyalty cards. Nothing leaves your device: cards are stored in your browser's
localStorage (not encrypted, not synced, per browser) under a single key,
`card-wallet`, as a versioned JSON document.

This repository currently contains the card storage module:

- **Card repository** — the one module that reads and writes the stored
  wallet. It lists every card newest first, looks up a card by id, checks for
  duplicates, and adds, edits and deletes cards. Every change re-reads the
  stored wallet, applies the change and writes the whole document back; it
  reports success only once the browser has accepted the write. If storage is
  full or blocked the change is not saved and an error is returned. If the
  stored data is invalid, has an unknown card type or comes from a newer
  version, it reports the wallet as unreadable and refuses to write over it;
  only an explicit reset replaces it with an empty wallet. After the first
  save it asks the browser to keep the site's storage persistent.
- **Card rules** — the card data types, the field checks with their error
  messages (for example "Enter only the last 4 digits"), duplicate matching
  (same type, issuer ignoring case and surrounding spaces, and the same last
  four digits or loyalty number) and the check that a stored wallet is a
  valid version-1 document.

The screens are not built yet.

## Stack

TypeScript, Vitest (with jsdom for browser-storage tests), ESLint.

## Requirements

- Node.js 20.19 or newer, with npm

No services or environment variables are needed.

## Install

```bash
npm install
```

## Test

```bash
npm test
```

## Type-check and lint

```bash
npm run build
```

This runs `tsc --noEmit` and `eslint .`. The lint rules also make sure that
only the storage adapter (`src/card-repository/localStorageAdapter.ts`) touches
localStorage, and that nothing uses sessionStorage, IndexedDB or cookies.

## Using the repository

```ts
import { createLocalCardRepository } from './src/card-repository';

const repo = createLocalCardRepository();
const result = await repo.listCards();
if (result.status === 409) {
  // stored wallet is unreadable: show "Couldn't load your cards"
} else {
  result.cards; // newest first
}

const one = await repo.getCard(id); // status 200 | 404 | 409

const dup = await repo.findDuplicateCard(form); // 200 (matching card) | 204 | 409
const saved = await repo.createCard(form);      // 201 | 400 (errors) | 409 | 507
const edited = await repo.updateCard(id, form); // 200 | 400 | 404 | 409 | 507
const deleted = await repo.deleteCard(id);      // 204 | 404 | 409 | 507
const reset = await repo.resetWallet();         // 200 | 507
```

A 400 result carries `errors`, a map from field to its message. A 507 result
means storage was full or blocked and nothing was saved.

For tests, `createInMemoryCardRepository({ initial, readError, writeError })`
gives the same interface without touching browser storage.
