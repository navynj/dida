// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const prefetched = vi.hoisted(() => [] as { href: string; kind?: string }[]);
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/',
  useRouter: () => ({
    push: () => {},
    replace: () => {},
    refresh: () => {},
    prefetch: (href: string, options?: { kind?: string }) =>
      prefetched.push({ href, kind: options?.kind }),
  }),
}));

import { GroundFoot } from '@/features/home/ground-foot';
import { GroupActivityProvider } from '@/features/group/activity';
import { rememberVisit } from '@/features/group/remembered';
import type { GroupActivityItem } from '@/features/group/activity-model';
import { rememberSeen } from '@/features/responses/seen';

beforeEach(() => {
  window.localStorage.clear();
  prefetched.length = 0;
});
afterEach(cleanup);

const ACTIVITY: GroupActivityItem[] = [
  { groupId: 'p-a', pageId: 's-1', at: '2026-10-23T10:00:00.000Z' },
];

function foot(items: GroupActivityItem[] = ACTIVITY) {
  return render(
    <GroupActivityProvider
      items={items}
      groups={[
        { id: 'p-a', name: 'Sarang' },
        { id: 'p-b', name: 'Study Crew' },
      ]}
    >
      <GroundFoot here="home" onCompose={() => {}} />
    </GroupActivityProvider>,
  );
}

// The dot rides on the group's own place on the strip (review).
const dot = (root: Element) =>
  root.querySelector('[data-home-foot] [data-strip-group="p-a"] [data-unseen-dot]');

describe('a group’s dot on the strip (review)', () => {
  it('shows when a group has something I have not seen on this device', () => {
    expect(dot(foot().container)).not.toBeNull();
  });

  it('clears the moment I visit that group, and stays off until something newer', () => {
    const { container } = foot();
    act(() => rememberVisit('p-a', new Date('2026-10-23T11:00:00.000Z')));
    expect(dot(container)).toBeNull();
    cleanup();
    // Someone writes after my visit.
    expect(
      dot(foot([{ groupId: 'p-a', pageId: 's-1', at: '2026-10-23T12:00:00.000Z' }]).container),
    ).not.toBeNull();
  });

  it('stays off when no group has anything by anyone else', () => {
    expect(dot(foot([]).container)).toBeNull();
  });

  it('stays off for what I already saw on the record itself, anywhere (H86)', () => {
    // Seen on Home or in the bell after it was written, the group never visited.
    act(() => rememberSeen('s-1', new Date('2026-10-23T11:00:00.000Z')));
    expect(dot(foot().container)).toBeNull();
    cleanup();
    // Something newer on that record lights it again.
    expect(
      dot(foot([{ groupId: 'p-a', pageId: 's-1', at: '2026-10-23T12:00:00.000Z' }]).container),
    ).not.toBeNull();
  });

  it('takes in what the server says I saw on another device (H86)', () => {
    const { container } = render(
      <GroupActivityProvider
        items={ACTIVITY}
        seen={{ pages: {}, groups: { 'p-a': '2026-10-23T11:00:00.000Z' } }}
        groups={[{ id: 'p-a', name: 'Sarang' }]}
      >
        <GroundFoot here="home" onCompose={() => {}} />
      </GroupActivityProvider>,
    );
    expect(dot(container)).toBeNull();
  });
});

describe('a group’s photo on the strip (0024)', () => {
  it('draws the photo in the group’s rounded square; a group without one keeps its letters', () => {
    const { container } = render(
      <GroupActivityProvider
        items={[]}
        groups={[
          { id: 'p-a', name: 'Sarang', photo: 'https://signed/p-a' },
          { id: 'p-b', name: 'Study Crew', photo: null },
        ]}
      >
        <GroundFoot here="home" onCompose={() => {}} />
      </GroupActivityProvider>,
    );
    const a = container.querySelector('[data-home-foot="phone"] [data-strip-group="p-a"]')!;
    expect(a.querySelector('img[data-group-photo]')!.getAttribute('src')).toBe(
      'https://signed/p-a',
    );
    const b = container.querySelector('[data-home-foot="phone"] [data-strip-group="p-b"]')!;
    expect(b.querySelector('img')).toBeNull();
    expect(b.textContent).toBe('ST');
  });
});

// Not every place on sight (2026-10-28: the storm): in full only the two
// I went to last; the rest when the hand reaches for one.
describe('switching places', () => {
  // Past anything the tests above prefetched at the real time.
  let clock = Date.parse('2030-01-01T00:00:00.000Z');
  beforeEach(() => {
    // Each place is prefetched at most once in 30s: a fresh minute per test.
    vi.useFakeTimers({ toFake: ['Date'] });
    clock += 60_000;
    vi.setSystemTime(clock);
  });
  afterEach(() => vi.useRealTimers());

  function strip() {
    return render(
      <GroupActivityProvider
        items={[]}
        groups={[
          { id: 'p-a', name: 'Sarang' },
          { id: 'p-b', name: 'Study Crew' },
          { id: 'p-c', name: 'Swim' },
        ]}
      >
        <GroundFoot here="home" onCompose={() => {}} />
      </GroupActivityProvider>,
    );
  }

  it('prefetches in full only the two places I went to last, never where I am', () => {
    window.localStorage.setItem('weming.recent-places', JSON.stringify(['/group/p-c', '/']));
    strip();
    expect(prefetched).toEqual([
      { href: '/group/p-c', kind: 'full' },
      { href: '/group/p-a', kind: 'full' },
    ]);
  });

  // A prefetch at the press raced the tap's own navigation, and a fast
  // switch left a place that rendered nothing (2026-10-29, e2e/fast-switch).
  it('prefetches nothing when the hand reaches for another place', () => {
    window.localStorage.setItem('weming.recent-places', JSON.stringify(['/group/p-c', '/']));
    const { container } = strip();
    prefetched.length = 0;
    const b = container.querySelector('[data-home-foot] [data-strip-group="p-b"]')!;
    act(() => {
      fireEvent.pointerDown(b);
      fireEvent.touchStart(b, { touches: [{ clientX: 0, clientY: 0 }] });
      fireEvent.mouseEnter(b);
      fireEvent.mouseOver(b);
    });
    expect(prefetched).toEqual([]);
  });
});
