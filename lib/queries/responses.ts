import {
  inThread,
  type ReactionRow,
  type ReplyRow,
  type NoteResponsesValue,
} from '@/features/responses/model';
import type { DuringClient } from '@/lib/queries/profile';

/**
 * Reactions and replies (H25, 0030). Every read goes through RLS or a
 * function that asks can_see_note, so a viewer only ever receives what
 * they may see: a locked note's, a stranger's, a former member's who
 * chose remove — none of it arrives.
 */

/**
 * Every reaction and reply on these notes I may read; given a group, only
 * that group's thread and the owner's from no group (0053).
 */
export async function getNoteResponses(
  supabase: DuringClient,
  noteIds: string[],
  group: string | null = null,
): Promise<NoteResponsesValue> {
  if (noteIds.length === 0) return { reactions: [], replies: [] };
  const [reactions, replies, quotes] = await Promise.all([
    supabase
      .from('note_reactions')
      .select('note_id, user_id, emoji, created_at, thread_group_id')
      .in('note_id', noteIds)
      .order('created_at'),
    supabase.rpc('note_replies_in', { p_notes: noteIds }),
    // The words a reply answers (H83, 0077): only of replies read above.
    supabase.rpc('note_reply_quotes_in', { p_notes: noteIds }),
  ]);
  if (reactions.error) throw reactions.error;
  if (replies.error) throw replies.error;
  if (quotes.error) throw quotes.error;
  const quoteOf = new Map((quotes.data ?? []).map((q) => [q.id, q]));
  const rows = (replies.data as ReplyRow[]).map((reply) => {
    const quoted = quoteOf.get(reply.id);
    return quoted ? { ...reply, quote: quoted.quote, quote_at: quoted.quote_at } : reply;
  });
  return inThread({ reactions: reactions.data as ReactionRow[], replies: rows }, group);
}

/**
 * Which of these notes are locked (C8): a locked note takes no reaction
 * or reply (0030). The lock row is its author's alone to read, so only my
 * own come back — anyone else's locked note never reaches me at all.
 */
export async function getLockedIds(supabase: DuringClient, noteIds: string[]): Promise<string[]> {
  if (noteIds.length === 0) return [];
  const { data, error } = await supabase
    .from('note_audience')
    .select('note_id')
    .eq('target_type', 'lock')
    .in('note_id', noteIds);
  if (error) throw error;
  return (data ?? []).map((r) => r.note_id);
}

/**
 * The newest thing someone else left on each of my notes in these
 * pages, by page then note: what the unseen dot compares with the
 * last time I opened the page on this device (H25).
 */
export async function getResponsesOnMine(
  supabase: DuringClient,
  me: string,
  mine: { id: string; pageKey: string }[],
  group: string | null = null,
): Promise<Record<string, Record<string, string>>> {
  const out: Record<string, Record<string, string>> = {};
  if (mine.length === 0) return out;
  const value = await getNoteResponses(
    supabase,
    mine.map((r) => r.id),
    group,
  );
  const keyOf = new Map(mine.map((r) => [r.id, r.pageKey]));
  const note = (noteId: string, who: string, at: string) => {
    const key = keyOf.get(noteId);
    if (!key || who === me) return;
    const byNote = (out[key] ??= {});
    if (!byNote[noteId] || at > byNote[noteId]) byNote[noteId] = at;
  };
  for (const r of value.reactions) note(r.note_id, r.user_id, r.created_at);
  for (const r of value.replies) note(r.note_id, r.author_id, r.created_at);
  return out;
}

/**
 * Every response by someone else on my notes in these pages, each with
 * the group whose thread it is in (0053; null: from no group): the group dot's
 * other half (H25). A group's dot counts only its own thread's — what the
 * group's page shows — never one left in another group, or on my Home.
 */
export async function responsesOnMine(
  supabase: DuringClient,
  me: string,
  pageIds: string[],
): Promise<{ pageId: string; group: string | null; at: string }[]> {
  if (pageIds.length === 0) return [];
  const { data: notes, error } = await supabase
    .from('notes')
    .select('id, page_id')
    .in('page_id', pageIds)
    .eq('author_id', me);
  if (error) throw error;
  const pageOf = new Map(notes.flatMap((r) => (r.page_id ? [[r.id, r.page_id]] : [])));
  const value = await getNoteResponses(supabase, [...pageOf.keys()]);
  const rows = [
    ...value.reactions.map((r) => ({ note: r.note_id, who: r.user_id, r })),
    ...value.replies.map((r) => ({ note: r.note_id, who: r.author_id, r })),
  ];
  return rows.flatMap(({ note, who, r }) => {
    const pageId = pageOf.get(note);
    return pageId && who !== me ? [{ pageId, group: r.thread_group_id, at: r.created_at }] : [];
  });
}
