import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { asAdmin, asUser } from './as-user';
import { othersLeave } from './group-helpers';
import { getGroupActivity } from '@/lib/queries/groups';

/**
 * Replies and reactions follow threads (0053): the leak found in production,
 * as a test. Ana's own record is shared to two groups — Alpha with Ben, Beta
 * with Cal. Cal's reply and reaction, written in Beta, reach Beta's members,
 * Ana (the owner) and Cal; never Ben, who shares only Alpha. Ana's own reply
 * from no group reaches both. Notifications follow the same line.
 *
 * Needs the local stack; excluded from the CI config like every DB test.
 */

let ana: string;
let ben: string;
let cal: string;
let alpha: string;
let beta: string;
let record: string;
let note: string;
const people: string[] = [];
const groups: string[] = [];

async function person(name: string): Promise<string> {
  const admin = asAdmin();
  const { data, error } = await admin.auth.admin.createUser({
    email: `thread-${name.toLowerCase()}-${Date.now()}@during.today`,
    email_confirm: true,
  });
  if (error) throw error;
  const id = data.user.id;
  await admin.from('profiles').insert({ id, display_name: name, timezone: 'America/Vancouver' });
  people.push(id);
  return id;
}

/** Ana's group with one category, `who` joined; the record shared there. */
async function groupWith(name: string, who: string): Promise<string> {
  const created = await asUser(ana).rpc('create_group', {
    p_name: name,
    p_kind: 'friends',
    p_categories: [{ name: 'Days', icon: '☀️', my_category_id: null }],
    p_include_history: false,
  });
  expect(created.error).toBeNull();
  const id = created.data!;
  groups.push(id);
  const invite = await asUser(ana).rpc('create_invite', { p_group: id });
  const joined = await asUser(who).rpc('join_group', {
    p_token: invite.data![0].token,
    p_links: [],
    p_include_history: false,
  });
  expect(joined.error).toBeNull();
  const category = (await asUser(ana).from('group_categories').select('id').eq('group_id', id))
    .data![0].id;
  const placed = await asUser(ana)
    .from('page_placements')
    .insert({ page_id: record, group_id: id, group_category_id: category });
  expect(placed.error).toBeNull();
  return id;
}

const replies = async (who: string) =>
  ((await asUser(who).rpc('note_replies_in', { p_notes: [note] })).data ?? []) as {
    id: string;
    author_id: string;
    thread_group_id: string | null;
  }[];
const reactions = async (who: string) =>
  (await asUser(who).from('note_reactions').select('user_id, thread_group_id').eq('note_id', note))
    .data ?? [];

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
  const made = await asUser(ana)
    .from('pages')
    .insert({ id: record, owner_id: ana, title: 'mine', declared_category_id: days.data!.id });
  expect(made.error).toBeNull();
  note = (
    await asUser(ana)
      .from('notes')
      .insert({ author_id: ana, body: 'Ana wrote', page_id: record })
      .select('id')
      .single()
  ).data!.id;
  alpha = await groupWith('Alpha', ben);
  beta = await groupWith('Beta', cal);
});

afterAll(async () => {
  const admin = asAdmin();
  await admin.from('pages').delete().eq('id', record);
  for (const id of groups) await admin.from('groups').delete().eq('id', id);
  for (const id of people) await admin.auth.admin.deleteUser(id);
});

describe('the group dot follows the thread too (review)', () => {
  it('lights only the group a reaction was left in, not another the record is in', async () => {
    const left = await asUser(cal)
      .from('note_reactions')
      .insert({ note_id: note, user_id: cal, emoji: '👀', thread_group_id: beta });
    expect(left.error).toBeNull();
    try {
      const activity = await getGroupActivity(asUser(ana), ana, [alpha, beta]);
      expect(activity.has(beta)).toBe(true);
      // Ben, in Alpha, cannot see it: Alpha has nothing new for Ana.
      expect(activity.has(alpha)).toBe(false);
    } finally {
      await asAdmin()
        .from('note_reactions')
        .delete()
        .eq('note_id', note)
        .eq('user_id', cal)
        .eq('emoji', '👀');
    }
  });
});

describe('a reply belongs to the group it was written in (0053)', () => {
  let calsReply: string;
  let bensReply: string;

  it('takes the group it is written from', async () => {
    calsReply = crypto.randomUUID();
    const { error } = await asUser(cal).rpc('add_reply', {
      p_note: note,
      p_body: 'from Beta',
      p_id: calsReply,
      p_group: beta,
    });
    expect(error).toBeNull();
    const row = await asAdmin()
      .from('note_replies')
      .select('thread_group_id')
      .eq('id', calsReply)
      .single();
    expect(row.data!.thread_group_id).toBe(beta);
  });

  it('is never read by a member of another group the record is in (the leak)', async () => {
    expect((await replies(ben)).map((r) => r.id)).not.toContain(calsReply);
    const old = await asUser(ben).rpc('note_replies_for', { p_notes: [note] });
    expect((old.data ?? []).map((r) => r.id)).not.toContain(calsReply);
  });

  it('is read by its group, the record’s owner and its writer', async () => {
    for (const who of [cal, ana])
      expect((await replies(who)).map((r) => r.id)).toContain(calsReply);
  });

  it('cannot be written into a group its writer is not in', async () => {
    const { error } = await asUser(cal).rpc('add_reply', {
      p_note: note,
      p_body: 'into Alpha',
      p_id: crypto.randomUUID(),
      p_group: alpha,
    });
    expect(error).not.toBeNull();
  });

  it('from the app in production (no group), takes the writer’s group with the record', async () => {
    bensReply = crypto.randomUUID();
    const { error } = await asUser(ben).rpc('add_reply', {
      p_note: note,
      p_body: 'old app',
      p_id: bensReply,
    });
    expect(error).toBeNull();
    const row = await asAdmin()
      .from('note_replies')
      .select('thread_group_id')
      .eq('id', bensReply)
      .single();
    expect(row.data!.thread_group_id).toBe(alpha);
    expect((await replies(cal)).map((r) => r.id)).not.toContain(bensReply);
  });

  it('by the owner from no group, is the owner’s alone: read by no group, notified to no one (H77)', async () => {
    // Someone has replied before: a reply in a group would tell them.
    await asUser(ben).rpc('add_reply', {
      p_note: note,
      p_body: 'first',
      p_id: crypto.randomUUID(),
      p_group: alpha,
    });
    const id = crypto.randomUUID();
    const { error } = await asUser(ana).rpc('add_reply', {
      p_note: note,
      p_body: 'mine',
      p_id: id,
      p_group: null as unknown as string,
    });
    expect(error).toBeNull();
    const row = await asAdmin()
      .from('note_replies')
      .select('thread_group_id')
      .eq('id', id)
      .single();
    expect(row.data!.thread_group_id).toBeNull();
    expect((await replies(ana)).map((r) => r.id)).toContain(id);
    for (const who of [ben, cal]) {
      expect((await replies(who)).map((r) => r.id)).not.toContain(id);
      const older = await asUser(who).rpc('note_replies_for', { p_notes: [note] });
      expect(((older.data ?? []) as { id: string }[]).map((r) => r.id)).not.toContain(id);
    }
    const sent = await asAdmin().from('notifications').select('id').eq('reply_id', id);
    expect(sent.data).toEqual([]);
  });

  it('stays in its group', async () => {
    const moved = await asAdmin()
      .from('note_replies')
      .update({ thread_group_id: alpha })
      .eq('id', calsReply);
    expect(moved.error).not.toBeNull();
  });
});

describe('a reaction belongs to the group it was left in (0053)', () => {
  it('is never read by a member of another group the record is in', async () => {
    const left = await asUser(cal)
      .from('note_reactions')
      .insert({ note_id: note, user_id: cal, emoji: '🔥', thread_group_id: beta });
    expect(left.error).toBeNull();
    expect((await reactions(ben)).map((r) => r.user_id)).not.toContain(cal);
    expect((await reactions(ana)).map((r) => r.user_id)).toContain(cal);
  });

  it('without a group (the app in production), takes the writer’s group with the record', async () => {
    const left = await asUser(ben)
      .from('note_reactions')
      .insert({ note_id: note, user_id: ben, emoji: '👏' });
    expect(left.error).toBeNull();
    const mine = (await reactions(ben)).find((r) => r.user_id === ben);
    expect(mine?.thread_group_id).toBe(alpha);
    expect((await reactions(cal)).map((r) => r.user_id)).not.toContain(ben);
  });
});

describe('notifications follow the thread (0053)', () => {
  it('a reply notifies nobody outside its group, even someone who replied before', async () => {
    const before = crypto.randomUUID();
    await asUser(ben).rpc('add_reply', {
      p_note: note,
      p_body: 'again',
      p_id: before,
      p_group: alpha,
    });
    const reply = crypto.randomUUID();
    await asUser(cal).rpc('add_reply', {
      p_note: note,
      p_body: 'later',
      p_id: reply,
      p_group: beta,
    });
    const sent = await asAdmin()
      .from('notifications')
      .select('recipient_id, group_id')
      .eq('reply_id', reply);
    const recipients = (sent.data ?? []).map((n) => n.recipient_id);
    expect(recipients).not.toContain(ben);
    expect((sent.data ?? []).every((n) => n.group_id === beta)).toBe(true);
  });
});

describe('a deleted group’s thread is closed, never deleted (0054)', () => {
  it('keeps its replies and reactions, read by the owner and their writer only', async () => {
    const written = (
      await asAdmin().from('note_replies').select('id').eq('thread_group_id', beta)
    ).data!.map((r) => r.id);
    expect(written.length).toBeGreaterThan(0);
    await othersLeave(beta, ana);
    const gone = await asUser(ana).rpc('delete_group', { p_group: beta });
    expect(gone.error).toBeNull();
    groups.splice(groups.indexOf(beta), 1);

    const kept = await asAdmin()
      .from('note_replies')
      .select('id, thread_group_id, thread_closed')
      .in('id', written);
    expect(kept.data).toHaveLength(written.length);
    expect(kept.data!.every((r) => r.thread_closed && r.thread_group_id === null)).toBe(true);

    // Ben still reads the note through Alpha: a null group must not open it to him.
    expect((await replies(ben)).some((r) => written.includes(r.id))).toBe(false);
    expect((await reactions(ben)).map((r) => r.user_id)).not.toContain(cal);
    expect((await replies(ana)).map((r) => r.id)).toEqual(expect.arrayContaining(written));
    expect((await reactions(ana)).map((r) => r.user_id)).toContain(cal);
    expect((await replies(cal)).some((r) => written.includes(r.id))).toBe(true);
  });

  it('cannot be reopened or closed by hand', async () => {
    const closed = (
      await asAdmin().from('note_replies').select('id').eq('thread_closed', true).limit(1)
    ).data![0].id;
    const reopened = await asAdmin()
      .from('note_replies')
      .update({ thread_group_id: alpha, thread_closed: false })
      .eq('id', closed);
    expect(reopened.error).not.toBeNull();
  });
});
