'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import type { Database } from '@/lib/database.types';
import { removeNoteMedia } from '@/lib/media';
import { GROUP_PHOTO_BUCKET } from '@/lib/group-photo-bucket';
import { MediaMetaInput, mediaMetaFor } from '@/lib/ripple-media';
import { storage, type SignedUpload } from '@/lib/storage';
import { createClient } from '@/lib/supabase/server';
import { getAuthUser } from '@/lib/queries/profile';
import { writeRefusal } from '@/lib/supabase/fetch';
import { reportFailure, reported } from '@/lib/report-failure';
import { pushAfter } from '@/lib/notifications/after';
import { displayName } from '@/features/people/name';
import { groupPath, pagePath } from '@/lib/routes';

export type Done = { ok: true } | { ok: false; message: string };
export type Made = { ok: true; id: string } | { ok: false; message: string };

const ICON = z.string().trim().max(16).nullable();
const DESCRIPTION = z.string().trim().max(80).nullable();

/** Every surface a group touches re-reads. */
function revalidateGroup(groupId: string | null = null): void {
  revalidatePath('/');
  revalidatePath('/group');
  if (groupId) revalidatePath(groupPath(groupId));
}

/** What a dead invite link says, here and on the join page (0059). */
const DEAD_LINK = 'This invite link no longer works. Ask for a new one.';

/** A database refusal as the author should read it: our own words, else a plain one. */
function said(error: { message: string; code?: string } | null): string {
  if (!error) return 'That did not go through. Try again.';
  // A dead invite, in plain words (0059).
  if (error.code === '42501' && /no longer valid/.test(error.message)) return DEAD_LINK;
  if (error.code === '42501' && /(notes?|notes?) by other members/.test(error.message)) {
    return error.message;
  }
  if (error.code === '42501' && /together here/.test(error.message)) return error.message;
  // The owner's rules (0063, 0064) say themselves.
  if (error.code === '42501' && /can.t join this (Group|diary)|owner/i.test(error.message)) {
    return error.message;
  }
  if (
    error.code === '22023' &&
    /Pick someone|aren.t in this (Group|diary)|remove yourself/.test(error.message)
  ) {
    return error.message;
  }
  if (error.code === '42501') return 'You’re not in this group anymore.';
  return writeRefusal(error);
}

const NewGroup = z.object({
  name: z.string().trim().min(1).max(60),
  categories: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(40),
        icon: ICON,
        description: DESCRIPTION,
      }),
    )
    .min(1)
    .max(12),
});

/**
 * "Open a new Group" (0011 `create_group`): the group, its categories and my
 * membership as one act. No category of mine is connected (H45).
 */
export async function createGroup(input: z.infer<typeof NewGroup>): Promise<Made> {
  const parsed = NewGroup.safeParse(input);
  if (!parsed.success)
    return { ok: false, message: 'A group needs a name and at least one category.' };
  const group = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('create_group', {
    p_name: group.name,
    // The kind is no longer chosen or written (2026-10-23): the column is
    // nullable with no default, so it stays null. The function still takes
    // the argument, and the generated type reads it as required.
    p_kind: null as unknown as Database['public']['Enums']['group_kind'],
    p_categories: group.categories.map((category) => ({
      name: category.name,
      icon: category.icon,
      description: category.description,
      my_category_id: null,
    })),
    // Retired with matching on create (0033); the argument stays until 0036.
    p_include_history: false,
  });
  if (error || !data) return { ok: false, message: said(error) };
  revalidateGroup(data);
  return { ok: true, id: data };
}

const Join = z.object({
  token: z.string().min(1).max(64),
  /** Only for a profile with no name yet; never renames one that has a name. */
  name: displayName.optional(),
});

/** Asked of a profile with no usable name, on the join screen only. */
const NAME_NEEDED = 'Add your name to join.';

/**
 * Joining from `/join/[token]`: the token is checked again in the database.
 * Nothing about categories (2026-10-26, 0033): every group category starts unconnected.
 * A name is global, one per person across every group (H60), so joining
 * writes it only when the profile has none: a name sent for a profile that
 * has one is ignored, never written.
 */
export async function joinGroup(input: z.infer<typeof Join>): Promise<Made> {
  return reported('join', () => joinGroupWork(input));
}

async function joinGroupWork(input: z.infer<typeof Join>): Promise<Made> {
  const parsed = Join.safeParse(input);
  if (!parsed.success) {
    const nameIssue = parsed.error.issues.find((issue) => issue.path[0] === 'name');
    return { ok: false, message: nameIssue?.message ?? DEAD_LINK };
  }
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) return { ok: false, message: 'Sign in again to join.' };
  const { data: profile, error: readError } = await supabase
    .from('profiles')
    .select('display_name')
    .eq('id', user.id)
    .single();
  if (readError) return { ok: false, message: said(readError) };
  if (!profile.display_name.trim()) {
    if (!parsed.data.name) return { ok: false, message: NAME_NEEDED };
    const { error: nameError } = await supabase
      .from('profiles')
      .update({ display_name: parsed.data.name })
      .eq('id', user.id);
    if (nameError) return { ok: false, message: said(nameError) };
  }
  const { data, error } = await supabase.rpc('join_group', {
    p_token: parsed.data.token,
    p_links: [],
    p_include_history: false,
  });
  if (error || !data) return { ok: false, message: said(error) };
  revalidateGroup(data);
  return { ok: true, id: data };
}

/** Group settings: "Invite everyone to new posts by default" (0033), any current member. */
export async function setGroupInviteAll(groupId: string, on: boolean): Promise<Done> {
  if (!z.uuid().safeParse(groupId).success) return { ok: false, message: 'That group is gone.' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('set_group_invite_all', { p_group: groupId, p_on: on });
  if (error) return { ok: false, message: said(error) };
  revalidateGroup(groupId);
  return { ok: true };
}

/** Group settings: what I wrote in this group shows on my Home, or not (0039). Mine alone. */
export async function setGroupOnHome(groupId: string, on: boolean): Promise<Done> {
  if (!z.uuid().safeParse(groupId).success) return { ok: false, message: 'That group is gone.' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('set_group_on_home', { p_group: groupId, p_on: on });
  if (error) return { ok: false, message: said(error) };
  revalidateGroup(groupId);
  return { ok: true };
}

/** The creator sets or clears the group's photo (0024); the bytes went up from the browser first. */
export async function setGroupPhoto(groupId: string, on: boolean): Promise<Done> {
  if (!z.uuid().safeParse(groupId).success) return { ok: false, message: 'That group is gone.' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('set_group_photo', { p_group: groupId, p_on: on });
  if (error) {
    return {
      ok: false,
      message:
        error.code === '42501' ? 'Only someone in this group can change its photo.' : error.message,
    };
  }
  revalidateGroup(groupId);
  revalidatePath('/');
  return { ok: true };
}

/**
 * Where a group's new photo goes (0024, H38): a signed PUT for the group's own
 * path, issued only to a current member — the same test the bucket's policy
 * makes (`is_group_member_object`, 0059), asked here, through my session,
 * before any URL exists. `setGroupPhoto` names it once the bytes are there.
 */
export async function requestGroupPhotoUpload(
  groupId: string,
  contentType: string,
): Promise<{ ok: true; upload: SignedUpload } | { ok: false; message: string }> {
  if (!z.uuid().safeParse(groupId).success) return { ok: false, message: 'That group is gone.' };
  if (!z.enum(['image/webp', 'image/jpeg', 'image/png']).safeParse(contentType).success) {
    return { ok: false, message: 'That photo’s type isn’t one we keep.' };
  }
  const supabase = await createClient();
  const { data: member, error } = await supabase.rpc('is_group_member_object', {
    object_name: groupId,
  });
  if (error) return { ok: false, message: error.message };
  if (!member) return { ok: false, message: 'Only someone in this group can change its photo.' };
  try {
    const upload = await storage().signedUploadUrl(GROUP_PHOTO_BUCKET, groupId, {
      contentType,
      cacheControl: 86400,
      upsert: true,
    });
    return { ok: true, upload };
  } catch (failure) {
    return { ok: false, message: failure instanceof Error ? failure.message : String(failure) };
  }
}

/**
 * "Remove photo" (0024, H38): the row stops naming it, which only a current
 * member may do (`set_group_photo` checks), and then its bytes go — a hard
 * delete, storage included. Run again after a failure, it finishes.
 */
export async function removeGroupPhoto(groupId: string): Promise<Done> {
  const unset = await setGroupPhoto(groupId, false);
  if (!unset.ok) return unset;
  try {
    await storage().remove(GROUP_PHOTO_BUCKET, [groupId]);
  } catch (failure) {
    return { ok: false, message: failure instanceof Error ? failure.message : String(failure) };
  }
  return { ok: true };
}

/** Group settings: the creator renames the group (0021). */
export async function renameGroup(groupId: string, name: string): Promise<Done> {
  const parsed = z
    .object({ groupId: z.uuid(), name: z.string().trim().min(1).max(60) })
    .safeParse({ groupId, name });
  if (!parsed.success) return { ok: false, message: 'A group needs a name of 1–60 characters.' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('rename_group', {
    p_group: parsed.data.groupId,
    p_name: parsed.data.name,
  });
  if (error) return { ok: false, message: said(error) };
  revalidateGroup(groupId);
  revalidatePath('/');
  return { ok: true };
}

export type Invite =
  { ok: true; id: string; token: string; expiresAt: string } | { ok: false; message: string };

/** "Create invite link": a fresh token, seven days, revocable. */
export async function createInvite(groupId: string): Promise<Invite> {
  if (!z.uuid().safeParse(groupId).success) return { ok: false, message: 'That group is gone.' };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('create_invite', { p_group: groupId });
  const row = data?.[0];
  if (error || !row) return { ok: false, message: said(error) };
  // Readable by members, so the link can be revoked the moment it exists.
  const { data: made } = await supabase
    .from('group_invites')
    .select('id')
    .eq('token', row.token)
    .single();
  if (!made)
    return {
      ok: false,
      message: 'The link was made but didn’t show up. Close this and open it again.',
    };
  revalidateGroup(groupId);
  return { ok: true, id: made.id, token: row.token, expiresAt: row.expires_at };
}

export async function revokeInvite(groupId: string, inviteId: string): Promise<Done> {
  if (!z.uuid().safeParse(inviteId).success) return { ok: false, message: 'That link is gone.' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('revoke_invite', { p_invite: inviteId });
  if (error) return { ok: false, message: said(error) };
  revalidateGroup(groupId);
  return { ok: true };
}

/** "Leave Group": keep my records here (Former member), or hide them. Never deletes. */
export async function leaveGroup(groupId: string, keep: boolean): Promise<Done> {
  if (!z.uuid().safeParse(groupId).success) return { ok: false, message: 'That group is gone.' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('leave_group', { p_group: groupId, p_keep: keep });
  if (error) return { ok: false, message: said(error) };
  revalidateGroup(groupId);
  return { ok: true };
}

const CategoryEdit = z.object({
  id: z.uuid().nullable(),
  groupId: z.uuid(),
  name: z.string().trim().min(1).max(40),
  icon: ICON,
  description: DESCRIPTION,
});

/**
 * A group category named, re-iconed or described by any member (no roles yet), or
 * added; a new one answers with its id, so the category rows can order it (H42b).
 */
export async function saveGroupCategory(
  input: z.infer<typeof CategoryEdit>,
): Promise<Done & { id?: string }> {
  const parsed = CategoryEdit.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'A category needs a name.' };
  const category = parsed.data;
  const supabase = await createClient();
  const fields = {
    name: category.name,
    icon: category.icon || null,
    description: category.description || null,
  };
  if (category.id) {
    const { error } = await supabase.from('group_categories').update(fields).eq('id', category.id);
    if (error) return { ok: false, message: said(error) };
  } else {
    const { data: last } = await supabase
      .from('group_categories')
      .select('position')
      .eq('group_id', category.groupId)
      .order('position', { ascending: false })
      .limit(1)
      .maybeSingle();
    const { data: made, error } = await supabase
      .from('group_categories')
      .insert({ ...fields, group_id: category.groupId, position: (last?.position ?? -1) + 1 })
      .select('id')
      .single();
    if (error) return { ok: false, message: said(error) };
    revalidateGroup(category.groupId);
    return { ok: true, id: made.id };
  }
  revalidateGroup(category.groupId);
  return { ok: true, id: category.id };
}

/**
 * A group's categories in the order given, by any current member, as renaming is
 * (H42b): each category's position, its group named too so an id from another
 * group changes nothing. RLS holds who may (0010: current members update
 * position).
 */
export async function reorderGroupCategories(groupId: string, ids: string[]): Promise<Done> {
  const parsed = z
    .object({ groupId: z.uuid(), ids: z.array(z.uuid()).min(1).max(64) })
    .safeParse({ groupId, ids });
  if (!parsed.success) return { ok: false, message: 'That order is not a list of categories.' };
  const supabase = await createClient();
  for (const [position, id] of parsed.data.ids.entries()) {
    const { data, error } = await supabase
      .from('group_categories')
      .update({ position })
      .eq('id', id)
      .eq('group_id', parsed.data.groupId)
      .select('id');
    if (error) return { ok: false, message: said(error) };
    if (!data?.length) return { ok: false, message: 'Only a member of this group can do that.' };
  }
  revalidateGroup(parsed.data.groupId);
  return { ok: true };
}

/**
 * One record's audience in one group (Audience, 0033). On: placed on the group
 * category picked — any category of a group I am in, my record only (the database
 * holds both); with none picked, where it was. Off: kept, switched off, so
 * off stays distinct from never and nothing a group wrote is orphaned.
 */
export async function setPlacement(
  pageId: string,
  groupId: string,
  shared: boolean,
  groupCategoryId: string | null = null,
): Promise<Done> {
  pushAfter();
  const parsed = z
    .object({
      pageId: z.uuid(),
      groupId: z.uuid(),
      shared: z.boolean(),
      groupCategoryId: z.uuid().nullable(),
    })
    .safeParse({ pageId, groupId, shared, groupCategoryId });
  if (!parsed.success) return { ok: false, message: 'That didn’t save. Try again.' };
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) return { ok: false, message: 'Sign in again to change this.' };

  const { data: existing } = await supabase
    .from('page_placements')
    .select('group_category_id')
    .eq('page_id', pageId)
    .eq('group_id', groupId)
    .maybeSingle();
  const category = groupCategoryId ?? existing?.group_category_id ?? null;
  if (shared && !category) return { ok: false, message: 'Pick where it goes in that group.' };

  const { error } = existing
    ? await supabase
        .from('page_placements')
        .update({
          shared,
          updated_at: new Date().toISOString(),
          ...(shared && category ? { group_category_id: category } : {}),
        })
        .eq('page_id', pageId)
        .eq('group_id', groupId)
    : shared && category
      ? await supabase
          .from('page_placements')
          .insert({ page_id: pageId, group_id: groupId, group_category_id: category })
      : { error: null };
  if (error) return { ok: false, message: said(error) };
  revalidateGroup(groupId);
  revalidatePath(pagePath(pageId));
  return { ok: true };
}

/**
 * With, for my record in one group (0035): Everyone, or the faces picked —
 * the picks as given, so people may be taken off; one who already wrote
 * keeps their side.
 */
export async function setPlacementTogether(
  pageId: string,
  groupId: string,
  picked: string[],
  everyone: boolean,
): Promise<Done> {
  pushAfter();
  const parsed = z
    .object({ pageId: z.uuid(), groupId: z.uuid(), picked: z.array(z.uuid()).max(64) })
    .safeParse({ pageId, groupId, picked });
  if (!parsed.success) return { ok: false, message: 'Some of those people aren’t in this group.' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('set_placement_together', {
    p_page: pageId,
    p_group: groupId,
    p_users: picked,
    p_everyone: everyone,
  });
  if (error) return { ok: false, message: said(error) };
  revalidateGroup(groupId);
  revalidatePath(pagePath(pageId));
  return { ok: true };
}

/** A new record's audience, written right after the record (compose). */
export async function placeNewPage(
  pageId: string,
  picks: {
    groupId: string;
    groupCategoryId: string;
    together?: { everyone: boolean; picked: string[] };
  }[],
): Promise<Done> {
  for (const pick of picks) {
    const done = await setPlacement(pageId, pick.groupId, true, pick.groupCategoryId);
    if (!done.ok) return done;
    const t = pick.together;
    if (t && (t.everyone || t.picked.length > 0)) {
      const withDone = await setPlacementTogether(pageId, pick.groupId, t.picked, t.everyone);
      if (!withDone.ok) return withDone;
    }
  }
  return { ok: true };
}

/** Together (0033): any current member adds members to a joint record, or Everyone. */
export async function addJointInvitees(
  groupId: string,
  pageId: string,
  users: string[],
  everyone = false,
): Promise<Done> {
  pushAfter();
  const parsed = z
    .object({ pageId: z.uuid(), users: z.array(z.uuid()).max(64) })
    .safeParse({ pageId, users });
  if (!parsed.success) return { ok: false, message: 'Some of those people aren’t in this group.' };
  if (users.length === 0 && !everyone) return { ok: true };
  const supabase = await createClient();
  const { error } = await supabase.rpc('add_joint_invitees', {
    p_page: pageId,
    p_users: users,
    p_everyone: everyone,
  });
  if (error) return { ok: false, message: said(error) };
  revalidateGroup(groupId);
  return { ok: true };
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A page's last day, when its range has one: the database's make-functions
 * take the first day only. Returns a message on failure, else null.
 */
async function endRange(
  supabase: Awaited<ReturnType<typeof createClient>>,
  pageId: string,
  end: string | null,
): Promise<string | null> {
  if (!end) return null;
  const { error } = await supabase.from('pages').update({ declared_end: end }).eq('id', pageId);
  return error ? said(error) : null;
}

const Joint = z.object({
  id: z.uuid(),
  groupId: z.uuid(),
  groupCategoryId: z.uuid(),
  title: z.string().trim().max(120),
  icon: ICON,
  body: z.string().trim().max(8000),
  /** My first note's photos, as an own drop's: never dropped on the way (2026-10-30). */
  media: z.array(z.string()).max(8).default([]),
  mediaMeta: MediaMetaInput,
  /** The page's range, which every note on it takes (H24). */
  declaredStart: z.string().regex(ISO_DAY),
  declaredEnd: z.string().regex(ISO_DAY).nullable(),
  /** My note's own day inside that range (0031). */
  blockDay: z.string().regex(ISO_DAY).nullable().optional(),
  /** Together (0033): the members picked; I am invited by the database. */
  invitees: z.array(z.uuid()).max(64).default([]),
  /** Everyone (0033): every current member, later joiners too. */
  everyone: z.boolean().default(false),
});

/**
 * A joint record (Together, 0033), opened by a member on a group category with
 * the members picked as its "Add your side" slots, and my first note.
 */
export async function createJointPage(input: z.input<typeof Joint>): Promise<Made> {
  return reported('compose', () => createJointPageWork(input));
}

async function createJointPageWork(input: z.input<typeof Joint>): Promise<Made> {
  pushAfter();
  const parsed = Joint.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'That joint page is incomplete.' };
  const joint = parsed.data;
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) return { ok: false, message: 'Sign in again to drop this.' };

  // Everyone said explicitly (0033): the column's default is the old app's.
  const { error } = await supabase.rpc('create_together_page', {
    p_id: joint.id,
    p_group: joint.groupId,
    p_group_category: joint.groupCategoryId,
    p_title: joint.title,
    p_icon: joint.icon ?? '',
    p_declared_start: joint.declaredStart,
    p_invite_all: joint.everyone,
  });
  if (error) return { ok: false, message: said(error) };
  const ended = await endRange(supabase, joint.id, joint.declaredEnd);
  if (ended) {
    await supabase.rpc('delete_joint_page', { p_page: joint.id });
    return { ok: false, message: ended };
  }
  const others = joint.invitees.filter((id) => id !== user.id);
  if (others.length > 0) {
    const { error: inviteError } = await supabase.rpc('add_joint_invitees', {
      p_page: joint.id,
      p_users: others,
    });
    if (inviteError) {
      await supabase.rpc('delete_joint_page', { p_page: joint.id });
      return { ok: false, message: said(inviteError) };
    }
  }

  // My note takes no category (H24): where the page shows on my Home is
  // derived from my link to its group category.
  // A photo alone is a note too: it was dropped, so it lands.
  if (joint.body || joint.media.length > 0) {
    const { error: blockError } = await supabase.from('notes').insert({
      author_id: user.id,
      body: joint.body || null,
      media: joint.media,
      media_meta: mediaMetaFor(joint.media, joint.mediaMeta ?? {}),
      page_id: joint.id,
      ...(joint.blockDay && joint.declaredEnd ? { occurred_on: joint.blockDay } : {}),
    });
    if (blockError) {
      // The band without the words that opened it is not what was dropped.
      await supabase.rpc('delete_joint_page', { p_page: joint.id });
      return { ok: false, message: said(blockError) };
    }
  }
  revalidateGroup(joint.groupId);
  return { ok: true, id: joint.id };
}

/** Delete a joint page: only while every note on it is mine (0011). */
export async function deleteJointPage(groupId: string, pageId: string): Promise<Done> {
  if (!z.uuid().safeParse(pageId).success) return { ok: false, message: 'That page is gone.' };
  const supabase = await createClient();
  const { data: blocks } = await supabase.from('notes').select('id, media').eq('page_id', pageId);
  const { error } = await supabase.rpc('delete_joint_page', { p_page: pageId });
  if (error) return { ok: false, message: said(error) };
  // Hard deletes include the objects (CLAUDE.md); every note was mine.
  await removeNoteMedia((blocks ?? []).flatMap((b) => b.media));
  revalidateGroup(groupId);
  return { ok: true };
}

const OwnDrop = z.object({
  id: z.uuid(),
  groupId: z.uuid(),
  groupCategoryId: z.uuid(),
  title: z.string().trim().max(120),
  icon: ICON,
  body: z.string().trim().max(8000),
  media: z.array(z.string()).max(8),
  /** Each photo's size (0070), so a layout reserves its space. */
  mediaMeta: MediaMetaInput,
  /** The page's range, which every note on it takes (H24). */
  declaredStart: z.string().regex(ISO_DAY),
  declaredEnd: z.string().regex(ISO_DAY).nullable(),
  /** My note's own day inside that range (0031). */
  blockDay: z.string().regex(ISO_DAY).nullable().optional(),
});

/**
 * My group record (0033; once "Just mine", 0014): my record written in a group,
 * on one of its categories, with no category of mine — the default from a group.
 * The page and its one placement are made together by the database
 * (`create_own_group_page`); the first note follows with no category. A
 * note that will not land takes the page back with it.
 */
export async function dropOwnGroupPage(input: z.infer<typeof OwnDrop>): Promise<Made> {
  return reported('compose', () => dropOwnGroupPageWork(input));
}

async function dropOwnGroupPageWork(input: z.infer<typeof OwnDrop>): Promise<Made> {
  pushAfter();
  const parsed = OwnDrop.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'That page is incomplete.' };
  const drop = parsed.data;
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) return { ok: false, message: 'Sign in again to drop this.' };

  const hasBlock = Boolean(drop.body) || drop.media.length > 0;
  const { error } = await supabase.rpc('create_own_group_page', {
    p_id: drop.id,
    p_group: drop.groupId,
    p_group_category: drop.groupCategoryId,
    p_title: drop.title,
    ...(drop.icon ? { p_icon: drop.icon } : {}),
    p_declared_start: drop.declaredStart,
  });
  if (error) return { ok: false, message: said(error) };
  const ended = await endRange(supabase, drop.id, drop.declaredEnd);
  if (ended) {
    await supabase.from('pages').delete().eq('id', drop.id);
    return { ok: false, message: ended };
  }

  if (hasBlock) {
    const { error: blockError } = await supabase.from('notes').insert({
      author_id: user.id,
      body: drop.body || null,
      media: drop.media,
      media_meta: mediaMetaFor(drop.media, drop.mediaMeta ?? {}),
      page_id: drop.id,
      ...(drop.blockDay && drop.declaredEnd ? { occurred_on: drop.blockDay } : {}),
    });
    if (blockError) {
      // Deleting the page takes its placement with it (0014 allows that).
      await supabase.from('pages').delete().eq('id', drop.id);
      return { ok: false, message: said(blockError) };
    }
  }
  revalidateGroup(drop.groupId);
  return { ok: true, id: drop.id };
}

/**
 * Delete a group for everyone (0015), the creator only — the database checks
 * that and refuses a group whose creator's account is gone. Nobody's words go
 * with it: group records move into a new category of their author's, each
 * author's joint notes become one post of theirs (in the category they filed
 * it in, 0060), shared records stay.
 */
export async function deleteGroup(groupId: string): Promise<Done> {
  if (!z.uuid().safeParse(groupId).success) return { ok: false, message: 'That group is gone.' };
  const supabase = await createClient();
  // Its photo, read while the row still says so: the teardown takes the row.
  const { data: group } = await supabase
    .from('groups')
    .select('photo_path')
    .eq('id', groupId)
    .maybeSingle();
  const { error } = await supabase.rpc('delete_group', { p_group: groupId });
  if (error) return { ok: false, message: said(error) };
  revalidateGroup(groupId);
  // A hard delete includes storage (CLAUDE.md): before this, a deleted
  // group's photo stayed in the bucket with nothing naming it (2026-10-28).
  if (group?.photo_path) {
    try {
      await storage().remove(GROUP_PHOTO_BUCKET, [group.photo_path]);
    } catch (failure) {
      reportFailure('group', failure);
    }
  }
  return { ok: true };
}

const GroupPerson = z.object({ groupId: z.uuid(), userId: z.uuid() });

/** "Make someone else the owner" (0063): at once; they get an in-app notification. */
export async function transferGroupOwner(groupId: string, userId: string): Promise<Done> {
  if (!GroupPerson.safeParse({ groupId, userId }).success) {
    return { ok: false, message: 'Pick someone who is in this group.' };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc('transfer_group_owner', { p_group: groupId, p_to: userId });
  if (error) return { ok: false, message: said(error) };
  revalidateGroup(groupId);
  return { ok: true };
}

/** "Remove from Group" (0063): leaving with Remove, for them; no link lets them back. */
export async function removeGroupMember(groupId: string, userId: string): Promise<Done> {
  if (!GroupPerson.safeParse({ groupId, userId }).success) {
    return { ok: false, message: 'They aren’t in this group.' };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc('remove_group_member', { p_group: groupId, p_user: userId });
  if (error) return { ok: false, message: said(error) };
  revalidateGroup(groupId);
  return { ok: true };
}

/** "Allow back" (0063): the owner lets a removed person join again with a link. */
export async function allowBackGroupMember(groupId: string, userId: string): Promise<Done> {
  if (!GroupPerson.safeParse({ groupId, userId }).success)
    return { ok: false, message: 'That didn’t save. Try again.' };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('group_removed_members')
    .delete()
    .eq('group_id', groupId)
    .eq('user_id', userId)
    .select('user_id');
  if (error) return { ok: false, message: said(error) };
  if (!data?.length) return { ok: false, message: 'Only the group’s owner can do that.' };
  revalidateGroup(groupId);
  return { ok: true };
}

/**
 * Move to Home (H45): my record written in a group becomes a record of my
 * category (move_to_home, 0060). Every placement stays as it is, its origin's
 * included; from then on that group's switch is unlocked like any other.
 */
export async function moveToHome(pageId: string, categoryId: string): Promise<Done> {
  const ids = z
    .object({ pageId: z.uuid(), categoryId: z.uuid() })
    .safeParse({ pageId, categoryId });
  if (!ids.success) return { ok: false, message: 'That didn’t save. Try again.' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('move_to_home', {
    p_page: pageId,
    p_my_category: categoryId,
  });
  if (error) return { ok: false, message: said(error) };
  revalidateGroup();
  revalidatePath(pagePath(pageId));
  return { ok: true };
}
