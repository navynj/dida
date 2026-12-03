import { describe, expect, it } from 'vitest';

import { placeCard, withEdits } from '@/features/home/grid';
import { withGroupBadge } from '@/features/group/home-badge';
import type { PageSummary } from '@/features/page/summary';

function summary(id: string): PageSummary {
  return {
    id,
    title: id,
    ghostTitle: null,
    declaredCategoryId: null,
    icon: null,
    categoryIds: [],
    declaredRange: null,
    range: { start: '2026-10-22', end: '2026-10-22' },
    count: 1,
    blocks: [],
    latestCreatedAt: '2026-10-22T18:00:00Z',
    createdAt: '2026-10-22T18:00:00Z',
    pinnedAt: null,
    sessionId: null,
    orphan: false,
  } as unknown as PageSummary;
}

describe('the group badge on Home (H23, H24)', () => {
  it('puts a joint entry I have not filed in its group’s column, with the badge and tag', () => {
    const card = withGroupBadge(placeCard(summary('s-joint'), '', 'UTC'), {
      groupId: 'p-ours',
      groupName: 'Our Group',
      linkedCategory: null,
      groupCategory: { name: 'Games', icon: '🎲' },
    });
    expect(card.column).toBe('group:p-ours');
    expect(card.groups).toEqual(['Our Group']);
    expect(card.origins).toEqual(['Our Group · 🎲 Games']);
    expect(card.href).toBe('/group/p-ours/page/s-joint');
  });

  it('marks a joint entry on Home as joint, so it is drawn as a pill', () => {
    const card = withGroupBadge(placeCard(summary('s-joint'), '', 'UTC'), {
      groupId: 'p-ours',
      groupName: 'Our Group',
      linkedCategory: 'my-media',
      groupCategory: { name: 'Games', icon: '🎲' },
    });
    expect(card.joint).toBe(true);
    expect(
      withGroupBadge(placeCard(summary('s-mine'), '', 'UTC'), undefined).joint,
    ).toBeUndefined();
  });

  it('lends the group category’s emoji to a mark in the group’s column, never leaving it blank', () => {
    const card = withGroupBadge(placeCard(summary('s-joint'), '', 'UTC'), {
      groupId: 'p-ours',
      groupName: 'Our Group',
      linkedCategory: null,
      groupCategory: { name: 'Games', icon: '🎲' },
    });
    expect(card.category).toEqual({ icon: '🎲', name: 'Our Group' });
  });

  it('keeps a joint entry I filed in my category in that category’s column (H45)', () => {
    const card = withGroupBadge(placeCard(summary('s-joint'), '', 'UTC'), {
      groupId: 'p-ours',
      groupName: 'Our Group',
      linkedCategory: 'my-media',
      groupCategory: { name: 'Games', icon: '🎲' },
    });
    expect(card.column).toBe('my-media');
    expect(card.groups).toEqual(['Our Group']);
    // My category names it there, not the group category.
    expect(card.category).toBeUndefined();
  });

  it('leaves my own page shared to a group unbadged', () => {
    const card = withGroupBadge(placeCard(summary('s-mine'), '', 'UTC'), undefined);
    expect(card.groups).toBeUndefined();
    expect(card.href).toBeUndefined();
    expect(card.column).toBeUndefined();
  });
});

describe('my group record kept in my category, on Home (H45)', () => {
  it('leaves its group’s column and badge for the category it now declares, at once', () => {
    const joint = withGroupBadge(placeCard(summary('s-joint'), '', 'UTC'), {
      groupId: 'p-ours',
      groupName: 'Our Group',
      linkedCategory: null,
      groupCategory: { name: 'Games', icon: '🎲' },
    });
    const [mine] = withEdits([joint], {
      's-joint': { title: 's-joint', icon: null, declaredCategoryId: 'my-games', kind: 'mine' },
    });
    expect(mine.column).toBeUndefined();
    expect(mine.groups).toBeUndefined();
    expect(mine.href).toBeUndefined();
    expect(mine.page.declaredCategoryId).toBe('my-games');
  });
});

describe('filing a record on Home (H45)', () => {
  const joint = () =>
    withGroupBadge(placeCard(summary('s-joint'), '', 'UTC'), {
      groupId: 'p-ours',
      groupName: 'Our Group',
      linkedCategory: null,
      groupCategory: { name: 'Games', icon: '🎲' },
    });

  it('moves its mark to my category at once, keeping its badge', () => {
    const [filed] = withEdits([joint()], {
      's-joint': {
        title: 's-joint',
        icon: null,
        homeColumn: { column: 'my-games', category: { icon: '🎮', name: 'Games' } },
      },
    });
    expect(filed.column).toBe('my-games');
    expect(filed.category).toEqual({ icon: '🎮', name: 'Games' });
    expect(filed.groups).toEqual(['Our Group']);
  });

  it('never moves a mark in a group: a filing is Home’s alone', () => {
    const [inGroup] = withEdits(
      [joint()],
      {
        's-joint': {
          title: 's-joint',
          icon: null,
          homeColumn: { column: 'my-games', category: null },
        },
      },
      { home: false },
    );
    expect(inGroup.column).toBe(joint().column);
  });
});
