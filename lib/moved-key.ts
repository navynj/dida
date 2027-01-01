/**
 * Reads a browser storage key that was renamed. The first read moves the value from the
 * old key to the new one. Returns null if storage is unavailable.
 */
export function readMovedKey(key: string, oldKey: string): string | null {
  try {
    const value = window.localStorage.getItem(key);
    if (value !== null) return value;
    const old = window.localStorage.getItem(oldKey);
    if (old === null) return null;
    window.localStorage.setItem(key, old);
    window.localStorage.removeItem(oldKey);
    return old;
  } catch {
    return null;
  }
}
