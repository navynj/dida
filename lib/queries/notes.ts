import type { Database } from '@/lib/database.types';
import { getAuthUser, type DuringClient } from '@/lib/queries/profile';
import type { IsoDate } from '@/lib/time';

export type Note = Database['public']['Tables']['notes']['Row'];

/**
 * A block with the post it composes, because an unannotated block rests at
 * its post's declared date (H21f) and the key cannot be computed without it.
 * Its category is its post's (H24); the block's own went with 0042.
 */
export type NoteWithPage = Note & {
  page?: { declared_start: string | null; title: string } | null;
};

export const WITH_PAGE = '*, page:pages(declared_start, title)';

/**
 * One author's day, top level only. Chronological top to bottom (H2), with
 * date-only records first: they belong to the day without claiming a position
 * on its axis and render in the Daily Note area above it (SPEC 5, H5).
 *
 * Dormant (H20b) with the paged day; kept for P3's Swim.
 *
 * The author filter narrows, it does not protect: RLS decides what a viewer
 * may see. Without it the same call would also return rows seen through my
 * groups, which is the group's query, not the timeline's.
 */
export async function getNotesForDate(
  supabase: DuringClient,
  authorId: string,
  occurredOn: IsoDate,
): Promise<NoteWithPage[]> {
  const { data, error } = await supabase
    .from('notes')
    .select(WITH_PAGE)
    .eq('author_id', authorId)
    .eq('occurred_on', occurredOn)
    .is('parent_note_id', null)
    .order('occurred_time', { ascending: true, nullsFirst: true })
    .order('created_at', { ascending: true })
    .returns<NoteWithPage[]>();

  if (error) throw error;
  return data;
}

export async function getMyNotesForDate(
  supabase: DuringClient,
  occurredOn: IsoDate,
): Promise<NoteWithPage[]> {
  const user = await getAuthUser(supabase);
  if (!user) return [];

  return getNotesForDate(supabase, user.id, occurredOn);
}

/**
 * Splits a day into its two regions. Date-only records belong to the day
 * without claiming a position on its axis, so they stack in the Daily Note
 * area (SPEC 5.3, H5) and never appear on the timeline. Dormant (H20b).
 */
export function splitByRegion(notes: NoteWithPage[]): {
  notes: NoteWithPage[];
  timeline: NoteWithPage[];
} {
  return {
    notes: notes.filter((note) => note.occurred_time === null),
    timeline: notes.filter((note) => note.occurred_time !== null),
  };
}
