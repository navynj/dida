import { describe, expect, it } from 'vitest';

import type { GroupScope } from '@/features/group/compose-scope';
import { planFromHome, planFromGroup, type Current } from '@/features/page-sheet/conversion';

/**
 * What the edit sheet does to a record's place (0020, 0033, H45). From a
 * group: its category chips — a joint record or my group record moves among them,
 * my Home record is placed on the one chosen. From Home: my Home record's
 * category, moving no placement. Nothing changes kind anywhere (H45).
 */
const GROUP: GroupScope = {
  groupId: 'p-a',
  groupName: 'Sarang',
  categories: [
    { id: 'pl-word', name: '말씀', icon: '📖' },
    { id: 'pl-thanks', name: '감사', icon: '🥹' },
    { id: 'pl-free', name: 'Free', icon: null },
  ],
  members: [
    { id: 'me', name: 'Yoonji', initials: 'YL' },
    { id: 'u-mina', name: 'Mina', initials: 'MK' },
  ],
};
const mine = (over: Partial<Current> = {}): Current => ({
  kind: 'mine',
  groupCategoryId: null,
  declaredCategoryId: 'church',
  sharedIn: [{ groupId: 'p-a', groupCategoryId: 'pl-word' }],
  ...over,
});
const joint: Current = {
  kind: 'joint',
  groupCategoryId: 'pl-word',
  declaredCategoryId: null,
  sharedIn: [],
};
const own: Current = {
  kind: 'own',
  groupCategoryId: 'pl-free',
  declaredCategoryId: null,
  sharedIn: [],
};

describe('from a group: its category chips', () => {
  it('places my Home record on the chosen group category, keeping its category', () => {
    expect(planFromGroup(mine(), GROUP, 'pl-thanks')).toEqual({
      op: 'set_category',
      myCategoryId: 'church',
      placeOn: 'pl-thanks',
    });
    expect(planFromGroup(mine(), GROUP, 'pl-word')).toEqual({ op: 'none' });
  });

  it('only moves my group record or a joint record among the group categories', () => {
    expect(planFromGroup(own, GROUP, 'pl-word')).toEqual({
      op: 'move_group',
      groupCategoryId: 'pl-word',
    });
    expect(planFromGroup(own, GROUP, 'pl-free')).toEqual({ op: 'none' });
    expect(planFromGroup(joint, GROUP, 'pl-free')).toEqual({
      op: 'move_group',
      groupCategoryId: 'pl-free',
    });
    expect(planFromGroup(joint, GROUP, 'pl-word')).toEqual({ op: 'none' });
  });

  it('does nothing on a category that is not this group’s', () => {
    expect(planFromGroup(mine(), GROUP, 'elsewhere')).toEqual({ op: 'none' });
    expect(planFromGroup(joint, GROUP, 'elsewhere')).toEqual({ op: 'none' });
  });
});

describe('from Home: my Home record’s category', () => {
  it('changes category and moves no placement', () => {
    expect(planFromHome(mine(), 'study')).toEqual({
      op: 'set_category',
      myCategoryId: 'study',
      placeOn: null,
    });
    expect(planFromHome(mine(), 'church')).toEqual({ op: 'none' });
    expect(planFromHome(mine(), null)).toEqual({ op: 'none' });
  });

  it('never converts a group or joint record: Home files them instead (H45)', () => {
    expect(planFromHome(own, 'study')).toEqual({ op: 'none' });
    expect(planFromHome(joint, 'study')).toEqual({ op: 'none' });
  });
});
