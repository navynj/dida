import { summarizeAll, type Page, type PageSummary } from '@/features/page/summary';
import type { DuringClient } from '@/lib/queries/profile';
import type { NoteWithPage } from '@/lib/queries/notes';

/** My posts. RLS makes them mine; the filter makes the intent legible. */
export async function getMyPages(supabase: DuringClient, ownerId: string): Promise<Page[]> {
  const { data, error } = await supabase
    .from('pages')
    .select('*')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data;
}

/** Every post summarised against its blocks, pageless blocks included, recent first. */
export function summarizePages(
  pages: Page[],
  notes: NoteWithPage[],
  timeZone: string,
  now: Date,
): PageSummary[] {
  return summarizeAll(pages, notes, timeZone, now);
}
