import { describe, expect, it } from 'vitest';

import { fallbackCategory } from '@/features/group/audience';
import {
  followHomeCategory,
  NO_SHARE,
  shareCategory,
  shareOff,
  shareOn,
} from '@/features/group/share-draft';

// Two groups: Crew has a Food category, Church has none.
const groups = [
  {
    id: 'crew',
    categories: [
      { id: 'crew-day', name: 'Day' },
      { id: 'crew-food', name: 'Food' },
    ],
  },
  {
    id: 'church',
    categories: [
      { id: 'church-day', name: 'Day' },
      { id: 'church-prayer', name: 'Prayer' },
    ],
  },
];
const categoryOf = (draft: typeof NO_SHARE, groupId: string): string | undefined =>
  draft.picks.find((p) => p.groupId === groupId)?.groupCategoryId;

describe('Share to categories while writing (H75)', () => {
  it('an auto category follows a same-named Home category', () => {
    const on = shareOn(NO_SHARE, 'crew', 'crew-day');
    expect(categoryOf(followHomeCategory(on, 'Food', groups), 'crew')).toBe('crew-food');
    // Case and edge spaces aside.
    expect(categoryOf(followHomeCategory(on, ' food ', groups), 'crew')).toBe('crew-food');
  });

  it('an auto category stays put when the group has no category of that name, never back to its first', () => {
    const on = shareOn(NO_SHARE, 'church', 'church-prayer');
    expect(categoryOf(followHomeCategory(on, 'Food', groups), 'church')).toBe('church-prayer');
    expect(categoryOf(followHomeCategory(on, null, groups), 'church')).toBe('church-prayer');
  });

  it('a manual category never changes with the Home category', () => {
    const picked = shareCategory(shareOn(NO_SHARE, 'crew', 'crew-food'), 'crew', 'crew-day');
    expect(picked.manual).toEqual(['crew']);
    expect(categoryOf(followHomeCategory(picked, 'Food', groups), 'crew')).toBe('crew-day');
    // Others still follow.
    const both = shareOn(picked, 'church', 'church-prayer');
    const moved = followHomeCategory(both, 'Day', groups);
    expect(categoryOf(moved, 'crew')).toBe('crew-day');
    expect(categoryOf(moved, 'church')).toBe('church-day');
  });

  it('turning a group off and on again resets it to auto', () => {
    const picked = shareCategory(shareOn(NO_SHARE, 'crew', 'crew-day'), 'crew', 'crew-day');
    const off = shareOff(picked, 'crew');
    expect(off).toEqual({ picks: [], manual: [] });
    const again = shareOn(off, 'crew', 'crew-day');
    expect(again.manual).toEqual([]);
    expect(categoryOf(followHomeCategory(again, 'Food', groups), 'crew')).toBe('crew-food');
  });

  it('closed and opened again, the draft starts empty and a group turned on is auto again', () => {
    const picked = shareCategory(shareOn(NO_SHARE, 'crew', 'crew-day'), 'crew', 'crew-food');
    expect(picked.manual).toEqual(['crew']);
    // Closing drops the draft; the sheet opens on an empty one.
    const reopened = NO_SHARE;
    expect(reopened).toEqual({ picks: [], manual: [] });
    // Turned on, it starts from my Home category's namesake, never the category picked before.
    const on = shareOn(reopened, 'crew', fallbackCategory('Day', groups[0].categories)!);
    expect(categoryOf(on, 'crew')).toBe('crew-day');
    expect(on.manual).toEqual([]);
    // Auto: it follows the Home category again.
    expect(categoryOf(followHomeCategory(on, 'Food', groups), 'crew')).toBe('crew-food');
  });
});
