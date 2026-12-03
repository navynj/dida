import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { anonymous, asAdmin, asUser } from './as-user';
import { plantWelcomeSplash } from '@/features/auth/welcome-splash';

/**
 * 0071 against the real schema (H71): opens and taps are written only as
 * their own person and read by nobody but the admin_* functions; invite
 * opens and link visits count; the views carry no content column; a locked
 * ripple is not pool activity; an untapped push followed by a direct open
 * reads as influenced.
 *
 * Needs the local stack; the db project runs it.
 */
let ana: string;
let ben: string;
let cy: string;
let pool: string;
let lane: string;
let token: string;
const people: string[] = [];

async function person(name: string): Promise<string> {
  const admin = asAdmin();
  const { data, error } = await admin.auth.admin.createUser({
    email: `analytics-${name}-${Date.now()}@during.today`,
    email_confirm: true,
  });
  if (error) throw error;
  await admin
    .from('profiles')
    .insert({ id: data.user.id, display_name: name, timezone: 'America/Vancouver' });
  people.push(data.user.id);
  return data.user.id;
}

async function jointSplash(title: string): Promise<string> {
  const id = crypto.randomUUID();
  const made = await asUser(ana).rpc('create_together_page', {
    p_id: id,
    p_group: pool,
    p_group_category: lane,
    p_title: title,
    p_icon: '',
    p_declared_start: null as unknown as string,
    p_invite_all: true,
  });
  if (made.error) throw made.error;
  return id;
}

beforeAll(async () => {
  ana = await person('Ana');
  ben = await person('Ben');
  cy = await person('Cy');
  const made = await asUser(ana).rpc('create_group', {
    p_name: 'Analytics crew',
    p_kind: null as unknown as 'friends',
    p_categories: [{ name: 'Trips', icon: '🏕', my_category_id: null }],
    p_include_history: false,
  });
  if (made.error) throw made.error;
  pool = made.data!;
  lane = (await asUser(ana).from('group_categories').select('id').eq('group_id', pool).single())
    .data!.id;
  token = (await asUser(ana).rpc('create_invite', { p_group: pool })).data![0].token;
  const joined = await asUser(ben).rpc('join_group', {
    p_token: token,
    p_links: [],
    p_include_history: false,
  });
  if (joined.error) throw joined.error;
});

afterAll(async () => {
  const admin = asAdmin();
  await admin.from('notes').delete().in('author_id', people);
  await admin.from('groups').delete().eq('id', pool);
  for (const id of people) await admin.auth.admin.deleteUser(id);
});

describe('who can reach what', () => {
  it('lets no API role but the service role call an admin_* function', async () => {
    for (const client of [anonymous(), asUser(ana)]) {
      const { error } = await client.rpc('admin_group_events', { p_group: pool });
      expect(error?.message).toMatch(/permission denied/);
      const counted = await client.rpc('count_invite_link_open', { p_token: token });
      expect(counted.error?.message).toMatch(/permission denied/);
    }
    const { error } = await asAdmin().rpc('admin_group_events', { p_group: pool });
    expect(error).toBeNull();
  });

  it('keeps the event tables unreadable through the API, even as their own person', async () => {
    for (const table of ['app_opens', 'invite_opens', 'invite_link_opens'] as const) {
      const { data, error } = await asUser(ben).from(table).select('*');
      expect(error?.message ?? (data ?? []).length === 0).toBeTruthy();
    }
  });
});

describe('opens and taps', () => {
  it("marks my own push tapped, and drops someone else's id as a direct open", async () => {
    await jointSplash('A secret title');
    const { data: notes } = await asAdmin()
      .from('notifications')
      .select('id, recipient_id')
      .eq('group_id', pool)
      .eq('recipient_id', ben);
    const mine = notes![0].id;

    expect(
      (
        await asUser(ben).rpc('log_app_open', {
          p_source: 'notification',
          p_platform: 'ios-pwa',
          p_notification: mine,
        })
      ).error,
    ).toBeNull();
    expect(
      (
        await asUser(cy).rpc('log_app_open', {
          p_source: 'notification',
          p_platform: 'desktop-web',
          p_notification: mine,
        })
      ).error,
    ).toBeNull();

    const tapped = await asAdmin()
      .from('notifications')
      .select('clicked_at')
      .eq('id', mine)
      .single();
    expect(tapped.data!.clicked_at).not.toBeNull();
    const opens = (await asAdmin().rpc('admin_app_opens', { p_users: [ben, cy] })).data!;
    expect(opens.find((o) => o.user_id === ben)).toMatchObject({
      kind: 'notification',
      notification_group_id: pool,
    });
    expect(opens.find((o) => o.user_id === cy)).toMatchObject({
      kind: 'direct',
      notification_group_id: null,
    });
  });

  it('reads a direct open within 30 minutes of an untapped push as influenced', async () => {
    const record = await jointSplash('Another');
    const { data: note } = await asAdmin()
      .from('notifications')
      .select('id')
      .eq('page_id', record)
      .eq('recipient_id', ben)
      .single();
    await asAdmin()
      .from('notifications')
      .update({ delivered_at: new Date(Date.now() - 5 * 60_000).toISOString() })
      .eq('id', note!.id);
    await asUser(ben).rpc('log_app_open', { p_source: 'direct', p_platform: 'ios-pwa' });

    const outcome = (await asAdmin().rpc('admin_notifications')).data!.find(
      (n) => n.notification_id === note!.id,
    );
    expect(outcome!.clicked_at).toBeNull();
    expect(outcome!.influenced_open_at).not.toBeNull();
    const kinds = (await asAdmin().rpc('admin_app_opens', { p_users: [ben] })).data!.map(
      (o) => o.kind,
    );
    expect(kinds).toContain('influenced');
  });
});

describe('invites', () => {
  it('records a signed-in open once, and counts every link visit with no visitor', async () => {
    await asUser(cy).rpc('record_invite_open', { p_token: token });
    await asUser(cy).rpc('record_invite_open', { p_token: token });
    // A member opening the link is not a new invitee.
    await asUser(ben).rpc('record_invite_open', { p_token: token });
    const reached = (await asAdmin().rpc('admin_group_people', { p_group: pool })).data!;
    expect(reached.find((p) => p.user_id === cy)).toMatchObject({
      joined_at: null,
      is_owner: false,
    });
    expect(reached.find((p) => p.user_id === ben)!.invited_at).toBe(
      reached.find((p) => p.user_id === ben)!.joined_at,
    );
    expect(reached.find((p) => p.user_id === ana)!.is_owner).toBe(true);

    await asAdmin().rpc('count_invite_link_open', { p_token: token });
    await asAdmin().rpc('count_invite_link_open', { p_token: token });
    await asAdmin().rpc('count_invite_link_open', { p_token: 'no-such-token' });
    const visits = (await asAdmin().rpc('admin_invite_link_visits')).data!.filter(
      (v) => v.group_id === pool,
    );
    expect(visits).toHaveLength(2);
    expect(Object.keys(visits[0]).sort()).toEqual(['group_id', 'opened_at']);
  });
});

describe('a record shared into a pool', () => {
  it('brings no ripple written before it entered; one written after counts (0072)', async () => {
    const admin = asAdmin();
    const splash = crypto.randomUUID();
    const early = crypto.randomUUID();
    const late = crypto.randomUUID();
    const before = new Date(Date.now() - 30 * 86_400_000).toISOString();
    // A Home record lives on one of its owner's lanes.
    const homeLane = crypto.randomUUID();
    const laned = await admin
      .from('my_categories')
      .insert({ id: homeLane, user_id: ana, name: 'Home' });
    if (laned.error) throw laned.error;
    const made = await admin.from('pages').insert({
      id: splash,
      owner_id: ana,
      created_by: ana,
      title: 'An old Home record',
      declared_category_id: homeLane,
      created_at: before,
    });
    if (made.error) throw made.error;
    const wrote = await admin.from('notes').insert({
      id: early,
      author_id: ana,
      page_id: splash,
      body: 'written at home',
      created_at: before,
    });
    if (wrote.error) throw wrote.error;
    const placed = await admin
      .from('page_placements')
      .insert({ page_id: splash, group_id: pool, group_category_id: lane, shared: true });
    if (placed.error) throw placed.error;
    const after = await admin
      .from('notes')
      .insert({ id: late, author_id: ana, page_id: splash, body: 'written after' });
    if (after.error) throw after.error;

    const ripples = (await admin.rpc('admin_group_events', { p_group: pool })).data!.filter(
      (e) => e.page_id === splash && e.kind === 'ripple',
    );
    expect(ripples).toHaveLength(1);
    expect(Date.parse(ripples[0].at)).toBeGreaterThan(Date.parse(before));
    await admin.from('pages').delete().eq('id', splash);
    await admin.from('my_categories').delete().eq('id', homeLane);
  });
});

describe('pool events', () => {
  it('carries ids, kinds, times and a photo flag, never content, and leaves locked ripples out', async () => {
    const record = await jointSplash('Title nobody should read');
    const events = (await asAdmin().rpc('admin_group_events', { p_group: pool })).data!;
    expect(
      events.some((e) => e.page_id === record && e.kind === 'splash' && e.user_id === ana),
    ).toBe(true);
    for (const e of events) {
      expect(Object.keys(e).sort()).toEqual([
        'at',
        'group_id',
        'has_media',
        'kind',
        'page_id',
        'user_id',
      ]);
    }
    expect(JSON.stringify(events)).not.toContain('Title nobody should read');

    // A locked ripple on the record is nobody's pool activity.
    const ripple = crypto.randomUUID();
    const admin = asAdmin();
    const wrote = await admin
      .from('notes')
      .insert({ id: ripple, author_id: ana, page_id: record, body: 'private words' });
    if (wrote.error) throw wrote.error;
    const before = (await admin.rpc('admin_group_events', { p_group: pool })).data!.filter(
      (e) => e.kind === 'ripple',
    ).length;
    await admin.from('note_audience').insert({ note_id: ripple, target_type: 'lock' });
    const after = (await admin.rpc('admin_group_events', { p_group: pool })).data!.filter(
      (e) => e.kind === 'ripple',
    ).length;
    expect(after).toBe(before - 1);
  });
});

describe('one person (0073)', () => {
  it('lets no API role but the service role call the per-user functions', async () => {
    for (const client of [anonymous(), asUser(ana)]) {
      for (const fn of [
        'admin_users',
        'admin_user_events',
        'admin_user_records',
        'admin_push_status',
        'admin_open_permissions',
      ] as const) {
        const { error } = await client.rpc(fn);
        expect(error?.message).toMatch(/permission denied/);
      }
    }
  });

  it('logs the browser permission with an open, and reads back the newest', async () => {
    await asUser(cy).rpc('record_app_open', {
      p_source: 'direct',
      p_platform: 'ios-pwa',
      p_permission: 'default',
    });
    await asUser(cy).rpc('record_app_open', {
      p_source: 'direct',
      p_platform: 'ios-pwa',
      p_permission: 'denied',
    });
    const latest = (await asAdmin().rpc('admin_open_permissions')).data!.find(
      (p) => p.user_id === cy,
    );
    expect(latest!.permission).toBe('denied');
    expect(Object.keys(latest!).sort()).toEqual(['at', 'permission', 'user_id']);
  });

  it('leaves the welcome splash and its planted block out, but counts what they write on it', async () => {
    const admin = asAdmin();
    const dee = await person('Dee');
    await admin.from('profiles').update({ welcome_page_created: false }).eq('id', dee);
    await admin.from('my_categories').insert({ user_id: dee, name: 'Day' });
    const welcome = await plantWelcomeSplash(asUser(dee), dee);
    expect(welcome).not.toBeNull();
    const flagged = await admin.from('pages').select('is_welcome').eq('id', welcome!).single();
    expect(flagged.data!.is_welcome).toBe(true);
    const block = await admin.from('notes').select('is_welcome').eq('page_id', welcome!).single();
    expect(block.data!.is_welcome).toBe(true);

    expect((await admin.rpc('admin_user_records', { p_user: dee })).data).toEqual([]);
    expect((await admin.rpc('admin_user_events', { p_user: dee })).data).toEqual([]);

    const wrote = await asUser(dee)
      .from('notes')
      .insert({ author_id: dee, page_id: welcome!, body: 'my first words' });
    if (wrote.error) throw wrote.error;
    const events = (await admin.rpc('admin_user_events', { p_user: dee })).data!;
    expect(events.map((e) => [e.kind, e.group_id])).toEqual([['ripple', null]]);
    expect(JSON.stringify(events)).not.toContain('my first words');
  });

  it("counts a locked Home ripple as the person's write, never as pool activity", async () => {
    const admin = asAdmin();
    const homeLane = crypto.randomUUID();
    await admin.from('my_categories').insert({ id: homeLane, user_id: ana, name: 'Notes' });
    const splash = crypto.randomUUID();
    const made = await admin.from('pages').insert({
      id: splash,
      owner_id: ana,
      created_by: ana,
      title: 'Private',
      declared_category_id: homeLane,
    });
    if (made.error) throw made.error;
    const ripple = crypto.randomUUID();
    await admin
      .from('notes')
      .insert({ id: ripple, author_id: ana, page_id: splash, body: 'locked words' });
    await admin.from('note_audience').insert({ note_id: ripple, target_type: 'lock' });
    // Shared into the pool, so the record is in both places.
    await admin
      .from('page_placements')
      .insert({ page_id: splash, group_id: pool, group_category_id: lane });

    const mine = (await admin.rpc('admin_user_events', { p_user: ana })).data!;
    expect(mine.some((e) => e.item_key === ripple && e.group_id === null)).toBe(true);
    expect(mine.some((e) => e.item_key === ripple && e.group_id === pool)).toBe(false);
    const inPool = (await admin.rpc('admin_group_events', { p_group: pool })).data!;
    expect(inPool.some((e) => e.page_id === splash && e.kind === 'ripple')).toBe(false);

    const record = (await admin.rpc('admin_user_records', { p_user: ana })).data!.find(
      (r) => r.page_id === splash,
    );
    expect(record).toMatchObject({ is_home: true, group_count: 1 });
    expect(Object.keys(record!).sort()).toEqual([
      'created_at',
      'group_count',
      'has_media',
      'is_home',
      'page_id',
      'user_id',
    ]);
    await admin.from('pages').delete().eq('id', splash);
    await admin.from('my_categories').delete().eq('id', homeLane);
  });
});
