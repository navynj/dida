import type { Page } from '@/features/page/summary';
import type { DuringClient } from '@/lib/queries/profile';
import { getMyPlacements } from '@/lib/queries/groups';
import { getLockedIds, getNoteResponses } from '@/lib/queries/responses';

import type { Card } from './grid';

/**
 * The posts of mine others can read (H25): where a top card offers
 * reactions and replies. A group's own (joint), a Just-mine one, or one
 * shared to a group. Home and a category's page read the same rule.
 */
export async function sharedPageIds(
  supabase: DuringClient,
  me: string,
  mine: Page[],
  joints: Page[],
  /** My placements, when the caller has read them already. */
  known?: Awaited<ReturnType<typeof getMyPlacements>>,
): Promise<Set<string>> {
  const placed = known ?? (await getMyPlacements(supabase, me));
  return new Set([
    ...joints.map((j) => j.id),
    ...mine.flatMap((s) => (s.own_group_id ? [s.id] : [])),
    ...placed.flatMap((p) => (p.shared ? [p.pageId] : [])),
  ]);
}

/**
 * Each card others can read, with what readers left on its notes and my
 * locked ones among them, for the top card (H25, review). A card nobody
 * else reads carries none.
 */
export async function withResponded(
  supabase: DuringClient,
  cards: Card[],
  shared: Set<string>,
  /** My own records' cards, which keep every thread, each labelled with its group (0053). */
  mine?: { me: string; ids: Set<string>; groupNames: Map<string, string> },
): Promise<Card[]> {
  const answerable = cards.flatMap((c) => (shared.has(c.page.id) ? c.notes.map((r) => r.id) : []));
  const [responded, locked] = await Promise.all([
    getNoteResponses(supabase, answerable),
    getLockedIds(supabase, answerable),
  ]);
  return cards.map((card) => {
    if (!shared.has(card.page.id)) return card;
    const ids = new Set(card.notes.map((r) => r.id));
    return {
      ...card,
      responded: {
        value: {
          reactions: responded.reactions.filter((r) => ids.has(r.note_id)),
          replies: responded.replies.filter((r) => ids.has(r.note_id)),
        },
        locked,
        ...(mine?.ids.has(card.page.id)
          ? { labels: { owner: mine.me, groups: Object.fromEntries(mine.groupNames) } }
          : {}),
      },
    };
  });
}
