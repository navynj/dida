import { byNewest, placeCard, type Card, type GridColumn } from '@/features/home/grid';
import { noteMedia } from '@/lib/ripple-media';
import { declaredRange, orderBlocks } from '@/features/page/block-day';
import { summarizePage, type PageSummary } from '@/features/page/summary';
import type { GroupNote, GroupView } from '@/lib/queries/groups';

import { originTag } from './origin-tag';
import { groupCategoryPath, groupPagePath } from '@/lib/routes';

/** A group's views (H23). Category, Date and Board as on Home; Members by member. */
export type GroupViewKind = 'category' | 'date' | 'members' | 'board';

/** Where a post of a group opens: its page in the group, coming back to this group. */
export function groupPageHref(groupId: string, pageId: string): string {
  return groupPagePath(groupId, pageId);
}

/**
 * The grid's columns (H23): the group's categories in the Category view; in Members
 * the current members, me first then join order (D7) — never a former
 * member, whose kept records sit in the unlabelled column.
 */
export function groupColumns(view: GroupView, kind: GroupViewKind): GridColumn[] {
  if (kind === 'members') {
    return view.members
      .filter((m) => !m.former)
      .map((m) => ({ id: m.userId, name: m.name, icon: null, avatar: m.initials, href: null }));
  }
  // A group category's header opens its page, as a category's does on Home (review).
  return view.categories.map((category) => ({
    id: category.id,
    name: category.name,
    icon: category.icon,
    href: groupCategoryPath(view.group.id, category.id),
  }));
}

/**
 * Every placed post and joint page as a card, newest first, with its
 * column for the view: a placed post sits in the group category it was placed in,
 * or in its author's column; a joint page is a band, each note a branch
 * in the band's category (Category) or in its author's column (Members). Days are
 * read in my zone: the group is read from where I am.
 */
export function groupCards(
  view: GroupView,
  kind: GroupViewKind,
  me: string,
  timeZone: string,
  now: Date = new Date(),
): Card[] {
  const initialsOf = new Map(view.members.map((m) => [m.userId, m.initials]));
  const nameOf = new Map(view.members.map((m) => [m.userId, m.name]));
  // Each post is read in its author's zone (0013): its day is stored, and a
  // span's end day and a timed block's place are the author's too. `timeZone`
  // (mine) only stands in for an author whose profile is unreadable.
  const zoneOf = new Map(view.members.map((m) => [m.userId, m.timeZone]));
  const categoryOf = new Map(view.categories.map((category) => [category.id, category]));
  const byPost = new Map<string, GroupNote[]>();
  for (const r of view.notes) {
    if (!r.page_id) continue;
    const list = byPost.get(r.page_id);
    if (list) list.push(r);
    else byPost.set(r.page_id, [r]);
  }
  const placementOf = new Map(view.placements.map((p) => [p.pageId, p]));

  const cards: Card[] = [];
  for (const page of view.pages) {
    // On someone's record: the owner's notes and this group's members' sides
    // only — another group's are not this group's to see (0035).
    // In the detail sheet's order (H42g): by day on a range, else as written.
    const blocks = orderBlocks(
      (byPost.get(page.id) ?? []).filter(
        (r) => !r.thread_group_id || r.thread_group_id === view.group.id,
      ),
      declaredRange(page),
    );
    const writer = page.owner_id ?? page.created_by;
    const summary: PageSummary = summarizePage(
      page,
      blocks,
      (writer && zoneOf.get(writer)) || timeZone,
      now,
    );
    // Written by someone: a part removed by a hand-over (0061) draws no
    // branch, face or line of its own on the board.
    const authored = blocks.flatMap((r) => (r.author_id ? [{ ...r, author_id: r.author_id }] : []));
    // Its blocks with words or photos: the top card shows each one's photos under its words.
    const thread = authored
      .filter((r) => r.body || r.media.length > 0)
      .map((r) => ({
        id: r.id,
        note: r.body ?? '',
        createdAt: r.created_at,
        initials: initialsOf.get(r.author_id) ?? '',
        authorId: r.author_id,
        authorName: nameOf.get(r.author_id),
        byMe: r.author_id === me,
      }));
    const href = groupPageHref(view.group.id, page.id);
    // Its photos, for the Board view: every image across its notes, oldest first.
    // And each YouTube video its words link to (part 5).
    const pictured = blocks.flatMap((r) => noteMedia(r));
    const photo = pictured.length > 0 ? { photos: pictured } : {};
    if (page.owner_id === null) {
      // A joint page: the group's, so its pin is shared (any member) and it
      // is deleted only while every note on it is mine.
      const category = page.group_category_id ? categoryOf.get(page.group_category_id) : undefined;
      const card = placeCard(summary, bodyOf(thread), timeZone, thread);
      const wrote = [...new Set(authored.map((r) => r.author_id))];
      cards.push({
        ...card,
        ...photo,
        // Its maker's title (H63): a shared image draws it only for its maker.
        madeByMe: page.created_by === me,
        // With Everyone on: a band across Members' members (review).
        everyone: page.joint_invite_all,
        // Filled with Everyone on, or once anyone besides its maker is picked (0033).
        together:
          page.joint_invite_all ||
          (view.together?.[page.id] ?? []).some((id) => id !== page.created_by),
        writers: wrote.map((id) => ({ authorId: id, initials: initialsOf.get(id) ?? '' })),
        // Together's slot (0033, H42e): mine alone, while I am with it and have not written.
        waitsForMe:
          !wrote.includes(me) &&
          (view.together?.[page.id] ?? []).includes(me) &&
          view.members.some((m) => m.userId === me && !m.former),
        // In Members, picked: its maker's column (review); else its group category.
        column:
          kind === 'members'
            ? (page.created_by ?? wrote[0] ?? undefined)
            : (page.group_category_id ?? undefined),
        category: category ? { icon: category.icon, name: category.name } : null,
        origins: category ? [originTag(view.group.name, category.icon, category.name)] : undefined,
        branches: authored.map((r) => ({
          id: r.id,
          column: kind === 'members' ? r.author_id : (page.group_category_id ?? ''),
          initials: initialsOf.get(r.author_id) ?? '',
          authorId: r.author_id,
        })),
        href,
        menu: { pin: true, delete: blocks.every((r) => r.author_id === me) },
        editable: true,
        joint: true,
      });
      continue;
    }
    const placement = placementOf.get(page.id);
    const category = placement ? categoryOf.get(placement.groupCategoryId) : undefined;
    // The tag reads live here: I am in this group (0015).
    const origins = category
      ? [originTag(view.group.name, category.icon, category.name)]
      : undefined;
    const author = initialsOf.get(page.owner_id) ?? '';
    const card = placeCard(summary, bodyOf(thread), timeZone, thread);
    const mine = page.owner_id === me;
    // With, in this group (0035): filled once Everyone or anyone is picked;
    // the slot waits for the invited who have not written here.
    const withHere = view.placementTogether?.[page.id] ?? [];
    const sides = [...new Set(authored.map((r) => r.author_id))];
    const together = Boolean(placement?.inviteAll) || withHere.length > 0;
    cards.push({
      ...card,
      ...photo,
      madeByMe: mine,
      // Shared here with Everyone on: a band across Members' members (review).
      everyone: Boolean(placement?.inviteAll),
      ...(together
        ? {
            together: true,
            writers: sides.map((id) => ({ authorId: id, initials: initialsOf.get(id) ?? '' })),
            // Mine alone (H42e), while I am with it here and have not written.
            waitsForMe:
              withHere.includes(me) &&
              !sides.includes(me) &&
              view.members.some((m) => m.userId === me && !m.former),
          }
        : {}),
      column: kind === 'members' ? page.owner_id : placement?.groupCategoryId,
      category: category ? { icon: category.icon, name: category.name } : null,
      author,
      authorId: page.owner_id,
      // Its author's face after the title, but where the column already says who.
      authorFace: kind !== 'members',
      authorName: nameOf.get(page.owner_id),
      href,
      origins,
      // My own post: my pin and my delete, as on Home. Someone else's: neither.
      menu: { pin: mine, delete: mine },
      editable: mine,
    });
  }
  // The calendar's layouts its members set (0025): the group's, for every page
  // in it; the Category view's (0045) and Members' (0047), each kept apart.
  const layouts = view.layouts ?? {};
  const categoryLayouts = view.categoryLayouts ?? {};
  const membersLayouts = view.membersLayouts ?? {};
  return (
    cards
      .map((card) => {
        const layout = layouts[card.page.id];
        const category = categoryLayouts[card.page.id];
        const byMembers = membersLayouts[card.page.id];
        return {
          ...card,
          ...(layout ? { layout, layoutSource: 'group' as const } : {}),
          categoryLayout: category ? { layout: category, layoutSource: 'group' as const } : {},
          membersLayout: byMembers ? { layout: byMembers, layoutSource: 'group' as const } : {},
        };
      })
      // What readers left, for the top card and the unseen dots (H25): every
      // member reads a group's post, so each takes reactions and replies.
      .map((card) => {
        const ids = new Set(card.notes.map((r) => r.id));
        return {
          ...card,
          responded: view.responded
            ? {
                value: {
                  reactions: view.responded.reactions.filter((r) => ids.has(r.note_id)),
                  replies: view.responded.replies.filter((r) => ids.has(r.note_id)),
                },
                locked: view.lockedIds ?? [],
                group: view.group.id,
              }
            : undefined,
          respondedAt: view.respondedAt?.[card.page.id],
        };
      })
      .sort(byNewest)
  );
}

/**
 * Pinned in a group (H23): my own pinned posts that are placed here, and
 * joint pages pinned by anyone — a joint page's pin is the group's.
 */
export function groupPinned(cards: Card[], me: string, view: GroupView): Card[] {
  const owner = new Map(view.pages.map((s) => [s.id, s.owner_id]));
  return cards
    .filter((card) => {
      if (!card.page.pinnedAt) return false;
      const by = owner.get(card.page.id);
      return by === null || by === me;
    })
    .sort((a, b) => b.page.pinnedAt!.localeCompare(a.page.pinnedAt!));
}

/**
 * A group's own page moved to another category a moment ago (0020, review): it
 * shows there at once — its column in the Category view, its category chip and its
 * origin tag everywhere — until the re-read lands; a refusal clears the edit
 * and it goes back. Members keeps its author's column.
 */
export function withGroupMoves(
  cards: Card[],
  edits: Record<
    string,
    {
      groupCategory?: { id: string; icon: string | null; name: string };
      kind?: 'mine' | 'own' | 'joint';
    }
  >,
  kind: GroupViewKind,
  groupName: string,
  me: { id: string; initials: string },
): Card[] {
  return cards.map((card) => {
    const edit = edits[card.page.id];
    const to = edit?.groupCategory;
    if (!edit || (!to && !edit.kind)) return card;
    const column = to ? (kind === 'members' ? card.column : to.id) : card.column;
    const moved: Card = {
      ...card,
      ...(to
        ? {
            category: { icon: to.icon, name: to.name },
            origins: [originTag(groupName, to.icon, to.name)],
            column,
            branches: card.branches?.map((branch) => ({
              ...branch,
              column: kind === 'members' ? branch.column : to.id,
            })),
          }
        : {}),
    };
    // Converted (0022): the group's own — a band, its pin anyone's — or mine
    // again — a mark under my name.
    if (edit.kind === 'joint' && !card.branches) {
      return {
        ...moved,
        author: undefined,
        authorId: undefined,
        joint: true,
        branches: [
          {
            id: `${card.page.id}-mine`,
            column: kind === 'members' ? me.id : (column ?? ''),
            initials: me.initials,
            authorId: me.id,
          },
        ],
        menu: { pin: true, delete: true },
      };
    }
    if ((edit.kind === 'mine' || edit.kind === 'own') && card.branches) {
      return {
        ...moved,
        branches: undefined,
        joint: false,
        author: me.initials,
        authorId: me.id,
        column: kind === 'members' ? me.id : column,
        menu: { pin: true, delete: true },
      };
    }
    return moved;
  });
}

/** A card's words: its blocks' notes, those that have any. */
function bodyOf(thread: { note: string }[]): string {
  return thread.flatMap((r) => (r.note ? [r.note] : [])).join('\n\n');
}
