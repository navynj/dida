import { afterAll, describe, expect, it } from 'vitest';

import { asAdmin, asUser } from './as-user';

/**
 * A group's owner (0063, H50), against the real schema with throwaway users.
 * Ana opens a group and is its owner; Ben and Cal join, in that order. Only
 * the owner hands the group on and removes members; removing is leaving
 * with Remove for them, and no link lets them back until the owner allows
 * it. The backfill's rule, one group at a time: an owner who is a current
 * member stays, else the longest-standing current member, else the group
 * is torn down with everyone's words going back to them.
 *
 * Needs the local stack; excluded from the CI config like every DB test.
 */

const people: string[] = [];
const groups: string[] = [];

async function person(name: string): Promise<string> {
  const admin = asAdmin();
  const { data, error } = await admin.auth.admin.createUser({
    email: `owner-${name}-${crypto.randomUUID()}@during.today`,
    email_confirm: true,
  });
  if (error) throw error;
  const id = data.user.id;
  await admin.from('profiles').insert({ id, display_name: name, timezone: 'America/Vancouver' });
  await admin.from('my_categories').insert({ user_id: id, name: 'Day' });
  people.push(id);
  return id;
}

async function link(owner: string, group: string): Promise<string> {
  const made = await asUser(owner).rpc('create_invite', { p_group: group });
  if (made.error) throw made.error;
  return made.data![0].token;
}

async function join(who: string, token: string) {
  return asUser(who).rpc('join_group', { p_token: token, p_links: [], p_include_history: false });
}

type World = {
  ana: string;
  ben: string;
  cal: string;
  group: string;
  category: string;
  token: string;
};

/** Ana's group "Crew", Ben then Cal in it. */
async function world(): Promise<World> {
  const [ana, ben, cal] = [await person('Ana'), await person('Ben'), await person('Cal')];
  const made = await asUser(ana).rpc('create_group', {
    p_name: 'Crew',
    p_kind: null as unknown as 'friends',
    p_categories: [{ name: 'Trips', icon: '🧭', my_category_id: null }],
    p_include_history: false,
  });
  if (made.error) throw made.error;
  const group = made.data!;
  groups.push(group);
  const token = await link(ana, group);
  for (const who of [ben, cal]) {
    const joined = await join(who, token);
    if (joined.error) throw joined.error;
  }
  const category = (
    await asUser(ana).from('group_categories').select('id').eq('group_id', group).single()
  ).data!.id;
  return { ana, ben, cal, group, category, token };
}

/** A record of `who`'s with one note, shared to the group's category. */
async function share(who: string, group: string, category: string, title: string): Promise<string> {
  const id = crypto.randomUUID();
  const day = (await asAdmin().from('my_categories').select('id').eq('user_id', who).single()).data!
    .id;
  const made = await asUser(who)
    .from('pages')
    .insert({ id, owner_id: who, title, declared_category_id: day });
  if (made.error) throw made.error;
  const wrote = await asUser(who)
    .from('notes')
    .insert({ author_id: who, page_id: id, body: `${title}, a note` });
  if (wrote.error) throw wrote.error;
  const placed = await asUser(who)
    .from('page_placements')
    .insert({ page_id: id, group_id: group, group_category_id: category });
  if (placed.error) throw placed.error;
  return id;
}

/** An owner gone from their group, as the creator could leave before 0064; no function leaves one so now. */
async function ownerLeft(group: string, owner: string): Promise<void> {
  const done = await asAdmin()
    .from('group_members')
    .update({ left_at: new Date().toISOString(), keep_on_leave: true })
    .eq('group_id', group)
    .eq('user_id', owner);
  if (done.error) throw done.error;
}

async function ownerOf(group: string): Promise<string | null> {
  return (await asAdmin().from('groups').select('owner_id').eq('id', group).single()).data!
    .owner_id;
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

describe('transferring ownership', () => {
  it('is the owner’s alone, to a current member other than themselves', async () => {
    const w = await world();
    const byMember = await asUser(w.ben).rpc('transfer_group_owner', {
      p_group: w.group,
      p_to: w.cal,
    });
    expect(byMember.error?.code).toBe('42501');
    const toSelf = await asUser(w.ana).rpc('transfer_group_owner', {
      p_group: w.group,
      p_to: w.ana,
    });
    expect(toSelf.error?.code).toBe('22023');
    const stranger = await person('Dee');
    const toStranger = await asUser(w.ana).rpc('transfer_group_owner', {
      p_group: w.group,
      p_to: stranger,
    });
    expect(toStranger.error?.code).toBe('22023');
    await asUser(w.cal).rpc('leave_group', { p_group: w.group, p_keep: true });
    const toFormer = await asUser(w.ana).rpc('transfer_group_owner', {
      p_group: w.group,
      p_to: w.cal,
    });
    expect(toFormer.error?.code).toBe('22023');
    expect(await ownerOf(w.group)).toBe(w.ana);
  });

  it('takes effect at once and tells the new owner in the app, never by push', async () => {
    const w = await world();
    const done = await asUser(w.ana).rpc('transfer_group_owner', { p_group: w.group, p_to: w.ben });
    expect(done.error).toBeNull();
    expect(await ownerOf(w.group)).toBe(w.ben);

    const told = await asUser(w.ben)
      .from('notifications')
      .select('type, group_id, page_id, actor_id, pushed_at, read_at')
      .eq('group_id', w.group);
    expect(told.data).toHaveLength(1);
    expect(told.data![0]).toMatchObject({
      type: 'owner',
      group_id: w.group,
      page_id: null,
      actor_id: w.ana,
      read_at: null,
    });
    expect(told.data![0].pushed_at).not.toBeNull();
    const others = await asUser(w.cal).from('notifications').select('id').eq('group_id', w.group);
    expect(others.data).toHaveLength(0);

    // The old owner is a member now: nothing of the owner's is theirs.
    const again = await asUser(w.ana).rpc('transfer_group_owner', {
      p_group: w.group,
      p_to: w.cal,
    });
    expect(again.error?.code).toBe('42501');
  });

  it('carries the members’ notification defaults with it', async () => {
    const w = await world();
    await asUser(w.ana).rpc('transfer_group_owner', { p_group: w.group, p_to: w.ben });
    const byOld = await asUser(w.ana)
      .from('group_notification_defaults')
      .insert({ group_id: w.group, type: 'reply', value: 'off' });
    expect(byOld.error).not.toBeNull();
    const byNew = await asUser(w.ben)
      .from('group_notification_defaults')
      .insert({ group_id: w.group, type: 'reply', value: 'off' });
    expect(byNew.error).toBeNull();
  });
});

describe('removing a member', () => {
  it('is the owner’s alone, and never of themselves', async () => {
    const w = await world();
    const byMember = await asUser(w.ben).rpc('remove_group_member', {
      p_group: w.group,
      p_user: w.cal,
    });
    expect(byMember.error?.code).toBe('42501');
    const self = await asUser(w.ana).rpc('remove_group_member', {
      p_group: w.group,
      p_user: w.ana,
    });
    expect(self.error?.code).toBe('22023');
    const stranger = await person('Dee');
    const outsider = await asUser(w.ana).rpc('remove_group_member', {
      p_group: w.group,
      p_user: stranger,
    });
    expect(outsider.error?.code).toBe('22023');
  });

  it('shuts them out at once, hides their records, and tells them nothing', async () => {
    const w = await world();
    const record = await share(w.ben, w.group, w.category, 'Tofino');
    const anaRecord = await share(w.ana, w.group, w.category, 'Ucluelet');
    expect((await asUser(w.cal).from('pages').select('id').eq('id', record)).data).toHaveLength(1);

    const done = await asUser(w.ana).rpc('remove_group_member', {
      p_group: w.group,
      p_user: w.ben,
    });
    expect(done.error).toBeNull();

    const row = await asAdmin()
      .from('group_members')
      .select('left_at, keep_on_leave')
      .eq('group_id', w.group)
      .eq('user_id', w.ben)
      .single();
    expect(row.data!.left_at).not.toBeNull();
    expect(row.data!.keep_on_leave).toBe(false);

    // Ben reads nothing in the group.
    const ben = asUser(w.ben);
    expect((await ben.from('groups').select('id').eq('id', w.group)).data).toHaveLength(0);
    expect(
      (await ben.from('group_members').select('user_id').eq('group_id', w.group)).data,
    ).toEqual([]);
    expect((await ben.from('group_categories').select('id').eq('group_id', w.group)).data).toEqual(
      [],
    );
    expect((await ben.from('pages').select('id').eq('id', anaRecord)).data).toEqual([]);
    expect((await ben.from('notes').select('id').eq('page_id', anaRecord)).data).toEqual([]);
    expect((await ben.from('group_invites').select('id').eq('group_id', w.group)).data).toEqual([]);

    // His record is hidden from the group, never deleted.
    expect((await asUser(w.cal).from('pages').select('id').eq('id', record)).data).toEqual([]);
    expect((await ben.from('pages').select('id').eq('id', record)).data).toHaveLength(1);
    expect((await ben.from('notes').select('id').eq('page_id', record)).data).toHaveLength(1);

    // No notification to him.
    expect((await ben.from('notifications').select('id').eq('group_id', w.group)).data).toEqual([]);
  });

  it('keeps them out through every link, until the owner allows them back', async () => {
    const w = await world();
    const record = await share(w.ben, w.group, w.category, 'Squamish');
    await asUser(w.ana).rpc('remove_group_member', { p_group: w.group, p_user: w.ben });

    // The old link and a new one alike.
    for (const token of [w.token, await link(w.ana, w.group)]) {
      const back = await join(w.ben, token);
      expect(back.error?.code).toBe('42501');
      expect(back.error?.message).toBe("You can't join this Group.");
    }

    // Only the owner reads and clears the list.
    expect(
      (await asUser(w.cal).from('group_removed_members').select('user_id').eq('group_id', w.group))
        .data,
    ).toEqual([]);
    const byMember = await asUser(w.cal)
      .from('group_removed_members')
      .delete()
      .eq('group_id', w.group)
      .select('user_id');
    expect(byMember.data).toEqual([]);
    const listed = await asUser(w.ana)
      .from('group_removed_members')
      .select('user_id, removed_by')
      .eq('group_id', w.group);
    expect(listed.data).toEqual([{ user_id: w.ben, removed_by: w.ana }]);
    expect(
      (
        await asUser(w.ana)
          .from('group_removed_members')
          .insert({ group_id: w.group, user_id: w.cal })
      ).error,
    ).not.toBeNull();

    const allowed = await asUser(w.ana)
      .from('group_removed_members')
      .delete()
      .eq('group_id', w.group)
      .eq('user_id', w.ben)
      .select('user_id');
    expect(allowed.data).toHaveLength(1);

    // Joining again restores what was hidden.
    const back = await join(w.ben, w.token);
    expect(back.error).toBeNull();
    expect((await asUser(w.cal).from('pages').select('id').eq('id', record)).data).toHaveLength(1);
    expect(
      (await asUser(w.cal).from('notes').select('id').eq('page_id', record)).data,
    ).toHaveLength(1);
  });

  it('hands over a thread others wrote on their record, as leaving with Remove does (H46)', async () => {
    const w = await world();
    const record = await share(w.ben, w.group, w.category, 'Whistler');
    const opened = await asUser(w.ben).rpc('set_placement_together', {
      p_page: record,
      p_group: w.group,
      p_users: [w.cal],
      p_everyone: false,
    });
    expect(opened.error).toBeNull();
    const calSaid = await asUser(w.cal)
      .from('notes')
      .insert({
        author_id: w.cal,
        page_id: record,
        body: 'Cal was there',
        thread_group_id: w.group,
      })
      .select('id')
      .single();
    expect(calSaid.error).toBeNull();

    await asUser(w.ana).rpc('remove_group_member', { p_group: w.group, p_user: w.ben });

    const moved = await asAdmin()
      .from('notes')
      .select('page_id')
      .eq('id', calSaid.data!.id)
      .single();
    expect(moved.data!.page_id).not.toBe(record);
    const joint = await asUser(w.cal)
      .from('pages')
      .select('title, group_id, owner_id')
      .eq('id', moved.data!.page_id!)
      .single();
    expect(joint.data).toEqual({ title: 'Whistler', group_id: w.group, owner_id: null });
  });
});

describe('settling an owner (the 0063 backfill, per group)', () => {
  it('keeps an owner who is a current member', async () => {
    const w = await world();
    const said = await asAdmin().rpc('_settle_group_owner', { pid: w.group });
    expect(said.data).toBe('kept');
    expect(await ownerOf(w.group)).toBe(w.ana);
  });

  it('gives an owner who has left’s group to the longest-standing current member', async () => {
    const w = await world();
    await ownerLeft(w.group, w.ana);
    const said = await asAdmin().rpc('_settle_group_owner', { pid: w.group });
    expect(said.data).toBe('given');
    expect(await ownerOf(w.group)).toBe(w.ben);
  });

  it('gives a group with no owner to the longest-standing current member', async () => {
    const w = await world();
    await ownerLeft(w.group, w.ana);
    // Ben left and came back: his stint now starts after Cal's.
    await asUser(w.ben).rpc('leave_group', { p_group: w.group, p_keep: true });
    await join(w.ben, w.token);
    await asAdmin().from('groups').update({ owner_id: null }).eq('id', w.group);
    await asAdmin().rpc('_settle_group_owner', { pid: w.group });
    expect(await ownerOf(w.group)).toBe(w.cal);
  });

  it('tears down a group with no current members, returning people’s words', async () => {
    const w = await world();
    const record = await share(w.ben, w.group, w.category, 'Kept here');
    for (const who of [w.ben, w.cal]) {
      await asUser(who).rpc('leave_group', { p_group: w.group, p_keep: true });
    }
    await ownerLeft(w.group, w.ana);
    const said = await asAdmin().rpc('_settle_group_owner', { pid: w.group });
    expect(said.data).toBe('torn');
    expect((await asAdmin().from('groups').select('id').eq('id', w.group)).data).toEqual([]);
    expect((await asUser(w.ben).from('pages').select('id').eq('id', record)).data).toHaveLength(1);
    const origin = await asAdmin().from('page_origins').select('group_name').eq('page_id', record);
    expect(origin.data).toEqual([{ group_name: 'Crew' }]);
  });

  it('is nobody’s to call but the migration’s', async () => {
    const w = await world();
    const called = await asUser(w.ana).rpc('_settle_group_owner', { pid: w.group });
    expect(called.error).not.toBeNull();
    const torn = await asUser(w.ana).rpc('_teardown_group' as never, { p_group: w.group } as never);
    expect(torn.error).not.toBeNull();
  });
});
