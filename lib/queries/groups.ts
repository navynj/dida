import { cache } from 'react';
import { initialsOf } from '@/features/home/grid';
import { originTag } from '@/features/group/origin-tag';
import type { Page } from '@/features/page/summary';
import type { Database } from '@/lib/database.types';
import type { BoardLayoutJson } from '@/features/month-board/board-layout';
import { getGroupLayouts } from '@/lib/queries/layouts';
import type { DuringClient } from '@/lib/queries/profile';
import type { GroupActivityItem, SeenMarks } from '@/features/group/activity-model';
import type { NoteWithPage } from '@/lib/queries/notes';
import type { NoteResponsesValue } from '@/features/responses/model';
import {
  getLockedIds,
  getNoteResponses,
  getResponsesOnMine,
  responsesOnMine,
} from '@/lib/queries/responses';

export type GroupRow = Database['public']['Tables']['groups']['Row'];
export type GroupCategory = Database['public']['Tables']['group_categories']['Row'];
export type GroupInvite = Database['public']['Tables']['group_invites']['Row'];
type NoteRow = Database['public']['Tables']['notes']['Row'];

/** A note as a group reads it: no category (that is the author's own vocabulary). */
export type GroupNote = Pick<
  NoteRow,
  | 'id'
  | 'author_id'
  | 'page_id'
  | 'body'
  | 'media'
  | 'occurred_on'
  | 'occurred_time'
  | 'ended_at'
  | 'created_at'
  | 'written_on'
  | 'started_at'
  | 'thread_group_id'
>;

export type GroupMember = {
  userId: string;
  name: string;
  initials: string;
  joinedAt: string;
  /** Left, and chose to keep their records here: labelled "Former member". */
  former: boolean;
  /** Their profile's zone: their records are summarised in it, never the reader's (0013). */
  timeZone: string;
};

/** A group in the switcher: who is in it, and when something last happened there. */
export type MyGroup = {
  id: string;
  name: string;
  members: GroupMember[];
  /** The latest thing someone else put here, for the "new since my last visit" dot. */
  latestActivity: string | null;
};

export type Placement = {
  pageId: string;
  groupId: string;
  groupCategoryId: string;
  shared: boolean;
  /** With · Everyone in that group (0035). */
  inviteAll?: boolean;
};

export type GroupView = {
  /** `ownerId`: the owner (the creator unless it was handed on, 0063), who alone transfers, removes and deletes. */
  group: Pick<GroupRow, 'id' | 'name'> & {
    ownerId: string | null;
    /** Group settings: Everyone preselected in this group's compose (0033). */
    inviteAllByDefault?: boolean;
    /** Group settings: what I wrote here shows on my Home (0039). */
    myOnHome?: boolean;
    /** Its photo (0024): the version the row names, and the signed URL once the screen signs it. */
    photoVersion?: number | null;
    photo?: string | null;
  };
  /** Current members, me first then join order (D7), then former members who kept theirs. */
  members: GroupMember[];
  categories: GroupCategory[];
  placements: (Placement & { ownerId: string })[];
  /** Placed posts and joint pages, as RLS lets me see them. */
  pages: Page[];
  notes: GroupNote[];
  invites: GroupInvite[];
  /** Who the owner removed (0063), for Allow back; empty for everyone else, as RLS reads it. */
  removed?: { userId: string; name: string }[];
  /** Who each joint record here is together with now (0033). */
  together?: Record<string, string[]>;
  /** Who each record of someone's, shared here, is with in this group now (0035). */
  placementTogether?: Record<string, string[]>;
  /** The calendar's layouts its members set, by page (0025). */
  layouts?: Record<string, BoardLayoutJson>;
  /** The group's Category view layouts (0045), kept apart from the Calendar's. */
  categoryLayouts?: Record<string, BoardLayoutJson>;
  /** The group's Members layouts (0047), apart from both. */
  membersLayouts?: Record<string, BoardLayoutJson>;
  /** What readers left on every note here, for the top card (H25), and my locked ones. */
  responded?: NoteResponsesValue;
  lockedIds?: string[];
  /** By page then note of mine: the newest response someone else left (H25). */
  respondedAt?: Record<string, Record<string, string>>;
};

const NOTE_COLUMNS =
  'id, author_id, page_id, body, media, media_meta, occurred_on, occurred_time, ended_at, created_at, written_on, started_at, thread_group_id';

type MemberRow = {
  group_id: string;
  user_id: string;
  joined_at: string;
  left_at: string | null;
  keep_on_leave: boolean | null;
  profile: { display_name: string; timezone: string } | null;
};

function toMember(row: MemberRow): GroupMember {
  const name = row.profile?.display_name ?? 'Someone';
  return {
    userId: row.user_id,
    name,
    initials: initialsOf(name),
    joinedAt: row.joined_at,
    former: row.left_at !== null,
    timeZone: row.profile?.timezone ?? 'UTC',
  };
}

/** Me first, then join order (D7); former members last, never as columns. */
export function orderMembers(members: GroupMember[], me: string): GroupMember[] {
  return [...members].sort(
    (a, b) =>
      Number(a.former) - Number(b.former) ||
      Number(b.userId === me) - Number(a.userId === me) ||
      a.joinedAt.localeCompare(b.joinedAt),
  );
}

async function membersOf(supabase: DuringClient, groupIds: string[]): Promise<MemberRow[]> {
  if (groupIds.length === 0) return [];
  const { data, error } = await supabase
    .from('group_members')
    .select(
      'group_id, user_id, joined_at, left_at, keep_on_leave, profile:profiles(display_name, timezone)',
    )
    .in('group_id', groupIds)
    .returns<MemberRow[]>();
  if (error) throw error;
  // A member who left and removed theirs is not shown at all.
  return data.filter((row) => row.left_at === null || row.keep_on_leave === true);
}

/** Every group I am in now, most recently joined first. */
export async function getMyGroups(supabase: DuringClient, me: string): Promise<MyGroup[]> {
  const { data: mine, error } = await supabase
    .from('group_members')
    .select('group_id, joined_at, group:groups(id, name)')
    .eq('user_id', me)
    .is('left_at', null)
    .order('joined_at', { ascending: false })
    .returns<{ group_id: string; joined_at: string; group: Pick<GroupRow, 'id' | 'name'> }[]>();
  if (error) throw error;
  const ids = mine.map((row) => row.group_id);
  if (ids.length === 0) return [];

  const [members, latest] = await Promise.all([
    membersOf(supabase, ids),
    getGroupActivity(supabase, me, ids),
  ]);

  return mine.map((row) => ({
    id: row.group.id,
    name: row.group.name,
    members: orderMembers(
      members.filter((m) => m.group_id === row.group_id && m.left_at === null).map(toMember),
      me,
    ),
    latestActivity: latest.get(row.group_id) ?? null,
  }));
}

/**
 * What happened in each group: every note someone else wrote on anything
 * placed or joint there, and every reaction or reply someone else left on a
 * note of mine there (H25), each with its group and page (H86: the dot
 * asks whether I saw that page since, anywhere).
 */
export async function getGroupActivityItems(
  supabase: DuringClient,
  me: string,
  ids: string[],
): Promise<GroupActivityItem[]> {
  const items: GroupActivityItem[] = [];
  if (ids.length === 0) return items;
  const [placements, joints] = await Promise.all([
    supabase
      .from('page_placements')
      .select('group_id, page_id')
      .in('group_id', ids)
      .eq('shared', true),
    supabase.from('pages').select('id, group_id').in('group_id', ids).is('owner_id', null),
  ]);
  if (placements.error) throw placements.error;
  if (joints.error) throw joints.error;
  // A page shared to several of my groups is in each of them.
  const groupsOf = new Map<string, Set<string>>();
  const place = (pageId: string, group: string) =>
    (groupsOf.get(pageId) ?? groupsOf.set(pageId, new Set()).get(pageId)!).add(group);
  for (const p of placements.data) place(p.page_id, p.group_id);
  for (const j of joints.data) if (j.group_id) place(j.id, j.group_id);
  if (groupsOf.size === 0) return items;
  const pageIds = [...groupsOf.keys()];
  const [{ data: notes, error }, responded] = await Promise.all([
    supabase
      .from('notes')
      .select('page_id, created_at')
      .in('page_id', pageIds)
      .neq('author_id', me),
    // Reactions and replies on my notes there count too (H25), each in its own group's thread.
    responsesOnMine(supabase, me, pageIds),
  ]);
  if (error) throw error;
  for (const r of notes) {
    if (!r.page_id) continue;
    for (const group of groupsOf.get(r.page_id) ?? [])
      items.push({ groupId: group, pageId: r.page_id, at: r.created_at });
  }
  for (const r of responded) {
    if (r.group && groupsOf.get(r.pageId)?.has(r.group))
      items.push({ groupId: r.group, pageId: r.pageId, at: r.at });
  }
  return items;
}

/** The newest of each group's activity, by group (the group list's "latest"). */
export async function getGroupActivity(
  supabase: DuringClient,
  me: string,
  ids: string[],
): Promise<Map<string, string>> {
  const latest = new Map<string, string>();
  for (const item of await getGroupActivityItems(supabase, me, ids)) {
    const seen = latest.get(item.groupId);
    if (!seen || item.at > seen) latest.set(item.groupId, item.at);
  }
  return latest;
}

/** What I have seen, by page and by group (H86, 0078): mine alone, by RLS. */
export async function getSeenMarks(supabase: DuringClient): Promise<SeenMarks> {
  const [pages, groups] = await Promise.all([
    supabase.from('page_seen').select('page_id, seen_at'),
    supabase.from('group_seen').select('group_id, seen_at'),
  ]);
  if (pages.error) throw pages.error;
  if (groups.error) throw groups.error;
  return {
    pages: Object.fromEntries(pages.data.map((r) => [r.page_id, r.seen_at])),
    groups: Object.fromEntries(groups.data.map((r) => [r.group_id, r.seen_at])),
  };
}

/**
 * Only what may still be new (H86): newer than my visit to its group and
 * than my last sight of its page, the newest per group and page, so the
 * shell carries a handful, never the groups' whole history.
 */
export function unseenActivity(items: GroupActivityItem[], seen: SeenMarks): GroupActivityItem[] {
  const newest = new Map<string, GroupActivityItem>();
  for (const item of items) {
    const visit = seen.groups[item.groupId];
    const sight = seen.pages[item.pageId];
    if ((visit && item.at <= visit) || (sight && item.at <= sight)) continue;
    const key = `${item.groupId}:${item.pageId}`;
    const kept = newest.get(key);
    if (!kept || item.at > kept.at) newest.set(key, item);
  }
  return [...newest.values()];
}

/** One group as its home reads it. Null when I am not a current member (RLS shows nothing). */
export async function getGroupView(
  supabase: DuringClient,
  groupId: string,
  me: string,
): Promise<GroupView | null> {
  // One round trip for everything keyed by the group alone (review: a place
  // switch was ~16 sequential calls); a group I cannot read returns nothing
  // from any of them, and is not found.
  const [groupRow, members, categories, placements, joints, invites, myRow, removed] =
    await Promise.all([
      supabase
        .from('groups')
        .select('id, name, owner_id, photo_version, invite_all_by_default')
        .eq('id', groupId)
        .maybeSingle(),
      membersOf(supabase, [groupId]),
      supabase.from('group_categories').select('*').eq('group_id', groupId).order('position'),
      supabase
        .from('page_placements')
        .select('page_id, group_id, group_category_id, shared, invite_all, page:pages(*)')
        .eq('group_id', groupId)
        .returns<
          {
            page_id: string;
            group_id: string;
            group_category_id: string;
            shared: boolean;
            invite_all: boolean;
            page: Page | null;
          }[]
        >(),
      supabase.from('pages').select('*').eq('group_id', groupId).is('owner_id', null),
      // The newest links, turned off and run out among them, so the list can
      // say which no longer work (0059).
      supabase
        .from('group_invites')
        .select('*')
        .eq('group_id', groupId)
        .order('created_at', { ascending: false })
        .limit(10),
      supabase
        .from('group_members')
        .select('on_home')
        .eq('group_id', groupId)
        .eq('user_id', me)
        .maybeSingle(),
      supabase
        .from('group_removed_members')
        .select(
          'user_id, removed_at, profile:profiles!group_removed_members_user_id_fkey(display_name)',
        )
        .eq('group_id', groupId)
        .order('removed_at', { ascending: false }),
    ]);
  for (const result of [groupRow, categories, placements, joints, invites, removed]) {
    if (result.error) throw result.error;
  }
  const group = groupRow.data;
  if (!group) return null;

  // My own switched-off placements come back to me (I am their author); the
  // group shows only what is shared, to me as to everyone.
  const shown = (placements.data ?? []).filter((p) => p.shared && p.page);
  const pages: Page[] = [...shown.map((p) => p.page!), ...(joints.data ?? [])];
  const pageIds = pages.map((s) => s.id);

  const readNotes = async (): Promise<GroupNote[]> => {
    if (pageIds.length === 0) return [];
    const { data, error: noteError } = await supabase
      .from('notes')
      .select(NOTE_COLUMNS)
      .in('page_id', pageIds)
      .is('parent_note_id', null);
    if (noteError) throw noteError;
    // RLS already hides everyone else's locked blocks; mine come back to me
    // as their author, and a group shows me what it shows the others.
    const mineIds = data.filter((r) => r.author_id === me).map((r) => r.id);
    const locked = new Set<string>();
    if (mineIds.length > 0) {
      const { data: locks } = await supabase
        .from('note_audience')
        .select('note_id')
        .eq('target_type', 'lock')
        .in('note_id', mineIds);
      for (const row of locks ?? []) locked.add(row.note_id);
    }
    return data.filter((r) => !locked.has(r.id));
  };
  // The rest needs only the pages: read beside the notes, not after.
  const [notes, together, byGroup, layouts, categoryLayouts, membersLayouts] = await Promise.all([
    readNotes(),
    getJointTogether(
      supabase,
      (joints.data ?? []).map((j) => j.id),
    ),
    getPlacementTogether(
      supabase,
      shown.map((p) => p.page_id),
    ),
    getGroupLayouts(supabase, groupId),
    getGroupLayouts(supabase, groupId, 'category'),
    getGroupLayouts(supabase, groupId, 'members'),
  ]);
  const mineIds = notes.flatMap((r) => (r.author_id === me ? [r.id] : []));
  // This group's thread only (0053), with the owner's from no group.
  const [responded, lockedIds, respondedAt] = await Promise.all([
    getNoteResponses(
      supabase,
      notes.map((r) => r.id),
      groupId,
    ),
    getLockedIds(supabase, mineIds),
    getResponsesOnMine(
      supabase,
      me,
      notes.flatMap((r) =>
        r.author_id === me && r.page_id ? [{ id: r.id, pageKey: r.page_id }] : [],
      ),
      groupId,
    ),
  ]);

  return {
    group: {
      id: group.id,
      name: group.name,
      ownerId: group.owner_id,
      inviteAllByDefault: group.invite_all_by_default,
      myOnHome: myRow.data?.on_home ?? true,
      photoVersion: group.photo_version,
      photo: null,
    },
    members: orderMembers(members.map(toMember), me),
    removed: (removed.data ?? []).map((row) => ({
      userId: row.user_id,
      name: row.profile?.display_name ?? 'Someone',
    })),
    categories: categories.data ?? [],
    placements: shown.map((p) => ({
      pageId: p.page_id,
      groupId: p.group_id,
      groupCategoryId: p.group_category_id,
      shared: p.shared,
      inviteAll: p.invite_all,
      ownerId: p.page!.owner_id ?? '',
    })),
    pages,
    notes,
    invites: invites.data ?? [],
    together,
    placementTogether: Object.fromEntries(
      Object.entries(byGroup).map(([id, inGroups]) => [id, inGroups[groupId] ?? []]),
    ),
    layouts,
    categoryLayouts,
    membersLayouts,
    responded,
    lockedIds,
    respondedAt,
  };
}

/**
 * Where records not in one of my categories show on my Home (0060, H45): my
 * filing, by record. Mine alone; no filing, its group's column.
 */
async function readMyFilings(supabase: DuringClient): Promise<Record<string, string>> {
  const { data, error } = await supabase.from('home_filing').select('page_id, my_category_id');
  if (error) throw error;
  return Object.fromEntries(data.map((row) => [row.page_id, row.my_category_id]));
}

/** A group's category as Audience offers it: emoji and name (0033). */
export type GroupCategoryChip = { id: string; name: string; icon: string | null };

/** A current member as With offers them: a face (0035). */
export type GroupFace = { id: string; name: string; initials: string };

/**
 * The groups I am in now, by name, with their categories in order: the Audience
 * sheet's rows and chips, and Home's monograms.
 */
async function readMyGroupNames(
  supabase: DuringClient,
  me: string,
): Promise<
  {
    id: string;
    name: string;
    photoVersion: number | null;
    categories: GroupCategoryChip[];
    members: GroupFace[];
    /** What I wrote here shows on my Home (0039). */
    onHome: boolean;
  }[]
> {
  const { data, error } = await supabase
    .from('group_members')
    .select(
      'on_home, group:groups(id, name, photo_version, categories:group_categories(id, name, icon, position))',
    )
    .eq('user_id', me)
    .is('left_at', null)
    .order('joined_at', { ascending: false })
    .returns<
      {
        on_home: boolean;
        group: {
          id: string;
          name: string;
          photo_version: number | null;
          categories: (GroupCategoryChip & { position: number })[] | null;
        } | null;
      }[]
    >();
  if (error) throw error;
  const members = await membersOf(
    supabase,
    data.flatMap((row) => (row.group ? [row.group.id] : [])),
  );
  return data.flatMap((row) =>
    row.group
      ? [
          {
            id: row.group.id,
            name: row.group.name,
            photoVersion: row.group.photo_version,
            categories: [...(row.group.categories ?? [])]
              .sort((a, b) => a.position - b.position)
              .map(({ id, name, icon }) => ({ id, name, icon })),
            members: members
              .filter((m) => m.group_id === row.group!.id && m.left_at === null)
              .map(toMember)
              .map((m) => ({ id: m.userId, name: m.name, initials: m.initials })),
            onHome: row.on_home,
          },
        ]
      : [],
  );
}

/**
 * Who each of these records is with, group by group (0035,
 * `placement_together`): every current member under Everyone, else the
 * picked ones still there; never its owner. RLS-shaped: the owner reads
 * all; a member, the groups they are in while shared.
 */
export async function getPlacementTogether(
  supabase: DuringClient,
  pageIds: string[],
): Promise<Record<string, Record<string, string[]>>> {
  if (pageIds.length === 0) return {};
  const { data, error } = await supabase.rpc('placement_together', { p_pages: pageIds });
  if (error) throw error;
  const by: Record<string, Record<string, string[]>> = {};
  for (const row of data ?? []) ((by[row.page_id] ??= {})[row.group_id] ??= []).push(row.user_id);
  return by;
}

/** The faces I picked on my record, group by group (0035): the rows, not Everyone. */
export async function getPlacementPicks(
  supabase: DuringClient,
  pageId: string,
): Promise<Record<string, string[]>> {
  const { data, error } = await supabase
    .from('joint_invitees')
    .select('group_id, user_id')
    .eq('page_id', pageId)
    .not('group_id', 'is', null);
  if (error) throw error;
  const by: Record<string, string[]> = {};
  for (const row of data) if (row.group_id) (by[row.group_id] ??= []).push(row.user_id);
  return by;
}

/** My own notes on others' records (0035), with what Home shows them under. */
export type MyThreadNote = {
  noteId: string;
  pageId: string;
  ownerId: string;
  title: string;
  icon: string | null;
  declaredStart: string | null;
  declaredEnd: string | null;
  groupId: string;
  groupName: string | null;
  groupCategoryId: string;
  groupCategory: { name: string; icon: string | null } | null;
  shared: boolean;
};

export async function getMyThreadNotes(supabase: DuringClient): Promise<MyThreadNote[]> {
  const { data, error } = await supabase.rpc('my_thread_notes');
  if (error) throw error;
  return (data ?? []).map((r) => ({
    noteId: r.note_id,
    pageId: r.page_id,
    ownerId: r.owner_id,
    title: r.title,
    icon: r.icon,
    declaredStart: r.declared_start,
    declaredEnd: r.declared_end,
    groupId: r.group_id,
    groupName: r.group_name,
    groupCategoryId: r.group_category_id,
    groupCategory: r.group_category_name
      ? { name: r.group_category_name, icon: r.group_category_icon }
      : null,
    shared: r.shared,
  }));
}

/**
 * My notes on a joint page I can no longer read (0041), each with the
 * group it was in: Home places them in that group's column, "A group you left".
 */
export async function getMyLeftGroupNotes(supabase: DuringClient): Promise<Map<string, string>> {
  const { data, error } = await supabase.rpc('my_left_group_notes');
  if (error) throw error;
  return new Map((data ?? []).map((r) => [r.note_id, r.group_id]));
}

/**
 * Who each joint record is together with now (0033, `joint_together`): every
 * current member under Everyone — later joiners included — else its picked
 * invitees still in the group. "Add your side" waits for these, less writers.
 */
export async function getJointTogether(
  supabase: DuringClient,
  pageIds: string[],
): Promise<Record<string, string[]>> {
  if (pageIds.length === 0) return {};
  const { data, error } = await supabase.rpc('joint_together', { p_pages: pageIds });
  if (error) throw error;
  const by: Record<string, string[]> = {};
  for (const row of data ?? []) (by[row.page_id] ??= []).push(row.user_id);
  return by;
}

/** A joint record's picked invitees (0033): fixed rows, beside Everyone. */
export async function getJointInvitees(
  supabase: DuringClient,
  pageIds: string[],
): Promise<Record<string, string[]>> {
  if (pageIds.length === 0) return {};
  const { data, error } = await supabase
    .from('joint_invitees')
    .select('page_id, user_id')
    .in('page_id', pageIds)
    // A joint record's own; rows with a group are per-group invitees on my record (0035).
    .is('group_id', null)
    .order('invited_at');
  if (error) throw error;
  const by: Record<string, string[]> = {};
  for (const row of data) (by[row.page_id] ??= []).push(row.user_id);
  return by;
}

/** My posts' placements in groups I am in now, switched on or off. */
export async function getMyPlacements(supabase: DuringClient, me: string): Promise<Placement[]> {
  const { data, error } = await supabase
    .from('page_placements')
    .select(
      'page_id, group_id, group_category_id, shared, invite_all, page:pages!inner(owner_id), group:groups(id)',
    )
    .eq('page.owner_id', me)
    .order('created_at')
    .returns<
      {
        page_id: string;
        group_id: string;
        group_category_id: string;
        shared: boolean;
        invite_all: boolean;
        group: { id: string } | null;
      }[]
    >();
  if (error) throw error;
  return data
    .filter((row) => row.group)
    .map((row) => ({
      pageId: row.page_id,
      groupId: row.group_id,
      groupCategoryId: row.group_category_id,
      shared: row.shared,
      inviteAll: row.invite_all,
    }));
}

/**
 * The threads my records handed to their groups when I left them with
 * remove (0061): each placement's group and the joint record that holds its
 * thread now, read as it stood when I left.
 */
export async function getMyHandedThreads(
  supabase: DuringClient,
  pageIds: string[],
): Promise<{ pageId: string; groupId: string; jointId: string }[]> {
  if (pageIds.length === 0) return [];
  const { data, error } = await supabase
    .from('page_placements')
    .select('page_id, group_id, handed_to')
    .in('page_id', pageIds)
    .not('handed_to', 'is', null);
  if (error) throw error;
  return data.map((row) => ({
    pageId: row.page_id,
    groupId: row.group_id,
    jointId: row.handed_to!,
  }));
}

/**
 * A handed thread's notes (0061), as my record reads them: on my record,
 * in the group I left, up to when I left (RLS keeps the rest from me).
 */
export async function getHandedNotes(
  supabase: DuringClient,
  handed: { pageId: string; groupId: string; jointId: string }[],
): Promise<NoteWithPage[]> {
  if (handed.length === 0) return [];
  const { data, error } = await supabase
    .from('notes')
    .select('*')
    .in(
      'page_id',
      handed.map((h) => h.jointId),
    )
    .is('parent_note_id', null);
  if (error) throw error;
  const of = new Map(handed.map((h) => [h.jointId, h]));
  return data.map((r) => {
    const h = of.get(r.page_id!)!;
    return { ...r, page_id: h.pageId, thread_group_id: h.groupId, page: null };
  });
}

/** Joint pages I have written in, for Home (H23): my notes on them show there. */
export async function getJointPages(supabase: DuringClient, ids: string[]): Promise<Page[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase
    .from('pages')
    .select('*')
    .in('id', ids)
    .is('owner_id', null);
  if (error) throw error;
  return data;
}

/**
 * Joint pages I made (H23), readable while I am in their group: a joint
 * page written as a title alone has no note of mine to bring it Home.
 */
export async function getMyJointShells(supabase: DuringClient, me: string): Promise<Page[]> {
  const { data, error } = await supabase
    .from('pages')
    .select('*')
    .is('owner_id', null)
    .eq('created_by', me);
  if (error) throw error;
  return data;
}

/**
 * Where each of my pages is or was in a group (0015), one tag per group:
 * the live group and group category names while I am in it, so renames show at
 * once; the placement's frozen snapshot once I have left; and a recorded
 * origin for every group since deleted. Only placements still switched on.
 */
export async function getMyOriginTags(
  supabase: DuringClient,
  me: string,
): Promise<Map<string, string[]>> {
  const [placed, origins] = await Promise.all([
    supabase
      .from('page_placements')
      .select(
        'page_id, shared, origin_group_name, origin_group_category_name, origin_group_category_icon, group:groups(name), category:group_categories(name, icon), page:pages!inner(owner_id)',
      )
      .eq('page.owner_id', me)
      .eq('shared', true)
      .returns<
        {
          page_id: string;
          origin_group_name: string | null;
          origin_group_category_name: string | null;
          origin_group_category_icon: string | null;
          group: { name: string } | null;
          category: { name: string; icon: string | null } | null;
        }[]
      >(),
    supabase
      .from('page_origins')
      .select('page_id, group_name, group_category_name, group_category_icon')
      .order('recorded_at'),
  ]);
  if (placed.error) throw placed.error;
  if (origins.error) throw origins.error;
  const tags = new Map<string, string[]>();
  const add = (id: string, tag: string): void => {
    tags.set(id, [...(tags.get(id) ?? []), tag]);
  };
  for (const p of placed.data) {
    const live = p.group && p.category;
    const group = live ? p.group!.name : p.origin_group_name;
    const category = live ? p.category!.name : p.origin_group_category_name;
    const icon = live ? p.category!.icon : p.origin_group_category_icon;
    if (group && category) add(p.page_id, originTag(group, icon, category));
  }
  for (const o of origins.data) {
    add(o.page_id, originTag(o.group_name, o.group_category_icon, o.group_category_name));
  }
  return tags;
}

/** Read once per request and client: the shell and Home both ask (review: round trips). */
export const getMyFilings = cache(readMyFilings);
export const getMyGroupNames = cache(readMyGroupNames);
