# Card Wallet

A browser-only wallet for keeping reference records of your payment and
loyalty cards. Nothing leaves your device: cards are stored in your browser's
localStorage (not encrypted, not synced, per browser) under a single key,
`card-wallet`, as a versioned JSON document.

This repository currently contains the card storage module:

- **Card repository** — the one module that reads the stored wallet. It lists
  every card newest first and looks up a card by id. If the stored data is
  invalid, has an unknown card type or comes from a newer version, it reports
  the wallet as unreadable and leaves the stored value untouched. If the
  browser blocks storage (for example some private-browsing modes), it returns
  an empty wallet instead of crashing.
- **Card rules** — the card data types and the check that a stored wallet is a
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
```

For tests, `createInMemoryCardRepository({ initial, readError, writeError })`
gives the same interface without touching browser storage.
