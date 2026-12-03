import { cache } from 'react';
import { initialsOf } from '@/features/home/grid';
import { originTag } from '@/features/pool/origin-tag';
import type { Splash } from '@/features/splash/summary';
import type { Database } from '@/lib/database.types';
import type { BoardLayoutJson } from '@/features/month-board/board-layout';
import { getPoolLayouts } from '@/lib/queries/layouts';
import type { DuringClient } from '@/lib/queries/profile';
import type { PoolActivityItem, SeenMarks } from '@/features/pool/activity-model';
import type { RippleWithSplash } from '@/lib/queries/ripples';
import type { RippleResponsesValue } from '@/features/responses/model';
import {
  getLockedIds,
  getRippleResponses,
  getResponsesOnMine,
  responsesOnMine,
} from '@/lib/queries/responses';

export type PoolRow = Database['public']['Tables']['groups']['Row'];
export type PoolLane = Database['public']['Tables']['group_categories']['Row'];
export type PoolInvite = Database['public']['Tables']['group_invites']['Row'];
type RippleRow = Database['public']['Tables']['notes']['Row'];

/** A ripple as a pool reads it: no category (that is the author's own vocabulary). */
export type PoolRipple = Pick<
  RippleRow,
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

export type PoolMember = {
  userId: string;
  name: string;
  initials: string;
  joinedAt: string;
  /** Left, and chose to keep their records here: labelled "Former member". */
  former: boolean;
  /** Their profile's zone: their records are summarised in it, never the reader's (0013). */
  timeZone: string;
};

/** A pool in the switcher: who is in it, and when something last happened there. */
export type MyPool = {
  id: string;
  name: string;
  members: PoolMember[];
  /** The latest thing someone else put here, for the "new since my last visit" dot. */
  latestActivity: string | null;
};

export type Placement = {
  splashId: string;
  poolId: string;
  poolLaneId: string;
  shared: boolean;
  /** With · Everyone in that pool (0035). */
  inviteAll?: boolean;
};

export type PoolView = {
  /** `ownerId`: the owner (the creator unless it was handed on, 0063), who alone transfers, removes and deletes. */
  pool: Pick<PoolRow, 'id' | 'name'> & {
    ownerId: string | null;
    /** Pool settings: Everyone preselected in this pool's compose (0033). */
    inviteAllByDefault?: boolean;
    /** Pool settings: what I wrote here shows on my Home (0039). */
    myOnHome?: boolean;
    /** Its photo (0024): the version the row names, and the signed URL once the screen signs it. */
    photoVersion?: number | null;
    photo?: string | null;
  };
  /** Current members, me first then join order (D7), then former members who kept theirs. */
  members: PoolMember[];
  lanes: PoolLane[];
  placements: (Placement & { ownerId: string })[];
  /** Placed posts and joint splashes, as RLS lets me see them. */
  splashes: Splash[];
  ripples: PoolRipple[];
  invites: PoolInvite[];
  /** Who the owner removed (0063), for Allow back; empty for everyone else, as RLS reads it. */
  removed?: { userId: string; name: string }[];
  /** Who each joint record here is together with now (0033). */
  together?: Record<string, string[]>;
  /** Who each record of someone's, shared here, is with in this pool now (0035). */
  placementTogether?: Record<string, string[]>;
  /** The calendar's layouts its members set, by splash (0025). */
  layouts?: Record<string, BoardLayoutJson>;
  /** The pool's Lane view layouts (0045), kept apart from the Calendar's. */
  laneLayouts?: Record<string, BoardLayoutJson>;
  /** The pool's Members layouts (0047), apart from both. */
  membersLayouts?: Record<string, BoardLayoutJson>;
  /** What readers left on every ripple here, for the top card (H25), and my locked ones. */
  responded?: RippleResponsesValue;
  lockedIds?: string[];
  /** By splash then ripple of mine: the newest response someone else left (H25). */
  respondedAt?: Record<string, Record<string, string>>;
};

const RIPPLE_COLUMNS =
  'id, author_id, page_id, body, media, media_meta, occurred_on, occurred_time, ended_at, created_at, written_on, started_at, thread_group_id';

type MemberRow = {
  group_id: string;
  user_id: string;
  joined_at: string;
  left_at: string | null;
  keep_on_leave: boolean | null;
  profile: { display_name: string; timezone: string } | null;
};

function toMember(row: MemberRow): PoolMember {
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
export function orderMembers(members: PoolMember[], me: string): PoolMember[] {
  return [...members].sort(
    (a, b) =>
      Number(a.former) - Number(b.former) ||
      Number(b.userId === me) - Number(a.userId === me) ||
      a.joinedAt.localeCompare(b.joinedAt),
  );
}

async function membersOf(supabase: DuringClient, poolIds: string[]): Promise<MemberRow[]> {
  if (poolIds.length === 0) return [];
  const { data, error } = await supabase
    .from('group_members')
    .select(
      'group_id, user_id, joined_at, left_at, keep_on_leave, profile:profiles(display_name, timezone)',
    )
    .in('group_id', poolIds)
    .returns<MemberRow[]>();
  if (error) throw error;
  // A member who left and removed theirs is not shown at all.
  return data.filter((row) => row.left_at === null || row.keep_on_leave === true);
}

/** Every pool I am in now, most recently joined first. */
export async function getMyPools(supabase: DuringClient, me: string): Promise<MyPool[]> {
  const { data: mine, error } = await supabase
    .from('group_members')
    .select('group_id, joined_at, pool:groups(id, name)')
    .eq('user_id', me)
    .is('left_at', null)
    .order('joined_at', { ascending: false })
    .returns<{ group_id: string; joined_at: string; pool: Pick<PoolRow, 'id' | 'name'> }[]>();
  if (error) throw error;
  const ids = mine.map((row) => row.group_id);
  if (ids.length === 0) return [];

  const [members, latest] = await Promise.all([
    membersOf(supabase, ids),
    getPoolActivity(supabase, me, ids),
  ]);

  return mine.map((row) => ({
    id: row.pool.id,
    name: row.pool.name,
    members: orderMembers(
      members.filter((m) => m.group_id === row.group_id && m.left_at === null).map(toMember),
      me,
    ),
    latestActivity: latest.get(row.group_id) ?? null,
  }));
}

/**
 * What happened in each pool: every ripple someone else wrote on anything
 * placed or joint there, and every reaction or reply someone else left on a
 * ripple of mine there (H25), each with its pool and splash (H86: the dot
 * asks whether I saw that splash since, anywhere).
 */
export async function getPoolActivityItems(
  supabase: DuringClient,
  me: string,
  ids: string[],
): Promise<PoolActivityItem[]> {
  const items: PoolActivityItem[] = [];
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
  // A splash shared to several of my pools is in each of them.
  const poolsOf = new Map<string, Set<string>>();
  const place = (splashId: string, pool: string) =>
    (poolsOf.get(splashId) ?? poolsOf.set(splashId, new Set()).get(splashId)!).add(pool);
  for (const p of placements.data) place(p.page_id, p.group_id);
  for (const j of joints.data) if (j.group_id) place(j.id, j.group_id);
  if (poolsOf.size === 0) return items;
  const splashIds = [...poolsOf.keys()];
  const [{ data: ripples, error }, responded] = await Promise.all([
    supabase
      .from('notes')
      .select('page_id, created_at')
      .in('page_id', splashIds)
      .neq('author_id', me),
    // Reactions and replies on my ripples there count too (H25), each in its own pool's thread.
    responsesOnMine(supabase, me, splashIds),
  ]);
  if (error) throw error;
  for (const r of ripples) {
    if (!r.page_id) continue;
    for (const pool of poolsOf.get(r.page_id) ?? [])
      items.push({ poolId: pool, splashId: r.page_id, at: r.created_at });
  }
  for (const r of responded) {
    if (r.pool && poolsOf.get(r.splashId)?.has(r.pool))
      items.push({ poolId: r.pool, splashId: r.splashId, at: r.at });
  }
  return items;
}

/** The newest of each pool's activity, by pool (the pool list's "latest"). */
export async function getPoolActivity(
  supabase: DuringClient,
  me: string,
  ids: string[],
): Promise<Map<string, string>> {
  const latest = new Map<string, string>();
  for (const item of await getPoolActivityItems(supabase, me, ids)) {
    const seen = latest.get(item.poolId);
    if (!seen || item.at > seen) latest.set(item.poolId, item.at);
  }
  return latest;
}

/** What I have seen, by splash and by pool (H86, 0078): mine alone, by RLS. */
export async function getSeenMarks(supabase: DuringClient): Promise<SeenMarks> {
  const [splashes, pools] = await Promise.all([
    supabase.from('page_seen').select('page_id, seen_at'),
    supabase.from('group_seen').select('group_id, seen_at'),
  ]);
  if (splashes.error) throw splashes.error;
  if (pools.error) throw pools.error;
  return {
    splashes: Object.fromEntries(splashes.data.map((r) => [r.page_id, r.seen_at])),
    pools: Object.fromEntries(pools.data.map((r) => [r.group_id, r.seen_at])),
  };
}

/**
 * Only what may still be new (H86): newer than my visit to its pool and
 * than my last sight of its splash, the newest per pool and splash, so the
 * shell carries a handful, never the pools' whole history.
 */
export function unseenActivity(items: PoolActivityItem[], seen: SeenMarks): PoolActivityItem[] {
  const newest = new Map<string, PoolActivityItem>();
  for (const item of items) {
    const visit = seen.pools[item.poolId];
    const sight = seen.splashes[item.splashId];
    if ((visit && item.at <= visit) || (sight && item.at <= sight)) continue;
    const key = `${item.poolId}:${item.splashId}`;
    const kept = newest.get(key);
    if (!kept || item.at > kept.at) newest.set(key, item);
  }
  return [...newest.values()];
}

/** One pool as its home reads it. Null when I am not a current member (RLS shows nothing). */
export async function getPoolView(
  supabase: DuringClient,
  poolId: string,
  me: string,
): Promise<PoolView | null> {
  // One round trip for everything keyed by the pool alone (review: a place
  // switch was ~16 sequential calls); a pool I cannot read returns nothing
  // from any of them, and is not found.
  const [poolRow, members, lanes, placements, joints, invites, myRow, removed] = await Promise.all([
    supabase
      .from('groups')
      .select('id, name, owner_id, photo_version, invite_all_by_default')
      .eq('id', poolId)
      .maybeSingle(),
    membersOf(supabase, [poolId]),
    supabase.from('group_categories').select('*').eq('group_id', poolId).order('position'),
    supabase
      .from('page_placements')
      .select('page_id, group_id, group_category_id, shared, invite_all, splash:pages(*)')
      .eq('group_id', poolId)
      .returns<
        {
          page_id: string;
          group_id: string;
          group_category_id: string;
          shared: boolean;
          invite_all: boolean;
          splash: Splash | null;
        }[]
      >(),
    supabase.from('pages').select('*').eq('group_id', poolId).is('owner_id', null),
    // The newest links, turned off and run out among them, so the list can
    // say which no longer work (0059).
    supabase
      .from('group_invites')
      .select('*')
      .eq('group_id', poolId)
      .order('created_at', { ascending: false })
      .limit(10),
    supabase
      .from('group_members')
      .select('on_home')
      .eq('group_id', poolId)
      .eq('user_id', me)
      .maybeSingle(),
    supabase
      .from('group_removed_members')
      .select(
        'user_id, removed_at, profile:profiles!group_removed_members_user_id_fkey(display_name)',
      )
      .eq('group_id', poolId)
      .order('removed_at', { ascending: false }),
  ]);
  for (const result of [poolRow, lanes, placements, joints, invites, removed]) {
    if (result.error) throw result.error;
  }
  const pool = poolRow.data;
  if (!pool) return null;

  // My own switched-off placements come back to me (I am their author); the
  // pool shows only what is shared, to me as to everyone.
  const shown = (placements.data ?? []).filter((p) => p.shared && p.splash);
  const splashes: Splash[] = [...shown.map((p) => p.splash!), ...(joints.data ?? [])];
  const splashIds = splashes.map((s) => s.id);

  const readRipples = async (): Promise<PoolRipple[]> => {
    if (splashIds.length === 0) return [];
    const { data, error: rippleError } = await supabase
      .from('notes')
      .select(RIPPLE_COLUMNS)
      .in('page_id', splashIds)
      .is('parent_note_id', null);
    if (rippleError) throw rippleError;
    // RLS already hides everyone else's locked blocks; mine come back to me
    // as their author, and a pool shows me what it shows the others.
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
  // The rest needs only the splashes: read beside the ripples, not after.
  const [ripples, together, byPool, layouts, laneLayouts, membersLayouts] = await Promise.all([
    readRipples(),
    getJointTogether(
      supabase,
      (joints.data ?? []).map((j) => j.id),
    ),
    getPlacementTogether(
      supabase,
      shown.map((p) => p.page_id),
    ),
    getPoolLayouts(supabase, poolId),
    getPoolLayouts(supabase, poolId, 'lane'),
    getPoolLayouts(supabase, poolId, 'members'),
  ]);
  const mineIds = ripples.flatMap((r) => (r.author_id === me ? [r.id] : []));
  // This pool's thread only (0053), with the owner's from no pool.
  const [responded, lockedIds, respondedAt] = await Promise.all([
    getRippleResponses(
      supabase,
      ripples.map((r) => r.id),
      poolId,
    ),
    getLockedIds(supabase, mineIds),
    getResponsesOnMine(
      supabase,
      me,
      ripples.flatMap((r) =>
        r.author_id === me && r.page_id ? [{ id: r.id, splashKey: r.page_id }] : [],
      ),
      poolId,
    ),
  ]);

  return {
    pool: {
      id: pool.id,
      name: pool.name,
      ownerId: pool.owner_id,
      inviteAllByDefault: pool.invite_all_by_default,
      myOnHome: myRow.data?.on_home ?? true,
      photoVersion: pool.photo_version,
      photo: null,
    },
    members: orderMembers(members.map(toMember), me),
    removed: (removed.data ?? []).map((row) => ({
      userId: row.user_id,
      name: row.profile?.display_name ?? 'Someone',
    })),
    lanes: lanes.data ?? [],
    placements: shown.map((p) => ({
      splashId: p.page_id,
      poolId: p.group_id,
      poolLaneId: p.group_category_id,
      shared: p.shared,
      inviteAll: p.invite_all,
      ownerId: p.splash!.owner_id ?? '',
    })),
    splashes,
    ripples,
    invites: invites.data ?? [],
    together,
    placementTogether: Object.fromEntries(
      Object.entries(byPool).map(([id, inPools]) => [id, inPools[poolId] ?? []]),
    ),
    layouts,
    laneLayouts,
    membersLayouts,
    responded,
    lockedIds,
    respondedAt,
  };
}

/**
 * Where records not in one of my lanes show on my Home (0060, H45): my
 * filing, by record. Mine alone; no filing, its pool's column.
 */
async function readMyFilings(supabase: DuringClient): Promise<Record<string, string>> {
  const { data, error } = await supabase.from('home_filing').select('page_id, my_category_id');
  if (error) throw error;
  return Object.fromEntries(data.map((row) => [row.page_id, row.my_category_id]));
}

/** A pool's lane as Audience offers it: emoji and name (0033). */
export type PoolLaneChip = { id: string; name: string; icon: string | null };

/** A current member as With offers them: a face (0035). */
export type PoolFace = { id: string; name: string; initials: string };

/**
 * The pools I am in now, by name, with their lanes in order: the Audience
 * sheet's rows and chips, and Home's monograms.
 */
async function readMyPoolNames(
  supabase: DuringClient,
  me: string,
): Promise<
  {
    id: string;
    name: string;
    photoVersion: number | null;
    lanes: PoolLaneChip[];
    members: PoolFace[];
    /** What I wrote here shows on my Home (0039). */
    onHome: boolean;
  }[]
> {
  const { data, error } = await supabase
    .from('group_members')
    .select(
      'on_home, pool:groups(id, name, photo_version, lanes:group_categories(id, name, icon, position))',
    )
    .eq('user_id', me)
    .is('left_at', null)
    .order('joined_at', { ascending: false })
    .returns<
      {
        on_home: boolean;
        pool: {
          id: string;
          name: string;
          photo_version: number | null;
          lanes: (PoolLaneChip & { position: number })[] | null;
        } | null;
      }[]
    >();
  if (error) throw error;
  const members = await membersOf(
    supabase,
    data.flatMap((row) => (row.pool ? [row.pool.id] : [])),
  );
  return data.flatMap((row) =>
    row.pool
      ? [
          {
            id: row.pool.id,
            name: row.pool.name,
            photoVersion: row.pool.photo_version,
            lanes: [...(row.pool.lanes ?? [])]
              .sort((a, b) => a.position - b.position)
              .map(({ id, name, icon }) => ({ id, name, icon })),
            members: members
              .filter((m) => m.group_id === row.pool!.id && m.left_at === null)
              .map(toMember)
              .map((m) => ({ id: m.userId, name: m.name, initials: m.initials })),
            onHome: row.on_home,
          },
        ]
      : [],
  );
}

/**
 * Who each of these records is with, pool by pool (0035,
 * `placement_together`): every current member under Everyone, else the
 * picked ones still there; never its owner. RLS-shaped: the owner reads
 * all; a member, the pools they are in while shared.
 */
export async function getPlacementTogether(
  supabase: DuringClient,
  splashIds: string[],
): Promise<Record<string, Record<string, string[]>>> {
  if (splashIds.length === 0) return {};
  const { data, error } = await supabase.rpc('placement_together', { p_pages: splashIds });
  if (error) throw error;
  const by: Record<string, Record<string, string[]>> = {};
  for (const row of data ?? []) ((by[row.page_id] ??= {})[row.group_id] ??= []).push(row.user_id);
  return by;
}

/** The faces I picked on my record, pool by pool (0035): the rows, not Everyone. */
export async function getPlacementPicks(
  supabase: DuringClient,
  splashId: string,
): Promise<Record<string, string[]>> {
  const { data, error } = await supabase
    .from('joint_invitees')
    .select('group_id, user_id')
    .eq('page_id', splashId)
    .not('group_id', 'is', null);
  if (error) throw error;
  const by: Record<string, string[]> = {};
  for (const row of data) if (row.group_id) (by[row.group_id] ??= []).push(row.user_id);
  return by;
}

/** My own ripples on others' records (0035), with what Home shows them under. */
export type MyThreadRipple = {
  rippleId: string;
  splashId: string;
  ownerId: string;
  title: string;
  icon: string | null;
  declaredStart: string | null;
  declaredEnd: string | null;
  poolId: string;
  poolName: string | null;
  poolLaneId: string;
  poolLane: { name: string; icon: string | null } | null;
  shared: boolean;
};

export async function getMyThreadRipples(supabase: DuringClient): Promise<MyThreadRipple[]> {
  const { data, error } = await supabase.rpc('my_thread_notes');
  if (error) throw error;
  return (data ?? []).map((r) => ({
    rippleId: r.note_id,
    splashId: r.page_id,
    ownerId: r.owner_id,
    title: r.title,
    icon: r.icon,
    declaredStart: r.declared_start,
    declaredEnd: r.declared_end,
    poolId: r.group_id,
    poolName: r.group_name,
    poolLaneId: r.group_category_id,
    poolLane: r.group_category_name
      ? { name: r.group_category_name, icon: r.group_category_icon }
      : null,
    shared: r.shared,
  }));
}

/**
 * My ripples on a joint splash I can no longer read (0041), each with the
 * pool it was in: Home places them in that pool's column, "A pool you left".
 */
export async function getMyLeftPoolRipples(supabase: DuringClient): Promise<Map<string, string>> {
  const { data, error } = await supabase.rpc('my_left_group_notes');
  if (error) throw error;
  return new Map((data ?? []).map((r) => [r.note_id, r.group_id]));
}

/**
 * Who each joint record is together with now (0033, `joint_together`): every
 * current member under Everyone — later joiners included — else its picked
 * invitees still in the pool. "Add your side" waits for these, less writers.
 */
export async function getJointTogether(
  supabase: DuringClient,
  splashIds: string[],
): Promise<Record<string, string[]>> {
  if (splashIds.length === 0) return {};
  const { data, error } = await supabase.rpc('joint_together', { p_pages: splashIds });
  if (error) throw error;
  const by: Record<string, string[]> = {};
  for (const row of data ?? []) (by[row.page_id] ??= []).push(row.user_id);
  return by;
}

/** A joint record's picked invitees (0033): fixed rows, beside Everyone. */
export async function getJointInvitees(
  supabase: DuringClient,
  splashIds: string[],
): Promise<Record<string, string[]>> {
  if (splashIds.length === 0) return {};
  const { data, error } = await supabase
    .from('joint_invitees')
    .select('page_id, user_id')
    .in('page_id', splashIds)
    // A joint record's own; rows with a pool are per-pool invitees on my record (0035).
    .is('group_id', null)
    .order('invited_at');
  if (error) throw error;
  const by: Record<string, string[]> = {};
  for (const row of data) (by[row.page_id] ??= []).push(row.user_id);
  return by;
}

/** My posts' placements in pools I am in now, switched on or off. */
export async function getMyPlacements(supabase: DuringClient, me: string): Promise<Placement[]> {
  const { data, error } = await supabase
    .from('page_placements')
    .select(
      'page_id, group_id, group_category_id, shared, invite_all, splash:pages!inner(owner_id), pool:groups(id)',
    )
    .eq('splash.owner_id', me)
    .order('created_at')
    .returns<
      {
        page_id: string;
        group_id: string;
        group_category_id: string;
        shared: boolean;
        invite_all: boolean;
        pool: { id: string } | null;
      }[]
    >();
  if (error) throw error;
  return data
    .filter((row) => row.pool)
    .map((row) => ({
      splashId: row.page_id,
      poolId: row.group_id,
      poolLaneId: row.group_category_id,
      shared: row.shared,
      inviteAll: row.invite_all,
    }));
}

/**
 * The threads my records handed to their pools when I left them with
 * remove (0061): each placement's pool and the joint record that holds its
 * thread now, read as it stood when I left.
 */
export async function getMyHandedThreads(
  supabase: DuringClient,
  splashIds: string[],
): Promise<{ splashId: string; poolId: string; jointId: string }[]> {
  if (splashIds.length === 0) return [];
  const { data, error } = await supabase
    .from('page_placements')
    .select('page_id, group_id, handed_to')
    .in('page_id', splashIds)
    .not('handed_to', 'is', null);
  if (error) throw error;
  return data.map((row) => ({
    splashId: row.page_id,
    poolId: row.group_id,
    jointId: row.handed_to!,
  }));
}

/**
 * A handed thread's ripples (0061), as my record reads them: on my record,
 * in the pool I left, up to when I left (RLS keeps the rest from me).
 */
export async function getHandedRipples(
  supabase: DuringClient,
  handed: { splashId: string; poolId: string; jointId: string }[],
): Promise<RippleWithSplash[]> {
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
    return { ...r, page_id: h.splashId, thread_group_id: h.poolId, splash: null };
  });
}

/** Joint splashes I have written in, for Home (H23): my ripples on them show there. */
export async function getJointSplashes(supabase: DuringClient, ids: string[]): Promise<Splash[]> {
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
 * Joint splashes I made (H23), readable while I am in their pool: a joint
 * splash written as a title alone has no ripple of mine to bring it Home.
 */
export async function getMyJointShells(supabase: DuringClient, me: string): Promise<Splash[]> {
  const { data, error } = await supabase
    .from('pages')
    .select('*')
    .is('owner_id', null)
    .eq('created_by', me);
  if (error) throw error;
  return data;
}

/**
 * Where each of my splashes is or was in a pool (0015), one tag per pool:
 * the live pool and pool lane names while I am in it, so renames show at
 * once; the placement's frozen snapshot once I have left; and a recorded
 * origin for every pool since deleted. Only placements still switched on.
 */
export async function getMyOriginTags(
  supabase: DuringClient,
  me: string,
): Promise<Map<string, string[]>> {
  const [placed, origins] = await Promise.all([
    supabase
      .from('page_placements')
      .select(
        'page_id, shared, origin_group_name, origin_group_category_name, origin_group_category_icon, pool:groups(name), lane:group_categories(name, icon), splash:pages!inner(owner_id)',
      )
      .eq('splash.owner_id', me)
      .eq('shared', true)
      .returns<
        {
          page_id: string;
          origin_group_name: string | null;
          origin_group_category_name: string | null;
          origin_group_category_icon: string | null;
          pool: { name: string } | null;
          lane: { name: string; icon: string | null } | null;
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
    const live = p.pool && p.lane;
    const pool = live ? p.pool!.name : p.origin_group_name;
    const lane = live ? p.lane!.name : p.origin_group_category_name;
    const icon = live ? p.lane!.icon : p.origin_group_category_icon;
    if (pool && lane) add(p.page_id, originTag(pool, icon, lane));
  }
  for (const o of origins.data) {
    add(o.page_id, originTag(o.group_name, o.group_category_icon, o.group_category_name));
  }
  return tags;
}

/** Read once per request and client: the shell and Home both ask (review: round trips). */
export const getMyFilings = cache(readMyFilings);
export const getMyPoolNames = cache(readMyPoolNames);
