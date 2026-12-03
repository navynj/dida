'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import type { HomeFiling } from '@/features/home/filing-chips';
import type { Annotation } from '@/features/input-sheet/draft';
import { signPoolPhotos } from '@/lib/avatars';
import { setPlacement, setPlacementTogether } from '@/features/pool/actions';
import { getJointInvitees, getPlacementPicks } from '@/lib/queries/pools';
import { refuseRange, saveHeader } from '@/features/splash/header';
import { createClient } from '@/lib/supabase/server';
import { getAuthUser } from '@/lib/queries/profile';
import { isCutOff, writeRefusal } from '@/lib/supabase/fetch';
import { reported } from '@/lib/report-failure';
import { pushAfter } from '@/lib/notifications/after';
import { poolPath, poolSplashPath, splashPath } from '@/lib/routes';

/** What the edit sheet opens with, read fresh so the Audience is exact wherever it opened. */
export type SplashEditState =
  | {
      ok: true;
      id: string;
      /**
       * mine: everything; own: my pool record (title, icon, dates; its pool
       * fixed); joint: title, icon and dates; theirs: someone's record I wrote on in
       * a pool, only where it shows on my Home (H45).
       */
      kind: 'mine' | 'own' | 'joint' | 'theirs';
      title: string;
      icon: string | null;
      /** Its description (0037), or null. */
      description: string | null;
      declaredStart: string | null;
      declaredEnd: string | null;
      declaredLaneId: string | null;
      /** Pools my splash is shared to now (mine only). */
      shared: string[];
      /** The pool a Just-mine or joint splash lives in. */
      poolId: string | null;
      /** The splash's own range (H24), as the composer's control shows it. */
      annotation: Annotation | null;
      /** A pool's own splash (joint, Just mine): its pool's lanes, and the one it is in (0020). */
      poolLanes: { id: string; name: string; icon: string | null }[];
      poolLaneId: string | null;
      /** Mine: each pool it is shared to now, on which pool lane (0022), and with whom (0035). */
      sharedIn: {
        poolId: string;
        poolLaneId: string;
        together: { everyone: boolean; picked: string[] };
      }[];
      /** My pool record: who it is with in its pool (0035). */
      ownTogether: { everyone: boolean; picked: string[] } | null;
      /** My pool record: every pool it is shared to now, for its Audience (H45). */
      ownShared: {
        poolId: string;
        poolLaneId: string;
        together: { everyone: boolean; picked: string[] };
      }[];
      /** Someone else has a ripple here I can see: it cannot become mine (0022). */
      othersWrote: boolean;
      /** A joint record: who it is together with, picked one by one (0033). */
      invitees: string[];
      /** A joint record: together with everyone (0033). */
      inviteAll: boolean;
      /** A joint record: I made it, so I may take people off its With (0043). */
      isMaker: boolean;
      /** Who has a ripple on it, for "has written here" when taken off (0043). */
      writerIds: string[];
      /** Every pool lane of my pools, for the sheet's warnings: "It will move to <lane>". */
      laneNames: Record<string, { name: string; icon: string | null; poolId: string }>;
      /** Not in my lanes (own, joint, theirs): its pool, and where I filed it on Home (H45). */
      home: HomeFiling | null;
    }
  | { ok: false; message: string };

/**
 * Everything the sheet opens with, read in one round of parallel requests
 * (review: "Opening…" waited on five in a row). RLS decides what each one
 * returns; nothing here depends on another answer but the split at the end.
 */
export async function loadSplashEdit(id: string): Promise<SplashEditState> {
  if (!z.uuid().safeParse(id).success) return { ok: false, message: 'No such page.' };
  const supabase = await createClient();
  const [
    user,
    { data: splash },
    { data: placements },
    { data: writers },
    invited,
    { data: allLanes },
    picks,
    { data: filing },
    { data: myThread },
  ] = await Promise.all([
    getAuthUser(supabase),
    supabase
      .from('pages')
      .select(
        'owner_id, group_id, group_category_id, own_group_id, title, icon, description, declared_start, declared_end, declared_category_id, joint_invite_all, created_by',
      )
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('page_placements')
      .select('group_id, group_category_id, shared, invite_all')
      .eq('page_id', id),
    supabase.from('notes').select('author_id').eq('page_id', id),
    getJointInvitees(supabase, [id]),
    // RLS: the lanes of pools I am a current member of.
    supabase
      .from('group_categories')
      .select('id, name, icon, group_id, position')
      .order('position'),
    getPlacementPicks(supabase, id),
    supabase.from('home_filing').select('my_category_id').eq('page_id', id).maybeSingle(),
    // Someone's record: the pool I wrote my side in, as my Home places it.
    supabase
      .from('notes')
      .select('thread_group_id, author_id')
      .eq('page_id', id)
      .not('thread_group_id', 'is', null)
      .order('created_at'),
  ]);
  if (!user) return { ok: false, message: 'Sign in again to edit this.' };
  if (!splash) return { ok: false, message: 'That page is gone.' };

  const joint = splash.owner_id === null;
  const theirs = !joint && splash.owner_id !== user.id;
  const sidePool = theirs
    ? ((myThread ?? []).find((r) => r.author_id === user.id)?.thread_group_id ?? null)
    : null;
  if (theirs && !sidePool) {
    return { ok: false, message: 'Only its author edits this page.' };
  }
  const ownPool = splash.group_id ?? splash.own_group_id ?? sidePool;
  const placed = (placements ?? []).find((p) => p.group_id === splash.own_group_id);
  // The splash's own days (H24): its ripples take them and carry none.
  const annotation: Annotation | null = splash.declared_start
    ? { date: splash.declared_start, time: null, endDate: splash.declared_end, endTime: null }
    : null;
  // Mine: each pool it is shared to now. A pool's own has none to list.
  const sharedIn =
    !joint && !splash.own_group_id
      ? (placements ?? [])
          .filter((p) => p.shared)
          .map((p) => ({
            poolId: p.group_id,
            poolLaneId: p.group_category_id,
            together: { everyone: p.invite_all, picked: picks[p.group_id] ?? [] },
          }))
      : [];
  // Where it sits on Home when not in my lanes (H45): its pool's column.
  const homePlacement = theirs
    ? (placements ?? []).find((p) => p.group_id === sidePool)
    : splash.own_group_id
      ? placed
      : undefined;
  const homePoolId = joint ? splash.group_id : (homePlacement?.group_id ?? ownPool);
  const homeLane = (allLanes ?? []).find(
    (l) => l.id === (joint ? splash.group_category_id : homePlacement?.group_category_id),
  );
  const home = homePoolId
    ? await homeFiling(supabase, homePoolId, homeLane ?? null, filing?.my_category_id ?? null)
    : null;
  return {
    ok: true,
    id,
    kind: theirs ? 'theirs' : joint ? 'joint' : splash.own_group_id ? 'own' : 'mine',
    title: splash.title,
    icon: splash.icon,
    description: splash.description,
    declaredStart: splash.declared_start,
    declaredEnd: splash.declared_end,
    declaredLaneId: splash.declared_category_id,
    shared: sharedIn.map((p) => p.poolId),
    poolId: ownPool,
    annotation,
    poolLanes: (allLanes ?? [])
      .filter((l) => ownPool && l.group_id === ownPool)
      .map(({ id: laneId, name, icon }) => ({ id: laneId, name, icon })),
    poolLaneId: splash.group_category_id ?? placed?.group_category_id ?? null,
    sharedIn,
    ownTogether:
      splash.own_group_id && placed
        ? { everyone: placed.invite_all, picked: picks[splash.own_group_id] ?? [] }
        : null,
    ownShared: splash.own_group_id
      ? (placements ?? [])
          .filter((p) => p.shared)
          .map((p) => ({
            poolId: p.group_id,
            poolLaneId: p.group_category_id,
            together: { everyone: p.invite_all, picked: picks[p.group_id] ?? [] },
          }))
      : [],
    othersWrote: (writers ?? []).some((w) => w.author_id && w.author_id !== user.id),
    invitees: joint ? (invited[id] ?? []) : [],
    inviteAll: splash.joint_invite_all,
    isMaker: joint && splash.created_by === user.id,
    writerIds: [...new Set((writers ?? []).flatMap((w) => (w.author_id ? [w.author_id] : [])))],
    laneNames: Object.fromEntries(
      (allLanes ?? []).map((l) => [l.id, { name: l.name, icon: l.icon, poolId: l.group_id }]),
    ),
    home: joint || theirs || splash.own_group_id ? home : null,
  };
}

/** The filing row's pool chip: the pool's name and photo, and its lane there. */
async function homeFiling(
  supabase: Awaited<ReturnType<typeof createClient>>,
  poolId: string,
  lane: { name: string; icon: string | null } | null,
  filed: string | null,
): Promise<HomeFiling> {
  const { data: pool } = await supabase
    .from('groups')
    .select('id, name, photo_version')
    .eq('id', poolId)
    .maybeSingle();
  const photos = pool
    ? await signPoolPhotos(supabase, [{ id: pool.id, version: pool.photo_version }])
    : {};
  return {
    pool: { id: poolId, name: pool?.name ?? 'A group you left', photo: photos[poolId] ?? null },
    poolLane: lane ? { name: lane.name, icon: lane.icon } : null,
    filed,
  };
}

const CONVERSION = z.discriminatedUnion('op', [
  z.object({ op: z.literal('none') }),
  z.object({ op: z.literal('move_pool'), poolLaneId: z.uuid() }),
  z.object({
    op: z.literal('set_lane'),
    myLaneId: z.uuid().nullable(),
    placeOn: z.uuid().nullable(),
  }),
]);

/** A move within the pool (0020) or a lane change (0033); null when done. */
async function convert(
  supabase: Awaited<ReturnType<typeof createClient>>,
  id: string,
  plan: z.infer<typeof CONVERSION>,
): Promise<{ ok: false; message: string } | null> {
  const { error } =
    plan.op === 'none'
      ? { error: null }
      : plan.op === 'move_pool'
        ? await supabase.rpc('move_group_page', { p_page: id, p_group_category: plan.poolLaneId })
        : await supabase.rpc('set_page_category', {
            p_page: id,
            // Null keeps no lane; the generated type reads the argument as required.
            p_my_category: plan.myLaneId as string,
            ...(plan.placeOn ? { p_place_on: plan.placeOn } : {}),
          });
  return error ? refused(error) : null;
}

function refused(error: { message: string }): { ok: false; message: string } {
  return {
    ok: false,
    message: /others have written here/.test(error.message)
      ? 'Others have written here.'
      : writeRefusal(error),
  };
}

const Edit = z.object({
  id: z.uuid(),
  kind: z.enum(['mine', 'own', 'joint']),
  title: z.string().trim().max(120),
  icon: z.string().trim().max(16).nullable(),
  /** Its description (0037) when it changed; empty takes it off. Absent leaves it. */
  description: z.string().trim().max(2000).optional(),
  declaredStart: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  declaredEnd: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  declaredLaneId: z.uuid().nullable(),
  /** Mine only: the pools that changed, each on a pool lane or off (0033), and With (0035). */
  share: z
    .array(
      z.object({
        poolId: z.uuid(),
        on: z.boolean(),
        poolLaneId: z.uuid().nullable(),
        together: z.object({ everyone: z.boolean(), picked: z.array(z.uuid()).max(64) }).optional(),
      }),
    )
    .max(24),
  /** My pool record: With in its pool, when it changed (0035). */
  ownTogether: z
    .object({ everyone: z.boolean(), picked: z.array(z.uuid()).max(64) })
    .nullable()
    .optional(),
  /** A joint record: members added in Together (0033), or Everyone turned on. */
  invite: z.array(z.uuid()).max(64).default([]),
  inviteEveryone: z.boolean().default(false),
  /** Its maker's whole With (0043): replaces the list, Everyone on or off. */
  jointTogether: z
    .object({ everyone: z.boolean(), picked: z.array(z.uuid()).max(64) })
    .nullable()
    .default(null),
  poolId: z.uuid().nullable(),
  /** A pool's own splash: the pool lane it moves to, when it moved (0020). */
  poolLaneId: z.uuid().nullable(),
  /** A change of kind or lane, decided by the sheet (0022); absent is none. */
  conversion: CONVERSION.optional(),
});

/**
 * Saves the edit sheet. Mine: the header as the page edits it, then each
 * pool switch that changed. Just mine: title, icon and dates; its lane stays
 * none and its pool stays its own (0014). Joint: title, icon and dates, by
 * any current member — RLS holds that, and the rest of a joint splash is the
 * pool's (H23, H74).
 */
export async function saveSplashEdit(
  input: z.input<typeof Edit>,
): Promise<{ ok: true } | { ok: false; message: string }> {
  return reported('edit', () => saveSplashEditWork(input));
}

async function saveSplashEditWork(
  input: z.input<typeof Edit>,
): Promise<{ ok: true } | { ok: false; message: string }> {
  pushAfter();
  const parsed = Edit.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'That edit is incomplete.' };
  const edit = parsed.data;

  if (edit.kind === 'joint') {
    const refusedRange = refuseRange(edit);
    if (refusedRange) return { ok: false, message: refusedRange };
    const supabase = await createClient();
    const { error } = await supabase
      .from('pages')
      .update({
        title: edit.title,
        icon: edit.icon || null,
        // Its days are any member's to move, as its title is (H74); none
        // sent leaves them as they are (H24).
        ...(edit.declaredStart
          ? { declared_start: edit.declaredStart, declared_end: edit.declaredEnd }
          : {}),
        ...(edit.description !== undefined ? { description: edit.description || null } : {}),
      })
      .eq('id', edit.id);
    if (error) return { ok: false, message: writeRefusal(error) };
    if (edit.jointTogether) {
      const { error: setError } = await supabase.rpc('set_joint_together', {
        p_page: edit.id,
        p_users: edit.jointTogether.picked,
        p_everyone: edit.jointTogether.everyone,
      });
      if (setError) return refused(setError);
    } else if (edit.invite.length > 0 || edit.inviteEveryone) {
      const { error: inviteError } = await supabase.rpc('add_joint_invitees', {
        p_page: edit.id,
        p_users: edit.invite,
        p_everyone: edit.inviteEveryone,
      });
      if (inviteError) return refused(inviteError);
    }
    const moved = edit.conversion
      ? await convert(supabase, edit.id, edit.conversion)
      : await movePoolSplash(supabase, edit.id, edit.poolLaneId);
    if (moved) return moved;
    revalidatePath('/');
    if (edit.poolId) {
      revalidatePath(poolPath(edit.poolId));
      revalidatePath(poolSplashPath(edit.poolId, edit.id));
    }
    return { ok: true };
  }

  const header = await saveHeader(edit.id, {
    title: edit.title,
    icon: edit.icon,
    declaredStart: edit.declaredStart,
    declaredEnd: edit.declaredEnd,
    // My pool record never takes a lane of mine.
    declaredLaneId: edit.kind === 'own' ? null : edit.declaredLaneId,
  });
  if (!header.ok) return header;
  const supabase = await createClient();
  if (edit.description !== undefined) {
    const { error: describeError } = await supabase
      .from('pages')
      .update({ description: edit.description || null })
      .eq('id', edit.id);
    if (describeError) {
      // Cut off: it may have landed anyway; the row says.
      const landed =
        isCutOff(describeError) && (await descriptionLanded(supabase, edit.id, edit.description));
      if (!landed) return { ok: false, message: writeRefusal(describeError) };
    }
  }
  if (edit.conversion) {
    const converted = await convert(supabase, edit.id, edit.conversion);
    if (converted) return converted;
  } else if (edit.kind === 'own') {
    const moved = await movePoolSplash(supabase, edit.id, edit.poolLaneId);
    if (moved) return moved;
  }
  if (edit.kind === 'own' && edit.ownTogether && edit.poolId) {
    const withDone = await setPlacementTogether(
      edit.id,
      edit.poolId,
      edit.ownTogether.picked,
      edit.ownTogether.everyone,
    );
    if (!withDone.ok) return { ok: false, message: `Saved, but not with: ${withDone.message}` };
  }
  revalidatePath('/');
  revalidatePath(splashPath(edit.id));
  if (edit.poolId) revalidatePath(poolSplashPath(edit.poolId, edit.id));
  // Hand-made sharing applies to my Home record.
  if (edit.kind === 'mine') {
    const shared = await applyShare(edit.id, edit.share);
    if (shared) return shared;
  }
  if (edit.poolId) revalidatePath(poolPath(edit.poolId));
  return { ok: true };
}

/** Each pool the Audience changed, on its pool lane or off; null when done. */
async function applyShare(
  id: string,
  share: {
    poolId: string;
    on: boolean;
    poolLaneId: string | null;
    together?: { everyone: boolean; picked: string[] };
  }[],
): Promise<{ ok: false; message: string } | null> {
  for (const { poolId, on, poolLaneId, together } of share) {
    const done = await setPlacement(id, poolId, on, poolLaneId);
    if (!done.ok) return { ok: false, message: `Saved, but not shared: ${done.message}` };
    if (on && together) {
      const withDone = await setPlacementTogether(id, poolId, together.picked, together.everyone);
      if (!withDone.ok) return { ok: false, message: `Saved, but not with: ${withDone.message}` };
    }
  }
  return null;
}

/** Moves a pool's own splash to another of its pool's lanes (0020); null when done or unmoved. */
async function movePoolSplash(
  supabase: Awaited<ReturnType<typeof createClient>>,
  id: string,
  poolLaneId: string | null,
): Promise<{ ok: false; message: string } | null> {
  if (!poolLaneId) return null;
  const { error } = await supabase.rpc('move_group_page', {
    p_page: id,
    p_group_category: poolLaneId,
  });
  return error ? { ok: false, message: writeRefusal(error) } : null;
}

/** True when the splash already holds this description (empty is none). */
async function descriptionLanded(
  supabase: Awaited<ReturnType<typeof createClient>>,
  id: string,
  description: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from('pages')
    .select('description')
    .eq('id', id)
    .maybeSingle();
  return !error && !!data && (data.description ?? '') === (description || '');
}
