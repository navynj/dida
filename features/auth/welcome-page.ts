import type { DuringClient } from '@/lib/queries/profile';
import { reportFailure } from '@/lib/report-failure';
import { APP_ASSET_PREFIX } from '@/lib/ripple-media';
import { todayIn } from '@/lib/time';

/** The welcome page's words, icon and photo (H58). */
export const WELCOME_PAGE = {
  title: 'Add new page',
  icon: '🌊',
  note: "What's your today? Leave a note.",
  // public/welcome/shell.png: one copy shipped with the app, never uploaded per account.
  photo: `${APP_ASSET_PREFIX}welcome/shell.png`,
} as const;

/**
 * A new account's first page (H58): an ordinary page of its own, on its
 * signup day in its own zone, with one block under it. Planted once per
 * account: the flag is claimed before anything is written, so two sign-ins
 * at once cannot plant two, and deleting the page never brings it back.
 * A failure hands the flag back for the next sign-in to try, and never stops
 * the sign-in itself. The page's id when it was planted now, else null.
 */
export async function plantWelcomePage(
  supabase: DuringClient,
  userId: string,
): Promise<string | null> {
  const { data: claimed, error: claimError } = await supabase
    .from('profiles')
    .update({ welcome_page_created: true })
    .eq('id', userId)
    .eq('welcome_page_created', false)
    .select('timezone')
    .maybeSingle();
  if (claimError) {
    reportFailure('compose', claimError);
    return null;
  }
  if (!claimed) return null;

  const id = await writeWelcome(supabase, userId, claimed.timezone);
  if (!id) {
    await supabase.from('profiles').update({ welcome_page_created: false }).eq('id', userId);
  }
  return id;
}

async function writeWelcome(
  supabase: DuringClient,
  userId: string,
  timezone: string,
): Promise<string | null> {
  // The residual category, as a drop with no category takes (H20i).
  const { data: categories } = await supabase
    .from('my_categories')
    .select('id, name')
    .order('position');
  const categoryId = (categories ?? []).find((c) => c.name === 'Day')?.id ?? categories?.[0]?.id;
  if (!categoryId) {
    reportFailure('compose', 'welcome page: no category');
    return null;
  }

  const { data: page, error } = await supabase
    .from('pages')
    .insert({
      owner_id: userId,
      title: WELCOME_PAGE.title,
      icon: WELCOME_PAGE.icon,
      declared_start: todayIn(timezone),
      declared_category_id: categoryId,
      // Planted, not written: the dashboard leaves it out of counts (H71).
      is_welcome: true,
    })
    .select('id')
    .single();
  if (error) {
    reportFailure('compose', error);
    return null;
  }

  const { error: blockError } = await supabase.from('notes').insert({
    author_id: userId,
    body: WELCOME_PAGE.note,
    media: [WELCOME_PAGE.photo],
    page_id: page.id,
    is_welcome: true,
  });
  if (blockError) {
    // Half a welcome is not the one promised: take the page back with it.
    await supabase.from('pages').delete().eq('id', page.id);
    reportFailure('compose', blockError);
    return null;
  }
  return page.id;
}
