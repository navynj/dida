import { beforeEach, describe, expect, it } from 'vitest';

import { lastGroup } from '@/features/group/remembered';
import { readMovedKey } from '@/lib/moved-key';

// A .tsx file so the dom project gives it a window and localStorage.

describe('a device key renamed after 0079', () => {
  beforeEach(() => window.localStorage.clear());

  it('is taken over from its old name once, and the old one goes', () => {
    window.localStorage.setItem('old', 'kept');
    expect(readMovedKey('new', 'old')).toBe('kept');
    expect(window.localStorage.getItem('new')).toBe('kept');
    expect(window.localStorage.getItem('old')).toBeNull();
  });

  it('prefers what the new name holds', () => {
    window.localStorage.setItem('old', 'stale');
    window.localStorage.setItem('new', 'fresh');
    expect(readMovedKey('new', 'old')).toBe('fresh');
  });

  it('reads as nothing when neither holds it', () => {
    expect(readMovedKey('new', 'old')).toBeNull();
  });

  it('keeps the group a device opened last across the rename', () => {
    window.localStorage.setItem('weming.last-pool', 'g-1');
    expect(lastGroup()).toBe('g-1');
    expect(window.localStorage.getItem('weming.last-group')).toBe('g-1');
  });
});
