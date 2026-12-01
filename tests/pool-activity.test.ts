import { describe, expect, it } from 'vitest';

import { unseenActivity } from '@/lib/queries/pools';

/** Only what may still be new reaches the browser (H86). */
describe('unseen pool activity', () => {
  const items = [
    { poolId: 'p', splashId: 'a', at: '2026-12-01T10:00:00Z' },
    { poolId: 'p', splashId: 'a', at: '2026-12-01T12:00:00Z' },
    { poolId: 'p', splashId: 'b', at: '2026-12-01T09:00:00Z' },
    { poolId: 'q', splashId: 'c', at: '2026-12-01T08:00:00Z' },
  ];

  it('drops what the pool’s visit or the record’s sight covers, keeping the newest per record', () => {
    expect(
      unseenActivity(items, {
        pools: { q: '2026-12-01T09:00:00Z' },
        splashes: { b: '2026-12-01T09:30:00Z' },
      }),
    ).toEqual([{ poolId: 'p', splashId: 'a', at: '2026-12-01T12:00:00Z' }]);
  });

  it('keeps everything with no marks at all', () => {
    expect(unseenActivity(items, { pools: {}, splashes: {} })).toHaveLength(3);
  });
});
