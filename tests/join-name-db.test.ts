import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { asAdmin, asUser } from './as-user';

/**
 * A name is global (H60): joining a group never renames me. Against the real
 * schema with throwaway users: Ana's group, Ben joining with a name of his
 * own, Cal joining with none.
 *
 * Needs the local stack; excluded from the CI config like every DB test.
 */
const as = vi.hoisted(() => ({ user: '' }));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('@/lib/supabase/server', async () => {
  const { asUser: client } = await import('./as-user');
  return {
    createClient: async () => {
      const supabase = client(as.user);
      supabase.auth.getClaims = (async () => ({
        data: { claims: { sub: as.user } },
        error: null,
      })) as unknown as typeof supabase.auth.getClaims;
      return supabase;
    },
  };
});

import { joinGroup } from '@/features/group/actions';

let ana: string;
let ben: string;
let cal: string;
let group: string;
let token: string;

async function person(name: string): Promise<string> {
  const { data, error } = await asAdmin().auth.admin.createUser({
    email: `join-name-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@during.today`,
    email_confirm: true,
  });
  if (error) throw error;
  await asAdmin()
    .from('profiles')
    .insert({ id: data.user.id, display_name: name, timezone: 'America/Vancouver' });
  return data.user.id;
}
const nameOf = async (id: string) =>
  (await asAdmin().from('profiles').select('display_name').eq('id', id).single()).data!
    .display_name;
const memberOf = async (id: string) =>
  (
    await asAdmin()
      .from('group_members')
      .select('user_id')
      .eq('group_id', group)
      .eq('user_id', id)
      .is('left_at', null)
  ).data!.length === 1;

beforeAll(async () => {
  ana = await person('Ana');
  ben = await person('Ben');
  cal = await person('  ');
  const made = await asUser(ana).rpc('create_group', {
    p_name: 'Names',
    p_kind: null as unknown as 'friends',
    p_categories: [{ name: 'Trips', icon: '🏕', my_category_id: null }],
    p_include_history: false,
  });
  if (made.error) throw made.error;
  group = made.data!;
  token = (await asUser(ana).rpc('create_invite', { p_group: group })).data![0].token;
});

afterAll(async () => {
  const admin = asAdmin();
  if (group) await admin.from('groups').delete().eq('id', group);
  for (const id of [ana, ben, cal].filter(Boolean)) await admin.auth.admin.deleteUser(id);
});

describe('joining a group and my name (H60)', () => {
  it('leaves a name that is there alone, even when one is sent', async () => {
    as.user = ben;
    const joined = await joinGroup({ token, name: 'Group Ben' });
    expect(joined.ok).toBe(true);
    expect(await memberOf(ben)).toBe(true);
    expect(await nameOf(ben)).toBe('Ben');
  });

  it('needs a name from a profile with none, and saves it', async () => {
    as.user = cal;
    expect(await joinGroup({ token })).toEqual({ ok: false, message: 'Add your name to join.' });
    expect(await joinGroup({ token, name: '   ' })).toMatchObject({ ok: false });
    expect(await memberOf(cal)).toBe(false);
    const joined = await joinGroup({ token, name: ' Cal ' });
    expect(joined.ok).toBe(true);
    expect(await nameOf(cal)).toBe('Cal');
    expect(await memberOf(cal)).toBe(true);
  });
});
