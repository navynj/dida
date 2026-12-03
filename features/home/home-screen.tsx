import { redirect } from 'next/navigation';

import {
  byNewest,
  initialsOf,
  placeCard,
  type Card,
  type CardFace,
  type CardPhoto,
  type CardNote,
  inLeftGroup,
  ownGroupColumn,
  type GridColumn,
} from '@/features/home/grid';
import { FreshOnArrival } from '@/features/home/fresh-on-arrival';
import { NotifyCard } from '@/features/notifications/notify-card';
import { HomeGround } from '@/features/home/home-ground';
import { homeViewParam, scopedMonth } from '@/features/home/scope';
import { getMyCategories, getMyProfile } from '@/lib/queries/profile';
import { withGroupBadge } from '@/features/group/home-badge';
import {
  getJointPages,
  getMyJointShells,
  getMyFilings,
  getHandedNotes,
  getMyHandedThreads,
  getMyLeftGroupNotes,
  getMyOriginTags,
  getJointTogether,
  getMyPlacements,
  getMyGroupNames,
  getMyThreadNotes,
  getPlacementTogether,
  type MyThreadNote,
} from '@/lib/queries/groups';
import { effectiveLayout } from '@/features/month-board/board-layout';
import { getHomeLayouts } from '@/lib/queries/layouts';
import { getMyPages, summarizePages } from '@/lib/queries/pages';
import { getResponsesOnMine } from '@/lib/queries/responses';
import { sharedPageIds, withResponded } from '@/features/home/responded';
import { WITH_PAGE, type NoteWithPage } from '@/lib/queries/notes';
import { getMyTrail } from '@/lib/queries/trail';
import { originTag } from '@/features/group/origin-tag';
import { groupPageHref } from '@/features/group/group-cards';
import { declaredRange, orderBlocks } from '@/features/page/block-day';
import type { Page } from '@/features/page/summary';
import { createClient } from '@/lib/supabase/server';
import { todayIn } from '@/lib/time';
import { signGroupPhotos } from '@/lib/avatars';
import { noteMedia } from '@/lib/ripple-media';

/**
 * Home (SPEC 5, H22): the water ground — the category grid or the date list
 * above, the diving board below. Placed by day; not a feed — nothing anyone
 * else wrote arrives on it. The whole archive comes down at once (one
 * person's few months); the grid renders days as they are scrolled to.
 *
 * `?m=YYYY-MM` opens on that month's newest post; `?top=<id>` opens with
 * that post on top — where a post's page sends Home back to (review);
 */
export async function HomeScreen({
  m,
  top,
  view,
  welcome = false,
}: {
  m?: string;
  top?: string;
  /** `?view=`: the view to open on, from a category page's tabs (review); else the Calendar. */
  view?: string;
  /** `?welcome`: a first sign-in, so the notifications card while I am in no group (review). */
  welcome?: boolean;
}) {
  const supabase = await createClient();
  const profile = await getMyProfile(supabase);

  // The proxy guarantees a session; a missing profile means the bootstrap did
  // not complete, so send the visitor back through it.
  if (!profile) redirect('/sign-in');

  const now = new Date();
  const today = todayIn(profile.timezone);
  const month = m ? scopedMonth(m, today) : null;

  // Every read below that needs only who I am, in one wave (review: a
  // place switch was ~16 sequential round trips); each later one starts as
  // soon as what it needs is known and is awaited only where it is used.
  const [notes, categories, mine, groups, originTags, filings, made, myThreads, leftGroup, placed] =
    await Promise.all([
      getMyTrail(supabase, profile.id),
      getMyCategories(supabase),
      getMyPages(supabase, profile.id),
      getMyGroupNames(supabase, profile.id),
      getMyOriginTags(supabase, profile.id),
      // Where I filed records not in my categories (H45).
      getMyFilings(supabase),
      // One I made with no note of mine yet sits in its group's column (review).
      getMyJointShells(supabase, profile.id),
      // Friends' records I added my side to (0035).
      getMyThreadNotes(supabase),
      // Ones on a joint page of a group I left (0041): that group's column.
      getMyLeftGroupNotes(supabase),
      getMyPlacements(supabase, profile.id),
    ]);
  // My notes on joint pages show here too (H23): the page, with only
  // my notes on it, in my category its group category is brought into (H24). One I
  // can no longer read (a group I left) still shows its notes, as posts of
  // one.
  const mineIds = new Set(mine.map((s) => s.id));
  // Friends' records I added my side to (0035): each in the group I wrote it
  // in, as that group sees it; the record row read while it is shared there,
  // else kept from my side's own reading, "no longer shared".
  const threadOf = new Map(myThreads.map((t) => [t.pageId, t]));
  const friendIds = [...threadOf.keys()];
  // The second wave: what the first named.
  const [written, { data: friendRows }, { data: theirRows }, withByGroup, handed] =
    await Promise.all([
      getJointPages(supabase, [
        ...new Set(notes.flatMap((r) => (r.page_id && !mineIds.has(r.page_id) ? [r.page_id] : []))),
      ]),
      friendIds.length
        ? supabase.from('pages').select('*').in('id', friendIds)
        : Promise.resolve({ data: [] as Page[] }),
      // Every note I can read on my records and theirs (0035): Home shows a
      // record with exactly those. On a friend's, only the group I wrote in.
      mine.length + friendIds.length > 0
        ? supabase
            .from('notes')
            .select(WITH_PAGE)
            .in('page_id', [...mine.map((s) => s.id), ...friendIds])
            .neq('author_id', profile.id)
            .is('parent_note_id', null)
            .returns<NoteWithPage[]>()
        : Promise.resolve({ data: [] as NoteWithPage[] }),
      // With, per group, on my records (0035): filled on Home once any group has
      // someone with it.
      getPlacementTogether(
        supabase,
        mine.map((s) => s.id),
      ),
      // Threads my records handed to a group I left with remove (0061).
      getMyHandedThreads(
        supabase,
        mine.map((s) => s.id),
      ),
    ]);
  // A handed thread reads as it stood when I left, on my record, under the
  // group I left (0061).
  const handedRows = await getHandedNotes(supabase, handed);
  const joints = [...written, ...made.filter((shell) => !written.some((j) => j.id === shell.id))];
  const friends: Page[] = friendIds.map(
    (id) => (friendRows ?? []).find((row) => row.id === id) ?? fromThread(threadOf.get(id)!),
  );
  const friendIdSet = new Set(friendIds);
  const theirs = [...(theirRows ?? []), ...handedRows].filter((r) => {
    const friend = r.page_id ? threadOf.get(r.page_id) : undefined;
    return !friend || !r.thread_group_id || r.thread_group_id === friend.groupId;
  });
  // The third wave, started together: what the joints and the others' notes name.
  const namesRead = theirs.length
    ? supabase
        .from('profiles')
        .select('id, display_name')
        .in('id', [...new Set(theirs.flatMap((r) => (r.author_id ? [r.author_id] : [])))])
    : Promise.resolve({ data: [] as { id: string; display_name: string }[] });
  const jointReads =
    joints.length > 0
      ? Promise.all([
          supabase
            .from('notes')
            .select('page_id, author_id, created_at')
            .in(
              'page_id',
              joints.map((j) => j.id),
            )
            .is('parent_note_id', null)
            .order('created_at'),
          supabase
            .from('group_members')
            .select('group_id, user_id')
            .in('group_id', [...new Set(joints.map((j) => j.group_id!))])
            .is('left_at', null),
          getJointTogether(
            supabase,
            joints.map((j) => j.id),
          ),
        ])
      : null;
  const jointCategoriesRead =
    joints.length > 0
      ? supabase
          .from('group_categories')
          .select('id, name, icon')
          .in('id', [...new Set(joints.map((j) => j.group_category_id!))])
      : null;
  // The calendar's layouts (0025): mine on Home; else, for a joint page,
  // its group's — wholly one or the other, never a mix. And the Category view's,
  // kept apart (0045).
  const jointPlaces = joints.map((j) => ({ pageId: j.id, groupId: j.group_id! }));
  const layoutsRead = Promise.all([
    getHomeLayouts(supabase, profile.id, jointPlaces),
    getHomeLayouts(supabase, profile.id, jointPlaces, 'category'),
  ]);
  const sharedRead = sharedPageIds(supabase, profile.id, mine, joints, placed);
  const { data: theirNames } = await namesRead;
  const initialsBy = new Map((theirNames ?? []).map((n) => [n.id, initialsOf(n.display_name)]));
  const boards = [...mine, ...joints, ...friends];
  const summaries = summarizePages(boards, [...notes, ...theirs], profile.timezone, now);
  const groupName = new Map(groups.map((p) => [p.id, p.name]));
  const jointGroup = new Map(joints.map((j) => [j.id, j.group_id!]));
  // Who started each joint page: its title is theirs (H63).
  const jointMaker = new Map(joints.map((j) => [j.id, j.created_by]));
  // A joint entry sits in the category of mine I filed it in, else in its group's
  // column (H45): my filing, never the record.
  const linkedCategory = new Map(joints.map((j) => [j.id, filings[j.id] ?? null]));
  // My group records too: filed, else their group's column (H45).
  const myPlacements = mine.length > 0 ? placed : [];
  const filledMine = new Set(
    mine
      .filter(
        (s) =>
          myPlacements.some((p) => p.pageId === s.id && p.inviteAll) ||
          Object.values(withByGroup[s.id] ?? {}).some((ids) => ids.length > 0),
      )
      .map((s) => s.id),
  );
  const ownAt = new Map(
    mine.flatMap((s) => {
      if (!s.own_group_id) return [];
      const at = myPlacements.find((p) => p.pageId === s.id && p.groupId === s.own_group_id);
      return at ? [[s.id, at] as const] : [];
    }),
  );
  const ownCategory = new Map([...ownAt].map(([id, at]) => [id, at.groupCategoryId] as const));
  const ownShownIn = (s: { id: string; own_group_id: string | null }): string | null =>
    ownAt.get(s.id)?.groupId ?? s.own_group_id;
  const ownHome = new Map(
    mine.flatMap((s) => (s.own_group_id ? [[s.id, filings[s.id] ?? null] as const] : [])),
  );
  // Who has written on each joint page and which invitees have not (0033),
  // for its faces and its open slot on the Board. A group I left shows neither
  // anyone else's notes nor its members: only my own face, no slot.
  const jointFaces = new Map<
    string,
    { together: boolean; writers: CardFace[]; waitsForMe: boolean }
  >();
  if (joints.length > 0) {
    const [{ data: wrote }, { data: members }, together] = await jointReads!;
    const face = (id: string): CardFace => ({
      authorId: id,
      initials: id === profile.id ? initialsOf(profile.display_name) : '',
    });
    for (const j of joints) {
      const writers = [
        ...new Set(
          (wrote ?? []).flatMap((r) => (r.page_id === j.id && r.author_id ? [r.author_id] : [])),
        ),
      ];
      const current = (members ?? [])
        .filter((m) => m.group_id === j.group_id)
        .map((m) => m.user_id);
      jointFaces.set(j.id, {
        // Filled with Everyone on, or once anyone besides its maker is picked (0033).
        together: j.joint_invite_all || (together[j.id] ?? []).some((id) => id !== j.created_by),
        writers: writers.map(face),
        // Together's slot (0033, H42e): mine alone, while I am with it and have not written.
        waitsForMe:
          (together[j.id] ?? []).includes(profile.id) &&
          current.includes(profile.id) &&
          !writers.includes(profile.id),
      });
    }
  }

  // The joint page's group category, for its tag "<Group> · <emoji> <group category>".
  const jointCategory = new Map<string, { name: string; icon: string | null }>();
  if (joints.length > 0) {
    const { data: categories } = await jointCategoriesRead!;
    const categoryById = new Map((categories ?? []).map((l) => [l.id, l]));
    for (const j of joints) {
      const category = categoryById.get(j.group_category_id!);
      if (category) jointCategory.set(j.id, { name: category.name, icon: category.icon });
    }
  }

  // My group records and joint records (0014, 0033): a column per group after
  // my categories, headed by the group's monogram and name — "A group you left" with
  // a neutral tile once I cannot read it — each mark showing its group category's
  // emoji while I can; one I filed in a category of mine sits there (H45).
  const ownGroups = [
    ...new Set([
      ...mine.flatMap((s) =>
        s.own_group_id && (ownHome.get(s.id) ?? null) === null ? [ownShownIn(s)!] : [],
      ),
      ...joints.flatMap((j) => ((linkedCategory.get(j.id) ?? null) === null ? [j.group_id!] : [])),
      // A friend's record sits in the group's column, or where I filed it (0035, H45).
      ...myThreads.flatMap((t) => (filings[t.pageId] ? [] : [t.groupId])),
      ...leftGroup.values(),
    ]),
  ];
  const ownCategoryIcon = new Map<string, string | null>();
  // Read beside the groups' photos below.
  const ownCategoriesRead =
    ownCategory.size > 0
      ? supabase
          .from('group_categories')
          .select('id, icon')
          .in('id', [...new Set(ownCategory.values())])
      : null;
  if (ownCategoriesRead) {
    const { data: categories } = await ownCategoriesRead;
    const iconOf = new Map((categories ?? []).map((l) => [l.id, l.icon]));
    for (const [id, category] of ownCategory) ownCategoryIcon.set(id, iconOf.get(category) ?? null);
  }
  // A group I am in shows its photo (0024); one I left keeps the neutral tile.
  // A joint page's group shows its photo on Home too, where its mark is (review).
  const jointGroups = new Set(jointGroup.values());
  // Every group a record of mine is shared to now (review): its faces' place
  // on the Calendar shows them all, not me.
  const sharedTo = new Map<string, string[]>();
  for (const p of myPlacements) {
    if (!p.shared || !groupName.has(p.groupId)) continue;
    sharedTo.set(p.pageId, [...(sharedTo.get(p.pageId) ?? []), p.groupId]);
  }
  const sharedGroupIds = new Set([...sharedTo.values()].flat());
  const columnPhotos = await signGroupPhotos(
    supabase,
    groups
      .filter((p) => ownGroups.includes(p.id) || jointGroups.has(p.id) || sharedGroupIds.has(p.id))
      .map((p) => ({ id: p.id, version: p.photoVersion })),
  );
  const groupColumns: GridColumn[] = ownGroups
    .filter((id) => groups.find((p) => p.id === id)?.onHome !== false)
    .map((id) => {
      const name = groupName.get(id);
      return {
        id: ownGroupColumn(id),
        name: name ?? 'A group you left',
        icon: null,
        monogram: name ?? '',
        photo: name ? (columnPhotos[id] ?? null) : null,
        href: null,
      };
    });

  // A card's notes: its blocks with words or photos, in the detail sheet's
  // order (H42g: by day on a range, else as written; mine and others' read
  // together) — the top card shows each one's photos under its words. A lone
  // block's is its own.
  const threads = new Map<string, CardNote[]>();
  const rangeOf = new Map(boards.map((b) => [b.id, declaredRange(b)]));
  const byKey = new Map<string, typeof notes>();
  for (const note of [...notes, ...theirs]) {
    const key = note.page_id ?? note.id;
    byKey.set(key, [...(byKey.get(key) ?? []), note]);
  }
  const inOrder = [...byKey].flatMap(([key, rows]) => orderBlocks(rows, rangeOf.get(key) ?? null));
  for (const note of inOrder) {
    // A part removed by a hand-over (0061) has no words, so no line here.
    if ((!note.body && note.media.length === 0) || !note.author_id) continue;
    const key = note.page_id ?? note.id;
    const author = note.author_id;
    const entry = {
      id: note.id,
      note: note.body ?? '',
      createdAt: note.created_at,
      byMe: author === profile.id,
      ...(author !== profile.id
        ? { authorId: author, initials: initialsBy.get(author) ?? '' }
        : {}),
    };
    const list = threads.get(key);
    if (list) list.push(entry);
    else threads.set(key, [entry]);
  }
  // My record's sides, a line per group: its members' notes there (0035).
  const sidesOf = new Map<string, { label: string; count: number }[]>();
  for (const r of theirs) {
    if (!r.page_id || !r.thread_group_id || !mineIds.has(r.page_id)) continue;
    const list = sidesOf.get(r.page_id) ?? [];
    const label = groupName.get(r.thread_group_id) ?? 'A group you left';
    const at = list.find((x) => x.label === label);
    if (at) at.count += 1;
    else list.push({ label, count: 1 });
    sidesOf.set(r.page_id, list);
  }
  // A card's photos, for the Board view: every image across its notes, in their order.
  const photos = new Map<string, CardPhoto[]>();
  for (const note of inOrder) {
    const key = note.page_id ?? note.id;
    const list = photos.get(key) ?? [];
    const media = noteMedia(note);
    if (media.length === 0) continue;
    list.push(...media);
    photos.set(key, list);
  }
  // A group switched off my Home (0039): what I wrote there stays off it —
  // my group records, its joint records, my side on someone's record there.
  const offHome = new Set(groups.filter((p) => !p.onHome).map((p) => p.id));
  const writtenIn = (summary: { id: string; ownGroupId: string | null }): string | null =>
    summary.ownGroupId ??
    jointGroup.get(summary.id) ??
    (friendIdSet.has(summary.id) ? (threadOf.get(summary.id)?.groupId ?? null) : null);
  const cards: Card[] = summaries
    .filter((summary) => {
      const group = writtenIn(summary);
      return !group || !offHome.has(group);
    })
    .map((summary) => {
      const thread = threads.get(summary.id) ?? [];
      const placed = placeCard(
        summary,
        thread.flatMap((r) => (r.note ? [r.note] : [])).join('\n\n'),
        profile.timezone,
        thread,
      );
      const pictured = photos.get(summary.id);
      // Mine to draw in full on a shared image (H63): my record, a joint one I
      // started, or a lone block of mine; someone's record I wrote on is not.
      const madeByMe = jointMaker.has(summary.id)
        ? jointMaker.get(summary.id) === profile.id
        : !friendIdSet.has(summary.id) &&
          (mineIds.has(summary.id) ||
            (summary.orphan && thread.length > 0 && thread.every((r) => r.byMe)));
      const card = {
        ...placed,
        madeByMe,
        ...(pictured ? { photos: pictured } : {}),
        ...jointFaces.get(summary.id),
        ...(filledMine.has(summary.id) ? { together: true } : {}),
        ...(sidesOf.has(summary.id) ? { sides: sidesOf.get(summary.id) } : {}),
      };
      const left = summary.orphan ? leftGroup.get(summary.id) : undefined;
      if (left) return inLeftGroup(card, left);
      const friend = friendIdSet.has(summary.id) ? threadOf.get(summary.id) : undefined;
      if (friend) {
        // Someone's record I wrote on in one group (0035): that group's, read as
        // it reads it, opening there while shared; never mine to pin or edit.
        const home = filings[friend.pageId] ?? null;
        const name = friend.groupName ?? 'A group you left';
        return {
          ...card,
          side: true,
          column: home ?? ownGroupColumn(friend.groupId),
          groups: friend.groupName ? [friend.groupName] : [],
          groupPhoto: columnPhotos[friend.groupId] ?? null,
          href: friend.shared ? groupPageHref(friend.groupId, friend.pageId) : undefined,
          menu: { pin: false, delete: false },
          editable: false,
          // Filed on my Home from its pencil, while I can read its group (H45).
          fileable: friend.groupName !== null,
          ...(home || !friend.groupCategory
            ? {}
            : { category: { icon: friend.groupCategory.icon, name } }),
          origins: [
            ...(friend.groupCategory
              ? [originTag(name, friend.groupCategory.icon, friend.groupCategory.name)]
              : []),
            ...(friend.shared ? [] : ['No longer shared']),
          ],
        };
      }
      if (summary.ownGroupId) {
        // No badge: the column header says where it lives.
        const home = ownHome.get(summary.id) ?? null;
        const shownIn = ownAt.get(summary.id)?.groupId ?? summary.ownGroupId;
        return {
          ...card,
          column: home ?? ownGroupColumn(shownIn),
          category: {
            icon: ownCategoryIcon.get(summary.id) ?? null,
            name: groupName.get(shownIn) ?? 'A group you left',
          },
        };
      }
      const group = jointGroup.get(summary.id);
      return withGroupBadge(
        card,
        group
          ? {
              groupId: group,
              groupName: groupName.get(group) ?? null,
              groupPhoto: columnPhotos[group] ?? null,
              linkedCategory: linkedCategory.get(summary.id) ?? null,
              groupCategory: jointCategory.get(summary.id) ?? null,
            }
          : undefined,
      );
    })
    // My own pages carry the pencil; a post of one has no row to edit yet.
    .map((card) => (mineIds.has(card.page.id) ? { ...card, editable: true } : card))
    // Where each is or was in a group, on its card (0015).
    .map((card) => {
      const tags = originTags.get(card.page.id);
      return tags ? { ...card, origins: tags } : card;
    })
    .map((card) => {
      const mine = mineIds.has(card.page.id);
      const shared = mine ? sharedTo.get(card.page.id) : undefined;
      // Mine and in no group: private, the default, and unmarked (H78).
      return shared
        ? {
            ...card,
            sharedGroups: shared.map((id) => ({
              name: groupName.get(id)!,
              photo: columnPhotos[id] ?? null,
            })),
          }
        : card;
    })
    .sort(byNewest);
  // The layouts and which posts others read (H25), read in the third wave.
  const [[layouts, categoryLayouts], sharedIds] = await Promise.all([layoutsRead, sharedRead]);
  const [answered, respondedAt] = await Promise.all([
    withResponded(supabase, cards, sharedIds, {
      me: profile.id,
      ids: mineIds,
      groupNames: groupName,
    }),
    getResponsesOnMine(
      supabase,
      profile.id,
      notes.flatMap((r) =>
        r.page_id && sharedIds.has(r.page_id) ? [{ id: r.id, pageKey: r.page_id }] : [],
      ),
    ),
  ]);
  const laid = answered.map((read) => {
    const card: Card = { ...read, respondedAt: respondedAt[read.page.id] };
    const grouped = layouts.group[card.page.id] ?? null;
    const { layout, source } = effectiveLayout(layouts.home[card.page.id], grouped);
    const categoryGrouped = categoryLayouts.group[card.page.id] ?? null;
    const category = effectiveLayout(categoryLayouts.home[card.page.id], categoryGrouped);
    const categoryLayout = {
      ...(category.source ? { layout: category.layout, layoutSource: category.source } : {}),
      groupLayout: categoryGrouped,
    };
    return source
      ? { ...card, layout, layoutSource: source, groupLayout: grouped, categoryLayout }
      : { ...card, groupLayout: grouped, categoryLayout };
  });
  const pinned = summaries
    .filter((s) => s.pinnedAt !== null && !jointGroup.has(s.id))
    .sort((a, b) => b.pinnedAt!.localeCompare(a.pinnedAt!));

  return (
    // Exactly the dynamic viewport: the grid scrolls inside it, the stack
    // stays put above the safe area.
    <main className="water-ground flex h-dvh min-h-0 flex-col">
      <HomeGround
        cards={laid}
        pinned={pinned}
        categories={categories}
        today={today}
        timeZone={profile.timezone}
        initials={initialsOf(profile.display_name)}
        scrollToMonth={month}
        topParam={top ?? null}
        initialView={homeViewParam(view)}
        groupColumns={groupColumns}
      />
      {/* A server render runs once per request: the stamp is when this copy was read. */}
      {/* eslint-disable-next-line react-hooks/purity */}
      <FreshOnArrival renderedAt={Date.now()} />
      {welcome && groups.length === 0 ? <NotifyCard /> : null}
    </main>
  );
}

/** A friend's record I can no longer read, from my side's own reading of it (0035). */
function fromThread(t: MyThreadNote): Page {
  return {
    id: t.pageId,
    owner_id: t.ownerId,
    title: t.title,
    icon: t.icon,
    declared_start: t.declaredStart,
    declared_end: t.declaredEnd,
    declared_category_id: null,
    session_id: null,
    pinned_at: null,
    group_id: null,
    group_category_id: null,
    own_group_id: null,
    joint_invite_all: false,
    is_welcome: false,
    description: null,
    created_by: null,
    type: 'free',
    prompt: null,
    ends_at: null,
    created_at: new Date(0).toISOString(),
    written_on: t.declaredStart ?? new Date(0).toISOString().slice(0, 10),
  };
}
