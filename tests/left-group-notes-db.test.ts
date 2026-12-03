import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { getMyLeftGroupNotes } from '@/lib/queries/groups';

import { anonymous, asAdmin, asUser } from './as-user';

/**
 * my_left_group_notes (0041), against the real schema with throwaway
 * users: Ana opens a group and a joint page in it, Ben joins and writes
 * on it, then leaves. Only Ben, and only once he has left, gets his note
 * back with the group it was in; nobody gets anyone else's.
 *
 * Needs the local stack; excluded from the CI config like every DB test.
 */
const JOINT = '0f410000-0000-0000-0000-0000000000c1';

let ana: string;
let ben: string;
let cal: string;
let group: string;
let benNote: string;

async function person(name: string): Promise<string> {
  const admin = asAdmin();
  const { data, error } = await admin.auth.admin.createUser({
    email: `left-${name}-${Date.now()}@during.today`,
    email_confirm: true,
  });
  if (error) throw error;
  const id = data.user.id;
  await admin.from('profiles').insert({ id, display_name: name, timezone: 'America/Vancouver' });
  return id;
}

beforeAll(async () => {
  ana = await person('Ana');
  ben = await person('Ben');
  cal = await person('Cal');
  const made = await asUser(ana).rpc('create_group', {
    p_name: 'Left Behind',
    p_kind: null as unknown as 'friends',
    p_categories: [{ name: 'Trips', icon: '🏕', my_category_id: null }],
    p_include_history: false,
  });
  if (made.error) throw made.error;
  group = made.data!;
  const trips = (await asUser(ana).from('group_categories').select('id').eq('group_id', group))
    .data![0].id;
  const token = (await asUser(ana).rpc('create_invite', { p_group: group })).data![0].token;
  await asUser(ben).rpc('join_group', { p_token: token, p_links: [], p_include_history: false });
  const joint = await asUser(ana).rpc('create_together_page', {
    p_id: JOINT,
    p_group: group,
    p_group_category: trips,
    p_title: 'Tofino',
    p_icon: '',
    p_declared_start: null as unknown as string,
    p_invite_all: true,
  });
  if (joint.error) throw joint.error;
  await asUser(ana).from('notes').insert({ author_id: ana, body: 'ana', page_id: JOINT });
  const wrote = await asUser(ben)
    .from('notes')
    .insert({ author_id: ben, body: 'waves', page_id: JOINT })
    .select('id')
    .single();
  if (wrote.error) throw wrote.error;
  benNote = wrote.data.id;
});

afterAll(async () => {
  const admin = asAdmin();
  await admin.from('groups').delete().eq('id', group);
  for (const id of [ana, ben, cal]) await admin.auth.admin.deleteUser(id);
});

describe('my_left_group_notes (0041)', () => {
  it('is empty while I can still read the page', async () => {
    expect((await getMyLeftGroupNotes(asUser(ben))).size).toBe(0);
    expect((await getMyLeftGroupNotes(asUser(ana))).size).toBe(0);
  });

  it('once I leave, gives my note with the group it was in', async () => {
    expect(
      (await asUser(ben).rpc('leave_group', { p_group: group, p_keep: true })).error,
    ).toBeNull();
    // The page itself is now unreadable to Ben.
    expect((await asUser(ben).from('pages').select('id').eq('id', JOINT)).data).toEqual([]);
    const left = await getMyLeftGroupNotes(asUser(ben));
    expect([...left]).toEqual([[benNote, group]]);
  });

  it('never gives anyone else’s', async () => {
    expect((await getMyLeftGroupNotes(asUser(ana))).size).toBe(0);
    expect((await getMyLeftGroupNotes(asUser(cal))).size).toBe(0);
    expect((await anonymous().rpc('my_left_group_notes')).error).not.toBeNull();
  });
});
