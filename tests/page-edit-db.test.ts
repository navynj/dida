import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { asAdmin, asUser } from './as-user';

/**
 * The edit sheet's loader and save (review), against the real schema with a
 * throwaway user: a page's days are its own (H24), read and written on
 * the page; its notes carry none.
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

import { loadPageEdit, savePageEdit } from '@/features/page-sheet/edit-actions';

const CATEGORY = crypto.randomUUID();
const DROPPED = crypto.randomUUID();
const RANGED = crypto.randomUUID();
let me: string;
let first: string;
const OWN = crypto.randomUUID();
let group: string;
let categories: Record<string, string> = {};

beforeAll(async () => {
  const admin = asAdmin();
  const { data, error } = await admin.auth.admin.createUser({
    email: `edit-date-${Date.now()}@during.today`,
    email_confirm: true,
  });
  if (error) throw error;
  me = data.user.id;
  as.user = me;
  await admin
    .from('profiles')
    .insert({ id: me, display_name: 'Ana', timezone: 'America/Vancouver' });
  await admin.from('my_categories').insert({ id: CATEGORY, user_id: me, name: 'Day', icon: '🖋' });
  const client = asUser(me);

  // As the composer drops it (H24): the date and category on the page, the
  // note carrying neither.
  await client.from('pages').insert({
    id: DROPPED,
    owner_id: me,
    title: 'Coffee',
    declared_start: '2026-10-20',
    declared_category_id: CATEGORY,
  });
  first = (
    await client
      .from('notes')
      .insert({ author_id: me, body: 'flat white', page_id: DROPPED })
      .select('id')
      .single()
  ).data!.id;

  await client.from('pages').insert({
    id: RANGED,
    owner_id: me,
    title: 'Whistler',
    declared_start: '2026-10-10',
    declared_end: '2026-10-12',
    declared_category_id: CATEGORY,
  });

  const made = await client.rpc('create_group', {
    p_name: 'Edit group',
    p_kind: null as unknown as 'friends',
    p_categories: [
      { name: 'Food', icon: '🍽️', my_category_id: null },
      { name: 'Media', icon: '🎬', my_category_id: null },
    ],
    p_include_history: false,
  });
  if (made.error) throw made.error;
  group = made.data!;
  categories = Object.fromEntries(
    (await client.from('group_categories').select('id, name').eq('group_id', group)).data!.map(
      (l) => [l.name, l.id],
    ),
  );
  const own = await client.rpc('create_own_group_page', {
    p_id: OWN,
    p_group: group,
    p_group_category: categories.Food,
    p_title: 'Mine here',
  });
  if (own.error) throw own.error;
});

afterAll(async () => {
  const admin = asAdmin();
  if (me) {
    await admin.from('notes').delete().eq('author_id', me);
    await admin.from('pages').delete().eq('owner_id', me);
  }
  if (group) await admin.from('groups').delete().eq('id', group);
  if (me) await admin.auth.admin.deleteUser(me);
});

const base = {
  icon: null,
  declaredCategoryId: null,
  share: [],
  groupId: null,
  groupCategoryId: null,
};

describe('the edit sheet’s date', () => {
  it('reads a dropped page’s day from the page, days only', async () => {
    const state = await loadPageEdit(DROPPED);
    expect(state).toMatchObject({
      ok: true,
      kind: 'mine',
      annotation: { date: '2026-10-20', time: null, endDate: null, endTime: null },
    });
    expect(state).not.toHaveProperty('date');
  });

  it('saves the edited days onto the page, touching no note (H24)', async () => {
    const done = await savePageEdit({
      ...base,
      id: DROPPED,
      kind: 'mine',
      title: 'Coffee',
      declaredCategoryId: CATEGORY,
      declaredStart: '2026-10-21',
      declaredEnd: null,
    });
    expect(done).toEqual({ ok: true });
    const page = (await asUser(me).from('pages').select('*').eq('id', DROPPED).single()).data!;
    expect(page.declared_start).toBe('2026-10-21');
    const row = (await asUser(me).from('notes').select('*').eq('id', first).single()).data!;
    expect(row).toMatchObject({ occurred_on: null, occurred_time: null });
  });

  it('reads a declared range as its days', async () => {
    expect(await loadPageEdit(RANGED)).toMatchObject({
      annotation: { date: '2026-10-10', time: null, endDate: '2026-10-12', endTime: null },
    });
  });
});

describe('a group’s own page in the edit sheet (0020)', () => {
  it('offers its group’s categories and moves a Just-mine page within them', async () => {
    const state = await loadPageEdit(OWN);
    expect(state).toMatchObject({ kind: 'own', groupCategoryId: categories.Food });
    expect(state.ok && state.groupCategories.map((l) => l.name)).toEqual(['Food', 'Media']);
    const done = await savePageEdit({
      ...base,
      id: OWN,
      kind: 'own',
      title: 'Mine here',
      declaredStart: null,
      declaredEnd: null,
      groupId: group,
      groupCategoryId: categories.Media,
    });
    expect(done).toEqual({ ok: true });
    const placed = (
      await asUser(me)
        .from('page_placements')
        .select('group_category_id')
        .eq('page_id', OWN)
        .single()
    ).data!;
    expect(placed.group_category_id).toBe(categories.Media);
  });
});

describe('renaming a group (0021)', () => {
  it('is its creator’s, trimmed', async () => {
    const { error } = await asUser(me).rpc('rename_group', {
      p_group: group,
      p_name: '  Edited  ',
    });
    expect(error).toBeNull();
    const row = (await asUser(me).from('groups').select('name').eq('id', group).single()).data!;
    expect(row.name).toBe('Edited');
  });
});
