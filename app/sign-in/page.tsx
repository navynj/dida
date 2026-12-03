import { DidaMark } from '@/components/ui/dida-mark';
import { GroupBlock } from '@/features/auth/group-block';
import { SignInButton } from '@/features/auth/sign-in-button';
import { safeNext } from '@/lib/next-path';
import { authCallbackUrl } from '@/lib/site';

import { SAMPLE_CATEGORIES, SAMPLE_PAGES } from './sample-group';

const ERRORS: Record<string, string> = {
  redirect_not_allowlisted: `Sign-in came back to the wrong address. Supabase did not accept ${authCallbackUrl()} as a return URL, so it fell back to site_url. Add that exact URL to additional_redirect_urls in supabase/config.toml and restart with pnpm db:start.`,
  exchange_failed: 'Google signed you in, but the session exchange failed. Try again.',
  missing_code: 'Sign-in returned without an authorization code. Try again.',
  auth_unreachable:
    'Cannot reach Supabase. The local stack is probably not running — start it with pnpm db:start (and make sure OrbStack or Docker is up).',
};

export default async function SignInPage({ searchParams }: PageProps<'/sign-in'>) {
  const params = await searchParams;
  const key = typeof params.error === 'string' ? params.error : null;
  const message = key
    ? (ERRORS[key] ?? 'Sign-in failed. Try again.')
    : params.deleted === '1'
      ? 'Your account was deleted.'
      : null;

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 py-10 text-center">
      {/* The mark beside the name, no tile behind it, and the tagline (H78);
          then, as one unit, the sample diary, the note and the button (H65, revised). */}
      <div className="flex max-w-xs flex-col items-center gap-3">
        <h1 className="text-ink flex items-center gap-2.5 text-3xl font-semibold">
          <DidaMark height={34} />
          Dida Diary
        </h1>
        <p className="text-sm text-gray-500">A digital diary you decorate.</p>
      </div>

      <div className="mt-10 flex w-full max-w-sm flex-col items-center">
        <GroupBlock categories={SAMPLE_CATEGORIES} pages={SAMPLE_PAGES} />
        <p className="mt-4 mb-10 text-xs text-gray-500">For a few close friends.</p>
        <SignInButton next={typeof params.next === 'string' ? safeNext(params.next) : null} />
      </div>

      {message ? (
        <p
          role="alert"
          className="text-ink mt-6 max-w-sm rounded-lg bg-gray-100 px-4 py-3 text-left text-sm"
        >
          {message}
        </p>
      ) : null}
    </main>
  );
}
