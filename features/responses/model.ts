/**
 * Reactions and replies on a note (H25): what a reader leaves under a
 * block. Neither is a note — no category, no date, never a record on the
 * board, never a side written on a joint page. Pure: the shapes and the
 * arithmetic every surface shares, so the post page and the top card agree
 * on what there is. The calendar board shows none of it.
 */

/** The six the picker offers before the keyboard (H25). */
export const QUICK_EMOJI = ['❤️', '😂', '😮', '😢', '👏', '🔥'] as const;

/** A reply's longest text (0030). */
export const REPLY_MAX = 500;

/** Replies shown under a block, on its page and on the top card, before "+n" (H25). */
export const REPLIES_SHOWN = 2;

export type ReactionRow = {
  note_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
  /** The group it was left in (0053); null for the record's owner from no group. */
  thread_group_id: string | null;
};

export type ReplyRow = {
  id: string;
  note_id: string;
  author_id: string;
  /** Null when hidden by the note's author, unless I wrote it or the note is mine. */
  body: string | null;
  created_at: string;
  edited_at: string | null;
  hidden: boolean;
  /** Left every group the note lives in, keeping their records ("Former member"). */
  former: boolean;
  /** The group it was written in (0053); null for the record's owner from no group. */
  thread_group_id: string | null;
  /** The words of the note it answers (H83, 0077); absent or null for the whole note. */
  quote?: string | null;
  /** Where those words stood in the note when it was written (0077). */
  quote_at?: number | null;
};

/**
 * One group's thread (0053): its replies only — the owner's from no group are
 * to the owner alone and never show in a group (H) — and its reactions with
 * the owner's from no group, as before (reactions are not part of H). The
 * owner reads another group's only in that group's tab. Null: no group to
 * narrow to, everything readable shows.
 */
export function inThread(value: NoteResponsesValue, group: string | null): NoteResponsesValue {
  if (group === null) return value;
  const ours = (row: { thread_group_id: string | null }): boolean =>
    row.thread_group_id === null || row.thread_group_id === group;
  return {
    reactions: value.reactions.filter(ours),
    replies: value.replies.filter((row) => row.thread_group_id === group),
  };
}

/** On the owner's own Home card: whose record it is, and each group's name. */
export type ThreadLabels = { owner: string; groups: Record<string, string> };

export type ThreadGroup = { key: string; label: string | null; value: NoteResponsesValue };

/**
 * The owner's Home card (0053, review): every thread, each said where it
 * came from — mine from no group first, unlabelled; then each group's, "in
 * Church"; then any whose group was deleted (0054: only the owner's and a
 * writer's from no group can be group-less, so anyone else's is closed).
 */
export function byThread(value: NoteResponsesValue, labels: ThreadLabels): ThreadGroup[] {
  const keyOf = (group: string | null, writer: string): string =>
    group ?? (writer === labels.owner ? '' : 'closed');
  const groups = new Map<string, ThreadGroup>([
    ['', { key: '', label: null, value: { reactions: [], replies: [] } }],
  ]);
  const group = (key: string): ThreadGroup => {
    let found = groups.get(key);
    if (!found) {
      const label =
        key === 'closed' ? 'in a deleted group' : `in ${labels.groups[key] ?? 'a group'}`;
      found = { key, label, value: { reactions: [], replies: [] } };
      groups.set(key, found);
    }
    return found;
  };
  for (const row of value.reactions)
    group(keyOf(row.thread_group_id, row.user_id)).value.reactions.push(row);
  for (const row of value.replies)
    group(keyOf(row.thread_group_id, row.author_id)).value.replies.push(row);
  const all = [...groups.values()];
  return [...all.filter((g) => g.key !== 'closed'), ...all.filter((g) => g.key === 'closed')];
}

/** One reaction chip: an emoji, how many, whether one is mine, and who (oldest first). */
export type ReactionChip = { emoji: string; count: number; mine: boolean; who: string[] };

/** A block's responses, as its section holds them. */
export type NoteResponsesValue = { reactions: ReactionRow[]; replies: ReplyRow[] };

const segmenter =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null;

/** The graphemes of a text: a flag or a family is one. */
export function graphemes(text: string): string[] {
  if (segmenter) return [...segmenter.segment(text)].map((s) => s.segment);
  return [...text];
}

/**
 * One emoji, as the picker's field may take it (H25): one grapheme, no
 * letters, digits or space, at most sixteen code units (0030's bound).
 */
export function isOneEmoji(text: string): boolean {
  const value = text.trim();
  if (value.length === 0 || value.length > 16 || graphemes(value).length !== 1) return false;
  return /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(value);
}

/** The last grapheme typed: the field keeps one, the newest. */
export function lastGrapheme(text: string): string {
  const all = graphemes(text.trim());
  return all.length > 0 ? all[all.length - 1] : '';
}

/** A block's chips: one per emoji, in the order each was first left. */
export function chipsOf(rows: ReactionRow[], noteId: string, me: string): ReactionChip[] {
  const chips = new Map<string, ReactionChip>();
  const ordered = rows
    .filter((r) => r.note_id === noteId)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  for (const row of ordered) {
    const chip = chips.get(row.emoji) ?? { emoji: row.emoji, count: 0, mine: false, who: [] };
    chip.count += 1;
    chip.mine ||= row.user_id === me;
    chip.who.push(row.user_id);
    chips.set(row.emoji, chip);
  }
  return [...chips.values()];
}

/** A tap on a chip: mine with that emoji goes if it is there, else it is added. */
export function toggled(
  rows: ReactionRow[],
  noteId: string,
  me: string,
  emoji: string,
  at: string = new Date().toISOString(),
  group: string | null = null,
): { rows: ReactionRow[]; on: boolean } {
  const mine = (r: ReactionRow) => r.note_id === noteId && r.user_id === me && r.emoji === emoji;
  if (rows.some(mine)) return { rows: rows.filter((r) => !mine(r)), on: false };
  return {
    rows: [
      ...rows,
      { note_id: noteId, user_id: me, emoji, created_at: at, thread_group_id: group },
    ],
    on: true,
  };
}

/** A block's replies, oldest first: the first two, and how many more wait behind "+n more replies". */
export function repliesShown(
  replies: ReplyRow[],
  noteId: string,
  expanded: boolean,
): { shown: ReplyRow[]; more: number } {
  const all = replies
    .filter((r) => r.note_id === noteId)
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  if (expanded || all.length <= REPLIES_SHOWN) return { shown: all, more: 0 };
  return { shown: all.slice(0, REPLIES_SHOWN), more: all.length - REPLIES_SHOWN };
}

/**
 * The newest thing someone else left on each of my notes: what the unseen
 * dot compares with the last time I opened the page (H25).
 */
export function latestFromOthers(
  value: NoteResponsesValue,
  me: string,
  mine: (noteId: string) => boolean,
): Record<string, string> {
  const latest: Record<string, string> = {};
  const note = (noteId: string, who: string, at: string) => {
    if (who === me || !mine(noteId)) return;
    if (!latest[noteId] || at > latest[noteId]) latest[noteId] = at;
  };
  for (const r of value.reactions) note(r.note_id, r.user_id, r.created_at);
  for (const r of value.replies) note(r.note_id, r.author_id, r.created_at);
  return latest;
}

/** "3m", "2h", "5d", else the date: a reply's age, short. */
export function relativeTime(iso: string, now: Date = new Date()): string {
  const seconds = Math.max(0, (now.getTime() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return 'now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  if (seconds < 86400 * 7) return `${Math.floor(seconds / 86400)}d`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
