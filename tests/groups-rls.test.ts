import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { asAdmin, asUser } from './as-user';
import { handOn } from './group-helpers';

/**
 * The Group path (H23), proved through PostgREST with real user tokens: the
 * service role bypasses RLS, which is the only thing under test.
 *
 * Three fresh people, none of them Linked, so nothing seen here can have
 * arrived by the Link path: Ana opens the group, Ben joins it, Cal stays
 * outside. Everything they write goes with them in afterAll.
 *
 * Needs the local stack; excluded from the CI config like every DB test.
 */

const ANA_TRIPS = '0e000000-0000-0000-0000-0000000000a1';
const ANA_DAY = '0e000000-0000-0000-0000-0000000000a2';
const BEN_TRIPS = '0e000000-0000-0000-0000-0000000000b1';
const BEN_DAYS = '0e000000-0000-0000-0000-0000000000b2';
const CAL_TRIPS = '0e000000-0000-0000-0000-0000000000c1';

const ANA_OLD_POST = '0e100000-0000-0000-0000-0000000000a1';
const ANA_DAY_POST = '0e100000-0000-0000-0000-0000000000a2';
const BEN_OLD_POST = '0e100000-0000-0000-0000-0000000000b1';

let ana: string;
let ben: string;
let cal: string;
let dee: string | undefined;
let anaPostsBefore: number;
let group: string;
let token: string;
let tripsCategory: string;
let placedAtCreate: number;
const groups: string[] = [];

async function person(name: string, category: string): Promise<string> {
  const admin = asAdmin();
  const { data, error } = await admin.auth.admin.createUser({
    email: `group-${name.replace(/\W/g, '')}-${Date.now()}@during.today`,
    email_confirm: true,
  });
  if (error) throw error;
  const id = data.user.id;
  await admin.from('profiles').insert({ id, display_name: name, timezone: 'America/Vancouver' });
  await admin.from('my_categories').insert({ id: category, user_id: id, name: 'Trips' });
  return id;
}

async function post(owner: string, id: string, category: string, note: string): Promise<void> {
  const client = asUser(owner);
  const { error } = await client
    .from('pages')
    .insert({ id, owner_id: owner, title: note, declared_category_id: category });
  expect(error).toBeNull();
  const { error: blockError } = await client
    .from('notes')
    .insert({ author_id: owner, body: note, page_id: id });
  expect(blockError).toBeNull();
}

beforeAll(async () => {
  ana = await person('Ana Lee', ANA_TRIPS);
  ben = await person('Ben', BEN_TRIPS);
  cal = await person('Cal', CAL_TRIPS);
  await asAdmin().from('my_categories').insert({ id: ANA_DAY, user_id: ana, name: 'Day' });

  // Written before the group exists: what "include my earlier records" is about.
  await post(ana, ANA_OLD_POST, ANA_TRIPS, 'Whistler');
  await post(ana, ANA_DAY_POST, ANA_DAY, 'a quiet day');
  await post(ben, BEN_OLD_POST, BEN_TRIPS, 'Squamish');
  const before = await asAdmin()
    .from('pages')
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', ana);
  anaPostsBefore = before.count!;

  const { data, error } = await asUser(ana).rpc('create_group', {
    p_name: 'Weekend crew',
    p_kind: 'friends',
    p_categories: [
      { name: 'Trips', icon: '🏕', description: 'Where we went', my_category_id: ANA_TRIPS },
      { name: 'Days', icon: '☀️', my_category_id: null },
    ],
    p_include_history: true,
  });
  expect(error).toBeNull();
  group = data!;
  groups.push(group);

  const categories = await asUser(ana)
    .from('group_categories')
    .select('id, name')
    .eq('group_id', group);
  tripsCategory = categories.data!.find((l) => l.name === 'Trips')!.id;

  // "Include my earlier records" is retired (0033): asked for, it places
  // nothing. Ana shares her Whistler post by hand, as Audience does.
  placedAtCreate = (await asAdmin().from('page_placements').select('page_id').eq('group_id', group))
    .data!.length;
  const placed = await asUser(ana)
    .from('page_placements')
    .insert({ page_id: ANA_OLD_POST, group_id: group, group_category_id: tripsCategory });
  expect(placed.error).toBeNull();

  const invite = await asUser(ana).rpc('create_invite', { p_group: group });
  expect(invite.error).toBeNull();
  token = invite.data![0].token;

  const join = await asUser(ben).rpc('join_group', {
    p_token: token,
    p_links: [{ group_category_id: tripsCategory, my_category_id: BEN_TRIPS }],
    p_include_history: false,
  });
  expect(join.error).toBeNull();
});

afterAll(async () => {
  const admin = asAdmin();
  // The group first: it takes its categories, members, links, placements and joint
  // pages (with their notes) with it.
  for (const id of groups) await admin.from('groups').delete().eq('id', id);
  for (const id of [ana, ben, cal, dee].filter((x): x is string => Boolean(x))) {
    await admin.from('notes').delete().eq('author_id', id);
    await admin.from('pages').delete().eq('owner_id', id);
    await admin.auth.admin.deleteUser(id);
  }
});

describe('outside the group', () => {
  it('reads nothing at all', async () => {
    const client = asUser(cal);
    for (const table of [
      'groups',
      'group_members',
      'group_categories',
      'page_placements',
      'group_invites',
      'category_mappings',
    ] as const) {
      const { data } = await client.from(table).select('*');
      expect(data, table).toEqual([]);
    }
    const pages = await client.from('pages').select('id').in('owner_id', [ana, ben]);
    expect(pages.data).toEqual([]);
    const notes = await client.from('notes').select('id').in('author_id', [ana, ben]);
    expect(notes.data).toEqual([]);
  });

  it('cannot call the doors with a stranger’s group', async () => {
    const { error } = await asUser(cal).rpc('create_invite', { p_group: group });
    expect(error?.code).toBe('42501');
  });
});

describe('reordering the group’s categories (H42b)', () => {
  it('is any current member’s, not only its creator’s, and no outsider’s', async () => {
    const { data: categories } = await asUser(ben)
      .from('group_categories')
      .select('id, position')
      .eq('group_id', group)
      .order('position');
    expect(categories!.length).toBeGreaterThan(1);
    const first = categories![0]!;
    const moved = await asUser(ben)
      .from('group_categories')
      .update({ position: 99 })
      .eq('id', first.id)
      .select('id');
    expect(moved.error).toBeNull();
    expect(moved.data).toHaveLength(1);
    const outside = await asUser(cal)
      .from('group_categories')
      .update({ position: 0 })
      .eq('id', first.id)
      .select('id');
    expect(outside.data).toEqual([]);
    await asUser(ben)
      .from('group_categories')
      .update({ position: first.position })
      .eq('id', first.id);
  });
});

describe('placement', () => {
  it('never creates or modifies a record of mine when history is on', async () => {
    // 0012: joining places existing posts only, and makes none.
    const posts = await asAdmin()
      .from('pages')
      .select('id', { count: 'exact', head: true })
      .eq('owner_id', ana);
    expect(posts.count).toBe(anaPostsBefore);
  });

  it('places nothing earlier when history is asked for (0033), only what is shared by hand', async () => {
    expect(placedAtCreate).toBe(0);
    const { data } = await asUser(ben).from('pages').select('id').eq('owner_id', ana);
    const ids = (data ?? []).map((s) => s.id);
    expect(ids).toContain(ANA_OLD_POST);
    expect(ids).not.toContain(ANA_DAY_POST);
  });

  it('places nothing earlier when history is off', async () => {
    const { data } = await asUser(ana).from('pages').select('id').eq('owner_id', ben);
    expect(data).toEqual([]);
  });

  it('shows a member the placed post’s blocks', async () => {
    const { data } = await asUser(ben).from('notes').select('body').eq('page_id', ANA_OLD_POST);
    expect(data).toEqual([{ body: 'Whistler' }]);
  });

  it('records a view of a note a member sees through the group, counting people (0023)', async () => {
    const block = (await asUser(ana).from('notes').select('id').eq('page_id', ANA_OLD_POST))
      .data![0].id;
    for (let i = 0; i < 2; i += 1) {
      expect((await asUser(ben).rpc('record_note_view', { rid: block })).error).toBeNull();
    }
    const { count } = await asUser(ana)
      .from('note_views')
      .select('*', { count: 'exact', head: true })
      .eq('note_id', block);
    expect(count).toBe(1);
    // Someone outside the group cannot.
    expect((await asUser(cal).rpc('record_note_view', { rid: block })).error).not.toBeNull();
  });

  it('keeps every member’s category links private', async () => {
    const { data } = await asUser(ben).from('category_mappings').select('user_id');
    expect(new Set((data ?? []).map((m) => m.user_id))).toEqual(new Set([ben]));
  });

  it('places my record on any category of a group I am in, with no link (0033), author only', async () => {
    const days = await asUser(ana)
      .from('group_categories')
      .select('id')
      .eq('name', 'Days')
      .single();
    const mine = await asUser(ana)
      .from('page_placements')
      .insert({ page_id: ANA_DAY_POST, group_id: group, group_category_id: days.data!.id });
    expect(mine.error).toBeNull();
    // Not the author: refused, even as a member.
    const theirs = await asUser(ben)
      .from('page_placements')
      .update({ group_category_id: tripsCategory })
      .eq('page_id', ANA_DAY_POST)
      .select('page_id');
    expect(theirs.data ?? []).toEqual([]);
    // Not a member: refused.
    await post(cal, '0e100000-0000-0000-0000-0000000000c1', CAL_TRIPS, 'Tofino');
    const outside = await asUser(cal).from('page_placements').insert({
      page_id: '0e100000-0000-0000-0000-0000000000c1',
      group_id: group,
      group_category_id: tripsCategory,
    });
    expect(outside.error?.code).toBe('42501');
    await asUser(ana).from('page_placements').delete().eq('page_id', ANA_DAY_POST);
  });

  it('switches one post off and on', async () => {
    const off = await asUser(ana)
      .from('page_placements')
      .update({ shared: false })
      .eq('page_id', ANA_OLD_POST)
      .eq('group_id', group);
    expect(off.error).toBeNull();
    const hidden = await asUser(ben).from('pages').select('id').eq('id', ANA_OLD_POST);
    expect(hidden.data).toEqual([]);

    await asUser(ana)
      .from('page_placements')
      .update({ shared: true })
      .eq('page_id', ANA_OLD_POST)
      .eq('group_id', group);
    const shown = await asUser(ben).from('pages').select('id').eq('id', ANA_OLD_POST);
    expect(shown.data).toHaveLength(1);
  });

  it('never shows a locked block, even on a placed post', async () => {
    const { data: block } = await asUser(ana)
      .from('notes')
      .insert({ author_id: ana, body: 'only me', page_id: ANA_OLD_POST })
      .select('id')
      .single();
    await asUser(ana).from('note_audience').insert({ note_id: block!.id, target_type: 'lock' });
    const { data } = await asUser(ben).from('notes').select('id').eq('id', block!.id);
    expect(data).toEqual([]);
  });
});

describe('a post’s audience (H23)', () => {
  it('lets members read a note added later to a shared post', async () => {
    const { data: later } = await asUser(ana)
      .from('notes')
      .insert({
        author_id: ana,
        body: 'one more day',
        page_id: ANA_OLD_POST,
      })
      .select('id')
      .single();
    const { data } = await asUser(ben).from('notes').select('body').eq('id', later!.id);
    expect(data).toEqual([{ body: 'one more day' }]);
  });

  it('hides every note of a post switched off, and shows them again switched on', async () => {
    const visible = async (): Promise<number> =>
      (await asUser(ben).from('notes').select('id').eq('page_id', ANA_OLD_POST)).data!.length;
    expect(await visible()).toBeGreaterThan(1);

    await asUser(ana)
      .from('page_placements')
      .update({ shared: false })
      .eq('page_id', ANA_OLD_POST)
      .eq('group_id', group);
    expect(await visible()).toBe(0);

    await asUser(ana)
      .from('page_placements')
      .update({ shared: true })
      .eq('page_id', ANA_OLD_POST)
      .eq('group_id', group);
    expect(await visible()).toBeGreaterThan(1);
  });
});

describe('Just mine (0014)', () => {
  const OWN = '0e300000-0000-0000-0000-000000000001';

  it('makes my page on a group category, placed and shared there, with a note and no category of mine', async () => {
    const made = await asUser(ben).rpc('create_own_group_page', {
      p_id: OWN,
      p_group: group,
      p_group_category: tripsCategory,
      p_title: 'just mine',
    });
    expect(made.error).toBeNull();
    const block = await asUser(ben)
      .from('notes')
      .insert({ author_id: ben, body: 'mine alone', page_id: OWN });
    expect(block.error).toBeNull();

    const row = await asAdmin()
      .from('pages')
      .select('owner_id, own_group_id, declared_category_id')
      .eq('id', OWN)
      .single();
    expect(row.data).toEqual({ owner_id: ben, own_group_id: group, declared_category_id: null });
    const placement = await asAdmin()
      .from('page_placements')
      .select('group_id, group_category_id, shared')
      .eq('page_id', OWN);
    expect(placement.data).toEqual([
      { group_id: group, group_category_id: tripsCategory, shared: true },
    ]);
    // No link was made for it.
    const links = await asUser(ben)
      .from('category_mappings')
      .select('group_category_id')
      .eq('group_id', group);
    expect(links.data).toEqual([{ group_category_id: tripsCategory }]);
  });

  it('is read by members and by nobody outside', async () => {
    const member = await asUser(ana).from('notes').select('body').eq('page_id', OWN);
    // Ana may have left in an earlier case; Ben's own read is the member read then.
    const reader = member.data?.length
      ? member
      : await asUser(ben).from('notes').select('body').eq('page_id', OWN);
    expect(reader.data).toEqual([{ body: 'mine alone' }]);
    expect((await asUser(cal).from('pages').select('id').eq('id', OWN)).data).toEqual([]);
    expect((await asUser(cal).from('notes').select('id').eq('page_id', OWN)).data).toEqual([]);
  });

  it('is always shared to its group', async () => {
    const off = await asUser(ben)
      .from('page_placements')
      .update({ shared: false })
      .eq('page_id', OWN)
      .eq('group_id', group);
    expect(off.error?.code).toBe('42501');
    // Every note belongs to a page (H24).
    const lone = await asUser(ben).from('notes').insert({ author_id: ben, body: 'no category' });
    expect(lone.error?.code).toBe('23514');
  });

  it('goes everywhere at once when deleted', async () => {
    expect((await asUser(ben).from('pages').delete().eq('id', OWN)).error).toBeNull();
    expect(
      (await asAdmin().from('page_placements').select('page_id').eq('page_id', OWN)).data,
    ).toEqual([]);
    expect((await asAdmin().from('notes').select('id').eq('page_id', OWN)).data).toEqual([]);
  });
});

describe('a note carries no category of its own (H24)', () => {
  const DAYS_JOINT = '0e400000-0000-0000-0000-000000000001';
  let days: string;

  it('saves on a joint page with no category, and a link moves nothing either way', async () => {
    days = (await asUser(ben).from('group_categories').select('id').eq('name', 'Days').single())
      .data!.id;
    await asUser(ben).rpc('create_together_page', {
      p_id: DAYS_JOINT,
      p_group: group,
      p_group_category: days,
      p_title: 'Daily',
      p_icon: '',
      p_declared_start: null as unknown as string,
      p_invite_all: false,
    });
    const saved = await asUser(ben)
      .from('notes')
      .insert({ author_id: ben, body: 'unlinked day', page_id: DAYS_JOINT })
      .select('id, page_id')
      .single();
    expect(saved.error).toBeNull();

    // A note has no category of its own (0042): what a link could move is its page.
    const category = async (): Promise<string | null> =>
      (await asUser(ben).from('notes').select('page_id').eq('id', saved.data!.id).single()).data!
        .page_id;
    // → in: where the joint page shows on Home is derived from this link;
    // the note itself stays as it is.
    const linked = await asUser(ben).rpc('set_category_links', {
      p_group: group,
      p_links: [
        { group_category_id: tripsCategory, my_category_id: BEN_TRIPS },
        { group_category_id: days, my_category_id: BEN_TRIPS },
      ],
    });
    expect(linked.error).toBeNull();
    expect(await category()).toBe(DAYS_JOINT);

    await asUser(ben).rpc('set_category_links', {
      p_group: group,
      p_links: [{ group_category_id: tripsCategory, my_category_id: BEN_TRIPS }],
    });
    expect(await category()).toBe(DAYS_JOINT);
  });

  // A category of its own is gone with the column (0042); a date is still refused.
  it('refuses a date of a note’s own, on any page', async () => {
    const dated = await asUser(ben).from('notes').insert({
      author_id: ben,
      occurred_on: '2026-10-20',
      body: 'my day',
      page_id: BEN_OLD_POST,
    });
    expect(dated.error?.code).toBe('23514');
    const plain = await asUser(ben)
      .from('notes')
      .insert({ author_id: ben, body: 'the post’s category and day', page_id: BEN_OLD_POST });
    expect(plain.error).toBeNull();
  });
});

describe('links and their markers (0033)', () => {
  const HOME_JOINT = '0e500000-0000-0000-0000-000000000001';

  const markers = async (who: string) =>
    (
      await asUser(who)
        .from('category_mappings')
        .select('group_category_id, my_category_id, is_default, share_by_default, is_home')
        .eq('group_id', group)
    ).data!;

  it('makes a new link `in`, the default for its category, sharing nothing by default, home nowhere', async () => {
    const links = await markers(ben);
    expect(links).toEqual([
      {
        group_category_id: tripsCategory,
        my_category_id: BEN_TRIPS,
        is_default: true,
        share_by_default: false,
        is_home: false,
      },
    ]);
  });

  it('moves no note when a home category is marked: the marker alone places the joint record (H24)', async () => {
    const days = (
      await asUser(ben).from('group_categories').select('id').eq('name', 'Days').single()
    ).data!.id;
    await asAdmin().from('my_categories').insert({ id: BEN_DAYS, user_id: ben, name: 'Days' });
    const links = (home: boolean) => [
      { group_category_id: tripsCategory, my_category_id: BEN_TRIPS },
      { group_category_id: days, my_category_id: BEN_DAYS, is_home: home },
    ];
    expect(
      (await asUser(ben).rpc('set_category_links', { p_group: group, p_links: links(false) }))
        .error,
    ).toBeNull();
    await asUser(ben).rpc('create_together_page', {
      p_id: HOME_JOINT,
      p_group: group,
      p_group_category: days,
      p_title: 'Home days',
      p_icon: '',
      p_declared_start: null as unknown as string,
      p_invite_all: false,
    });
    const note = await asUser(ben)
      .from('notes')
      .insert({ author_id: ben, body: 'days', page_id: HOME_JOINT })
      .select('id')
      .single();
    await asUser(ben).rpc('set_category_links', { p_group: group, p_links: links(true) });
    expect((await markers(ben)).find((l) => l.group_category_id === days)!.is_home).toBe(true);
    const after = await asUser(ben)
      .from('notes')
      .select('page_id')
      .eq('id', note.data!.id)
      .single();
    expect(after.data!.page_id).toBe(HOME_JOINT);
    await asUser(ben).rpc('set_category_links', {
      p_group: group,
      p_links: [{ group_category_id: tripsCategory, my_category_id: BEN_TRIPS }],
    });
  });

  it('switches no placement off when a category is unlinked or re-marked', async () => {
    const post = '0e500000-0000-0000-0000-000000000002';
    await asUser(ben)
      .from('pages')
      .insert({ id: post, owner_id: ben, title: 'trip', declared_category_id: BEN_TRIPS });
    await asUser(ben).from('notes').insert({ author_id: ben, body: 'trip', page_id: post });
    await asUser(ben)
      .from('page_placements')
      .insert({ page_id: post, group_id: group, group_category_id: tripsCategory });
    const placement = async () =>
      (
        await asUser(ben)
          .from('page_placements')
          .select('shared, group_category_id')
          .eq('page_id', post)
          .single()
      ).data!;

    await asUser(ben).rpc('set_category_links', {
      p_group: group,
      p_links: [{ group_category_id: tripsCategory, my_category_id: BEN_TRIPS }],
    });
    expect(await placement()).toEqual({ shared: true, group_category_id: tripsCategory });
    await asUser(ben).rpc('set_category_links', { p_group: group, p_links: [] });
    expect(await placement()).toEqual({ shared: true, group_category_id: tripsCategory });

    await asUser(ben).rpc('set_category_links', {
      p_group: group,
      p_links: [{ group_category_id: tripsCategory, my_category_id: BEN_TRIPS }],
    });
  });

  it('keeps one default per category and group: the oldest link takes over when it goes', async () => {
    const days = (
      await asUser(ben).from('group_categories').select('id').eq('name', 'Days').single()
    ).data!.id;
    // Two links from Trips; Days is the default.
    await asUser(ben).rpc('set_category_links', {
      p_group: group,
      p_links: [
        { group_category_id: tripsCategory, my_category_id: BEN_TRIPS },
        {
          group_category_id: days,
          my_category_id: BEN_TRIPS,
          is_default: true,
          share_by_default: true,
        },
      ],
    });
    let links = await markers(ben);
    expect(links.filter((l) => l.is_default).map((l) => l.group_category_id)).toEqual([days]);
    // Two defaults at once: refused.
    const both = await asUser(ben).rpc('set_category_links', {
      p_group: group,
      p_links: [
        { group_category_id: tripsCategory, my_category_id: BEN_TRIPS, is_default: true },
        { group_category_id: days, my_category_id: BEN_TRIPS, is_default: true },
      ],
    });
    expect(both.error?.code).toBe('23505');
    // The default unlinked: Trips takes it over, sharing off.
    await asUser(ben).rpc('set_category_links', {
      p_group: group,
      p_links: [{ group_category_id: tripsCategory, my_category_id: BEN_TRIPS }],
    });
    links = await markers(ben);
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({ is_default: true, share_by_default: false });
    // A marker cleared by hand comes back at commit.
    await asUser(ben)
      .from('category_mappings')
      .update({ is_default: false, share_by_default: null })
      .eq('group_id', group);
    expect((await markers(ben))[0].is_default).toBe(true);
  });
});

describe('together (0033)', () => {
  const TOGETHER = '0e500000-0000-0000-0000-000000000003';

  it('invites the maker, then any current member adds members, and nobody else', async () => {
    const days = (
      await asUser(ben).from('group_categories').select('id').eq('name', 'Days').single()
    ).data!.id;
    const made = await asUser(ben).rpc('create_together_page', {
      p_id: TOGETHER,
      p_group: group,
      p_group_category: days,
      p_title: 'Together',
      p_icon: '',
      p_declared_start: null as unknown as string,
      p_invite_all: false,
    });
    expect(made.error).toBeNull();
    const invitees = async () =>
      (await asUser(ana).from('joint_invitees').select('user_id').eq('page_id', TOGETHER))
        .data!.map((i) => i.user_id)
        .sort();
    expect(await invitees()).toEqual([ben]);

    // Ben adds Ana; Ana (a member, not its maker) may add too.
    expect(
      (await asUser(ben).rpc('add_joint_invitees', { p_page: TOGETHER, p_users: [ana] })).error,
    ).toBeNull();
    expect(
      (await asUser(ana).rpc('add_joint_invitees', { p_page: TOGETHER, p_users: [ana, ben] }))
        .error,
    ).toBeNull();
    expect(await invitees()).toEqual([ana, ben].sort());

    // Cal is no member: he cannot be added, cannot add, and reads nothing.
    const notMember = await asUser(ben).rpc('add_joint_invitees', {
      p_page: TOGETHER,
      p_users: [cal],
    });
    expect(notMember.error?.code).toBe('42501');
    const outsider = await asUser(cal).rpc('add_joint_invitees', {
      p_page: TOGETHER,
      p_users: [cal],
    });
    expect(outsider.error?.code).toBe('42501');
    expect((await asUser(cal).from('joint_invitees').select('*')).data).toEqual([]);
    // Nobody writes the table directly.
    const direct = await asUser(ana)
      .from('joint_invitees')
      .insert({ page_id: TOGETHER, user_id: ana });
    expect(direct.error).not.toBeNull();

    await asUser(ben).rpc('delete_joint_page', { p_page: TOGETHER });
  });

  it('Everyone invites every current member, one who joins later too; picks do not', async () => {
    const days = (
      await asUser(ben).from('group_categories').select('id').eq('name', 'Days').single()
    ).data!.id;
    const EVERYONE = '0e500000-0000-0000-0000-000000000004';
    const PICKED = '0e500000-0000-0000-0000-000000000005';
    // As the new app makes them: Everyone said explicitly, off.
    for (const id of [EVERYONE, PICKED]) {
      const made = await asUser(ben).rpc('create_together_page', {
        p_id: id,
        p_group: group,
        p_group_category: days,
        p_title: id === EVERYONE ? 'Everyone' : 'Picked',
        p_icon: '',
        p_declared_start: null as unknown as string,
        p_invite_all: false,
      });
      expect(made.error).toBeNull();
    }
    expect(
      (
        await asUser(ben).rpc('add_joint_invitees', {
          p_page: EVERYONE,
          p_users: [],
          p_everyone: true,
        })
      ).error,
    ).toBeNull();
    const together = async (id: string) =>
      ((await asUser(ben).rpc('joint_together', { p_pages: [id] })).data ?? [])
        .map((row) => row.user_id)
        .sort();
    const before = await together(EVERYONE);
    expect(before).toContain(ben);
    expect(await together(PICKED)).toEqual([ben]);

    // Dee joins after both were made: Everyone takes her in, the picks do not.
    dee = await person('Dee', '0e000000-0000-0000-0000-0000000000d1');
    expect(
      (
        await asUser(dee).rpc('join_group', {
          p_token: token,
          p_links: [],
          p_include_history: false,
        })
      ).error,
    ).toBeNull();
    expect(await together(EVERYONE)).toEqual([...before, dee].sort());
    expect(await together(PICKED)).toEqual([ben]);

    // Everyone stays on: nobody is taken off by hand.
    const off = await asUser(ben)
      .from('pages')
      .update({ joint_invite_all: false })
      .eq('id', EVERYONE);
    expect(off.error?.code).toBe('42501');

    // Dee leaves: she drops out of the open slots.
    await asUser(dee).rpc('leave_group', { p_group: group, p_keep: true });
    expect(await together(EVERYONE)).toEqual(before);

    for (const id of [EVERYONE, PICKED]) {
      await asUser(ben).rpc('delete_joint_page', { p_page: id });
    }
  });

  it('makes a record of my own never together, whatever the column’s default (0033)', async () => {
    const MINE = '0e500000-0000-0000-0000-000000000007';
    expect(
      (
        await asUser(ben)
          .from('pages')
          .insert({ id: MINE, owner_id: ben, title: 'mine', declared_category_id: BEN_TRIPS })
      ).error,
    ).toBeNull();
    const flag = (await asAdmin().from('pages').select('joint_invite_all').eq('id', MINE).single())
      .data!.joint_invite_all;
    expect(flag).toBe(false);
    await asAdmin().from('pages').delete().eq('id', MINE);
  });

  it('holds per-group invitees on my record beside a joint record’s own (0034 shape, 0035 use)', async () => {
    const admin = asAdmin();
    const mine = { page_id: ANA_OLD_POST, group_id: group, user_id: ben };
    // Nothing writes these yet (0035): the shape alone, as the service role.
    // A per-group row hangs off a placement: none, refused.
    const loose = await admin
      .from('joint_invitees')
      .insert({ page_id: ANA_DAY_POST, group_id: group, user_id: ben });
    expect(loose.error?.code).toBe('23503');
    expect((await admin.from('joint_invitees').insert(mine)).error).toBeNull();
    // Once per group and person.
    expect((await admin.from('joint_invitees').insert(mine)).error?.code).toBe('23505');
    // Who reads these rows is 0035's to settle, with the key that lets one
    // person be invited in two groups.
    // It is not a joint record's: "together" reads joint rows alone.
    expect((await asUser(ben).rpc('joint_together', { p_pages: [ANA_OLD_POST] })).data).toEqual([]);
    await admin.from('joint_invitees').delete().match(mine);
  });

  it('keeps the group setting, any current member, and nobody outside', async () => {
    const read = async () =>
      (await asAdmin().from('groups').select('invite_all_by_default').eq('id', group).single())
        .data!.invite_all_by_default;
    expect(await read()).toBe(false);
    expect(
      (await asUser(ben).rpc('set_group_invite_all', { p_group: group, p_on: true })).error,
    ).toBeNull();
    expect(await read()).toBe(true);
    const outside = await asUser(cal).rpc('set_group_invite_all', { p_group: group, p_on: false });
    expect(outside.error?.code).toBe('42501');
    expect(await read()).toBe(true);
    await asUser(ben).rpc('set_group_invite_all', { p_group: group, p_on: false });
  });
});

describe('editing a joint page (review)', () => {
  it('lets any current member change its title and icon, and nobody outside', async () => {
    const joint = '0e600000-0000-0000-0000-000000000001';
    await asUser(ana).rpc('create_together_page', {
      p_id: joint,
      p_group: group,
      p_group_category: tripsCategory,
      p_title: 'Opened by Ana',
      p_icon: '',
      p_declared_start: null as unknown as string,
      p_invite_all: false,
    });
    // Ben did not open it, and edits it all the same.
    const edited = await asUser(ben)
      .from('pages')
      .update({ title: 'Renamed by Ben', icon: '🎲' })
      .eq('id', joint)
      .select('title, icon')
      .single();
    expect(edited.data).toEqual({ title: 'Renamed by Ben', icon: '🎲' });
    const outside = await asUser(cal)
      .from('pages')
      .update({ title: 'Cal was here' })
      .eq('id', joint)
      .select('id');
    expect(outside.data).toEqual([]);
  });
});

describe('writing', () => {
  it('refuses a block written into another member’s post', async () => {
    const { error } = await asUser(ben)
      .from('notes')
      .insert({ author_id: ben, body: 'mine?', page_id: ANA_OLD_POST });
    // Refused: with no group named, the thread rule says so first (0035);
    // naming one he is not invited in, RLS does (per-group-invitees-db).
    expect(error?.code).toBe('23514');
  });

  it('lets members write into a joint page, and only members', async () => {
    const joint = '0e200000-0000-0000-0000-000000000001';
    const made = await asUser(ben).rpc('create_together_page', {
      p_id: joint,
      p_group: group,
      p_group_category: tripsCategory,
      p_title: 'Tofino plan',
      p_icon: '',
      p_declared_start: null as unknown as string,
      p_invite_all: false,
    });
    expect(made.error).toBeNull();

    for (const who of [ana, ben]) {
      const { error } = await asUser(who)
        .from('notes')
        .insert({ author_id: who, body: `${who} in`, page_id: joint });
      expect(error).toBeNull();
    }
    const outsider = await asUser(cal)
      .from('notes')
      .insert({ author_id: cal, body: 'let me in', page_id: joint });
    expect(outsider.error?.code).toBe('42501');

    const both = await asUser(ana).from('notes').select('author_id').eq('page_id', joint);
    expect(both.data).toHaveLength(2);

    // Ben cannot delete what Ana wrote along with his own.
    const refused = await asUser(ben).rpc('delete_joint_page', { p_page: joint });
    expect(refused.error?.message).toMatch(/1 (note|note) by other members/); // either wording until 0077
  });

  it('refuses a joint page on another group’s category', async () => {
    const other = await asUser(cal).rpc('create_group', {
      p_name: 'Elsewhere',
      p_kind: 'study',
      p_categories: [{ name: 'Notes', my_category_id: null }],
      p_include_history: false,
    });
    groups.push(other.data!);
    const { error } = await asUser(cal).rpc('create_together_page', {
      p_id: '0e200000-0000-0000-0000-000000000003',
      p_group: other.data!,
      p_group_category: tripsCategory,
      p_title: 'stolen category',
      p_icon: '',
      p_declared_start: null as unknown as string,
      p_invite_all: false,
    });
    expect(error?.code).toBe('42501');
  });
});

describe('invites', () => {
  it('previews only the group’s name and its members’ initials', async () => {
    const { data } = await asUser(cal).rpc('invite_preview', { p_token: token });
    expect(data).toEqual([{ group_name: 'Weekend crew', member_initials: ['AL', 'BE'] }]);
  });

  it('names its members to the server alone (0067), never to a browser', async () => {
    const asked = await asUser(cal).rpc('invite_members', { p_token: token });
    expect(asked.error?.code).toBe('42501');
    const { data } = await asAdmin().rpc('invite_members', { p_token: token });
    expect(data?.map((m) => m.display_name)).toEqual(['Ana Lee', 'Ben']);
    const none = await asAdmin().rpc('invite_members', { p_token: 'no-such-token' });
    expect(none.data).toEqual([]);
  });

  it('opens nothing once expired', async () => {
    const fresh = await asUser(ana).rpc('create_invite', { p_group: group });
    const expiring = fresh.data![0].token;
    await asAdmin()
      .from('group_invites')
      .update({ expires_at: new Date(Date.now() - 60_000).toISOString() })
      .eq('token', expiring);

    const preview = await asUser(cal).rpc('invite_preview', { p_token: expiring });
    expect(preview.data).toEqual([]);
    const join = await asUser(cal).rpc('join_group', {
      p_token: expiring,
      p_links: [],
      p_include_history: false,
    });
    expect(join.error?.code).toBe('42501');
  });

  it('opens nothing once revoked', async () => {
    const fresh = await asUser(ana).rpc('create_invite', { p_group: group });
    const row = await asUser(ana)
      .from('group_invites')
      .select('id')
      .eq('token', fresh.data![0].token)
      .single();
    await asUser(ana).rpc('revoke_invite', { p_invite: row.data!.id });

    const join = await asUser(cal).rpc('join_group', {
      p_token: fresh.data![0].token,
      p_links: [],
      p_include_history: false,
    });
    expect(join.error?.code).toBe('42501');
  });
});

describe('the creator’s account', () => {
  it('can go without taking the group or anyone’s joint notes', async () => {
    dee = await person('Dee', '0e000000-0000-0000-0000-0000000000d1');
    const made = await asUser(dee).rpc('create_group', {
      p_name: 'Dee’s group',
      p_kind: 'study',
      p_categories: [{ name: 'Notes', my_category_id: null }],
      p_include_history: false,
    });
    const deeGroup = made.data!;
    groups.push(deeGroup);
    const categories = await asUser(dee)
      .from('group_categories')
      .select('id')
      .eq('group_id', deeGroup);
    const invite = await asUser(dee).rpc('create_invite', { p_group: deeGroup });
    await asUser(ben).rpc('join_group', {
      p_token: invite.data![0].token,
      p_links: [{ group_category_id: categories.data![0].id, my_category_id: BEN_TRIPS }],
      p_include_history: false,
    });
    const joint = '0e200000-0000-0000-0000-000000000002';
    await asUser(ben).rpc('create_together_page', {
      p_id: joint,
      p_group: deeGroup,
      p_group_category: categories.data![0].id,
      p_title: 'Reading list',
      p_icon: '',
      p_declared_start: null as unknown as string,
      p_invite_all: false,
    });
    await asUser(ben).from('notes').insert({ author_id: ben, body: 'Ben reads', page_id: joint });

    await asAdmin().auth.admin.deleteUser(dee);
    dee = undefined;

    const group = await asUser(ben).from('groups').select('owner_id').eq('id', deeGroup).single();
    expect(group.data).toEqual({ owner_id: null });
    const words = await asUser(ben).from('notes').select('body').eq('page_id', joint);
    expect(words.data).toEqual([{ body: 'Ben reads' }]);
  });
});

describe('leaving', () => {
  it('refuses the owner: they hand the group on first (0064)', async () => {
    const refused = await asUser(ana).rpc('leave_group', { p_group: group, p_keep: true });
    expect(refused.error?.code).toBe('42501');
    expect(refused.error?.message).toMatch(/owner can't leave/);
  });

  it('hides a leaver’s placements when they remove them, and keeps them when they keep', async () => {
    await handOn(group, ana, ben);
    const left = await asUser(ana).rpc('leave_group', { p_group: group, p_keep: false });
    expect(left.error).toBeNull();

    // The leaver loses the group at once, and keeps every post of their own.
    expect((await asUser(ana).from('groups').select('id').eq('id', group)).data).toEqual([]);
    expect((await asUser(ana).from('pages').select('id').eq('id', ANA_OLD_POST)).data).toHaveLength(
      1,
    );

    const removed = await asUser(ben).from('pages').select('id').eq('id', ANA_OLD_POST);
    expect(removed.data).toEqual([]);

    // Back in, then out again keeping them.
    const back = await asUser(ana).rpc('join_group', {
      p_token: token,
      p_links: [{ group_category_id: tripsCategory, my_category_id: ANA_TRIPS }],
      p_include_history: false,
    });
    expect(back.error).toBeNull();
    await asUser(ana).rpc('leave_group', { p_group: group, p_keep: true });

    const kept = await asUser(ben).from('pages').select('id').eq('id', ANA_OLD_POST);
    expect(kept.data).toHaveLength(1);
    const members = await asUser(ben)
      .from('group_members')
      .select('user_id, left_at, keep_on_leave')
      .eq('group_id', group);
    const former = members.data!.find((m) => m.user_id === ana)!;
    expect(former.left_at).not.toBeNull();
    expect(former.keep_on_leave).toBe(true);
  });
});

describe('many-to-many links (0040)', () => {
  it('lets one category of mine link several group categories, and one group category take several categories of mine', async () => {
    const days = (
      await asUser(ben).from('group_categories').select('id').eq('name', 'Days').single()
    ).data!.id;
    const { error } = await asUser(ben).rpc('set_category_links', {
      p_group: group,
      p_links: [
        { group_category_id: tripsCategory, my_category_id: BEN_TRIPS },
        { group_category_id: days, my_category_id: BEN_TRIPS },
        { group_category_id: tripsCategory, my_category_id: BEN_DAYS },
      ],
    });
    expect(error).toBeNull();
    const links = (
      await asUser(ben)
        .from('category_mappings')
        .select('group_category_id, my_category_id')
        .eq('group_id', group)
    ).data!;
    expect(links).toHaveLength(3);
    await asUser(ben).rpc('set_category_links', {
      p_group: group,
      p_links: [{ group_category_id: tripsCategory, my_category_id: BEN_TRIPS }],
    });
  });
});

describe('keeping a group off my Home (0039)', () => {
  it('changes my own membership alone, and nobody outside can', async () => {
    const mine = async () =>
      (
        await asAdmin()
          .from('group_members')
          .select('on_home')
          .eq('group_id', group)
          .eq('user_id', ben)
          .single()
      ).data!.on_home;
    expect(await mine()).toBe(true);
    expect(
      (await asUser(ben).rpc('set_group_on_home', { p_group: group, p_on: false })).error,
    ).toBeNull();
    expect(await mine()).toBe(false);
    // Nobody writes a membership row directly.
    const direct = await asUser(ben)
      .from('group_members')
      .update({ on_home: true })
      .eq('group_id', group)
      .eq('user_id', ben)
      .select('on_home');
    expect(direct.data ?? []).toEqual([]);
    expect(await mine()).toBe(false);
    expect(
      (await asUser(cal).rpc('set_group_on_home', { p_group: group, p_on: false })).error?.code,
    ).toBe('42501');
    await asUser(ben).rpc('set_group_on_home', { p_group: group, p_on: true });
  });
});

describe('renaming a group (0021, 0059)', () => {
  it('is any current member’s, not only its creator’s', async () => {
    const before = (await asAdmin().from('groups').select('name').eq('id', group).single()).data!
      .name;
    expect(
      (await asUser(ben).rpc('rename_group', { p_group: group, p_name: 'Bens' })).error,
    ).toBeNull();
    expect(
      (await asAdmin().from('groups').select('name').eq('id', group).single()).data!.name,
    ).toBe('Bens');
    await asUser(ben).rpc('rename_group', { p_group: group, p_name: before });
  });

  it('is refused to someone outside the group', async () => {
    const { error } = await asUser(cal).rpc('rename_group', { p_group: group, p_name: 'Cals' });
    expect(error?.code).toBe('42501');
  });
});
