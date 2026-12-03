import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { asAdmin, asUser } from './as-user';

/**
 * Adding a note to a joint page from the group's page view (H24):
 * `addBlock` writes no category at all. Where the page shows on my Home is my
 * filing of it (H45, 0060): a category of mine, else the group's column — never
 * the note.
 *
 * The real action against the real schema, as a throwaway member. Needs the
 * local stack; excluded from the CI config like every DB test.
 */
// Real v4 ids: the action's zod schema refuses the fixtures' all-zero pattern.
const ANA_TRIPS = crypto.randomUUID();

let ana: string;
let group: string;
let trips: string;
let days: string;
const joints: string[] = [];

const as = vi.hoisted(() => ({ user: '' }));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('@/lib/supabase/server', async () => {
  const { asUser: client } = await import('./as-user');
  return {
    createClient: async () => {
      const supabase = client(as.user);
      // A minted token has no GoTrue session behind it; the action only needs its subject.
      supabase.auth.getClaims = (async () => ({
        data: { claims: { sub: as.user } },
        error: null,
      })) as unknown as typeof supabase.auth.getClaims;
      return supabase;
    },
  };
});

import { addBlock } from '@/features/page/block-actions';

beforeAll(async () => {
  const admin = asAdmin();
  const { data, error } = await admin.auth.admin.createUser({
    email: `joint-category-${Date.now()}@during.today`,
    email_confirm: true,
  });
  if (error) throw error;
  ana = data.user.id;
  as.user = ana;
  await admin
    .from('profiles')
    .insert({ id: ana, display_name: 'Ana', timezone: 'America/Vancouver' });
  await admin
    .from('my_categories')
    .insert([{ id: ANA_TRIPS, user_id: ana, name: 'Trips', icon: '•' }]);
  const made = await asUser(ana).rpc('create_group', {
    p_name: 'Joint categories',
    p_kind: null as unknown as 'friends',
    p_categories: [
      { name: 'Trips', icon: '🏕', my_category_id: ANA_TRIPS },
      { name: 'Days', icon: '📓', my_category_id: null },
    ],
    p_include_history: false,
  });
  if (made.error) throw made.error;
  group = made.data!;
  const categories = (
    await asUser(ana).from('group_categories').select('id, name').eq('group_id', group)
  ).data!;
  trips = categories.find((l) => l.name === 'Trips')!.id;
  days = categories.find((l) => l.name === 'Days')!.id;
});

afterAll(async () => {
  const admin = asAdmin();
  if (ana) await admin.from('notes').delete().eq('author_id', ana);
  if (joints.length) await admin.from('pages').delete().in('id', joints);
  if (group) await admin.from('groups').delete().eq('id', group);
  if (ana) await admin.auth.admin.deleteUser(ana);
});

/**
 * Opens a joint page on `groupCategory`, files it in Trips or not, and adds a
 * note from its page: the note's own category, and the page's Home category.
 */
async function addTo(
  groupCategory: 'trips' | 'days',
  filed: boolean,
): Promise<{ home: string | null }> {
  const id = crypto.randomUUID();
  joints.push(id);
  const opened = await asUser(ana).rpc('create_together_page', {
    p_id: id,
    p_group: group,
    p_group_category: groupCategory === 'trips' ? trips : days,
    p_title: `${groupCategory} ${filed ? 'filed' : 'unfiled'}`,
    p_icon: '',
    p_declared_start: null as unknown as string,
    p_invite_all: false,
  });
  expect(opened.error).toBeNull();
  if (filed) {
    const filing = await asUser(ana)
      .from('home_filing')
      .insert({ user_id: ana, page_id: id, my_category_id: ANA_TRIPS });
    expect(filing.error).toBeNull();
  }
  const done = await addBlock({
    id: crypto.randomUUID(),
    note: 'from the page view',
    media: [],
    pageId: id,
  });
  expect(done).toMatchObject({ ok: true });
  const row = await asUser(ana)
    .from('notes')
    .select('page_id')
    .eq('id', done.ok ? done.noteId : '')
    .single();
  expect(row.data!.page_id).toBe(id);
  const home = await asUser(ana).from('home_filing').select('my_category_id').eq('page_id', id);
  return { home: home.data?.[0]?.my_category_id ?? null };
}

describe('a note added to a joint page (H24, H45)', () => {
  it('filed in my category: no category of its own; the page shows in that category', async () => {
    expect(await addTo('trips', true)).toEqual({ home: ANA_TRIPS });
  });

  it('not filed: no category of its own; the group’s column', async () => {
    expect(await addTo('trips', false)).toEqual({ home: null });
    expect(await addTo('days', false)).toEqual({ home: null });
  });
});
