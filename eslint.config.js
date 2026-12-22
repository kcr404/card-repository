import js from '@eslint/js';
import tseslint from 'typescript-eslint';

// The only file allowed to touch browser storage. Everything else goes
// through the CardRepository (single storage module).
const STORAGE_ADAPTER = 'src/card-repository/localStorageAdapter.ts';

const storageGlobals = ['localStorage', 'sessionStorage', 'indexedDB'].map((name) => ({
  name,
  message: 'Use the CardRepository; only the localStorage adapter may access browser storage.',
}));

const storageProperties = [
  ...['localStorage', 'sessionStorage', 'indexedDB'].flatMap((property) =>
    ['window', 'globalThis', 'self'].map((object) => ({
      object,
      property,
      message: 'Use the CardRepository; only the localStorage adapter may access browser storage.',
    })),
  ),
  { object: 'document', property: 'cookie', message: 'Card data must never be written to cookies.' },
];

export default tseslint.config(
  { ignores: ['node_modules/', 'dist/', 'coverage/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      'no-console': 'error',
      'no-restricted-globals': ['error', ...storageGlobals],
      'no-restricted-properties': ['error', ...storageProperties],
    },
  },
  {
    files: [STORAGE_ADAPTER],
    rules: {
      'no-restricted-globals': 'off',
      'no-restricted-properties': ['error', storageProperties.at(-1)],
    },
  },
);
