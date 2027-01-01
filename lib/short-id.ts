/**
 * A uuid written as 22 base58 characters, for shorter URLs. Short values are padded with
 * '1' (zero in base58), so each uuid has exactly one spelling.
 *
 * Keep this file free of imports: scripts/id.ts runs it directly in Node.
 */
const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const WIDTH = 22;
const BASE = BigInt(58);
const LIMIT = BigInt(2) ** BigInt(128);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHORT = /^[1-9A-HJ-NP-Za-km-z]{22}$/;

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

/** Checks the shape only. A value past 2^128 passes here and fails in fromShortId. */
export function isShortId(value: string): boolean {
  return SHORT.test(value);
}

/** Throws if the value is not a uuid. */
export function toShortId(uuid: string): string {
  if (!isUuid(uuid)) throw new Error('toShortId: not a uuid');
  let n = BigInt(`0x${uuid.replace(/-/g, '')}`);
  let out = '';
  while (n > BigInt(0)) {
    out = ALPHABET[Number(n % BASE)] + out;
    n /= BASE;
  }
  return out.padStart(WIDTH, ALPHABET[0]);
}

/** Returns null if the value is not a short id. */
export function fromShortId(short: string): string | null {
  if (!isShortId(short)) return null;
  let n = BigInt(0);
  for (const char of short) n = n * BASE + BigInt(ALPHABET.indexOf(char));
  if (n >= LIMIT) return null;
  const hex = n.toString(16).padStart(32, '0');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
