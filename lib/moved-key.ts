/**
 * A device key renamed in the release after 0079 (pool → group): read under
 * its new name, and the first time it is missing there, taken over from the
 * old one, which is removed, so a device keeps what it remembered. Storage
 * that throws just reads as nothing, as everywhere else in browser storage.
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
