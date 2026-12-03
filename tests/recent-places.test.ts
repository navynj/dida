import { describe, expect, it } from 'vitest';

import { placesToWarm } from '@/features/home/recent-places';

// Only the two places I went to last are prefetched in full (the 2026-10-28
// storm: every place, on every invalidation).
describe('the places the strip prefetches in full', () => {
  const strip = ['/', '/group/a', '/group/b', '/group/c', '/group/d'];

  it('are the two I went to last, never where I am', () => {
    expect(placesToWarm('/group/c', strip, ['/group/c', '/group/a', '/', '/group/d'])).toEqual([
      '/group/a',
      '/',
    ]);
  });

  it('fall back to the strip’s own order while there is no history', () => {
    expect(placesToWarm('/', strip, [])).toEqual(['/group/a', '/group/b']);
  });

  it('skip a place no longer on the strip (a group I left)', () => {
    expect(placesToWarm('/', strip, ['/group/gone', '/group/d'])).toEqual(['/group/d', '/group/a']);
  });
});
