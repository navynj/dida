'use server';

import { z } from 'zod';

import { ISO_DATE, revalidatePage } from '@/features/page/header';
import { MediaMetaInput, mediaMetaFor } from '@/lib/note-media';
import { getAuthUser } from '@/lib/queries/profile';
import { reported } from '@/lib/report-failure';
import { createClient } from '@/lib/supabase/server';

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
});

const Dump = z
  .array(DumpPage)
  .min(1)
  .refine((pages) => pages.reduce((n, p) => n + p.media.length, 0) <= DUMP_PHOTOS_MAX, {
    message: 'Too many photos in one dump.',
  });

export type DumpPage = z.infer<typeof DumpPage>;
export type DumpResult = { ok: true } | { ok: false; message: string };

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

  // The words first, then the photos in the order they were taken; a few
  // milliseconds apart, so a page reads its notes in that order.
  const base = Date.now();
  let step = 0;
  const notes = pages.flatMap((p) => {
    const groups = inNotes(p.media);
    if (groups.length === 0) groups.push([]);
    return groups.flatMap((media, k) => {
      const body = k === 0 && p.body ? p.body : null;
      if (!body && media.length === 0) return [];
      return [
        {
          author_id: user.id,
          page_id: p.id,
          body,
          media,
          media_meta: mediaMetaFor(media, p.mediaMeta ?? {}),
          created_at: new Date(base + step++).toISOString(),
        },
      ];
    });
  });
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

  revalidatePage();
  return { ok: true };
}
