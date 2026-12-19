'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { ISO_DATE, revalidatePage } from '@/features/page/header';
import { MediaMetaInput, mediaMetaFor } from '@/lib/note-media';
import { pushAfter } from '@/lib/notifications/after';
import { getAuthUser } from '@/lib/queries/profile';
import { reported } from '@/lib/report-failure';
import { createClient } from '@/lib/supabase/server';
import { groupPath } from '@/lib/routes';

import { DUMP_PHOTOS_MAX, PAGE_PHOTOS_MAX, inNotes } from './plan';

const DumpPage = z.object({
  /** Minted in the browser, so the card seated at once is the real one. */
  id: z.uuid(),
  title: z.string().trim().max(120),
  body: z.string().trim().max(8000),
  date: z.string().regex(ISO_DATE),
  categoryId: z.uuid().nullable(),
  media: z.array(z.string()).max(PAGE_PHOTOS_MAX),
  mediaMeta: MediaMetaInput,
  /** The groups it is shared to, each on a category of that group (H75), as the composer's Share to. */
  share: z
    .array(z.object({ groupId: z.uuid(), groupCategoryId: z.uuid() }))
    .max(32)
    .default([]),
});

const Dump = z
  .array(DumpPage)
  .min(1)
  .refine((pages) => pages.reduce((n, p) => n + p.media.length, 0) <= DUMP_PHOTOS_MAX, {
    message: 'Too many photos in one dump.',
  });

export type DumpPage = z.infer<typeof DumpPage>;
export type DumpResult = { ok: true } | { ok: false; message: string; landed?: true };

/**
 * The photo dump's one commit (H88): every page at once, each on its own
 * day, its photos in notes of eight under the words written in the review.
 * One write, one render: the pages and notes go in two inserts and the
 * paths are revalidated once. A failure past the pages takes them back, so
 * a dump lands whole or not at all.
 */
export async function dropDump(pages: DumpPage[]): Promise<DumpResult> {
  return reported('compose', () => dropDumpWork(pages));
}

async function dropDumpWork(input: DumpPage[]): Promise<DumpResult> {
  const parsed = Dump.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'That dump is incomplete.' };
  const pages = parsed.data;
  if (pages.some((p) => !p.title && !p.body && p.media.length === 0)) {
    return { ok: false, message: 'A page in that dump is empty.' };
  }

  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) return { ok: false, message: 'Sign in again to drop this.' };

  // Day, if the account still has it; else the first category (H20i), as dropPage.
  const { data: mine } = await supabase.from('my_categories').select('id, name').order('position');
  const residual = (mine ?? []).find((c) => c.name === 'Day')?.id ?? mine?.[0]?.id ?? null;
  if (pages.some((p) => !p.categoryId) && !residual) {
    return { ok: false, message: 'There is no category to drop into.' };
  }

  const { error } = await supabase.from('pages').insert(
    pages.map((p) => ({
      id: p.id,
      owner_id: user.id,
      title: p.title,
      declared_start: p.date,
      declared_end: null,
      declared_category_id: p.categoryId ?? residual!,
      icon: null,
      session_id: null,
    })),
  );
  if (error) return { ok: false, message: error.message };

  const notes = notesFor(pages, user.id);
  if (notes.length > 0) {
    const { error: noteError } = await supabase.from('notes').insert(notes);
    if (noteError) {
      // Pages without the photos that made them are not what was dropped.
      await supabase
        .from('pages')
        .delete()
        .in(
          'id',
          pages.map((p) => p.id),
        );
      return { ok: false, message: noteError.message };
    }
  }

  // Shared after the pages exist, as the composer's drop is (placeNewPage):
  // one insert for every page and group. A refusal here leaves the pages,
  // private, and says so.
  const placements = pages.flatMap((p) =>
    p.share.map((pick) => ({
      page_id: p.id,
      group_id: pick.groupId,
      group_category_id: pick.groupCategoryId,
    })),
  );
  revalidatePage();
  if (placements.length === 0) return { ok: true };
  pushAfter();
  new Set(placements.map((p) => p.group_id)).forEach((id) => revalidatePath(groupPath(id)));
  revalidatePath('/group');
  const { error: placeError } = await supabase.from('page_placements').insert(placements);
  if (placeError) {
    return { ok: false, message: `Dropped, but not shared: ${placeError.message}`, landed: true };
  }
  return { ok: true };
}

const GroupDumpPage = DumpPage.omit({ categoryId: true, share: true }).extend({
  /** The group category it is filed on: a group record must have one. */
  groupCategoryId: z.uuid(),
});

const GroupDump = z
  .array(GroupDumpPage)
  .min(1)
  .refine((pages) => pages.reduce((n, p) => n + p.media.length, 0) <= DUMP_PHOTOS_MAX, {
    message: 'Too many photos in one dump.',
  });

export type GroupDumpPage = z.infer<typeof GroupDumpPage>;

/**
 * A photo dump from a group's ground (H88): every page my group record
 * there (as the composer's own drop from a group, `create_own_group_page`),
 * each on its group category, its photos in notes of eight. A failure takes
 * back every page made so far, so the dump lands whole or not at all.
 */
export async function dropGroupDump(groupId: string, pages: GroupDumpPage[]): Promise<DumpResult> {
  return reported('compose', () => dropGroupDumpWork(groupId, pages));
}

async function dropGroupDumpWork(groupId: string, input: GroupDumpPage[]): Promise<DumpResult> {
  const parsed = GroupDump.safeParse(input);
  if (!parsed.success || !z.uuid().safeParse(groupId).success) {
    return { ok: false, message: 'That dump is incomplete.' };
  }
  const pages = parsed.data;
  if (pages.some((p) => !p.title && !p.body && p.media.length === 0)) {
    return { ok: false, message: 'A page in that dump is empty.' };
  }
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) return { ok: false, message: 'Sign in again to drop this.' };

  const made: string[] = [];
  const undo = async (message: string): Promise<DumpResult> => {
    // Deleting a page takes its placement with it (0014).
    if (made.length > 0) await supabase.from('pages').delete().in('id', made);
    return { ok: false, message };
  };
  for (const p of pages) {
    const { error } = await supabase.rpc('create_own_group_page', {
      p_id: p.id,
      p_group: groupId,
      p_group_category: p.groupCategoryId,
      p_title: p.title,
      p_declared_start: p.date,
    });
    if (error) return undo(error.message);
    made.push(p.id);
  }
  const notes = notesFor(pages, user.id);
  if (notes.length > 0) {
    const { error } = await supabase.from('notes').insert(notes);
    if (error) return undo(error.message);
  }
  pushAfter();
  revalidatePage();
  revalidatePath('/group');
  revalidatePath(groupPath(groupId));
  return { ok: true };
}

/**
 * The words first, then the photos in the order they were taken, in notes
 * of eight; a few milliseconds apart, so a page reads its notes in that order.
 */
function notesFor(
  pages: Array<Pick<DumpPage, 'id' | 'body' | 'media' | 'mediaMeta'>>,
  authorId: string,
) {
  const base = Date.now();
  let step = 0;
  return pages.flatMap((p) => {
    const groups = inNotes(p.media);
    if (groups.length === 0) groups.push([]);
    return groups.flatMap((media, k) => {
      const body = k === 0 && p.body ? p.body : null;
      if (!body && media.length === 0) return [];
      return [
        {
          author_id: authorId,
          page_id: p.id,
          body,
          media,
          media_meta: mediaMetaFor(media, p.mediaMeta ?? {}),
          created_at: new Date(base + step++).toISOString(),
        },
      ];
    });
  });
}
