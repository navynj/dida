import { describe, expect, it } from 'vitest';

import { fallbackCategory, withPick } from '@/features/group/audience';
import { landingHint, resolvePick } from '@/features/group/group-pick';

/**
 * Audience, record by record (H45), revised by H75: a group turned on is on
 * a category at once, so category choice never blocks sharing.
 */
describe('the category a group starts on when turned on (H75)', () => {
  const categories = [
    { id: 'pl-games', name: 'Games' },
    { id: 'pl-food', name: 'Food' },
  ];

  it('is the group category named as my category, whatever its case — nothing remembered from before', () => {
    expect(fallbackCategory(' food', categories)).toBe('pl-food');
  });

  it('else the group’s first category', () => {
    expect(fallbackCategory('Swim', categories)).toBe('pl-games');
    expect(fallbackCategory(null, categories)).toBe('pl-games');
  });

  it('none only when the group has no categories', () => {
    expect(fallbackCategory('Food', [])).toBeNull();
  });
});

describe('switching a group in Audience (0033)', () => {
  const start = [
    { groupId: 'p', groupCategoryId: 'pl-games' },
    { groupId: 'q', groupCategoryId: 'ql' },
  ];

  it('turns a group on at a category, keeping the others', () => {
    expect(withPick([], 'p', 'pl-games')).toEqual([{ groupId: 'p', groupCategoryId: 'pl-games' }]);
    expect(withPick(start, 'r', 'rl')).toEqual([...start, { groupId: 'r', groupCategoryId: 'rl' }]);
  });

  it('moves a group to another of its categories, once', () => {
    expect(withPick(start, 'p', 'pl-notes')).toEqual([
      { groupId: 'q', groupCategoryId: 'ql' },
      { groupId: 'p', groupCategoryId: 'pl-notes' },
    ]);
  });

  it('turns a group off', () => {
    expect(withPick(start, 'p', null)).toEqual([{ groupId: 'q', groupCategoryId: 'ql' }]);
    expect(withPick(start, 'z', null)).toEqual(start);
  });
});

describe('where a pick from a group lands (0033)', () => {
  it('is my group record with nobody together, joint with anyone or Everyone', () => {
    expect(resolvePick('pl-games', [])).toEqual({ kind: 'own', groupCategoryId: 'pl-games' });
    expect(resolvePick('pl-games', ['mina'])).toEqual({
      kind: 'joint',
      groupCategoryId: 'pl-games',
    });
    expect(resolvePick('pl-games', [], true)).toEqual({
      kind: 'joint',
      groupCategoryId: 'pl-games',
    });
  });

  it('says so with no word "category"', () => {
    expect(landingHint('Our Group', [])).toBe('Yours · in Our Group');
    expect(landingHint('Our Group', ['Mina', 'Jae'])).toBe('Together with Mina, Jae');
    expect(landingHint('Our Group', [], true)).toBe('Together with everyone');
  });
});
