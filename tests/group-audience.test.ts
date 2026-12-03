import { describe, expect, it } from 'vitest';

import { audienceLabel } from '@/features/group/audience';
import { chipLabel, type AudienceGroup } from '@/features/group/audience-sheet';

const groups: AudienceGroup[] = [
  {
    id: 'p1',
    name: 'Our Group',
    categories: [
      { id: 'l-trips', name: 'Trips', icon: '🏕' },
      { id: 'l-food', name: 'Food', icon: null },
    ],
  },
  { id: 'p2', name: 'Crew', categories: [{ id: 'l-crew', name: 'Crew', icon: '🎲' }] },
  { id: 'p3', name: 'Study', categories: [] },
];

describe('the Audience chip (H23, 0033)', () => {
  it('says Only me, a group’s name, or N groups — what the placements are', () => {
    expect(audienceLabel([])).toBe('Only me');
    expect(audienceLabel(['Our Group'])).toBe('Our Group');
    expect(audienceLabel(['Our Group', 'Crew'])).toBe('2 groups');
  });

  it('names one group with its category, emoji first when it has one', () => {
    expect(chipLabel([{ groupId: 'p1', groupCategoryId: 'l-trips' }], groups)).toBe(
      'Our Group · 🏕 Trips',
    );
    expect(chipLabel([{ groupId: 'p1', groupCategoryId: 'l-food' }], groups)).toBe(
      'Our Group · Food',
    );
  });

  it('says Only me with none, N groups with several', () => {
    expect(chipLabel([], groups)).toBe('Only me');
    expect(
      chipLabel(
        [
          { groupId: 'p1', groupCategoryId: 'l-trips' },
          { groupId: 'p2', groupCategoryId: 'l-crew' },
        ],
        groups,
      ),
    ).toBe('2 groups');
  });

  it('falls back to the group’s name, or "A group", when the category or group is unknown', () => {
    expect(chipLabel([{ groupId: 'p1', groupCategoryId: 'gone' }], groups)).toBe('Our Group');
    expect(chipLabel([{ groupId: 'gone', groupCategoryId: 'x' }], groups)).toBe('A group');
  });
});
