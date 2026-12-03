import { notFound, redirect } from 'next/navigation';

import { noteMedia } from '@/lib/ripple-media';
import {
  byNewest,
  cardCategory,
  initialsOf,
  placeCard,
  type CardPhoto,
  type CardNote,
} from '@/features/home/grid';
import { CategoryPage } from '@/features/categories/category-page';
import { declaredRange, orderBlocks } from '@/features/page/block-day';
import { withGroupBadge } from '@/features/group/home-badge';
import { getMyCategories, getMyProfile } from '@/lib/queries/profile';
import { sharedPageIds, withResponded } from '@/features/home/responded';
import {
  getJointPages,
  getJointTogether,
  getMyFilings,
  getMyPlacements,
  getMyGroupNames,
  getPlacementTogether,
} from '@/lib/queries/groups';
import { getResponsesOnMine } from '@/lib/queries/responses';
import { getMyPages, summarizePages } from '@/lib/queries/pages';
import { getMyTrail } from '@/lib/queries/trail';
import { idFromUrl } from '@/lib/routes';
import { createClient } from '@/lib/supabase/server';

/**
 * A category's page (round 3): opened from its header on Home's grid. RLS
 * decides whether the category exists for this viewer; its posts are the ones
 * whose mark sits in its column.
 */
export default async function CategoryRoute({ params, searchParams }: PageProps<'/category/[id]'>) {
  const supabase = await createClient();
  const profile = await getMyProfile(supabase);
  if (!profile) redirect('/sign-in');

  const id = idFromUrl((await params).id);
  const top = (await searchParams).top;
  const [notes, categories, mine, filings, groups] = await Promise.all([
    getMyTrail(supabase, profile.id),
    getMyCategories(supabase),
    getMyPages(supabase, profile.id),
    getMyFilings(supabase),
    getMyGroupNames(supabase, profile.id),
  ]);
  const category = categories.find((c) => c.id === id);
  if (!category) notFound();
  // Joint pages I wrote on are posts here too, when I filed them in this
  // category (H45) — as on Home, never by a note's own category.
  const mineIds = new Set(mine.map((s) => s.id));
  const joints = await getJointPages(supabase, [
    ...new Set(notes.flatMap((r) => (r.page_id && !mineIds.has(r.page_id) ? [r.page_id] : []))),
  ]);
  const jointOf = new Map(joints.map((j) => [j.id, j]));
  const together = await getJointTogether(
    supabase,
    joints.map((j) => j.id),
  );
  // My group records I filed in this category (H45).
  const placements = mine.length > 0 ? await getMyPlacements(supabase, profile.id) : [];
  // Filled once any group has someone with it (0035), as on Home.
  const withByGroup = await getPlacementTogether(
    supabase,
    mine.map((s) => s.id),
  );
  const filled = new Set(
    mine
      .filter(
        (s) =>
          placements.some((p) => p.pageId === s.id && p.inviteAll) ||
          Object.values(withByGroup[s.id] ?? {}).some((ids) => ids.length > 0),
      )
      .map((s) => s.id),
  );
  const groupName = new Map(groups.map((p) => [p.id, p.name]));

  // Each card's notes with words or photos, in the detail sheet's order
  // (H42g), for the stack's thread; and its photos, shown under each
  // note's words on the top card.
  const threads = new Map<string, CardNote[]>();
  const photos = new Map<string, CardPhoto[]>();
  const rangeOf = new Map([...mine, ...joints].map((s) => [s.id, declaredRange(s)]));
  const byKey = new Map<string, typeof notes>();
  for (const note of notes) {
    const key = note.page_id ?? note.id;
    byKey.set(key, [...(byKey.get(key) ?? []), note]);
  }
  const inOrder = [...byKey].flatMap(([key, rows]) => orderBlocks(rows, rangeOf.get(key) ?? null));
  for (const note of inOrder) {
    if (!note.body && note.media.length === 0) continue;
    const key = note.page_id ?? note.id;
    const entry = { id: note.id, note: note.body ?? '', createdAt: note.created_at };
    const list = threads.get(key);
    if (list) list.push(entry);
    else threads.set(key, [entry]);
    if (note.media.length > 0) {
      photos.set(key, [...(photos.get(key) ?? []), ...noteMedia(note)]);
    }
  }
  const cards = summarizePages([...mine, ...joints], notes, profile.timezone, new Date())
    .filter((summary) => {
      const joint = jointOf.get(summary.id);
      // A group switched off my Home (0039) stays off its categories too.
      const off = new Set(groups.filter((p) => !p.onHome).map((p) => p.id));
      if (joint) return !off.has(joint.group_id!) && filings[joint.id] === id;
      if (summary.ownGroupId) return !off.has(summary.ownGroupId) && filings[summary.id] === id;
      return cardCategory(summary) === id;
    })
    .map((summary) => {
      const thread = threads.get(summary.id) ?? [];
      const pictured = photos.get(summary.id);
      const card = {
        ...placeCard(
          summary,
          thread.flatMap((r) => (r.note ? [r.note] : [])).join('\n\n'),
          profile.timezone,
          thread,
        ),
        ...(pictured ? { photos: pictured } : {}),
      };
      const joint = jointOf.get(summary.id);
      if (joint) {
        // Filled with Everyone on, or once anyone besides its maker is picked (0033).
        const filled =
          joint.joint_invite_all ||
          (together[joint.id] ?? []).some((uid) => uid !== joint.created_by);
        return withGroupBadge(
          { ...card, together: filled },
          {
            groupId: joint.group_id!,
            groupName: groupName.get(joint.group_id!) ?? null,
            linkedCategory: id,
            groupCategory: null,
          },
        );
      }
      // My own page carries the pencil; a block read alone has none.
      return summary.orphan
        ? card
        : { ...card, editable: true, ...(filled.has(summary.id) ? { together: true } : {}) };
    })
    .sort(byNewest);
  // What readers left (H25), on the posts others can read, as on Home: the
  // top card's chips and first replies, and the unseen dots.
  const shared = await sharedPageIds(supabase, profile.id, mine, joints);
  const [answered, respondedAt] = await Promise.all([
    withResponded(supabase, cards, shared),
    getResponsesOnMine(
      supabase,
      profile.id,
      notes.flatMap((r) =>
        r.page_id && shared.has(r.page_id) ? [{ id: r.id, pageKey: r.page_id }] : [],
      ),
    ),
  ]);
  const read = answered.map((card) => ({ ...card, respondedAt: respondedAt[card.page.id] }));

  return (
    <main className="water-ground flex h-dvh min-h-0 flex-col">
      <CategoryPage
        category={category}
        cards={read}
        categories={categories}
        initials={initialsOf(profile.display_name)}
        topParam={typeof top === 'string' ? top : null}
      />
    </main>
  );
}
