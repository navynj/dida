'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import type { HomeFiling } from '@/features/home/filing-chips';
import type { Annotation } from '@/features/input-sheet/draft';
import { signGroupPhotos } from '@/lib/avatars';
import { setPlacement, setPlacementTogether } from '@/features/group/actions';
import { getJointInvitees, getPlacementPicks } from '@/lib/queries/groups';
import { refuseRange, saveHeader } from '@/features/page/header';
import { createClient } from '@/lib/supabase/server';
import { getAuthUser } from '@/lib/queries/profile';
import { isCutOff, writeRefusal } from '@/lib/supabase/fetch';
import { reported } from '@/lib/report-failure';
import { pushAfter } from '@/lib/notifications/after';
import { groupPath, groupPagePath, pagePath } from '@/lib/routes';

/** What the edit sheet opens with, read fresh so the Audience is exact wherever it opened. */
export type PageEditState =
  | {
      ok: true;
      id: string;
      /**
       * mine: everything; own: my group record (title, icon, dates; its group
       * fixed); joint: title, icon and dates; theirs: someone's record I wrote on in
       * a group, only where it shows on my Home (H45).
       */
      kind: 'mine' | 'own' | 'joint' | 'theirs';
      title: string;
      icon: string | null;
      /** Its description (0037), or null. */
      description: string | null;
      declaredStart: string | null;
      declaredEnd: string | null;
      declaredCategoryId: string | null;
      /** Groups my page is shared to now (mine only). */
      shared: string[];
      /** The group a Just-mine or joint page lives in. */
      groupId: string | null;
      /** The page's own range (H24), as the composer's control shows it. */
      annotation: Annotation | null;
      /** A group's own page (joint, Just mine): its group's categories, and the one it is in (0020). */
      groupCategories: { id: string; name: string; icon: string | null }[];
      groupCategoryId: string | null;
      /** Mine: each group it is shared to now, on which group category (0022), and with whom (0035). */
      sharedIn: {
        groupId: string;
        groupCategoryId: string;
        together: { everyone: boolean; picked: string[] };
      }[];
      /** My group record: who it is with in its group (0035). */
      ownTogether: { everyone: boolean; picked: string[] } | null;
      /** My group record: every group it is shared to now, for its Audience (H45). */
      ownShared: {
        groupId: string;
        groupCategoryId: string;
        together: { everyone: boolean; picked: string[] };
      }[];
      /** Someone else has a note here I can see: it cannot become mine (0022). */
      othersWrote: boolean;
      /** A joint record: who it is together with, picked one by one (0033). */
      invitees: string[];
      /** A joint record: together with everyone (0033). */
      inviteAll: boolean;
      /** A joint record: I made it, so I may take people off its With (0043). */
      isMaker: boolean;
      /** Who has a note on it, for "has written here" when taken off (0043). */
      writerIds: string[];
      /** Every group category of my groups, for the sheet's warnings: "It will move to <category>". */
      categoryNames: Record<string, { name: string; icon: string | null; groupId: string }>;
      /** Not in my categories (own, joint, theirs): its group, and where I filed it on Home (H45). */
      home: HomeFiling | null;
    }
  | { ok: false; message: string };

/**
 * Everything the sheet opens with, read in one round of parallel requests
 * (review: "Opening…" waited on five in a row). RLS decides what each one
 * returns; nothing here depends on another answer but the split at the end.
 */
export async function loadPageEdit(id: string): Promise<PageEditState> {
  if (!z.uuid().safeParse(id).success) return { ok: false, message: 'No such page.' };
  const supabase = await createClient();
  const [
    user,
    { data: page },
    { data: placements },
    { data: writers },
    invited,
    { data: allCategories },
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
    // RLS: the categories of groups I am a current member of.
    supabase
      .from('group_categories')
      .select('id, name, icon, group_id, position')
      .order('position'),
    getPlacementPicks(supabase, id),
    supabase.from('home_filing').select('my_category_id').eq('page_id', id).maybeSingle(),
    // Someone's record: the group I wrote my side in, as my Home places it.
    supabase
      .from('notes')
      .select('thread_group_id, author_id')
      .eq('page_id', id)
      .not('thread_group_id', 'is', null)
      .order('created_at'),
  ]);
  if (!user) return { ok: false, message: 'Sign in again to edit this.' };
  if (!page) return { ok: false, message: 'That page is gone.' };

  const joint = page.owner_id === null;
  const theirs = !joint && page.owner_id !== user.id;
  const sideGroup = theirs
    ? ((myThread ?? []).find((r) => r.author_id === user.id)?.thread_group_id ?? null)
    : null;
  if (theirs && !sideGroup) {
    return { ok: false, message: 'Only its author edits this page.' };
  }
  const ownGroup = page.group_id ?? page.own_group_id ?? sideGroup;
  const placed = (placements ?? []).find((p) => p.group_id === page.own_group_id);
  // The page's own days (H24): its notes take them and carry none.
  const annotation: Annotation | null = page.declared_start
    ? { date: page.declared_start, time: null, endDate: page.declared_end, endTime: null }
    : null;
  // Mine: each group it is shared to now. A group's own has none to list.
  const sharedIn =
    !joint && !page.own_group_id
      ? (placements ?? [])
          .filter((p) => p.shared)
          .map((p) => ({
            groupId: p.group_id,
            groupCategoryId: p.group_category_id,
            together: { everyone: p.invite_all, picked: picks[p.group_id] ?? [] },
          }))
      : [];
  // Where it sits on Home when not in my categories (H45): its group's column.
  const homePlacement = theirs
    ? (placements ?? []).find((p) => p.group_id === sideGroup)
    : page.own_group_id
      ? placed
      : undefined;
  const homeGroupId = joint ? page.group_id : (homePlacement?.group_id ?? ownGroup);
  const homeCategory = (allCategories ?? []).find(
    (l) => l.id === (joint ? page.group_category_id : homePlacement?.group_category_id),
  );
  const home = homeGroupId
    ? await homeFiling(supabase, homeGroupId, homeCategory ?? null, filing?.my_category_id ?? null)
    : null;
  return {
    ok: true,
    id,
    kind: theirs ? 'theirs' : joint ? 'joint' : page.own_group_id ? 'own' : 'mine',
    title: page.title,
    icon: page.icon,
    description: page.description,
    declaredStart: page.declared_start,
    declaredEnd: page.declared_end,
    declaredCategoryId: page.declared_category_id,
    shared: sharedIn.map((p) => p.groupId),
    groupId: ownGroup,
    annotation,
    groupCategories: (allCategories ?? [])
      .filter((l) => ownGroup && l.group_id === ownGroup)
      .map(({ id: categoryId, name, icon }) => ({ id: categoryId, name, icon })),
    groupCategoryId: page.group_category_id ?? placed?.group_category_id ?? null,
    sharedIn,
    ownTogether:
      page.own_group_id && placed
        ? { everyone: placed.invite_all, picked: picks[page.own_group_id] ?? [] }
        : null,
    ownShared: page.own_group_id
      ? (placements ?? [])
          .filter((p) => p.shared)
          .map((p) => ({
            groupId: p.group_id,
            groupCategoryId: p.group_category_id,
            together: { everyone: p.invite_all, picked: picks[p.group_id] ?? [] },
          }))
      : [],
    othersWrote: (writers ?? []).some((w) => w.author_id && w.author_id !== user.id),
    invitees: joint ? (invited[id] ?? []) : [],
    inviteAll: page.joint_invite_all,
    isMaker: joint && page.created_by === user.id,
    writerIds: [...new Set((writers ?? []).flatMap((w) => (w.author_id ? [w.author_id] : [])))],
    categoryNames: Object.fromEntries(
      (allCategories ?? []).map((l) => [l.id, { name: l.name, icon: l.icon, groupId: l.group_id }]),
    ),
    home: joint || theirs || page.own_group_id ? home : null,
  };
}

/** The filing row's group chip: the group's name and photo, and its category there. */
async function homeFiling(
  supabase: Awaited<ReturnType<typeof createClient>>,
  groupId: string,
  category: { name: string; icon: string | null } | null,
  filed: string | null,
): Promise<HomeFiling> {
  const { data: group } = await supabase
    .from('groups')
    .select('id, name, photo_version')
    .eq('id', groupId)
    .maybeSingle();
  const photos = group
    ? await signGroupPhotos(supabase, [{ id: group.id, version: group.photo_version }])
    : {};
  return {
    group: { id: groupId, name: group?.name ?? 'A group you left', photo: photos[groupId] ?? null },
    groupCategory: category ? { name: category.name, icon: category.icon } : null,
    filed,
  };
}

const CONVERSION = z.discriminatedUnion('op', [
  z.object({ op: z.literal('none') }),
  z.object({ op: z.literal('move_group'), groupCategoryId: z.uuid() }),
  z.object({
    op: z.literal('set_category'),
    myCategoryId: z.uuid().nullable(),
    placeOn: z.uuid().nullable(),
  }),
]);

/** A move within the group (0020) or a category change (0033); null when done. */
async function convert(
  supabase: Awaited<ReturnType<typeof createClient>>,
  id: string,
  plan: z.infer<typeof CONVERSION>,
): Promise<{ ok: false; message: string } | null> {
  const { error } =
    plan.op === 'none'
      ? { error: null }
      : plan.op === 'move_group'
        ? await supabase.rpc('move_group_page', {
            p_page: id,
            p_group_category: plan.groupCategoryId,
          })
        : await supabase.rpc('set_page_category', {
            p_page: id,
            // Null keeps no category; the generated type reads the argument as required.
            p_my_category: plan.myCategoryId as string,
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
  declaredCategoryId: z.uuid().nullable(),
  /** Mine only: the groups that changed, each on a group category or off (0033), and With (0035). */
  share: z
    .array(
      z.object({
        groupId: z.uuid(),
        on: z.boolean(),
        groupCategoryId: z.uuid().nullable(),
        together: z.object({ everyone: z.boolean(), picked: z.array(z.uuid()).max(64) }).optional(),
      }),
    )
    .max(24),
  /** My group record: With in its group, when it changed (0035). */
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
  groupId: z.uuid().nullable(),
  /** A group's own page: the group category it moves to, when it moved (0020). */
  groupCategoryId: z.uuid().nullable(),
  /** A change of kind or category, decided by the sheet (0022); absent is none. */
  conversion: CONVERSION.optional(),
});

/**
 * Saves the edit sheet. Mine: the header as the page edits it, then each
 * group switch that changed. Just mine: title, icon and dates; its category stays
 * none and its group stays its own (0014). Joint: title, icon and dates, by
 * any current member — RLS holds that, and the rest of a joint page is the
 * group's (H23, H74).
 */
export async function savePageEdit(
  input: z.input<typeof Edit>,
): Promise<{ ok: true } | { ok: false; message: string }> {
  return reported('edit', () => savePageEditWork(input));
}

async function savePageEditWork(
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
      : await moveGroupPage(supabase, edit.id, edit.groupCategoryId);
    if (moved) return moved;
    revalidatePath('/');
    if (edit.groupId) {
      revalidatePath(groupPath(edit.groupId));
      revalidatePath(groupPagePath(edit.groupId, edit.id));
    }
    return { ok: true };
  }

  const header = await saveHeader(edit.id, {
    title: edit.title,
    icon: edit.icon,
    declaredStart: edit.declaredStart,
    declaredEnd: edit.declaredEnd,
    // My group record never takes a category of mine.
    declaredCategoryId: edit.kind === 'own' ? null : edit.declaredCategoryId,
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
    const moved = await moveGroupPage(supabase, edit.id, edit.groupCategoryId);
    if (moved) return moved;
  }
  if (edit.kind === 'own' && edit.ownTogether && edit.groupId) {
    const withDone = await setPlacementTogether(
      edit.id,
      edit.groupId,
      edit.ownTogether.picked,
      edit.ownTogether.everyone,
    );
    if (!withDone.ok) return { ok: false, message: `Saved, but not with: ${withDone.message}` };
  }
  revalidatePath('/');
  revalidatePath(pagePath(edit.id));
  if (edit.groupId) revalidatePath(groupPagePath(edit.groupId, edit.id));
  // Hand-made sharing applies to my Home record.
  if (edit.kind === 'mine') {
    const shared = await applyShare(edit.id, edit.share);
    if (shared) return shared;
  }
  if (edit.groupId) revalidatePath(groupPath(edit.groupId));
  return { ok: true };
}

/** Each group the Audience changed, on its group category or off; null when done. */
async function applyShare(
  id: string,
  share: {
    groupId: string;
    on: boolean;
    groupCategoryId: string | null;
    together?: { everyone: boolean; picked: string[] };
  }[],
): Promise<{ ok: false; message: string } | null> {
  for (const { groupId, on, groupCategoryId, together } of share) {
    const done = await setPlacement(id, groupId, on, groupCategoryId);
    if (!done.ok) return { ok: false, message: `Saved, but not shared: ${done.message}` };
    if (on && together) {
      const withDone = await setPlacementTogether(id, groupId, together.picked, together.everyone);
      if (!withDone.ok) return { ok: false, message: `Saved, but not with: ${withDone.message}` };
    }
  }
  return null;
}

/** Moves a group's own page to another of its group's categories (0020); null when done or unmoved. */
async function moveGroupPage(
  supabase: Awaited<ReturnType<typeof createClient>>,
  id: string,
  groupCategoryId: string | null,
): Promise<{ ok: false; message: string } | null> {
  if (!groupCategoryId) return null;
  const { error } = await supabase.rpc('move_group_page', {
    p_page: id,
    p_group_category: groupCategoryId,
  });
  return error ? { ok: false, message: writeRefusal(error) } : null;
}

/** True when the page already holds this description (empty is none). */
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
