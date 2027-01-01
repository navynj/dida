/**
 * This deployment's origin. Supabase matches OAuth return URLs as exact strings, so
 * `localhost` and `127.0.0.1` are different to it. Build every redirect from here.
 */
export function siteUrl(): string {
  const configured = resolveSiteUrl(process.env);
  if (configured) return configured;
  if (typeof window !== 'undefined') return window.location.origin;
  throw new Error('NEXT_PUBLIC_SITE_URL is not set');
}

/**
 * NEXT_PUBLIC_SITE_URL, or the branch's own URL on a Vercel preview. Production has no
 * fallback, so a build without it fails. next.config writes the result into the build.
 */
export function resolveSiteUrl(env: Record<string, string | undefined>): string | null {
  const configured = env.NEXT_PUBLIC_SITE_URL;
  if (configured) return configured.replace(/\/$/, '');
  if (env.VERCEL_ENV === 'preview' && env.VERCEL_BRANCH_URL) {
    return `https://${env.VERCEL_BRANCH_URL.replace(/\/$/, '')}`;
  }
  return null;
}

/** The exact URL registered in supabase/config.toml. Never add a query here. */
export function authCallbackUrl(): string {
  return `${siteUrl()}/auth/callback`;
}

/**
 * Carries the browser's timezone through sign-in. A cookie, because a query string on the
 * callback URL breaks the exact match, and Supabase then falls back to site_url silently.
 */
export const TIMEZONE_COOKIE = 'during-tz';

/** Carries `?next=` through sign-in, for the same reason. Read it with `safeNext`. */
export const NEXT_COOKIE = 'during-next';
