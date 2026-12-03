import { describe, expect, it } from 'vitest';

import { unseenActivity } from '@/lib/queries/groups';

/** Only what may still be new reaches the browser (H86). */
describe('unseen group activity', () => {
  const items = [
    { groupId: 'p', pageId: 'a', at: '2026-12-01T10:00:00Z' },
    { groupId: 'p', pageId: 'a', at: '2026-12-01T12:00:00Z' },
    { groupId: 'p', pageId: 'b', at: '2026-12-01T09:00:00Z' },
    { groupId: 'q', pageId: 'c', at: '2026-12-01T08:00:00Z' },
  ];

  it('drops what the group’s visit or the record’s sight covers, keeping the newest per record', () => {
    expect(
      unseenActivity(items, {
        groups: { q: '2026-12-01T09:00:00Z' },
        pages: { b: '2026-12-01T09:30:00Z' },
      }),
    ).toEqual([{ groupId: 'p', pageId: 'a', at: '2026-12-01T12:00:00Z' }]);
  });

  it('keeps everything with no marks at all', () => {
    expect(unseenActivity(items, { groups: {}, pages: {} })).toHaveLength(3);
  });
});
