/**
 * Where to go after sign-in, from an untrusted `?next=`. Accepts only a path on this site:
 * browsers read `//evil.example` and `/\evil.example` as another one.
 */
export function safeNext(value: string | null | undefined): string {
  if (!value) return '/';
  if (!value.startsWith('/')) return '/';
  if (value.startsWith('//') || value.startsWith('/\\')) return '/';
  // Some browsers drop tabs and newlines, which turns `/\t/evil` into `//evil`.
  if (/[\u0000-\u001f\u007f]/.test(value)) return '/';
  return value;
}
