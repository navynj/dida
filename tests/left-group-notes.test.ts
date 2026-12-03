import { describe, expect, it } from 'vitest';

import {
  cardColumn,
  inLeftGroup,
  isOrphanCard,
  categoryOfCard,
  placeCard,
} from '@/features/home/grid';
import type { PageSummary } from '@/features/page/summary';

/** A note shown alone: its page is unreadable, and it has no category (H24 release 2). */
function lone(id: string): PageSummary {
  return {
    id,
    title: '',
    ghostTitle: 'from the trip',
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
    orphan: true,
  } as unknown as PageSummary;
}

describe('a note from a group I left, on Home (0041)', () => {
  it('without its group, has no column at all: uncategorized', () => {
    const card = placeCard(lone('r-1'), '', 'UTC');
    expect(cardColumn(card)).toBeNull();
    expect(isOrphanCard(card, [{ id: 'my-trips' }])).toBe(true);
  });

  it('sits in that group’s column, named "A group you left"', () => {
    const card = inLeftGroup(placeCard(lone('r-1'), '', 'UTC'), 'p-left');
    expect(cardColumn(card)).toBe('group:p-left');
    expect(isOrphanCard(card, [{ id: 'my-trips' }, { id: 'group:p-left' }])).toBe(false);
    expect(categoryOfCard(card, [])).toEqual({ icon: null, name: 'A group you left' });
  });
});
