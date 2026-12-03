import { describe, expect, it } from 'vitest';

import { groupCards } from '@/features/group/group-cards';
import { declaredRange, orderBlocks } from '@/features/page/block-day';
import type { Page } from '@/features/page/summary';
import type { GroupNote, GroupView } from '@/lib/queries/groups';

import { written } from './written-on';

/**
 * One order for a post's notes (H42g): the stack card and the detail sheet
 * read them alike, whatever zone each author writes in. Mina is in
 * Vancouver, Jun in Seoul, and they write across midnight, where the clock
 * text and the instant disagree.
 */
const VAN = 'America/Vancouver';
const SEOUL = 'Asia/Seoul';
const MINA = 'u-mina';
const JUN = 'u-jun';

function page(over: Partial<Page> & { id: string }): Page {
  return written({
    owner_id: null,
    title: 'Night',
    declared_start: null,
    declared_end: null,
    declared_category_id: null,
    icon: null,
    session_id: null,
    pinned_at: null,
    group_id: 'p',
    group_category_id: 'l',
    own_group_id: null,
    joint_invite_all: true,
    is_welcome: false,
    description: null,
    created_by: MINA,
    type: 'free',
    prompt: null,
    ends_at: null,
    created_at: '2026-10-21T20:00:00-07:00',
    ...over,
  });
}

/** A note as its author's database row reads: its day is the author's, its time carries their offset. */
function note(
  id: string,
  author: string,
  createdAt: string,
  zone: string,
  occurredOn: string,
): GroupNote {
  return written(
    {
      id,
      page_id: 'joint',
      author_id: author,
      thread_group_id: null,
      body: id,
      media: [],
      occurred_on: occurredOn,
      occurred_time: null,
      ended_at: null,
      created_at: createdAt,
      started_at: null,
    },
    zone,
  );
}

// Absolute order: m1 (06:10Z) < j1 (06:20Z) < m2 (06:40Z) < j2 (07:00Z).
// As clock text, every Vancouver row ("2026-10-21T23…") sorts before every
// Seoul row ("2026-10-22T15…"), and as author-local days Vancouver's 21st
// before Seoul's 22nd: both wrong.
const ROWS = [
  note('j2', JUN, '2026-10-22T16:00:00+09:00', SEOUL, '2026-10-22'),
  note('m2', MINA, '2026-10-21T23:40:00-07:00', VAN, '2026-10-21'),
  note('j1', JUN, '2026-10-22T15:20:00+09:00', SEOUL, '2026-10-22'),
  note('m1', MINA, '2026-10-21T23:10:00-07:00', VAN, '2026-10-21'),
];

function view(of: Page): GroupView {
  return {
    group: { id: 'p', name: 'Night', ownerId: MINA },
    members: [
      {
        userId: MINA,
        name: 'Mina',
        initials: 'MI',
        joinedAt: '2026-10-01',
        former: false,
        timeZone: VAN,
      },
      {
        userId: JUN,
        name: 'Jun',
        initials: 'JU',
        joinedAt: '2026-10-01',
        former: false,
        timeZone: SEOUL,
      },
    ],
    categories: [
      { id: 'l', group_id: 'p', name: 'Days', icon: '🌙', description: null, position: 0 },
    ],
    placements: [],
    pages: [of],
    notes: ROWS,
    invites: [],
    together: { joint: [MINA, JUN] },
  };
}

/** The card's notes, as a viewer in `zone` reads them: the order is not the zone's to change. */
function cardOrder(of: Page, zone: string): string[] {
  const card = groupCards(view(of), 'category', MINA, zone).find((c) => c.page.id === 'joint')!;
  return card.notes.map((r) => r.id);
}

/** The detail sheet's, as group-page orders them. */
function sheetOrder(of: Page): string[] {
  return orderBlocks(ROWS, declaredRange(of)).map((r) => r.id);
}

describe('one order for a post’s notes, across zones (H42g)', () => {
  it('reads a record with no range by when each was written, as instants', () => {
    const plain = page({ id: 'joint' });
    expect(sheetOrder(plain)).toEqual(['m1', 'j1', 'm2', 'j2']);
    for (const zone of [VAN, SEOUL]) expect(cardOrder(plain, zone)).toEqual(sheetOrder(plain));
  });

  it('reads a range record by each note’s day, then by when it was written', () => {
    const range = page({ id: 'joint', declared_start: '2026-10-21', declared_end: '2026-10-22' });
    expect(sheetOrder(range)).toEqual(['m1', 'm2', 'j1', 'j2']);
    for (const zone of [VAN, SEOUL]) expect(cardOrder(range, zone)).toEqual(sheetOrder(range));
  });

  it('breaks an exact tie by id, the same in every list', () => {
    const same = '2026-10-22T06:00:00Z';
    const tied = [
      { id: 'b', occurred_on: null, created_at: same },
      { id: 'a', occurred_on: null, created_at: '2026-10-21T23:00:00-07:00' },
    ];
    expect(orderBlocks(tied, null).map((r) => r.id)).toEqual(['a', 'b']);
    expect(orderBlocks([...tied].reverse(), null).map((r) => r.id)).toEqual(['a', 'b']);
  });
});

describe('a part removed by a hand-over, on the group’s board (0061, H46)', () => {
  it('is nobody’s: no face, no branch, no line on the card, never a side', () => {
    const removed = {
      ...note('gone', MINA, '2026-10-21T23:00:00-07:00', VAN, '2026-10-21'),
      author_id: null,
      note: null,
    };
    const of = page({ id: 'joint' });
    const card = groupCards({ ...view(of), notes: [removed, ...ROWS] }, 'category', MINA, VAN).find(
      (c) => c.page.id === 'joint',
    )!;
    expect(card.writers?.map((w) => w.authorId).sort()).toEqual([JUN, MINA]);
    expect(card.branches?.map((b) => b.id)).not.toContain('gone');
    expect(card.notes.map((r) => r.id)).not.toContain('gone');
    // Members' columns are people: none for nobody.
    const members = groupCards({ ...view(of), notes: [removed, ...ROWS] }, 'members', MINA, VAN);
    const branches = members.flatMap((c) => c.branches ?? []);
    expect(branches.every((b) => b.column === MINA || b.column === JUN)).toBe(true);
  });
});
