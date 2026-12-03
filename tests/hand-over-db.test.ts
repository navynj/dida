import { afterAll, describe, expect, it, vi } from 'vitest';

import { asAdmin, asUser } from './as-user';
import { handOn, othersLeave } from './group-helpers';

// Signing photos runs as the viewer (lib/media.ts): the server client is
// whoever `as.user` names.
const as = vi.hoisted(() => ({ user: '' }));
vi.mock('@/lib/supabase/server', async () => {
  const { asUser: client } = await import('./as-user');
  return { createClient: async () => client(as.user) };
});

import { signBoardPhotos, signNoteMedia } from '@/lib/media';
import { MEDIA_BUCKET } from '@/lib/media-bucket';

/**
 * A record others wrote in outlives its owner (0061, H46). Ana's record is
 * shared to Crew (Ben) and Club (Eve); Ben writes in Crew's thread, Eve in
 * Club's, and Cal reacts to Ben's note. When Ana leaves with remove,
 * deletes the record or deletes her account, each group where others wrote
 * gets a joint record with the record's title, icon and days, carrying that
 * group's thread and layout; Ana's own notes never go with it. Leaving with
 * keep hands nothing over: the record stays in the group. What members said
 * in a group to Ana's own notes stays there on a placeholder ("This part
 * was removed"). After leaving, Ana still reads, and sees the photos of,
 * the thread as it stood.
 *
 * Needs the local stack; excluded from the CI config like every DB test.
 */

const people: string[] = [];
const groups: string[] = [];

async function person(name: string): Promise<string> {
  const admin = asAdmin();
  const { data, error } = await admin.auth.admin.createUser({
    email: `handover-${name}-${crypto.randomUUID()}@during.today`,
    email_confirm: true,
  });
  if (error) throw error;
  const id = data.user.id;
  await admin.from('profiles').insert({ id, display_name: name, timezone: 'America/Vancouver' });
  await admin.from('my_categories').insert({ user_id: id, name: 'Day' });
  people.push(id);
  return id;
}

async function openGroup(
  owner: string,
  name: string,
  members: string[],
): Promise<[string, string]> {
  const made = await asUser(owner).rpc('create_group', {
    p_name: name,
    p_kind: null as unknown as 'friends',
    p_categories: [{ name: 'Trips', icon: '🧭', my_category_id: null }],
    p_include_history: false,
  });
  if (made.error) throw made.error;
  const id = made.data!;
  groups.push(id);
  const token = (await asUser(owner).rpc('create_invite', { p_group: id })).data![0].token;
  for (const who of members) {
    const joined = await asUser(who).rpc('join_group', {
      p_token: token,
      p_links: [],
      p_include_history: false,
    });
    if (joined.error) throw joined.error;
  }
  const category = (
    await asUser(owner).from('group_categories').select('id').eq('group_id', id).single()
  ).data!.id;
  return [id, category];
}

async function write(who: string, note: string, page: string, group: string | null) {
  const made = await asUser(who)
    .from('notes')
    .insert({ author_id: who, body: note, page_id: page, thread_group_id: group })
    .select('id')
    .single();
  if (made.error) throw made.error;
  return made.data.id;
}

type World = {
  ana: string;
  ben: string;
  cal: string;
  eve: string;
  crew: string;
  club: string;
  record: string;
  anaNote: string;
  /** When Ana's answered note was written: its placeholder keeps the moment. */
  anaAt: string;
  benNote: string;
  eveNote: string;
};

/** Ana's record "Tofino" 🏄 on 3–5 Oct, shared to Crew and Club, with a side in each. */
async function world(): Promise<World> {
  const [ana, ben, cal, eve] = [
    await person('Ana'),
    await person('Ben'),
    await person('Cal'),
    await person('Eve'),
  ];
  const [crew, crewCategory] = await openGroup(ana, 'Crew', [ben, cal]);
  const [club, clubCategory] = await openGroup(ana, 'Club', [eve]);
  // Ana writes and leaves as a member: the owner cannot leave (0064).
  await handOn(crew, ana, cal);
  await handOn(club, ana, eve);
  const record = crypto.randomUUID();
  const category = (await asAdmin().from('my_categories').select('id').eq('user_id', ana).single())
    .data!.id;
  const made = await asUser(ana).from('pages').insert({
    id: record,
    owner_id: ana,
    title: 'Tofino',
    icon: '🏄',
    declared_start: '2026-10-03',
    declared_end: '2026-10-05',
    declared_category_id: category,
  });
  if (made.error) throw made.error;
  const anaNote = await write(ana, 'Ana wrote', record, null);
  // Nobody answers this one: it leaves no placeholder.
  await write(ana, 'Ana, unanswered', record, null);
  for (const [group, groupCategory, who] of [
    [crew, crewCategory, [ben, cal]],
    [club, clubCategory, [eve]],
  ] as const) {
    const placed = await asUser(ana)
      .from('page_placements')
      .insert({ page_id: record, group_id: group, group_category_id: groupCategory });
    if (placed.error) throw placed.error;
    const together = await asUser(ana).rpc('set_placement_together', {
      p_page: record,
      p_group: group,
      p_users: [...who],
      p_everyone: false,
    });
    if (together.error) throw together.error;
  }
  const benNote = await write(ben, 'Ben in Crew', record, crew);
  const eveNote = await write(eve, 'Eve in Club', record, club);
  const reacted = await asUser(cal)
    .from('note_reactions')
    .insert({ note_id: benNote, user_id: cal, emoji: '🔥' });
  if (reacted.error) throw reacted.error;
  // Members answer Ana's own note, each in their group; Ana reacts to it herself.
  const replied = await asUser(cal).rpc('add_reply', {
    p_note: anaNote,
    p_body: 'Cal on Ana',
  });
  if (replied.error) throw replied.error;
  for (const [who, emoji, group] of [
    [cal, '👏', crew],
    [eve, '🌊', club],
  ] as const) {
    const done = await asUser(who)
      .from('note_reactions')
      .insert({ note_id: anaNote, user_id: who, emoji, thread_group_id: group });
    if (done.error) throw done.error;
  }
  const own = await asUser(ana)
    .from('note_reactions')
    .insert({ note_id: anaNote, user_id: ana, emoji: '❤️' });
  if (own.error) throw own.error;
  const anaAt = (await asAdmin().from('notes').select('created_at').eq('id', anaNote).single())
    .data!.created_at;
  const laid = await asUser(ben).rpc('set_board_layout', {
    p_page: record,
    p_group: crew,
    p_patch: { label: { x: 0.2 } } as never,
  });
  if (laid.error) throw laid.error;
  return { ana, ben, cal, eve, crew, club, record, anaNote, anaAt, benNote, eveNote };
}

/** The joint record a group's thread went to, as a member there reads it. */
async function jointIn(who: string, group: string) {
  return (
    await asUser(who)
      .from('pages')
      .select('id, title, icon, declared_start, declared_end, owner_id, group_id')
      .eq('group_id', group)
      .is('owner_id', null)
  ).data!;
}

const sees = async (who: string, id: string): Promise<boolean> =>
  ((await asUser(who).from('notes').select('id').eq('id', id)).data ?? []).length === 1;

/** Every group's joint record holds its own thread, and members keep all of theirs. */
async function expectHandedOver(w: World, groupsHanded: ('crew' | 'club')[]): Promise<void> {
  for (const which of groupsHanded) {
    const [group, member, note] =
      which === 'crew' ? [w.crew, w.ben, w.benNote] : [w.club, w.eve, w.eveNote];
    const joint = await jointIn(member, group);
    expect(joint).toHaveLength(1);
    expect(joint[0]).toMatchObject({
      title: 'Tofino',
      icon: '🏄',
      declared_start: '2026-10-03',
      declared_end: '2026-10-05',
    });
    const moved = (
      await asUser(member).from('notes').select('page_id, thread_group_id').eq('id', note)
    ).data!;
    expect(moved).toEqual([{ page_id: joint[0].id, thread_group_id: null }]);
    // The owner's notes are never carried over.
    expect(await sees(member, w.anaNote)).toBe(false);
    const onJoint = (
      await asUser(member).from('notes').select('author_id').eq('page_id', joint[0].id)
    ).data!;
    expect(onJoint.map((r) => r.author_id)).not.toContain(w.ana);

    // What members said to Ana's note stays, on a placeholder in its place:
    // one, for the one answered; none of Ana's own; in order (before Ben's).
    const parts = (
      await asUser(member)
        .from('notes')
        .select('id, body, media, created_at')
        .eq('page_id', joint[0].id)
        .is('author_id', null)
    ).data!;
    expect(parts).toHaveLength(1);
    expect(parts[0]).toMatchObject({ body: null, media: [] });
    expect(Date.parse(parts[0].created_at)).toBe(Date.parse(w.anaAt));
    const order = (
      await asUser(member).from('notes').select('id').eq('page_id', joint[0].id).order('created_at')
    ).data!.map((r) => r.id);
    expect(order[0]).toBe(parts[0].id);
    const reactions = (
      await asUser(member).from('note_reactions').select('emoji').eq('note_id', parts[0].id)
    ).data!.map((r) => r.emoji);
    expect(reactions).toEqual([which === 'crew' ? '👏' : '🌊']);
    const replies = (
      await asUser(member).rpc('note_replies_for', { p_notes: [parts[0].id] })
    ).data!.map((r) => r.body);
    expect(replies).toEqual(which === 'crew' ? ['Cal on Ana'] : []);
  }
  if (groupsHanded.includes('crew')) {
    const joint = (await jointIn(w.ben, w.crew))[0];
    // Cal's reaction followed Ben's note, and the group's layout the record.
    expect(
      (await asUser(w.cal).from('note_reactions').select('emoji').eq('note_id', w.benNote)).data,
    ).toEqual([{ emoji: '🔥' }]);
    const layout = (
      await asAdmin()
        .from('board_layouts')
        .select('page_id')
        .eq('scope', 'group')
        .eq('group_id', w.crew)
    ).data!;
    expect(layout).toEqual([{ page_id: joint.id }]);
    // Not a new post: nobody is told twice.
    const told = (
      await asAdmin()
        .from('notifications')
        .select('id')
        .eq('page_id', joint.id)
        .eq('type', 'new_post')
        .eq('recipient_id', w.ben)
    ).data!;
    expect(told.length).toBeLessThanOrEqual(1);
  }
}

afterAll(async () => {
  const admin = asAdmin();
  await admin.from('notes').delete().in('author_id', people);
  for (const id of groups) await admin.from('groups').delete().eq('id', id);
  for (const id of people) {
    await admin.from('pages').delete().eq('owner_id', id);
    await admin.auth.admin.deleteUser(id);
  }
});

describe('leaving with remove', () => {
  it('hands the one group’s thread over; the other group keeps the record as it was', async () => {
    const w = await world();
    const left = await asUser(w.ana).rpc('leave_group', { p_group: w.crew, p_keep: false });
    expect(left.error).toBeNull();
    await expectHandedOver(w, ['crew']);
    // Club: the record, Ana's note and Eve's side, untouched.
    expect(await sees(w.eve, w.eveNote)).toBe(true);
    expect(await sees(w.eve, w.anaNote)).toBe(true);
    expect(await jointIn(w.eve, w.club)).toHaveLength(0);
    // Ana keeps her record, her note, and Crew's thread as it stood.
    expect((await asUser(w.ana).from('pages').select('id').eq('id', w.record)).data).toHaveLength(
      1,
    );
    expect(await sees(w.ana, w.anaNote)).toBe(true);
    expect(await sees(w.ana, w.benNote)).toBe(true);
    const joint = (await jointIn(w.ben, w.crew))[0];
    const later = await write(w.ben, 'Ben, after', joint.id, null);
    expect(await sees(w.ben, later)).toBe(true);
    expect(await sees(w.ana, later)).toBe(false);
    // Its Crew placement stays, switched off, naming where the thread went.
    const placed = (
      await asUser(w.ana)
        .from('page_placements')
        .select('shared, handed_to')
        .eq('page_id', w.record)
        .eq('group_id', w.crew)
    ).data!;
    expect(placed).toEqual([{ shared: false, handed_to: joint.id }]);
  });

  it('hands each group’s thread over separately when Ana leaves both', async () => {
    const w = await world();
    expect(
      (await asUser(w.ana).rpc('leave_group', { p_group: w.crew, p_keep: false })).error,
    ).toBeNull();
    expect(
      (await asUser(w.ana).rpc('leave_group', { p_group: w.club, p_keep: false })).error,
    ).toBeNull();
    await expectHandedOver(w, ['crew', 'club']);
    expect((await jointIn(w.ben, w.crew))[0].id).not.toBe((await jointIn(w.eve, w.club))[0].id);
    // Ben never reads Club's thread, nor Eve Crew's.
    expect(await sees(w.ben, w.eveNote)).toBe(false);
    expect(await sees(w.eve, w.benNote)).toBe(false);
  });

  it('leaves a record no one else wrote on to today’s rule', async () => {
    const w = await world();
    const quiet = crypto.randomUUID();
    await asUser(w.ana).from('pages').insert({ id: quiet, owner_id: w.ana, title: 'Quiet' });
    const category = (
      await asUser(w.ana).from('group_categories').select('id').eq('group_id', w.crew).single()
    ).data!.id;
    await asUser(w.ana)
      .from('page_placements')
      .insert({ page_id: quiet, group_id: w.crew, group_category_id: category });
    await asUser(w.ana).rpc('leave_group', { p_group: w.crew, p_keep: false });
    const joints = (await jointIn(w.ben, w.crew)).map((j) => j.title);
    expect(joints).toEqual(['Tofino']);
    expect((await asUser(w.ben).from('pages').select('id').eq('id', quiet)).data).toHaveLength(0);
  });
});

describe('leaving with remove, my record written in that group', () => {
  it('hands its thread over, and the record stays mine and editable, its origin handed', async () => {
    const w = await world();
    const own = crypto.randomUUID();
    const category = (
      await asUser(w.ana).from('group_categories').select('id').eq('group_id', w.crew).single()
    ).data!.id;
    const made = await asUser(w.ana).rpc('create_own_group_page', {
      p_id: own,
      p_group: w.crew,
      p_group_category: category,
      p_title: 'Swim',
    });
    expect(made.error).toBeNull();
    await asUser(w.ana).rpc('set_placement_together', {
      p_page: own,
      p_group: w.crew,
      p_users: [w.ben],
      p_everyone: false,
    });
    const bens = await write(w.ben, 'Ben on the swim', own, w.crew);
    expect(
      (await asUser(w.ana).rpc('leave_group', { p_group: w.crew, p_keep: false })).error,
    ).toBeNull();
    const joint = (await jointIn(w.ben, w.crew)).find((j) => j.title === 'Swim')!;
    expect((await asUser(w.ben).from('notes').select('page_id').eq('id', bens)).data).toEqual([
      { page_id: joint.id },
    ]);
    // Its origin placement is off, naming the joint record: the rule's one exception.
    const renamed = await asUser(w.ana).from('pages').update({ title: 'Swim, kept' }).eq('id', own);
    expect(renamed.error).toBeNull();
  });
});

describe('leaving with keep', () => {
  it('hands nothing over: the record stays in the group with every side', async () => {
    const w = await world();
    expect(
      (await asUser(w.ana).rpc('leave_group', { p_group: w.crew, p_keep: true })).error,
    ).toBeNull();
    expect(await jointIn(w.ben, w.crew)).toHaveLength(0);
    expect(await sees(w.ben, w.benNote)).toBe(true);
    expect(await sees(w.ben, w.anaNote)).toBe(true);
    expect((await asUser(w.ben).from('pages').select('id').eq('id', w.record)).data).toHaveLength(
      1,
    );
  });
});

describe('deleting the record', () => {
  it('hands every group’s thread over, and Ana’s notes go with the record', async () => {
    const w = await world();
    const gone = await asUser(w.ana).from('pages').delete().eq('id', w.record);
    expect(gone.error).toBeNull();
    await expectHandedOver(w, ['crew', 'club']);
    expect((await asAdmin().from('notes').select('id').eq('id', w.anaNote)).data).toHaveLength(0);
    // No post of one for anyone: their words stay together.
    expect(
      (await asAdmin().from('pages').select('id').eq('owner_id', w.ben).eq('title', 'Tofino')).data,
    ).toHaveLength(0);
  });

  it('a placeholder is nobody’s: no new response on it, and it keeps the joint record from a member’s delete', async () => {
    const w = await world();
    await asUser(w.ana).from('pages').delete().eq('id', w.record);
    const joint = (await jointIn(w.ben, w.crew))[0];
    const part = (
      await asAdmin().from('notes').select('id').eq('page_id', joint.id).is('author_id', null)
    ).data![0].id;
    const reply = await asUser(w.ben).rpc('add_reply', { p_note: part, p_body: 'hello?' });
    expect(reply.error?.message).toMatch(/This part was removed/);
    const reaction = await asUser(w.ben)
      .from('note_reactions')
      .insert({ note_id: part, user_id: w.ben, emoji: '👀' });
    expect(reaction.error).not.toBeNull();
    // Ben wrote the only authored note there, but Cal's words hang on the placeholder.
    const removed = await asUser(w.ben).rpc('delete_joint_page', { p_page: joint.id });
    expect(removed.error?.message).toMatch(/by other members/);
  });

  it('deleting the group afterwards returns Ben’s note to him; the placeholder goes with the group', async () => {
    const w = await world();
    await asUser(w.ana).from('pages').delete().eq('id', w.record);
    await othersLeave(w.crew, w.cal);
    const done = await asUser(w.cal).rpc('delete_group', { p_group: w.crew });
    expect(done.error).toBeNull();
    const bens = (await asAdmin().from('notes').select('page_id').eq('id', w.benNote).single())
      .data!;
    const post = (await asAdmin().from('pages').select('owner_id').eq('id', bens.page_id!).single())
      .data!;
    expect(post.owner_id).toBe(w.ben);
  });
});

describe('deleting the account', () => {
  it('hands every group’s thread over before Ana’s records and notes go', async () => {
    const w = await world();
    const gone = await asAdmin().auth.admin.deleteUser(w.ana);
    expect(gone.error).toBeNull();
    await expectHandedOver(w, ['crew', 'club']);
    expect((await asAdmin().from('pages').select('id').eq('id', w.record)).data).toHaveLength(0);
    expect((await asAdmin().from('notes').select('id').eq('author_id', w.ana)).data).toHaveLength(
      0,
    );
  });
});

describe('deleting the account of a joint record’s opener', () => {
  async function opened(w: World, othersWrite: boolean): Promise<{ joint: string; mine: string }> {
    const joint = crypto.randomUUID();
    const category = (
      await asUser(w.ana).from('group_categories').select('id').eq('group_id', w.crew).single()
    ).data!.id;
    const made = await asUser(w.ana).rpc('create_together_page', {
      p_id: joint,
      p_group: w.crew,
      p_group_category: category,
      p_title: 'Board night',
      p_icon: '🎲',
      p_declared_start: null as unknown as string,
      p_invite_all: true,
    });
    expect(made.error).toBeNull();
    const mine = await write(w.ana, 'Ana opened it', joint, null);
    if (othersWrite) {
      await write(w.ben, 'Ben joined in', joint, null);
      const reacted = await asUser(w.cal)
        .from('note_reactions')
        .insert({ note_id: mine, user_id: w.cal, emoji: '🎉' });
      expect(reacted.error).toBeNull();
    }
    return { joint, mine };
  }

  it('one others wrote in stays, opened by no one; Ana’s note leaves a placeholder holding Cal’s reaction', async () => {
    const w = await world();
    const { joint, mine } = await opened(w, true);
    const gone = await asAdmin().auth.admin.deleteUser(w.ana);
    expect(gone.error).toBeNull();
    const row = (await asUser(w.ben).from('pages').select('created_by, title').eq('id', joint))
      .data!;
    expect(row).toEqual([{ created_by: null, title: 'Board night' }]);
    const left = (await asUser(w.ben).from('notes').select('id, author_id').eq('page_id', joint))
      .data!;
    expect(left.map((r) => r.author_id).sort()).toEqual([w.ben, null].sort());
    expect((await asAdmin().from('notes').select('id').eq('id', mine)).data).toHaveLength(0);
    const part = left.find((r) => r.author_id === null)!.id;
    expect(
      (await asUser(w.cal).from('note_reactions').select('emoji').eq('note_id', part)).data,
    ).toEqual([{ emoji: '🎉' }]);
  });

  it('one nobody else wrote in goes with the account', async () => {
    const w = await world();
    const { joint } = await opened(w, false);
    const gone = await asAdmin().auth.admin.deleteUser(w.ana);
    expect(gone.error).toBeNull();
    expect((await asAdmin().from('pages').select('id').eq('id', joint)).data).toHaveLength(0);
  });
});

describe('photos in the thread Ana handed over', () => {
  it('still load for Ana up to when she left, and for Ben; not one written after', async () => {
    const w = await world();
    const path = `${w.ben}/${crypto.randomUUID()}.png`;
    // A one-pixel PNG, stored as Ben's.
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
      'base64',
    );
    const stored = await asAdmin()
      .storage.from(MEDIA_BUCKET)
      .upload(path, png, { contentType: 'image/png' });
    expect(stored.error).toBeNull();
    const photo = await asUser(w.ben)
      .from('notes')
      .insert({
        author_id: w.ben,
        body: null,
        media: [path],
        page_id: w.record,
        thread_group_id: w.crew,
      })
      .select('id')
      .single();
    expect(photo.error).toBeNull();

    expect(
      (await asUser(w.ana).rpc('leave_group', { p_group: w.crew, p_keep: false })).error,
    ).toBeNull();
    as.user = w.ana;
    expect((await signNoteMedia(photo.data!.id, 'full'))[path]).toBeTruthy();
    // Home's cards sign through the same check, batched.
    const board = await signBoardPhotos([{ noteId: photo.data!.id, path }]);
    expect(board[path]).toBeTruthy();
    as.user = w.ben;
    expect((await signNoteMedia(photo.data!.id, 'full'))[path]).toBeTruthy();

    // One written on the joint record after Ana left is not hers to see.
    const joint = (await jointIn(w.ben, w.crew))[0];
    const later = await asUser(w.ben)
      .from('notes')
      .insert({ author_id: w.ben, body: null, media: [path], page_id: joint.id })
      .select('id')
      .single();
    expect(later.error).toBeNull();
    as.user = w.ana;
    expect(await signNoteMedia(later.data!.id, 'full')).toEqual({});
    await asAdmin().storage.from(MEDIA_BUCKET).remove([path]);
  });
});
