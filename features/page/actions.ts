'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { removeNoteMedia } from '@/lib/media';
import { MediaMetaInput, mediaMetaFor } from '@/lib/ripple-media';
import { createClient } from '@/lib/supabase/server';
import { getAuthUser } from '@/lib/queries/profile';
import { reported } from '@/lib/report-failure';

import {
  Header,
  ISO_DATE,
  refuseRange,
  revalidatePage,
  saveHeader,
  type PageResult,
} from './header';
import { pagePath } from '@/lib/routes';

export type { Header, PageResult } from './header';
export type Done = { ok: true } | { ok: false; message: string };

const Drop = Header.extend({
  /** The post's id, minted in the browser so the pill on the ground is the real one from the start. */
  id: z.uuid().optional(),
  /** The first block's body; empty makes a titled post with nothing in it yet. */
  body: z.string().trim().max(8000),
  media: z.array(z.string()).max(8),
  /** Each photo's size (0070), so a layout reserves its space. */
  mediaMeta: MediaMetaInput,
  /** Today in the author's zone: the post's date when none is given (H24). */
  today: z.string().regex(ISO_DATE),
  /** The first block's own day, when the post has a range (0031). */
  blockDay: z.string().regex(ISO_DATE).nullable().optional(),
  /** The custom shelf to sit on, if any (H21e). */
  sessionId: z.uuid().nullable(),
});

export type Drop = z.infer<typeof Drop>;

/**
 * The post sheet's one commit (SPEC 6): a post and, with it, its first block.
 * A line with no title is an untitled post whose line is its block; a title
 * with nothing under it is a post with nothing in it yet; both are complete.
 * The post carries the category and the date (H24): no date given is today, no
 * category given is the residual one; the block carries neither.
 */
export async function dropPage(input: Drop): Promise<PageResult> {
  return reported('compose', () => dropPageWork(input));
}

async function dropPageWork(input: Drop): Promise<PageResult> {
  const parsed = Drop.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'That page is incomplete.' };
  const drop = parsed.data;
  const refused = refuseRange(drop);
  if (refused) return { ok: false, message: refused };
  if (!drop.title && !drop.body && drop.media.length === 0 && !drop.declaredCategoryId) {
    return { ok: false, message: 'Nothing to drop.' };
  }

  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) return { ok: false, message: 'Sign in again to drop this.' };

  const categoryId = drop.declaredCategoryId ?? (await residualCategory(supabase));
  if (!categoryId) return { ok: false, message: 'There is no category to drop into.' };

  const { data: page, error } = await supabase
    .from('pages')
    .insert({
      ...(drop.id ? { id: drop.id } : {}),
      owner_id: user.id,
      title: drop.title,
      declared_start: drop.declaredStart ?? drop.today,
      declared_end: drop.declaredStart ? drop.declaredEnd : null,
      declared_category_id: categoryId,
      icon: drop.icon || null,
      session_id: drop.sessionId,
    })
    .select('*')
    .single();
  if (error) return { ok: false, message: error.message };

  const hasBlock = drop.body.length > 0 || drop.media.length > 0;
  if (hasBlock) {
    const { error: blockError } = await supabase.from('notes').insert({
      author_id: user.id,
      body: drop.body.length > 0 ? drop.body : null,
      media: drop.media,
      media_meta: mediaMetaFor(drop.media, drop.mediaMeta ?? {}),
      page_id: page.id,
      // Its own day inside the post's range (0031); the database checks it.
      ...(drop.blockDay && drop.declaredEnd ? { occurred_on: drop.blockDay } : {}),
    });
    if (blockError) {
      // A post without the words that made it is not what was dropped.
      await supabase.from('pages').delete().eq('id', page.id);
      return { ok: false, message: blockError.message };
    }
  }

  revalidatePage(page.id);
  return { ok: true, page };
}

/** Day, if the account still has it; else the first category (H20i). */
async function residualCategory(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<string | null> {
  const { data } = await supabase.from('my_categories').select('id, name').order('position');
  return (data ?? []).find((c) => c.name === 'Day')?.id ?? data?.[0]?.id ?? null;
}

/**
 * Edits a post's header in place: title, range, category. RLS makes it mine;
 * the update touches no block, and every block follows at once (H24): a
 * block's category and date are its post's.
 */
/**
 * A page's description (0037): set, changed, or taken off (empty is none).
 * My own page, or a joint one by any current member — RLS holds that, as
 * for its title.
 */
export async function setPageDescription(id: string, text: string): Promise<Done> {
  return reported('edit', () => setPageDescriptionWork(id, text));
}

async function setPageDescriptionWork(id: string, text: string): Promise<Done> {
  const parsed = z
    .object({ id: z.uuid(), text: z.string().trim().max(2000) })
    .safeParse({ id, text });
  if (!parsed.success) return { ok: false, message: 'A description is up to 2,000 characters.' };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('pages')
    .update({ description: parsed.data.text || null })
    .eq('id', parsed.data.id)
    .select('id');
  if (error) return { ok: false, message: error.message };
  if (!data?.length) return { ok: false, message: 'That page is not yours to describe.' };
  revalidatePath('/');
  revalidatePath(pagePath(id));
  return { ok: true };
}

export async function updatePageHeader(id: string, input: Header): Promise<PageResult> {
  return reported('edit', () => saveHeader(id, input));
}

/** Pins or unpins a post (H21g). */
export async function setPagePinned(id: string, pinned: boolean): Promise<Done> {
  const supabase = await createClient();
  const { error } = await supabase
    .from('pages')
    .update({ pinned_at: pinned ? new Date().toISOString() : null })
    .eq('id', id);
  if (error) return { ok: false, message: error.message };
  revalidatePage(id);
  return { ok: true };
}

/**
 * Deletes a post **and its blocks** (H21, the reversal of H20d): the FK
 * cascades, and the media is gathered first because afterwards nothing says
 * which objects were theirs (H17). Hard, with no undo.
 */
export async function deletePage(id: string): Promise<Done> {
  const supabase = await createClient();

  const { data: blocks } = await supabase.from('notes').select('media').eq('page_id', id);
  const paths = (blocks ?? []).flatMap((row) => row.media);

  const { error } = await supabase.from('pages').delete().eq('id', id);
  if (error) return { ok: false, message: error.message };

  await removeNoteMedia(paths);
  revalidatePage();
  return { ok: true };
}
