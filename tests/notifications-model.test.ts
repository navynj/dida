import { describe, expect, it } from 'vitest';

import {
  APP_DEFAULTS,
  effectiveValue,
  NOTIFICATION_TYPES,
  notificationPath,
  notificationText,
  VALUES,
  type NotificationValue,
} from '@/lib/notifications/model';
import { deliver, pushPayload, type PushRow, type Subscription } from '@/lib/notifications/push';

/** Notifications' shared model (H32): resolution, words, URLs, delivery. */

describe('the effective value', () => {
  it('is paused ? off : mine ?? the group default ?? the app default, in every combination', () => {
    for (const type of NOTIFICATION_TYPES) {
      const options: (NotificationValue | null)[] = [null, ...VALUES[type]];
      for (const paused of [false, true]) {
        for (const personal of options) {
          for (const groupDefault of options) {
            const expected = paused ? 'off' : (personal ?? groupDefault ?? APP_DEFAULTS[type]);
            expect(effectiveValue(type, { paused, personal, groupDefault })).toBe(expected);
          }
        }
      }
    }
  });

  it('starts a group on Only when invited, Replies on, Reactions off', () => {
    expect(APP_DEFAULTS).toEqual({ new_post: 'invited', reply: 'on', reaction: 'off' });
  });
});

describe('the words', () => {
  const base = { invited: false, count: 1, actorName: 'Mina', groupName: 'Our Group' };

  it('says who and where, never what', () => {
    expect(notificationText({ ...base, type: 'reply' })).toBe('Mina replied in Our Group');
    expect(notificationText({ ...base, type: 'new_post' })).toBe('Mina posted in Our Group');
    expect(notificationText({ ...base, type: 'reaction' })).toBe('Mina reacted in Our Group');
  });

  it('tells the new owner who handed the group on (0063)', () => {
    expect(notificationText({ ...base, type: 'owner' })).toBe(
      'Mina made you the owner of Our Group',
    );
  });

  it('phrases an invited post as an invite', () => {
    expect(notificationText({ ...base, type: 'new_post', invited: true })).toBe(
      'Mina invited you to add your side in Our Group',
    );
  });

  it('counts reactions folded within the hour', () => {
    expect(notificationText({ ...base, type: 'reaction', count: 3 })).toBe(
      '3 reactions in Our Group, the latest from Mina',
    );
  });

  it('carries a title only when given', () => {
    expect(notificationText({ ...base, type: 'reply', title: 'Tofino' })).toBe(
      'Mina replied on “Tofino” in Our Group',
    );
    expect(notificationText({ ...base, type: 'reply', title: '  ' })).toBe(
      'Mina replied in Our Group',
    );
  });
});

describe('where a notification opens', () => {
  it('opens the record in its group, at the reply, else the block, else the top (H42d)', () => {
    const at = { groupId: 'p', pageId: 's' };
    expect(notificationPath({ ...at, noteId: 'r', replyId: 'y' })).toBe('/group/p/page/s#reply-y');
    expect(notificationPath({ ...at, noteId: 'r', replyId: null })).toBe('/group/p/page/s#block-r');
    expect(notificationPath({ ...at, noteId: null, replyId: null })).toBe('/group/p/page/s');
    // About the group itself (0063): the group.
    expect(notificationPath({ ...at, pageId: null, noteId: null, replyId: null })).toBe('/group/p');
  });
});

describe('the push payload', () => {
  const row: PushRow = {
    id: 'n1',
    type: 'reply',
    group_id: 'p1',
    page_id: 's1',
    note_id: 'r1',
    reply_id: 'y1',
    invited: false,
    count: 1,
  };

  it('carries no title unless the recipient shows titles', () => {
    const plain = pushPayload(row, {
      actorName: 'Mina',
      groupName: 'Our Group',
      title: null,
      unread: 2,
    });
    expect(plain).toEqual({
      title: 'Dida',
      body: 'Mina replied in Our Group',
      // Marked as this push's (H71), the hash kept last.
      url: '/group/p1/page/s1?src=notif&nid=n1#reply-y1',
      tag: 'n1',
      unread: 2,
    });
    expect(JSON.stringify(plain)).not.toContain('Tofino');
    const titled = pushPayload(row, {
      actorName: 'Mina',
      groupName: 'Our Group',
      title: 'Tofino',
      unread: 2,
    });
    expect(titled.body).toBe('Mina replied on “Tofino” in Our Group');
  });

  it('lets a group’s reactions replace one another', () => {
    const reaction = pushPayload(
      { ...row, type: 'reaction', reply_id: null },
      { actorName: 'Mina', groupName: 'Our Group', title: null, unread: 1 },
    );
    expect(reaction.tag).toBe('reaction:p1');
  });
});

describe('delivery', () => {
  const sub = (id: string): Subscription => ({
    id,
    endpoint: `https://push/${id}`,
    p256dh: 'k',
    auth: 'a',
  });
  const payload = pushPayload(
    {
      id: 'n',
      type: 'new_post',
      group_id: 'p',
      page_id: 's',
      note_id: null,
      reply_id: null,
      invited: true,
      count: 1,
    },
    { actorName: 'Mina', groupName: 'Our Group', title: null, unread: 1 },
  );
  const refusal = (statusCode: number) => Object.assign(new Error('refused'), { statusCode });

  it('retries once, then gives up and reports the status', async () => {
    const tries: string[] = [];
    const result = await deliver([sub('a')], payload, async (s) => {
      tries.push(s.id);
      throw refusal(500);
    });
    expect(tries).toEqual(['a', 'a']);
    expect(result).toEqual({ sent: [], gone: [], failed: [{ id: 'a', status: 500 }] });
  });

  it('succeeds on the retry', async () => {
    let first = true;
    const result = await deliver([sub('a')], payload, async () => {
      if (first) {
        first = false;
        throw new Error('network');
      }
    });
    expect(result.sent).toEqual(['a']);
    expect(result.failed).toEqual([]);
  });

  it('marks a 404 or 410 gone, without a retry', async () => {
    const tries: string[] = [];
    const result = await deliver([sub('a'), sub('b'), sub('c')], payload, async (s) => {
      tries.push(s.id);
      if (s.id === 'a') throw refusal(404);
      if (s.id === 'b') throw refusal(410);
    });
    expect(tries.sort()).toEqual(['a', 'b', 'c']);
    expect(result.gone.sort()).toEqual(['a', 'b']);
    expect(result.sent).toEqual(['c']);
  });

  it('sends the payload as JSON, words and URL only', async () => {
    const bodies: string[] = [];
    await deliver([sub('a')], payload, async (_s, body) => {
      bodies.push(body);
    });
    expect(JSON.parse(bodies[0])).toEqual({
      title: 'Dida',
      body: 'Mina invited you to add your side in Our Group',
      url: '/group/p/page/s?src=notif&nid=n',
      tag: 'n',
      unread: 1,
    });
  });
});
