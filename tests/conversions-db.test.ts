import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { asAdmin, asUser } from './as-user';

/**
 * A record's category through the edit sheet's save (0033), against the real
 * schema with throwaway users. Ana opens Sarang (Word, Free) and Study
 * (Play); Ben joins Sarang. Nothing converts a record's kind any more
 * (H45): a category change moves no placement.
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

import { savePageEdit } from '@/features/page-sheet/edit-actions';

const CHURCH = crypto.randomUUID();
const DAY = crypto.randomUUID();
let ana: string;
let ben: string;
let sarang: string;
let study: string;
const category: Record<string, string> = {};

async function person(name: string): Promise<string> {
  const { data, error } = await asAdmin().auth.admin.createUser({
    email: `convert-${name}-${Date.now()}@during.today`,
    email_confirm: true,
  });
  if (error) throw error;
  await asAdmin()
    .from('profiles')
    .insert({ id: data.user.id, display_name: name, timezone: 'America/Vancouver' });
  return data.user.id;
}

/** A page of Ana's in Church with one note, shared to the groups given. */
async function anas(shareTo: [string, string][], pinned = false): Promise<string> {
  const id = crypto.randomUUID();
  await asUser(ana)
    .from('pages')
    .insert({
      id,
      owner_id: ana,
      title: 'mine',
      declared_category_id: CHURCH,
      pinned_at: pinned ? new Date().toISOString() : null,
    });
  await asUser(ana).from('notes').insert({ author_id: ana, body: 'Ana wrote', page_id: id });
  for (const [group, groupCategory] of shareTo) {
    const { error } = await asUser(ana)
      .from('page_placements')
      .insert({ page_id: id, group_id: group, group_category_id: groupCategory });
    if (error) throw error;
  }
  return id;
}

const base = {
  title: 'mine',
  icon: null,
  declaredStart: null,
  declaredEnd: null,
  declaredCategoryId: null,
  share: [],
  block: null,
  groupCategoryId: null,
};

beforeAll(async () => {
  ana = await person('Ana');
  ben = await person('Ben');
  await asAdmin()
    .from('my_categories')
    .insert([
      { id: CHURCH, user_id: ana, name: 'Church', icon: '⛪' },
      { id: DAY, user_id: ana, name: 'Day', icon: '🖋' },
    ]);
  const made = await asUser(ana).rpc('create_group', {
    p_name: 'Sarang',
    p_kind: null as unknown as 'friends',
    p_categories: [
      { name: 'Word', icon: '📖', my_category_id: null },
      { name: 'Free', icon: '🕊', my_category_id: null },
    ],
    p_include_history: false,
  });
  if (made.error) throw made.error;
  sarang = made.data!;
  const other = await asUser(ana).rpc('create_group', {
    p_name: 'Study',
    p_kind: null as unknown as 'friends',
    p_categories: [{ name: 'Play', icon: '🃏', my_category_id: null }],
    p_include_history: false,
  });
  if (other.error) throw other.error;
  study = other.data!;
  for (const row of (
    await asUser(ana).from('group_categories').select('id, name').in('group_id', [sarang, study])
  ).data!) {
    category[row.name] = row.id;
  }
  const token = (await asUser(ana).rpc('create_invite', { p_group: sarang })).data![0].token;
  const joined = await asUser(ben).rpc('join_group', {
    p_token: token,
    p_links: [],
    p_include_history: false,
  });
  if (joined.error) throw joined.error;
});

afterAll(async () => {
  const admin = asAdmin();
  for (const id of [sarang, study].filter(Boolean)) {
    await admin.from('pages').delete().eq('group_id', id);
    await admin.from('groups').delete().eq('id', id);
  }
  for (const id of [ana, ben].filter(Boolean)) {
    await admin.from('notes').delete().eq('author_id', id);
    await admin.from('pages').delete().eq('owner_id', id);
    await admin.auth.admin.deleteUser(id);
  }
});

const row = async (id: string) =>
  (await asAdmin().from('pages').select('*').eq('id', id).single()).data!;
const placementsOf = async (id: string) =>
  (
    await asAdmin()
      .from('page_placements')
      .select('group_id, group_category_id, shared')
      .eq('page_id', id)
  ).data!;

describe('my shared record changes category from Home', () => {
  it('moves no placement: every group keeps it where it was (0033)', async () => {
    as.user = ana;
    const id = await anas([
      [sarang, category.Word],
      [study, category.Play],
    ]);
    const done = await savePageEdit({
      ...base,
      id,
      kind: 'mine',
      declaredCategoryId: DAY,
      groupId: null,
      conversion: { op: 'set_category', myCategoryId: DAY, placeOn: null },
    });
    expect(done).toEqual({ ok: true });
    const placed = await placementsOf(id);
    expect(placed.sort((a, b) => a.group_id.localeCompare(b.group_id))).toEqual(
      [
        { group_id: sarang, group_category_id: category.Word, shared: true },
        { group_id: study, group_category_id: category.Play, shared: true },
      ].sort((a, b) => a.group_id.localeCompare(b.group_id)),
    );
    expect((await row(id)).declared_category_id).toBe(DAY);
  });
});
