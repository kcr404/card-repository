/**
 * Asks the browser to keep this origin's storage (navigator.storage.persist),
 * which lowers the chance of eviction, e.g. by Safari after inactivity. It
 * sends no data. Missing API, a refusal or a rejection are all ignored.
 */
export function requestPersistentStorage(): void {
  try {
    const storage = (globalThis.navigator as Navigator | undefined)?.storage;
    if (typeof storage?.persist !== 'function') return;
    storage.persist().catch(() => undefined);
  } catch {
    // Best effort only.
  }
}
