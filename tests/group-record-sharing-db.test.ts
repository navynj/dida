import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { asAdmin, asUser } from './as-user';
import { handOn } from './group-helpers';

/**
 * My group records shared to my other groups (0056). Ana writes a record in
 * Alpha (with Ben) and shares it to Beta (with Cal). Its origin placement
 * stays, shared; Beta's comes and goes as a Home record's does; Move to
 * Home keeps both; leaving Alpha leaves Beta's as it was; deleting the
 * record takes it from both.
 *
 * Needs the local stack; excluded from the CI config like every DB test.
 */

let ana: string;
let ben: string;
let cal: string;
let alpha: string;
let beta: string;
let alphaCategory: string;
let betaCategory: string;
const people: string[] = [];
const groups: string[] = [];

async function person(name: string): Promise<string> {
  const admin = asAdmin();
  const { data, error } = await admin.auth.admin.createUser({
    email: `share-${name.toLowerCase()}-${Date.now()}@during.today`,
    email_confirm: true,
  });
  if (error) throw error;
  const id = data.user.id;
  await admin.from('profiles').insert({ id, display_name: name, timezone: 'America/Vancouver' });
  people.push(id);
  return id;
}

async function groupWith(name: string, who: string): Promise<[string, string]> {
  const created = await asUser(ana).rpc('create_group', {
    p_name: name,
    p_kind: 'friends',
    p_categories: [{ name: 'Days', icon: '☀️', my_category_id: null }],
    p_include_history: false,
  });
  expect(created.error).toBeNull();
  const id = created.data!;
  groups.push(id);
  const invite = await asUser(ana).rpc('create_invite', { p_group: id });
  const joined = await asUser(who).rpc('join_group', {
    p_token: invite.data![0].token,
    p_links: [],
    p_include_history: false,
  });
  expect(joined.error).toBeNull();
  const category = (await asUser(ana).from('group_categories').select('id').eq('group_id', id))
    .data![0].id;
  return [id, category];
}

/** Ana's group record in Alpha, with one note. */
async function record(): Promise<string> {
  const id = crypto.randomUUID();
  const made = await asUser(ana).rpc('create_own_group_page', {
    p_id: id,
    p_group: alpha,
    p_group_category: alphaCategory,
    p_title: 'At the river',
  });
  expect(made.error).toBeNull();
  const wrote = await asUser(ana)
    .from('notes')
    .insert({ author_id: ana, body: 'cold water', page_id: id });
  expect(wrote.error).toBeNull();
  return id;
}

const placements = async (sid: string) =>
  (
    await asAdmin()
      .from('page_placements')
      .select('group_id, shared')
      .eq('page_id', sid)
      .order('group_id')
  ).data ?? [];
const reads = async (who: string, sid: string): Promise<boolean> =>
  ((await asUser(who).from('pages').select('id').eq('id', sid)).data ?? []).length === 1;

beforeAll(async () => {
  ana = await person('Ana');
  ben = await person('Ben');
  cal = await person('Cal');
  [alpha, alphaCategory] = await groupWith('Alpha', ben);
  [beta, betaCategory] = await groupWith('Beta', cal);
});

afterAll(async () => {
  const admin = asAdmin();
  for (const id of people) await admin.from('pages').delete().eq('owner_id', id);
  for (const id of groups) await admin.from('groups').delete().eq('id', id);
  for (const id of people) await admin.auth.admin.deleteUser(id);
});

describe('a group record shared to my other groups (0056)', () => {
  it('takes a placement in another group I am in, read by its members there', async () => {
    const sid = await record();
    expect(await reads(cal, sid)).toBe(false);
    const placed = await asUser(ana)
      .from('page_placements')
      .insert({ page_id: sid, group_id: beta, group_category_id: betaCategory });
    expect(placed.error).toBeNull();
    expect((await placements(sid)).map((p) => p.group_id).sort()).toEqual([alpha, beta].sort());
    expect(await reads(cal, sid)).toBe(true);
    expect(await reads(ben, sid)).toBe(true);
  });

  it('switches the other group off and back, removes it; never its origin', async () => {
    const sid = await record();
    await asUser(ana)
      .from('page_placements')
      .insert({ page_id: sid, group_id: beta, group_category_id: betaCategory });
    const off = await asUser(ana)
      .from('page_placements')
      .update({ shared: false })
      .match({ page_id: sid, group_id: beta });
    expect(off.error).toBeNull();
    expect(await reads(cal, sid)).toBe(false);
    const originOff = await asUser(ana)
      .from('page_placements')
      .update({ shared: false })
      .match({ page_id: sid, group_id: alpha });
    expect(originOff.error).not.toBeNull();
    const originGone = await asUser(ana)
      .from('page_placements')
      .delete()
      .match({ page_id: sid, group_id: alpha });
    expect(originGone.error).not.toBeNull();
    const gone = await asUser(ana)
      .from('page_placements')
      .delete()
      .match({ page_id: sid, group_id: beta });
    expect(gone.error).toBeNull();
    expect((await placements(sid)).map((p) => p.group_id)).toEqual([alpha]);
  });

  it('is gone from every group when deleted', async () => {
    const sid = await record();
    await asUser(ana)
      .from('page_placements')
      .insert({ page_id: sid, group_id: beta, group_category_id: betaCategory });
    const deleted = await asUser(ana).from('pages').delete().eq('id', sid);
    expect(deleted.error).toBeNull();
    expect(await placements(sid)).toEqual([]);
  });

  it('keeps every placement when moved Home, taking a category of mine', async () => {
    const sid = await record();
    await asUser(ana)
      .from('page_placements')
      .insert({ page_id: sid, group_id: beta, group_category_id: betaCategory });
    const category = (
      await asAdmin()
        .from('my_categories')
        .insert({ user_id: ana, name: 'Walks' })
        .select('id')
        .single()
    ).data!.id;
    const moved = await asUser(ana).rpc('page_to_mine', { p_page: sid, p_my_category: category });
    expect(moved.error).toBeNull();
    const row = (
      await asAdmin()
        .from('pages')
        .select('own_group_id, declared_category_id')
        .eq('id', sid)
        .single()
    ).data!;
    expect(row).toEqual({ own_group_id: null, declared_category_id: category });
    expect((await placements(sid)).map((p) => p.group_id).sort()).toEqual([alpha, beta].sort());
    // A Home record now: its old origin placement switches like any other.
    const off = await asUser(ana)
      .from('page_placements')
      .update({ shared: false })
      .match({ page_id: sid, group_id: alpha });
    expect(off.error).toBeNull();
  });

  it('stays in my other groups when I leave its origin', async () => {
    const sid = await record();
    await asUser(ana)
      .from('page_placements')
      .insert({ page_id: sid, group_id: beta, group_category_id: betaCategory });
    // Ana leaves Alpha, removing her records there (keep: false), as a
    // member: the owner cannot leave (0064).
    await handOn(alpha, ana, ben);
    const left = await asUser(ana).rpc('leave_group', { p_group: alpha, p_keep: false });
    expect(left.error).toBeNull();
    expect(await reads(ben, sid)).toBe(false);
    expect(await reads(cal, sid)).toBe(true);
  });
});
