import { describe, expect, it } from 'vitest';

import { threadCount } from '@/features/page/thread-count';

const ME = 'u-me';
const row = (author_id: string | null, thread_group_id: string | null) => ({
  author_id,
  thread_group_id,
});

describe('a group tab’s count on my record (H75)', () => {
  it('counts others’ notes and replies in that group', () => {
    const notes = [row('u-mina', 'p'), row('u-jae', 'q')];
    const replies = [row('u-mina', 'p'), row('u-jae', 'p')] as {
      author_id: string;
      thread_group_id: string | null;
    }[];
    expect(threadCount('p', ME, notes, replies)).toBe(3);
    expect(threadCount('q', ME, notes, replies)).toBe(1);
  });

  it('counts replies alone: a page with only replies is not zero', () => {
    const replies = [{ author_id: 'u-mina', thread_group_id: 'p' }];
    expect(threadCount('p', ME, [], replies)).toBe(1);
  });

  it('leaves out mine, a removed part, and what was said from no group', () => {
    const notes = [row(ME, 'p'), row(null, 'p')];
    const replies = [
      { author_id: ME, thread_group_id: 'p' },
      { author_id: 'u-mina', thread_group_id: null },
    ];
    expect(threadCount('p', ME, notes, replies)).toBe(0);
  });
});
