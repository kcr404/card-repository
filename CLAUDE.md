# CLAUDE.md — Card Wallet

Browser-only card wallet (React + strict TypeScript + Vite planned for the UI).
All data lives in this origin's localStorage under one key, `card-wallet`,
as `{ version: 1, cards: Card[] }`. No backend, no network.

## Stack

- TypeScript (strict, `noUncheckedIndexedAccess`), ES modules (`"type": "module"`).
- Tests: Vitest 3 (`globals: true`, node env by default; add
  `// @vitest-environment jsdom` at the top of a test that needs DOM/localStorage).
- Lint: ESLint 10 flat config (`eslint.config.js`) + typescript-eslint.
- Node >= 20.19 (the machine has Node 20 / npm 9.2). Do not upgrade to
  vitest >= 4 or jsdom >= 27: they need Node 22 or crash npm 9.2's installer.
- The ticket stack said Go/PostgreSQL, but the design is a browser-only app on
  localStorage, so the code is TypeScript. Keep it that way.

## Commands

```bash
npm install
npm test          # vitest run (the service's verification command)
npm run typecheck # tsc --noEmit
npm run lint      # eslint .
npm run build     # typecheck + lint (no bundler yet; Vite comes with the UI)
```

## Layout

```
src/
  card-rules/            pure rules, no I/O
    types.ts             Card (PaymentCard | LoyaltyCard), WalletStore, emptyWallet()
    walletSchema.ts      parseWalletStore(raw) -> { ok, wallet } | { ok:false, reason }
  card-repository/       the single storage module
    storage.ts           WalletStorage port (read/write never throw), STORAGE_KEY
    localStorageAdapter.ts  ONLY file allowed to touch localStorage (ESLint-enforced)
    memoryStorageAdapter.ts in-memory adapter for tests (can simulate read/write errors)
    loadWallet.ts        one fresh read + parse: ok | blocked (empty wallet) | unreadable
    results.ts           typed results mirroring HTTP statuses (200/404/409, ...)
    cardRepository.ts    CardRepository interface + createCardRepository(storage)
    index.ts             public exports, createLocalCardRepository(), createInMemoryCardRepository()
  test/fixtures.ts       paymentCard(), loyaltyCard(), walletJson(), uuid(n)
```

## Conventions

- Screens/components never touch storage. ESLint bans `localStorage`,
  `sessionStorage`, `indexedDB` (globals and `window.`/`globalThis.`/`self.`)
  and `document.cookie` everywhere except `src/card-repository/localStorageAdapter.ts`.
  Tests that inspect real storage disable the rule with a file-level comment.
- `no-console` is an error.
- Repository methods are async and return `{ status, ... }` results; they never
  throw for storage problems. 409 results carry a `reason`
  (`invalid-json | schema | unknown-card-type | unsupported-version`).
- Read path: an unreadable stored value is reported as 409 and never written
  to. A blocked read (getItem/property throws) returns an empty in-memory
  wallet with `storageAvailable: false`.
- Writes (createCard, updateCard, deleteCard, findDuplicateCard, resetWallet)
  are not built yet. They should: call `loadWallet(storage)` for a fresh read,
  refuse on `unreadable` (409), write the whole document with one
  `storage.write(JSON.stringify(wallet))`, and map a failed write to 507.
  Add them to the `CardRepository` interface and to `results.ts`.
- Stored JSON uses camelCase keys (`expiryMonth`, `createdAt`, `loyaltyNumber`, ...);
  the API contract lists the same fields in snake_case. A loyalty card has no
  payment keys at all; payment cards have no `loyaltyNumber`.
- List order: `createdAt` descending, ties by `id` ascending (`compareNewestFirst`).
- `card-rules/walletSchema.ts` is a minimal schema guard written here because
  card-rules did not exist yet. Field validators with user-facing messages
  belong in `card-rules` too; extend it, and keep `parseWalletStore`'s contract.
