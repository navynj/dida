import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { asAdmin, asUser } from './as-user';

/**
 * Home filing (0060, H45): where a record that is not in one of my categories
 * shows on my Home, mine alone. And Move to Home (move_to_home): a group
 * record's origin stays locked on (0056) until it moves to a category of mine,
 * every placement kept as it is; then its origin turns off like any group.
 *
 * Ana writes a group record in Alpha (with Ben and Cal) and shares it to
 * Beta (with Cal and Ben); Ben writes on it in Alpha, Cal in Beta. Dee is
 * in neither.
 *
 * Needs the local stack; excluded from the CI config like every DB test.
 */

let ana: string;
let ben: string;
let cal: string;
let dee: string;
let alpha: string;
let beta: string;
let betaCategory: string;
let calNote: string;
let benNote: string;
let alphaCategory: string;
const RECORD = crypto.randomUUID();
const PRIVATE = crypto.randomUUID();
const people: string[] = [];
const groups: string[] = [];

async function person(name: string): Promise<string> {
  const admin = asAdmin();
  const { data, error } = await admin.auth.admin.createUser({
    email: `filing-${name}-${crypto.randomUUID()}@during.today`,
    email_confirm: true,
  });
  if (error) throw error;
  const id = data.user.id;
  await admin.from('profiles').insert({ id, display_name: name, timezone: 'America/Vancouver' });
  await admin.from('my_categories').insert([
    { user_id: id, name: 'Day', position: 0 },
    { user_id: id, name: 'Trips', position: 1 },
  ]);
  people.push(id);
  return id;
}

async function categoryOf(who: string, name: string): Promise<string> {
  return (
    await asAdmin().from('my_categories').select('id').eq('user_id', who).eq('name', name).single()
  ).data!.id;
}

async function openGroup(name: string, members: string[]): Promise<[string, string]> {
  const made = await asUser(ana).rpc('create_group', {
    p_name: name,
    p_kind: null as unknown as 'friends',
    p_categories: [{ name: 'Days', icon: '☀️', my_category_id: null }],
    p_include_history: false,
  });
  if (made.error) throw made.error;
  const id = made.data!;
  groups.push(id);
  const token = (await asUser(ana).rpc('create_invite', { p_group: id })).data![0].token;
  for (const who of members) {
    const joined = await asUser(who).rpc('join_group', {
      p_token: token,
      p_links: [],
      p_include_history: false,
    });
    if (joined.error) throw joined.error;
  }
  const category = (
    await asUser(ana).from('group_categories').select('id').eq('group_id', id).single()
  ).data!.id;
  return [id, category];
}

const sees = async (who: string, id: string): Promise<boolean> =>
  ((await asUser(who).from('notes').select('id').eq('id', id)).data ?? []).length === 1;

const placement = async (group: string) =>
  (
    await asUser(ana)
      .from('page_placements')
      .select('shared')
      .eq('page_id', RECORD)
      .eq('group_id', group)
      .single()
  ).data!.shared;

beforeAll(async () => {
  ana = await person('Ana');
  ben = await person('Ben');
  cal = await person('Cal');
  dee = await person('Dee');
  [alpha, alphaCategory] = await openGroup('Alpha', [ben, cal]);
  [beta, betaCategory] = await openGroup('Beta', [ben, cal]);
  const made = await asUser(ana).rpc('create_own_group_page', {
    p_id: RECORD,
    p_group: alpha,
    p_group_category: alphaCategory,
    p_title: 'Swim',
  });
  if (made.error) throw made.error;
  const shared = await asUser(ana)
    .from('page_placements')
    .insert({ page_id: RECORD, group_id: beta, group_category_id: betaCategory });
  if (shared.error) throw shared.error;
  const together = await asUser(ana).rpc('set_placement_together', {
    p_page: RECORD,
    p_group: beta,
    p_users: [cal],
    p_everyone: false,
  });
  if (together.error) throw together.error;
  const wrote = await asUser(cal)
    .from('notes')
    .insert({ author_id: cal, body: 'Cal in Beta', page_id: RECORD, thread_group_id: beta })
    .select('id')
    .single();
  if (wrote.error) throw wrote.error;
  calNote = wrote.data.id;
  const withBen = await asUser(ana).rpc('set_placement_together', {
    p_page: RECORD,
    p_group: alpha,
    p_users: [ben],
    p_everyone: false,
  });
  if (withBen.error) throw withBen.error;
  const benWrote = await asUser(ben)
    .from('notes')
    .insert({ author_id: ben, body: 'Ben in Alpha', page_id: RECORD, thread_group_id: alpha })
    .select('id')
    .single();
  if (benWrote.error) throw benWrote.error;
  benNote = benWrote.data.id;
  await asUser(dee).from('pages').insert({ id: PRIVATE, owner_id: dee, title: 'Mine' });
});

afterAll(async () => {
  const admin = asAdmin();
  await admin.from('notes').delete().in('author_id', people);
  for (const id of groups) await admin.from('groups').delete().eq('id', id);
  for (const id of people) {
    await admin.from('pages').delete().eq('owner_id', id);
    await admin.auth.admin.deleteUser(id);
  }
});

describe('filing a record on my Home', () => {
  it('Ben files Ana’s record into his category; nothing about the record changes', async () => {
    const before = (await asAdmin().from('pages').select('*').eq('id', RECORD).single()).data;
    const filed = await asUser(ben)
      .from('home_filing')
      .insert({ user_id: ben, page_id: RECORD, my_category_id: await categoryOf(ben, 'Trips') });
    expect(filed.error).toBeNull();
    const after = (await asAdmin().from('pages').select('*').eq('id', RECORD).single()).data;
    expect(after).toEqual(before);
    expect(await placement(alpha)).toBe(true);
    expect(await placement(beta)).toBe(true);
  });

  it('is Ben’s alone: no one else reads it, and Ana’s Home is untouched', async () => {
    for (const who of [ana, cal, dee]) {
      expect((await asUser(who).from('home_filing').select('*').eq('user_id', ben)).data).toEqual(
        [],
      );
    }
    expect((await asUser(ben).from('home_filing').select('page_id')).data).toEqual([
      { page_id: RECORD },
    ]);
    expect((await asUser(ana).from('home_filing').select('*')).data).toEqual([]);
  });

  it('moves among my categories, and taking it back is a delete', async () => {
    const moved = await asUser(ben)
      .from('home_filing')
      .update({ my_category_id: await categoryOf(ben, 'Day') })
      .eq('page_id', RECORD)
      .select('my_category_id');
    expect(moved.data).toEqual([{ my_category_id: await categoryOf(ben, 'Day') }]);
    const back = await asUser(ben).from('home_filing').delete().eq('page_id', RECORD).select();
    expect(back.data).toHaveLength(1);
  });

  it('refuses a category not mine, a record I cannot read, and filing for someone else', async () => {
    const notMine = await asUser(ben)
      .from('home_filing')
      .insert({ user_id: ben, page_id: RECORD, my_category_id: await categoryOf(ana, 'Day') });
    expect(notMine.error).not.toBeNull();
    const unread = await asUser(ben)
      .from('home_filing')
      .insert({ user_id: ben, page_id: PRIVATE, my_category_id: await categoryOf(ben, 'Day') });
    expect(unread.error).not.toBeNull();
    const forAna = await asUser(ben)
      .from('home_filing')
      .insert({ user_id: ana, page_id: RECORD, my_category_id: await categoryOf(ana, 'Day') });
    expect(forAna.error).not.toBeNull();
  });
});

describe('a group record’s origin, and Move to Home (H45)', () => {
  const placements = async () =>
    (
      await asUser(ana)
        .from('page_placements')
        .select('group_id, group_category_id, shared')
        .eq('page_id', RECORD)
        .order('group_id')
    ).data!;

  it('stays locked on by default: its origin cannot be switched off or removed', async () => {
    const off = await asUser(ana)
      .from('page_placements')
      .update({ shared: false })
      .eq('page_id', RECORD)
      .eq('group_id', alpha);
    expect(off.error?.message).toMatch(/always shared to its group/);
    const removed = await asUser(ana)
      .from('page_placements')
      .delete()
      .eq('page_id', RECORD)
      .eq('group_id', alpha);
    expect(removed.error?.message).toMatch(/always shared to its group/);
    expect(await placement(alpha)).toBe(true);
  });

  it('moves to Home only as Ana’s, into a category of hers', async () => {
    const byBen = await asUser(ben).rpc('move_to_home', {
      p_page: RECORD,
      p_my_category: await categoryOf(ben, 'Day'),
    });
    expect(byBen.error).not.toBeNull();
    const intoBens = await asUser(ana).rpc('move_to_home', {
      p_page: RECORD,
      p_my_category: await categoryOf(ben, 'Day'),
    });
    expect(intoBens.error).not.toBeNull();
  });

  it('keeps every placement as it is, the origin’s included, and drops the filing', async () => {
    await asUser(ana)
      .from('home_filing')
      .insert({ user_id: ana, page_id: RECORD, my_category_id: await categoryOf(ana, 'Day') });
    const before = await placements();
    const moved = await asUser(ana).rpc('move_to_home', {
      p_page: RECORD,
      p_my_category: await categoryOf(ana, 'Trips'),
    });
    expect(moved.error).toBeNull();
    expect(await placements()).toEqual(before);
    expect(before).toContainEqual({
      group_id: alpha,
      group_category_id: alphaCategory,
      shared: true,
    });
    const row = (
      await asAdmin()
        .from('pages')
        .select('own_group_id, declared_category_id, owner_id')
        .eq('id', RECORD)
        .single()
    ).data!;
    expect(row).toEqual({
      own_group_id: null,
      declared_category_id: await categoryOf(ana, 'Trips'),
      owner_id: ana,
    });
    expect((await asUser(ana).from('home_filing').select('*')).data).toEqual([]);
    // Members' sides stay where they were.
    expect(await sees(cal, benNote)).toBe(true);
    expect(await sees(ben, calNote)).toBe(true);
  });

  it('unlocks the origin: turned off, members’ notes there are hidden, never deleted; the record stays on Home', async () => {
    const off = await asUser(ana)
      .from('page_placements')
      .update({ shared: false })
      .eq('page_id', RECORD)
      .eq('group_id', alpha);
    expect(off.error).toBeNull();
    expect(await placement(alpha)).toBe(false);
    expect(await sees(cal, benNote)).toBe(false);
    expect((await asAdmin().from('notes').select('id').eq('id', benNote)).data).toHaveLength(1);
    // Beta's side is untouched, and the record is Ana's, in her category.
    expect(await sees(ben, calNote)).toBe(true);
    const row = (
      await asAdmin().from('pages').select('declared_category_id').eq('id', RECORD).single()
    ).data!;
    expect(row.declared_category_id).toBe(await categoryOf(ana, 'Trips'));
  });

  it('brings Ben’s note back when Ana shares it to Alpha again', async () => {
    const on = await asUser(ana)
      .from('page_placements')
      .update({ shared: true })
      .eq('page_id', RECORD)
      .eq('group_id', alpha);
    expect(on.error).toBeNull();
    expect(await sees(cal, benNote)).toBe(true);
  });
});
