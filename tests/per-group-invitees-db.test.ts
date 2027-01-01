import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { asAdmin, asUser } from './as-user';
import { othersLeave } from './group-helpers';

/**
 * Per-group invitees on my records (0035, SHARING-V2 §7–8), through PostgREST
 * with real user tokens. Ana's record is shared to Crew (Ben, Cal) and Club
 * (Ben, Eve); Dee is in neither. Ana invites per group; the invited write
 * their side there, read only in that group and by Ana.
 *
 * Needs the local stack; excluded from the CI config like every DB test.
 */

let ana: string;
let ben: string;
let cal: string;
let eve: string;
let dee: string;
let crew: string;
let club: string;
let crewCategory: string;
let clubCategory: string;
const people: string[] = [];
const groups: string[] = [];
const RECORD = crypto.randomUUID();

async function person(name: string): Promise<string> {
  const admin = asAdmin();
  const { data, error } = await admin.auth.admin.createUser({
    email: `ppi-${name}-${Date.now()}@during.today`,
    email_confirm: true,
  });
  if (error) throw error;
  const id = data.user.id;
  await admin.from('profiles').insert({ id, display_name: name, timezone: 'America/Vancouver' });
  await admin.from('my_categories').insert({ user_id: id, name: 'Day' });
  people.push(id);
  return id;
}

async function category(who: string): Promise<string> {
  return (await asAdmin().from('my_categories').select('id').eq('user_id', who).limit(1).single())
    .data!.id;
}

async function openGroup(
  name: string,
  categoryName: string,
  members: string[],
): Promise<[string, string]> {
  const made = await asUser(ana).rpc('create_group', {
    p_name: name,
    p_kind: null as unknown as 'friends',
    p_categories: [{ name: categoryName, icon: '🎲', my_category_id: null }],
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
  const groupCategory = (
    await asUser(ana).from('group_categories').select('id').eq('group_id', id).single()
  ).data!.id;
  return [id, groupCategory];
}

/** A note on Ana's record, written in a group (or as Ana, in none). */
async function write(who: string, note: string, group: string | null, page = RECORD) {
  return asUser(who)
    .from('notes')
    .insert({ author_id: who, body: note, page_id: page, thread_group_id: group })
    .select('id')
    .single();
}

const sees = async (who: string, id: string): Promise<boolean> =>
  ((await asUser(who).from('notes').select('id').eq('id', id)).data ?? []).length === 1;

beforeAll(async () => {
  ana = await person('Ana');
  ben = await person('Ben');
  cal = await person('Cal');
  eve = await person('Eve');
  dee = await person('Dee');
  [crew, crewCategory] = await openGroup('Crew', 'Trips', [ben, cal]);
  [club, clubCategory] = await openGroup('Club', 'Games', [ben, eve]);
  const made = await asUser(ana)
    .from('pages')
    .insert({
      id: RECORD,
      owner_id: ana,
      title: 'Tofino',
      declared_category_id: await category(ana),
    });
  if (made.error) throw made.error;
  await write(ana, 'Ana wrote', null);
  for (const [group, groupCategory] of [
    [crew, crewCategory],
    [club, clubCategory],
  ]) {
    const placed = await asUser(ana)
      .from('page_placements')
      .insert({ page_id: RECORD, group_id: group, group_category_id: groupCategory });
    if (placed.error) throw placed.error;
  }
});

afterAll(async () => {
  const admin = asAdmin();
  for (const id of groups) {
    await admin.from('notes').delete().in('author_id', people);
    await admin.from('groups').delete().eq('id', id);
  }
  for (const id of people) {
    await admin.from('notes').delete().eq('author_id', id);
    await admin.from('pages').delete().eq('owner_id', id);
    await admin.auth.admin.deleteUser(id);
  }
});

describe('writing my record’s side, per group', () => {
  it('refuses anyone not invited in that group, and Ana herself writing in a group', async () => {
    expect((await write(ben, 'not yet', crew)).error?.code).toBe('42501');
    expect((await write(ben, 'no group', null)).error).not.toBeNull();
    expect((await write(dee, 'outside', crew)).error).not.toBeNull();
    expect((await write(ana, 'mine, in a group', crew)).error?.code).toBe('23514');
  });

  it('lets the author alone set With, to current members of that group', async () => {
    const theirs = await asUser(ben).rpc('set_placement_together', {
      p_page: RECORD,
      p_group: crew,
      p_users: [ben],
      p_everyone: false,
    });
    expect(theirs.error?.code).toBe('42501');
    const outsider = await asUser(ana).rpc('set_placement_together', {
      p_page: RECORD,
      p_group: crew,
      p_users: [eve],
      p_everyone: false,
    });
    expect(outsider.error?.code).toBe('42501');
    const ok = await asUser(ana).rpc('set_placement_together', {
      p_page: RECORD,
      p_group: crew,
      p_users: [ben],
      p_everyone: false,
    });
    expect(ok.error).toBeNull();
    const together = (await asUser(ana).rpc('placement_together', { p_pages: [RECORD] })).data!;
    expect(together).toEqual([{ page_id: RECORD, group_id: crew, user_id: ben }]);
  });

  it('lets the invited write there, and only there', async () => {
    expect((await write(ben, 'Ben in Crew', crew)).error).toBeNull();
    // Ben is in Club too, but not invited there.
    expect((await write(ben, 'Ben in Club', club)).error?.code).toBe('42501');
    // Cal is in Crew but not invited.
    expect((await write(cal, 'Cal in Crew', crew)).error?.code).toBe('42501');
  });

  it('Everyone invites every current member of that group', async () => {
    await asUser(ana).rpc('set_placement_together', {
      p_page: RECORD,
      p_group: club,
      p_users: [],
      p_everyone: true,
    });
    expect((await write(eve, 'Eve in Club', club)).error).toBeNull();
    const together = (await asUser(ana).rpc('placement_together', { p_pages: [RECORD] })).data!;
    expect(
      together
        .filter((t) => t.group_id === club)
        .map((t) => t.user_id)
        .sort(),
    ).toEqual([ben, eve].sort());
  });
});

describe('reading my record’s sides', () => {
  let benCrew: string;
  let eveClub: string;
  beforeAll(async () => {
    benCrew = (await asUser(ben).from('notes').select('id').eq('body', 'Ben in Crew').single())
      .data!.id;
    eveClub = (await asUser(eve).from('notes').select('id').eq('body', 'Eve in Club').single())
      .data!.id;
  });

  it('shows a member’s note to that group and to me, nowhere else', async () => {
    expect(await sees(ana, benCrew)).toBe(true);
    expect(await sees(cal, benCrew)).toBe(true);
    expect(await sees(eve, benCrew)).toBe(false);
    expect(await sees(dee, benCrew)).toBe(false);
    expect(await sees(eve, eveClub)).toBe(true);
    expect(await sees(cal, eveClub)).toBe(false);
    // My own notes, in every group it is shared to.
    const mine = (await asUser(ana).from('notes').select('id').eq('body', 'Ana wrote').single())
      .data!.id;
    for (const who of [ben, cal, eve]) expect(await sees(who, mine), who).toBe(true);
  });

  it('lets reactions follow the note’s one group', async () => {
    expect((await asUser(cal).rpc('can_respond', { rid: benCrew })).data).toBe(true);
    expect((await asUser(eve).rpc('can_respond', { rid: benCrew })).data).toBe(false);
  });

  it('switched off: hidden from the group, never deleted, kept for me and its author; on again: back', async () => {
    const off = await asUser(ana)
      .from('page_placements')
      .update({ shared: false })
      .eq('page_id', RECORD)
      .eq('group_id', crew);
    expect(off.error).toBeNull();
    expect(await sees(cal, benCrew)).toBe(false);
    expect(await sees(ana, benCrew)).toBe(true);
    expect(await sees(ben, benCrew)).toBe(true);
    // Never deleted: the placement holding it cannot go.
    const gone = await asAdmin()
      .from('page_placements')
      .delete()
      .eq('page_id', RECORD)
      .eq('group_id', crew);
    expect(gone.error?.code).toBe('23503');
    // Ben's Home still has it, under the record's title, not shared.
    const home = (await asUser(ben).rpc('my_thread_notes')).data!;
    expect(home).toMatchObject([{ note_id: benCrew, title: 'Tofino', shared: false }]);
    await asUser(ana)
      .from('page_placements')
      .update({ shared: true })
      .eq('page_id', RECORD)
      .eq('group_id', crew);
    expect(await sees(cal, benCrew)).toBe(true);
  });

  it('follows a leaver’s keep-or-remove choice', async () => {
    await asUser(eve).rpc('leave_group', { p_group: club, p_keep: false });
    expect(await sees(ben, eveClub)).toBe(false);
    expect(await sees(eve, eveClub)).toBe(true);
  });
});

describe('what makes my record leave or end', () => {
  it('refuses making it joint while members have written; Move to Home keeps their side (0056)', async () => {
    const own = crypto.randomUUID();
    await asUser(ana).rpc('create_own_group_page', {
      p_id: own,
      p_group: crew,
      p_group_category: crewCategory,
      p_title: 'In Crew',
    });
    await asUser(ana).rpc('set_placement_together', {
      p_page: own,
      p_group: crew,
      p_users: [cal],
      p_everyone: false,
    });
    expect((await write(cal, 'Cal on the group record', crew, own)).error).toBeNull();
    const joint = await asUser(ana).rpc('page_to_together', {
      p_page: own,
      p_group_category: crewCategory,
      p_invite_all: false,
    });
    expect(joint.error?.message).toMatch(/others have written here/);
    // Moved Home it keeps its placement in Crew (0056), so Cal's side stays where it hangs.
    const home = await asUser(ana).rpc('page_to_mine', {
      p_page: own,
      p_my_category: await category(ana),
    });
    expect(home.error).toBeNull();
    const placed = (
      await asAdmin().from('page_placements').select('group_id, shared').eq('page_id', own)
    ).data;
    expect(placed).toEqual([{ group_id: crew, shared: true }]);
    const side = (
      await asAdmin().from('notes').select('thread_group_id').eq('body', 'Cal on the group record')
    ).data;
    expect(side).toEqual([{ thread_group_id: crew }]);
  });

  it('deleting my record hands each group’s side over as its joint record (0061)', async () => {
    const del = await asUser(ana).from('pages').delete().eq('id', RECORD);
    expect(del.error).toBeNull();
    // No post of one: the side stays together, the group's (H46).
    expect(
      (await asAdmin().from('pages').select('id').eq('owner_id', ben).eq('title', 'Tofino')).data,
    ).toHaveLength(0);
    const joint = (
      await asAdmin()
        .from('pages')
        .select('id')
        .is('owner_id', null)
        .eq('group_id', crew)
        .eq('title', 'Tofino')
    ).data!;
    expect(joint).toHaveLength(1);
    const moved = (
      await asAdmin().from('notes').select('page_id, thread_group_id').eq('body', 'Ben in Crew')
    ).data!;
    expect(moved).toEqual([{ page_id: joint[0].id, thread_group_id: null }]);
  });

  it('deleting the group returns members’ sides there to them too', async () => {
    const own = (
      await asAdmin().from('pages').select('id').eq('owner_id', ana).eq('title', 'In Crew').single()
    ).data!.id;
    await othersLeave(crew, ana);
    const done = await asUser(ana).rpc('delete_group', { p_group: crew });
    expect(done.error).toBeNull();
    const calPost = (
      await asAdmin().from('pages').select('id').eq('owner_id', cal).eq('title', 'In Crew')
    ).data!;
    expect(calPost).toHaveLength(1);
    const note = (
      await asAdmin()
        .from('notes')
        .select('page_id, thread_group_id')
        .eq('body', 'Cal on the group record')
        .single()
    ).data!;
    expect(note).toEqual({ page_id: calPost[0].id, thread_group_id: null });
    expect(own).toBeTruthy();
  });
});
