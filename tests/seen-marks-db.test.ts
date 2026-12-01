import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { asAdmin, asUser } from './as-user';
import { getSeenMarks } from '@/lib/queries/pools';

/**
 * What I have seen is mine, on every device (H86, 0078). Ana's record is in
 * Alpha with Ben; Ben's reply notifies Ana. Seeing the record reads that
 * notification, seeing it only in the bell's list does not, a mark never
 * moves back, a pool I am not in takes no mark, and nobody reads anyone
 * else's marks.
 *
 * Needs the local stack; excluded from the CI config like every DB test.
 */

let ana: string;
let ben: string;
let cal: string;
let alpha: string;
let record: string;
let ripple: string;
const people: string[] = [];

async function person(name: string): Promise<string> {
  const admin = asAdmin();
  const { data, error } = await admin.auth.admin.createUser({
    email: `seen-${name.toLowerCase()}-${Date.now()}@during.today`,
    email_confirm: true,
  });
  if (error) throw error;
  const id = data.user.id;
  await admin.from('profiles').insert({ id, display_name: name, timezone: 'America/Vancouver' });
  people.push(id);
  return id;
}

const unread = async (who: string) =>
  (
    await asAdmin()
      .from('notifications')
      .select('id')
      .eq('recipient_id', who)
      .eq('splash_id', record)
      .is('read_at', null)
  ).data!.length;

async function reply(body: string): Promise<void> {
  const { error } = await asUser(ben).rpc('add_reply', {
    p_ripple: ripple,
    p_body: body,
    p_id: crypto.randomUUID(),
    p_pool: alpha,
  });
  expect(error).toBeNull();
}

beforeAll(async () => {
  ana = await person('Ana');
  ben = await person('Ben');
  cal = await person('Cal');
  record = crypto.randomUUID();
  const days = await asAdmin()
    .from('my_categories')
    .insert({ user_id: ana, name: 'Days' })
    .select('id')
    .single();
  expect(
    (
      await asUser(ana)
        .from('splashes')
        .insert({ id: record, owner_id: ana, title: 'seen', declared_lane_id: days.data!.id })
    ).error,
  ).toBeNull();
  ripple = (
    await asUser(ana)
      .from('ripples')
      .insert({ author_id: ana, note: 'Ana wrote', splash_id: record })
      .select('id')
      .single()
  ).data!.id;
  const created = await asUser(ana).rpc('create_pool', {
    p_name: 'Alpha',
    p_kind: 'friends',
    p_lanes: [{ name: 'Days', icon: '☀️', my_category_id: null }],
    p_include_history: false,
  });
  alpha = created.data!;
  const invite = await asUser(ana).rpc('create_invite', { p_pool: alpha });
  await asUser(ben).rpc('join_pool', {
    p_token: invite.data![0].token,
    p_links: [],
    p_include_history: false,
  });
  const lane = (await asUser(ana).from('pool_lanes').select('id').eq('pool_id', alpha)).data![0].id;
  await asUser(ana)
    .from('splash_placements')
    .insert({ splash_id: record, pool_id: alpha, pool_lane_id: lane });
  // Replies on my ripples notify me in this pool.
  await asUser(ana)
    .from('member_notification_prefs')
    .upsert({ pool_id: alpha, user_id: ana, type: 'reply', value: 'on' });
});

afterAll(async () => {
  const admin = asAdmin();
  await admin.from('splashes').delete().eq('id', record);
  await admin.from('pools').delete().eq('id', alpha);
  for (const id of people) await admin.auth.admin.deleteUser(id);
});

describe('seen marks (0078)', () => {
  it('only listed in the bell: seen, the notification left unread', async () => {
    await reply('first');
    expect(await unread(ana)).toBe(1);
    const { data, error } = await asUser(ana).rpc('mark_seen', {
      p_splashes: [record],
      p_read: false,
    });
    expect(error).toBeNull();
    expect(data).toBeGreaterThanOrEqual(1);
    expect(await unread(ana)).toBe(1);
    expect((await getSeenMarks(asUser(ana))).splashes[record]).toBeTruthy();
  });

  it('the record seen: its notifications read, the bell’s count returned', async () => {
    const { data, error } = await asUser(ana).rpc('mark_seen', { p_splashes: [record] });
    expect(error).toBeNull();
    expect(await unread(ana)).toBe(0);
    expect(data).toBe(0);
  });

  it('never moves a mark back', async () => {
    const first = (await getSeenMarks(asUser(ana))).splashes[record];
    await asUser(ana).rpc('mark_seen', { p_splashes: [record] });
    const second = (await getSeenMarks(asUser(ana))).splashes[record];
    expect(second >= first).toBe(true);
  });

  it('marks a pool I am in, never one I am not', async () => {
    await asUser(ben).rpc('mark_seen', { p_pools: [alpha] });
    expect((await getSeenMarks(asUser(ben))).pools[alpha]).toBeTruthy();
    await asUser(cal).rpc('mark_seen', { p_pools: [alpha] });
    expect((await getSeenMarks(asUser(cal))).pools[alpha]).toBeUndefined();
  });

  it('is read by its owner alone, and written only through mark_seen', async () => {
    const theirs = await asUser(cal).from('splash_seen').select('user_id').eq('user_id', ana);
    expect(theirs.data).toEqual([]);
    const forged = await asUser(cal)
      .from('splash_seen')
      .insert({ user_id: ana, splash_id: record, seen_at: new Date().toISOString() });
    expect(forged.error).not.toBeNull();
  });
});
