import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { asAdmin, asUser } from './as-user';
import { getRippleResponses } from '@/lib/queries/responses';

/**
 * A reply may quote the words it answers (H83, 0077). Ana's record is
 * shared to Alpha, where Ben and Dee are; Cal is in none of it. Ben replies
 * to words of Ana's note: the words must be the note's, and they are read
 * exactly where the reply is — by Alpha, by Ana — and by nobody who cannot
 * read the reply. Once Ana hides it, Dee reads neither its text nor its
 * words. The production app's add_reply and note_replies_in are untouched.
 *
 * Needs the local stack; excluded from the CI config like every DB test.
 */

let ana: string;
let ben: string;
let cal: string;
let dee: string;
let alpha: string;
let record: string;
let ripple: string;
const people: string[] = [];

const NOTE = 'The sea was calm. Then the sea turned.';

async function person(name: string): Promise<string> {
  const admin = asAdmin();
  const { data, error } = await admin.auth.admin.createUser({
    email: `quote-${name.toLowerCase()}-${Date.now()}@during.today`,
    email_confirm: true,
  });
  if (error) throw error;
  const id = data.user.id;
  await admin.from('profiles').insert({ id, display_name: name, timezone: 'America/Vancouver' });
  people.push(id);
  return id;
}

async function join(pool: string, who: string): Promise<void> {
  const invite = await asUser(ana).rpc('create_invite', { p_group: pool });
  const joined = await asUser(who).rpc('join_group', {
    p_token: invite.data![0].token,
    p_links: [],
    p_include_history: false,
  });
  expect(joined.error).toBeNull();
}

const quotesFor = async (who: string) =>
  ((await asUser(who).rpc('note_reply_quotes_in', { p_notes: [ripple] })).data ?? []) as {
    id: string;
    quote: string;
    quote_at: number;
  }[];

beforeAll(async () => {
  ana = await person('Ana');
  ben = await person('Ben');
  cal = await person('Cal');
  dee = await person('Dee');
  record = crypto.randomUUID();
  const days = await asAdmin()
    .from('my_categories')
    .insert({ user_id: ana, name: 'Days' })
    .select('id')
    .single();
  const made = await asUser(ana)
    .from('pages')
    .insert({ id: record, owner_id: ana, title: 'sea', declared_category_id: days.data!.id });
  expect(made.error).toBeNull();
  ripple = (
    await asUser(ana)
      .from('notes')
      .insert({ author_id: ana, body: NOTE, page_id: record })
      .select('id')
      .single()
  ).data!.id;
  const created = await asUser(ana).rpc('create_group', {
    p_name: 'Alpha',
    p_kind: 'friends',
    p_categories: [{ name: 'Days', icon: '☀️', my_category_id: null }],
    p_include_history: false,
  });
  expect(created.error).toBeNull();
  alpha = created.data!;
  await join(alpha, ben);
  await join(alpha, dee);
  const lane = (await asUser(ana).from('group_categories').select('id').eq('group_id', alpha))
    .data![0].id;
  const placed = await asUser(ana)
    .from('page_placements')
    .insert({ page_id: record, group_id: alpha, group_category_id: lane });
  expect(placed.error).toBeNull();
});

afterAll(async () => {
  const admin = asAdmin();
  await admin.from('pages').delete().eq('id', record);
  await admin.from('groups').delete().eq('id', alpha);
  for (const id of people) await admin.auth.admin.deleteUser(id);
});

describe('a reply that quotes its note (0077)', () => {
  let quoted: string;

  it('is written with the words it answers', async () => {
    quoted = crypto.randomUUID();
    const { error } = await asUser(ben).rpc('add_quoted_reply', {
      p_note: ripple,
      p_body: 'it always turns',
      p_id: quoted,
      p_group: alpha,
      p_quote: 'the sea turned',
      p_quote_at: 23,
    });
    expect(error).toBeNull();
  });

  it('refuses words that are not the note’s', async () => {
    const { error } = await asUser(ben).rpc('add_quoted_reply', {
      p_note: ripple,
      p_body: 'never said',
      p_id: crypto.randomUUID(),
      p_group: alpha,
      p_quote: 'the storm',
      p_quote_at: 0,
    });
    expect(error?.message).toMatch(/not in the note/);
  });

  it('refuses a reader who cannot reply', async () => {
    const { error } = await asUser(cal).rpc('add_quoted_reply', {
      p_note: ripple,
      p_body: 'outsider',
      p_id: crypto.randomUUID(),
      p_group: alpha,
      p_quote: 'calm',
      p_quote_at: 12,
    });
    expect(error).not.toBeNull();
  });

  it('is read with its words by the pool and the owner, by nobody else', async () => {
    for (const who of [ana, ben, dee])
      expect(await quotesFor(who)).toEqual([{ id: quoted, quote: 'the sea turned', quote_at: 23 }]);
    expect(await quotesFor(cal)).toEqual([]);
  });

  it('reaches the page as a reply carrying its quote', async () => {
    const value = await getRippleResponses(asUser(dee), [ripple]);
    const reply = value.replies.find((r) => r.id === quoted)!;
    expect(reply.quote).toBe('the sea turned');
    expect(reply.quote_at).toBe(23);
  });

  it('leaves the production app’s read as it was', async () => {
    const { data, error } = await asUser(ben).rpc('note_replies_in', { p_notes: [ripple] });
    expect(error).toBeNull();
    expect(data!.map((r) => r.id)).toContain(quoted);
    expect(Object.keys(data![0])).not.toContain('quote');
  });

  it('once hidden by the note’s author, marks nothing for other readers', async () => {
    const hidden = await asUser(ana).rpc('hide_reply', { p_reply: quoted, p_hidden: true });
    expect(hidden.error).toBeNull();
    expect(await quotesFor(dee)).toEqual([]);
    // Its writer and the note's author still read it, words and all.
    expect((await quotesFor(ben)).map((q) => q.id)).toEqual([quoted]);
    expect((await quotesFor(ana)).map((q) => q.id)).toEqual([quoted]);
  });

  it('goes with its reply', async () => {
    const gone = await asUser(ben).rpc('delete_reply', { p_reply: quoted });
    expect(gone.error).toBeNull();
    expect(await quotesFor(ana)).toEqual([]);
  });
});
