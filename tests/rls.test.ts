import { describe, expect, it } from 'vitest';

import {
  anonymous,
  asUser,
  JAE,
  JAE_NOTE,
  LOCKED_NOTE,
  MINA,
  UNLOCKED_NOTE,
  YOONJI,
} from './as-user';

/**
 * The leak model is enforced in RLS, not in application code (CLAUDE.md), so
 * these tests query PostgREST as real users and assert on what comes back.
 * Anything provable here is provable for every future feature; anything the
 * client can reach here, it can reach from the browser.
 */

describe('signed out', () => {
  it('reaches nothing at all', async () => {
    const anon = anonymous();

    for (const table of ['notes', 'profiles', 'links', 'my_categories'] as const) {
      const { data } = await anon.from(table).select('*');
      expect(data, table).toEqual([]);
    }
  });
});

/**
 * Link retired (0023): groups are the one way to share, so a link between two
 * people grants nothing. Jae is still linked to Yoonji in the seed and shares
 * no group with anyone: he stands for a former linked friend.
 */
describe('a former linked friend (0023)', () => {
  it('reads none of my notes outside a shared group, locked or not', async () => {
    const { data, error } = await asUser(JAE).from('notes').select('id').eq('author_id', YOONJI);
    expect(error).toBeNull();
    expect(data).toEqual([]);
    for (const id of [UNLOCKED_NOTE, LOCKED_NOTE]) {
      expect((await asUser(JAE).from('notes').select('id').eq('id', id)).data).toEqual([]);
    }
  });

  it('reads none of my pages, nor my profile', async () => {
    expect((await asUser(JAE).from('pages').select('id').eq('owner_id', YOONJI)).data).toEqual([]);
    expect((await asUser(JAE).from('profiles').select('id').eq('id', YOONJI)).data).toEqual([]);
  });

  it('cannot make a new link', async () => {
    const { error } = await asUser(JAE).from('links').insert({ user_a: JAE, user_b: MINA });
    expect(error).not.toBeNull();
  });

  it('still reads the link rows they are part of (kept, granting nothing)', async () => {
    const { data } = await asUser(JAE).from('links').select('user_a, user_b');
    expect(data).toHaveLength(1);
  });

  it('keeps a locked note visible to its author', async () => {
    const { data } = await asUser(YOONJI).from('notes').select('id').eq('id', LOCKED_NOTE);
    expect(data).toHaveLength(1);
  });

  it('shows nothing between people with neither a link nor a group', async () => {
    const { data } = await asUser(MINA).from('notes').select('id').eq('id', JAE_NOTE);
    expect(data).toEqual([]);
  });
});

describe('lock state', () => {
  it('does not expose audience rows to anyone but their author', async () => {
    // Reading the absence of a lock row would be enough to infer the presence
    // of one elsewhere, so routing is private in both directions.
    const { data } = await asUser(JAE).from('note_audience').select('*');

    expect(data).toEqual([]);
  });

  it('exposes audience rows to the author', async () => {
    const { data } = await asUser(YOONJI)
      .from('note_audience')
      .select('*')
      .eq('note_id', LOCKED_NOTE);

    expect(data).toHaveLength(1);
  });
});

describe('the witness signal', () => {
  it('lets the author read the view count', async () => {
    const { data, error } = await asUser(YOONJI)
      .from('note_views')
      .select('*')
      .eq('note_id', UNLOCKED_NOTE);

    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  });

  it('never shows a viewer who else has looked', async () => {
    // A6: the signal is a count, and only the author has it. Not even one's
    // own view row is readable back.
    const { data } = await asUser(MINA).from('note_views').select('*');

    expect(data).toEqual([]);
  });

  // Recording a view of a note seen through a group: groups-rls.test.ts.
  it('refuses a view from someone who cannot see the note (a former link)', async () => {
    const { error } = await asUser(JAE).rpc('record_note_view', { rid: UNLOCKED_NOTE });

    expect(error).not.toBeNull();
  });

  it('refuses a view of a locked note', async () => {
    const { error } = await asUser(MINA).rpc('record_note_view', { rid: LOCKED_NOTE });

    expect(error).not.toBeNull();
  });

  it('does not let an author witness themselves', async () => {
    // A no-op, not an error: opening one's own Note is routine.
    const { error } = await asUser(YOONJI).rpc('record_note_view', { rid: UNLOCKED_NOTE });
    expect(error).toBeNull();

    const { data } = await asUser(YOONJI)
      .from('note_views')
      .select('viewer_id')
      .eq('note_id', UNLOCKED_NOTE);

    expect((data ?? []).map((view) => view.viewer_id)).toEqual([MINA]);
  });

  it('refuses a direct write to the view table', async () => {
    const { error } = await asUser(MINA)
      .from('note_views')
      .insert({ note_id: UNLOCKED_NOTE, viewer_id: MINA });

    expect(error).not.toBeNull();
  });
});

describe('profiles', () => {
  it('is readable by its owner', async () => {
    const { data } = await asUser(YOONJI).from('profiles').select('display_name').eq('id', YOONJI);

    expect(data).toEqual([{ display_name: 'Yoonji' }]);
  });

  it('is not readable by a former link (0023)', async () => {
    const { data } = await asUser(JAE).from('profiles').select('display_name').eq('id', YOONJI);

    expect(data).toEqual([]);
  });

  it('is not readable by a stranger', async () => {
    const { data } = await asUser(MINA).from('profiles').select('display_name').eq('id', JAE);

    expect(data).toEqual([]);
  });
});

describe('write paths', () => {
  it('refuses a note authored as someone else', async () => {
    const { error } = await asUser(MINA).from('notes').insert({
      author_id: YOONJI,
      occurred_on: '2026-01-01',
    });

    expect(error).not.toBeNull();
  });

  it("refuses to delete another author's note", async () => {
    await asUser(MINA).from('notes').delete().eq('id', UNLOCKED_NOTE);

    // Delete of an invisible row is a silent no-op, so assert on the row.
    const { data } = await asUser(YOONJI).from('notes').select('id').eq('id', UNLOCKED_NOTE);
    expect(data).toHaveLength(1);
  });

  it('refuses to link two other people together', async () => {
    const { error } = await asUser(MINA).from('links').insert({ user_a: JAE, user_b: YOONJI });

    expect(error).not.toBeNull();
  });
});
