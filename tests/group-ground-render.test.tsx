// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const pushed: string[] = [];
const replaced: string[] = [];
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
  usePathname: () => '/group/p-a',
  useRouter: () => ({
    push: (to: string) => pushed.push(to),
    replace: (to: string) => replaced.push(to),
    refresh: () => {},
    prefetch: () => {},
  }),
}));
vi.mock('@/features/page/actions', () => ({
  setPagePinned: () => Promise.resolve({ ok: true }),
  deletePage: () => Promise.resolve({ ok: true }),
}));
vi.mock('@/features/group/actions', () => ({
  deleteJointPage: () => Promise.resolve({ ok: true }),
  leaveGroup: () => Promise.resolve({ ok: true }),
  removeGroupMember: () => Promise.resolve({ ok: true }),
  transferGroupOwner: () => Promise.resolve({ ok: true }),
  allowBackGroupMember: () => Promise.resolve({ ok: true }),
  saveGroupCategory: () => Promise.resolve({ ok: true }),
  createInvite: () => Promise.resolve({ ok: false, message: 'not in tests' }),
  revokeInvite: () => Promise.resolve({ ok: true }),
}));

import { AUTO_WEIGHTS } from '@/features/month-board/auto-label';
import { InputSheetProvider, useInputSheet } from '@/features/input-sheet/sheet-provider';
import { PeopleProvider } from '@/features/people/people-provider';
import { GroupActivityProvider } from '@/features/group/activity';
import { groupCards, type GroupViewKind } from '@/features/group/group-cards';
import { GroupGround } from '@/features/group/group-ground';
import { GroupIndex } from '@/features/group/group-index';
import { lastGroup, rememberVisit } from '@/features/group/remembered';
import type { Page } from '@/features/page/summary';
import type { MyGroup, GroupNote, GroupView } from '@/lib/queries/groups';
import { written } from './written-on';

const TZ = 'America/Vancouver';
const ME = 'u-me';
const MINA = 'u-mina';
const GONE = 'u-gone';

function page(over: Partial<Page> & { id: string }): Page {
  return written({
    owner_id: ME,
    title: '',
    declared_start: null,
    declared_end: null,
    declared_category_id: null,
    icon: null,
    session_id: null,
    pinned_at: null,
    group_id: null,
    group_category_id: null,
    own_group_id: null,
    joint_invite_all: false,
    is_welcome: false,
    description: null,
    created_by: null,
    type: 'free',
    prompt: null,
    ends_at: null,
    created_at: '2026-10-20T18:00:00.000Z',
    ...over,
  });
}

function note(over: Partial<GroupNote> & { id: string; page_id: string }): GroupNote {
  return written({
    author_id: ME,
    thread_group_id: null,
    body: 'words',
    media: [],
    occurred_on: '2026-10-21',
    occurred_time: null,
    ended_at: null,
    created_at: '2026-10-21T18:00:00.000Z',
    started_at: null,
    ...over,
  });
}

const CATEGORY = (id: string, group: string, name: string, icon: string, position: number) => ({
  id,
  group_id: group,
  name,
  icon,
  description: null,
  position,
});

/** Group A: two current members and one who left keeping theirs; a placed post each, and a joint page with two notes. */
const A: GroupView = {
  group: { id: 'p-a', name: 'Our Group', ownerId: ME },
  members: [
    {
      userId: ME,
      name: 'Yoonji Lee',
      initials: 'YL',
      joinedAt: '2026-10-01',
      former: false,
      timeZone: TZ,
    },
    {
      userId: MINA,
      name: 'Mina',
      initials: 'MI',
      joinedAt: '2026-10-02',
      former: false,
      timeZone: TZ,
    },
    {
      userId: GONE,
      name: 'Gone',
      initials: 'GO',
      joinedAt: '2026-10-03',
      former: true,
      timeZone: TZ,
    },
  ],
  categories: [
    CATEGORY('l-food', 'p-a', 'Food', '🍽️', 0),
    CATEGORY('l-media', 'p-a', 'Media', '🎬', 1),
  ],
  placements: [
    { pageId: 's-mine', groupId: 'p-a', groupCategoryId: 'l-food', shared: true, ownerId: ME },
    { pageId: 's-mina', groupId: 'p-a', groupCategoryId: 'l-food', shared: true, ownerId: MINA },
    { pageId: 's-own', groupId: 'p-a', groupCategoryId: 'l-media', shared: true, ownerId: ME },
  ],
  pages: [
    // Each owns its date (H24): the day its notes used to say.
    page({ id: 's-mine', title: 'Fried egg', declared_start: '2026-10-22' }),
    page({ id: 's-mina', owner_id: MINA, title: 'Hiking', declared_start: '2026-10-21' }),
    page({ id: 's-own', own_group_id: 'p-a', title: 'Just mine', declared_start: '2026-10-21' }),
    page({
      id: 's-joint',
      owner_id: null,
      group_id: 'p-a',
      group_category_id: 'l-media',
      created_by: MINA,
      title: 'Lost Ruins of Arnak',
      icon: '🏛️',
      declared_start: '2026-10-20',
    }),
  ],
  notes: [
    note({ id: 'r-mine', page_id: 's-mine', occurred_on: '2026-10-22' }),
    note({ id: 'r-mina', page_id: 's-mina', author_id: MINA }),
    note({ id: 'r-own', page_id: 's-own' }),
    note({ id: 'r-j1', page_id: 's-joint', author_id: MINA, occurred_on: '2026-10-20' }),
    note({ id: 'r-j2', page_id: 's-joint', author_id: ME, occurred_on: '2026-10-20' }),
  ],
  invites: [],
  // Mina made it with me: someone besides its maker is invited, so it is filled (0033).
  together: { 's-joint': [MINA, ME] },
};

/** Group B: nothing of A's. */
const B: GroupView = {
  group: { id: 'p-b', name: 'Study Crew', ownerId: ME },
  members: [
    {
      userId: ME,
      name: 'Yoonji Lee',
      initials: 'YL',
      joinedAt: '2026-10-05',
      former: false,
      timeZone: TZ,
    },
  ],
  categories: [CATEGORY('l-notes', 'p-b', 'Notes', '📓', 0)],
  placements: [
    { pageId: 's-study', groupId: 'p-b', groupCategoryId: 'l-notes', shared: true, ownerId: ME },
  ],
  pages: [page({ id: 's-study', title: 'Chapter 3' })],
  notes: [note({ id: 'r-study', page_id: 's-study' })],
  invites: [],
};

const GROUPS: MyGroup[] = [
  { id: 'p-a', name: 'Our Group', members: [], latestActivity: null },
  {
    id: 'p-b',
    name: 'Study Crew',
    members: [],
    latestActivity: '2026-10-22T00:00:00Z',
  },
];

/** As the shell provides them: my groups and what is new in each (review). */
const ACTIVITY = GROUPS.flatMap((p) =>
  p.latestActivity ? [{ groupId: p.id, pageId: `s-${p.id}`, at: p.latestActivity }] : [],
);

function ground(view: GroupView) {
  return render(
    <GroupActivityProvider items={ACTIVITY} groups={GROUPS}>
      <InputSheetProvider>
        <GroupGround view={view} me={ME} today="2026-10-23" timeZone={TZ} initialView={startView} />
      </InputSheetProvider>
    </GroupActivityProvider>,
  );
}

/** The view a test's group opens on: a visit opens on the Calendar (review); these choose. */
let startView: GroupViewKind = 'members';
function setView(view: 'category' | 'date' | 'members' | 'board'): void {
  startView = view;
}

beforeEach(() => {
  window.localStorage.clear();
  // A visit opens on the Calendar (review); these read Members unless they choose.
  startView = 'members';
  window.sessionStorage.clear();
  Element.prototype.scrollTo = function scrollTo() {} as Element['scrollTo'];
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      onchange: null,
      dispatchEvent: () => false,
    }),
  });
  pushed.length = 0;
  replaced.length = 0;
});
afterEach(cleanup);

/** The joint page with Everyone on (0033): a band across Members' members (review). */
const everyoneOn = (s: Page): Page => (s.id === 's-joint' ? { ...s, joint_invite_all: true } : s);
const EVERYONE: GroupView = { ...A, pages: A.pages.map(everyoneOn) };

describe('bands across columns are the Members view’s alone (review)', () => {
  it('in Category, draws every record — joint and Everyone too — as one piece in one category', () => {
    setView('category');
    const { container } = ground(EVERYONE);
    expect(container.querySelectorAll('[data-category-band]')).toHaveLength(0);
    for (const piece of container.querySelectorAll('[data-category-piece]')) {
      expect(piece.closest('[data-cell]')!.getAttribute('data-cell')).toBeTruthy();
    }
    expect(container.querySelectorAll('[data-category-piece="s-joint"]')).toHaveLength(1);
  });

  it('in Members, spans an Everyone record across every member’s column', () => {
    setView('members');
    const { container } = ground(EVERYONE);
    const band = container.querySelector<HTMLElement>('[data-category-band="s-joint"]')!;
    const members = EVERYONE.members.filter((m) => !m.former).length;
    expect(band.style.gridColumn).toBe(`span ${members}`);
  });
});

describe('a joint page on the grid (H23)', () => {
  it('with Everyone on, spans Members as one band, never also a piece (review)', () => {
    setView('members');
    const { container } = ground(EVERYONE);
    expect(container.querySelectorAll('[data-category-band="s-joint"]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-category-piece="s-joint"]')).toHaveLength(0);
    // The icon and the title are the page's, on its band.
    expect(container.querySelector('[data-category-band="s-joint"]')!.textContent).toContain('🏛️');
  });

  it('with picked invitees too, is a band across Members, never a piece (review)', () => {
    setView('members');
    const { container } = ground(A);
    expect(container.querySelectorAll('[data-category-band="s-joint"]')).toHaveLength(1);
    expect(container.querySelector('[data-category-piece="s-joint"]')).toBeNull();
  });

  it('hangs "Add your side" from its band in my column while it waits for me', () => {
    setView('members');
    const waiting: GroupView = {
      ...A,
      // Mina wrote; I am picked and have not.
      notes: A.notes.filter((r) => r.id !== 'r-j2'),
      together: { 's-joint': [MINA, ME] },
    };
    // As the shell gives it: who I am.
    const { container } = render(
      <PeopleProvider me={ME} people={{}}>
        <GroupActivityProvider items={ACTIVITY} groups={GROUPS}>
          <InputSheetProvider>
            <GroupGround
              view={waiting}
              me={ME}
              today="2026-10-23"
              timeZone={TZ}
              initialView={startView}
            />
          </InputSheetProvider>
        </GroupActivityProvider>
      </PeopleProvider>,
    );
    const band = container.querySelector('[data-category-band="s-joint"]')!;
    const slot = band.querySelector<HTMLElement>('[data-tape-slot="s-joint"]')!;
    expect(slot).not.toBeNull();
    expect(slot.textContent).toMatch(/Add/);
    // My column is the first (me first): it starts there.
    expect(parseFloat(slot.style.left)).toBeLessThan(20);
    cleanup();
    // Written already: no note.
    expect(ground(A).container.querySelector('[data-tape-slot]')).toBeNull();
  });
  it('never shows anyone else’s pending side: only mine, only while I have not written (H42e)', () => {
    // I wrote; Mina is picked and has not.
    const theirs: GroupView = {
      ...A,
      notes: A.notes.filter((r) => r.id !== 'r-j1'),
      together: { 's-joint': [MINA, ME] },
    };
    for (const kind of ['members', 'category', 'board'] as const) {
      setView(kind);
      const { container } = ground(theirs);
      expect(container.querySelector('[data-tape-slot], [data-board-slot]'), kind).toBeNull();
      expect(container.textContent, kind).not.toMatch(/Add your side/);
      cleanup();
    }
    const card = groupCards(theirs, 'members', ME, TZ).find((c) => c.page.id === 's-joint')!;
    expect(card.waitsForMe).toBe(false);
    expect(card.together).toBe(true);
    expect(Object.keys(card)).not.toContain('awaiting');
  });
  it('shows who wrote on it on its band, each once, with no branches', () => {
    setView('members');
    const { container } = ground(EVERYONE);
    const band = container.querySelector('[data-category-band="s-joint"]')!;
    expect(band.querySelector('[data-board-faces]')).not.toBeNull();
    // Mina and I: no "+n".
    expect(band.textContent).not.toMatch(/\+\d/);
    expect(container.querySelector('[data-branch]')).toBeNull();
  });
  it('shows four faces, then +n', () => {
    setView('members');
    const writers = ['u-1', 'u-2', 'u-3', 'u-4', 'u-5', 'u-6'];
    const crowded: GroupView = {
      ...EVERYONE,
      members: [
        ...EVERYONE.members,
        ...writers.map((userId, at) => ({
          userId,
          name: `P${at}`,
          initials: `P${at}`,
          joinedAt: `2026-10-1${at}`,
          former: false,
          timeZone: TZ,
        })),
      ],
      notes: [
        ...EVERYONE.notes,
        ...writers.map((author_id, at) =>
          note({ id: `r-x${at}`, page_id: 's-joint', author_id, occurred_on: '2026-10-20' }),
        ),
      ],
    };
    const band = ground(crowded).container.querySelector('[data-category-band="s-joint"]')!;
    expect(band.textContent).toContain('+4');
  });
  it('is one row in the List view: icon, title, category chip, then faces; no sub-rows', () => {
    setView('date');
    const { container } = ground(A);
    const rows = container.querySelectorAll('[data-pill="s-joint"]');
    expect(rows).toHaveLength(1);
    const row = rows[0];
    expect(row.textContent).toContain('🏛️');
    expect(row.textContent).toContain('Lost Ruins of Arnak');
    expect(row.textContent).toContain('Media');
    expect(row.querySelectorAll('[data-joint-faces] > :not([data-joint-more])')).toHaveLength(2);
    // The faces come after the category chip; no note count (review: reactions instead).
    expect(row.querySelector('[data-joint-count]')).toBeNull();
    const chip = [...row.querySelectorAll('span')].find(
      (el) => el.className.includes('rounded-full') && el.textContent?.includes('Media'),
    )!;
    const faces = row.querySelector('[data-joint-faces]')!;
    expect(chip.compareDocumentPosition(faces) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.querySelector('[data-joint-sub]')).toBeNull();
    expect(container.querySelector('[data-joint-rows]')).toBeNull();
  });

  it('counts its reactions on its row, and shows none when there are none', () => {
    setView('date');
    const reacted: GroupView = {
      ...A,
      responded: {
        reactions: [
          {
            note_id: 'r-j1',
            user_id: ME,
            emoji: '❤️',
            created_at: '2026-10-21T01:00:00Z',
            thread_group_id: null,
          },
          {
            note_id: 'r-j2',
            user_id: MINA,
            emoji: '🔥',
            created_at: '2026-10-21T02:00:00Z',
            thread_group_id: null,
          },
        ],
        replies: [],
      },
    };
    const { container } = ground(reacted);
    expect(container.querySelector('[data-pill="s-joint"] [data-row-reactions]')!.textContent).toBe(
      '2',
    );
    expect(container.querySelector('[data-pill="s-mine"] [data-row-reactions]')).toBeNull();
  });
  it('comes to the top of the stack from its Date-view row', () => {
    setView('date');
    const { container } = ground(A);
    fireEvent.click(container.querySelector('[data-pill="s-joint"]')!);
    expect(container.querySelector('[data-pill="s-joint"]')!.hasAttribute('data-dived')).toBe(
      false,
    );
  });

  it('is a mark in its group category’s column in the Category view, not a band (review)', () => {
    setView('category');
    const { container } = ground(A);
    expect(container.querySelector('[data-joint-band]')).toBeNull();
    expect(
      container.querySelector('[data-category-piece="s-joint"][data-cell="l-media"]'),
    ).not.toBeNull();
  });

  it('comes to the top of the stack from its band', async () => {
    setView('members');
    const { container } = ground(EVERYONE);
    fireEvent.click(container.querySelector('[data-category-band="s-joint"] [data-board-pick]')!);
    await waitFor(() =>
      expect(
        container
          .querySelector('[data-stack-card][data-slot="0"]')!
          .getAttribute('data-stack-card'),
      ).toBe('s-joint'),
    );
  });
});

describe('Members (H23)', () => {
  it('has a column per current member, me first, never a former member', () => {
    setView('members');
    const { container } = ground(A);
    const headers = [...container.querySelectorAll('[data-category-header]')]
      .map((h) => h.getAttribute('data-category-header'))
      .filter(Boolean);
    expect(headers).toEqual([ME, MINA]);
  });

  it('puts each placed post in its author’s column', () => {
    setView('members');
    const { container } = ground(A);
    expect(
      container.querySelector('[data-category-piece="s-mina"][data-cell="u-mina"]'),
    ).not.toBeNull();
  });
});

describe('switching groups (H23)', () => {
  it('lists my face, then my groups on the strip, the current one ringed, news dotted', () => {
    const { container } = ground(A);
    const strip = container.querySelector('[data-home-foot="phone"] [data-place-strip]')!;
    const order = [...strip.children].map(
      (el) =>
        (el.hasAttribute('data-strip-settings') && 'settings') ||
        (el.hasAttribute('data-strip-home') && 'home') ||
        el.getAttribute('data-strip-group') ||
        (el.hasAttribute('data-strip-new') && 'new'),
    );
    // The order I joined them in, newest first; the `+` closes the strip.
    // No gear on the strip (0059): the header's.
    expect(order).toEqual(['home', 'p-a', 'p-b', 'new']);
    const current = strip.querySelector('[data-strip-group="p-a"]')!;
    expect(current.getAttribute('aria-current')).toBe('page');
    // Selected: a white border, and a group is a rounded square, not a circle.
    expect(current.className).toContain('ring-white');
    expect(current.className).toContain('rounded-lg');
    expect(current.querySelector('[data-place-image]')!.className).not.toContain('opacity-50');
    // Not selected: faded — the image only, so the dot stays full strength.
    const other = strip.querySelector('[data-strip-group="p-b"]')!;
    expect(other.querySelector('[data-place-image]')!.className).toContain('opacity-50');
    expect(other.querySelector('[data-place-image] [data-unseen-dot]')).toBeNull();
    // I am a circle.
    expect(strip.querySelector('[data-strip-home]')!.className).toContain('rounded-full');
    // Something happened in B since a visit that never was: the dot.
    expect(strip.querySelector('[data-strip-group="p-b"] [data-unseen-dot]')).not.toBeNull();
    expect(strip.querySelector('[data-strip-group="p-a"] [data-unseen-dot]')).toBeNull();
    expect(strip.querySelector('[data-strip-group="p-b"]')!.getAttribute('href')).toBe(
      '/group/p-b',
    );
    expect(strip.querySelector('[data-strip-new]')!.getAttribute('href')).toBe('/group/new');
    // A group to be is the groups' rounded square too.
    expect(strip.querySelector('[data-strip-new]')!.className).toContain('rounded-lg');
    // No name dropdown any more: the strip is the way between groups.
    expect(container.querySelector('[data-group-switcher]')).toBeNull();
  });

  it('keeps its order when another group is opened: a place never moves when tapped', () => {
    const order = () =>
      [...document.querySelectorAll('[data-home-foot="phone"] [data-strip-group]')].map((el) =>
        el.getAttribute('data-strip-group'),
      );
    ground(A);
    expect(order()).toEqual(['p-a', 'p-b']);
    cleanup();
    // Opening B (it is now the most recently visited) moves nothing.
    ground(B);
    expect(order()).toEqual(['p-a', 'p-b']);
    expect(
      document
        .querySelector('[data-home-foot="phone"] [data-strip-group="p-b"]')!
        .getAttribute('aria-current'),
    ).toBe('page');
  });

  it('lists the same places in the same order on the wide rail', () => {
    const { container } = ground(A);
    const ids = (slot: string) =>
      [
        ...container.querySelectorAll(
          `[data-home-foot="${slot}"] [data-strip-home], [data-home-foot="${slot}"] [data-strip-group], [data-home-foot="${slot}"] [data-strip-new]`,
        ),
      ].map(
        (el) =>
          el.getAttribute('data-strip-group') ??
          (el.hasAttribute('data-strip-home') ? 'home' : 'new'),
      );
    expect(ids('wide')).toEqual(ids('phone'));
    expect(ids('wide')).toEqual(['home', 'p-a', 'p-b', 'new']);
  });

  it('shows only the other group’s records once switched, in the same view', () => {
    setView('members');
    const first = ground(A).container;
    expect(first.querySelector('[data-category-piece=\"s-mine\"]')).not.toBeNull();
    cleanup();
    const second = ground(B).container;
    expect(second.querySelector('[data-category-piece=\"s-study\"]')).not.toBeNull();
    for (const id of ['s-mine', 's-mina', 's-joint']) {
      expect(second.querySelector(`[data-category-piece="${id}"]`)).toBeNull();
    }
    expect(
      second.querySelector('[data-view-option="members"]')!.getAttribute('aria-selected'),
    ).toBe('true');
  });

  it('opens the last group viewed on this device, after a reload', () => {
    ground(B);
    expect(lastGroup()).toBe('p-b');
    cleanup();
    // A reload: the Group tab asks the device which group to open.
    render(
      <InputSheetProvider>
        <GroupIndex groupIds={['p-a', 'p-b']} />
      </InputSheetProvider>,
    );
    expect(replaced).toEqual(['/group/p-b']);
  });

  it('opens the group joined last when this device remembers none', () => {
    render(
      <InputSheetProvider>
        <GroupIndex groupIds={['p-a', 'p-b']} />
      </InputSheetProvider>,
    );
    expect(replaced).toEqual(['/group/p-a']);
  });

  it('drops a group’s dot once visited', () => {
    rememberVisit('p-b', new Date('2026-10-23T00:00:00Z'));
    const { container } = ground(A);
    expect(
      container.querySelector(
        '[data-home-foot="phone"] [data-strip-group="p-b"] [data-unseen-dot]',
      ),
    ).toBeNull();
  });
});

describe('leaving (H23)', () => {
  it('asks to keep or remove before anything happens', () => {
    // A member leaves; the owner cannot (0063).
    const { container, getByText } = ground({ ...A, group: { ...A.group, ownerId: MINA } });
    // Another member's face opens the members (0059).
    fireEvent.click(container.querySelector('[data-place-face]:not([data-place-face="me"])')!);
    expect(container.ownerDocument.querySelector('[data-former-member]')).not.toBeNull();
    fireEvent.click(getByText('Leave group'));
    expect(getByText('Keep your records in this group?')).toBeTruthy();
    expect(getByText('Keep them')).toBeTruthy();
    expect(getByText('Remove them')).toBeTruthy();
  });
});

describe('the owner (0063)', () => {
  it('removes a current member from the list, after a confirm, and never leaves', () => {
    const { container, getByText, queryByText } = ground(A);
    fireEvent.click(container.querySelector('[data-place-face]:not([data-place-face="me"])')!);
    const doc = container.ownerDocument;
    expect(queryByText('Leave group')).toBeNull();
    // Not on me, not on a former member: on Mina only.
    expect(
      [...doc.querySelectorAll('[data-remove-member]')].map((b) =>
        b.getAttribute('data-remove-member'),
      ),
    ).toEqual([MINA]);
    fireEvent.click(doc.querySelector(`[data-remove-member="${MINA}"]`)!);
    expect(getByText('Remove Mina from Our Group?')).toBeTruthy();
    fireEvent.click(doc.querySelector('[data-remove-confirm]')!);
    expect(doc.querySelector(`[data-member="${MINA}"]`)).toBeNull();
  });

  it('shows Transfer ownership to leave, and Delete only as the one member left', () => {
    window.history.replaceState(null, '', '/group/p-a?settings=advanced');
    const shared = ground({ ...A, removed: [{ userId: 'u-out', name: 'Out' }] });
    const doc = shared.container.ownerDocument;
    expect(doc.querySelector('[data-transfer-owner]')).not.toBeNull();
    expect(doc.querySelector('[data-transfer-to-leave]')).not.toBeNull();
    expect(doc.querySelector('[data-delete-group]')).toBeNull();
    expect(doc.querySelector('[data-delete-group-blocked]')).not.toBeNull();
    expect(doc.querySelector('[data-settings-leave-group]')).toBeNull();
    expect(doc.querySelector('[data-removed="u-out"]')).not.toBeNull();
    fireEvent.click(doc.querySelector('[data-transfer-owner]')!);
    // Only current members other than me are offered.
    expect(
      [...doc.querySelectorAll('[data-transfer-candidate]')].map((b) =>
        b.getAttribute('data-transfer-candidate'),
      ),
    ).toEqual([MINA]);
    window.history.replaceState(null, '', '/');
  });

  it('offers Delete Group to an owner who is the one member left', () => {
    window.history.replaceState(null, '', '/group/p-a?settings=advanced');
    const { container } = ground({ ...A, members: A.members.filter((m) => m.userId !== MINA) });
    window.history.replaceState(null, '', '/');
    expect(container.querySelector('[data-delete-group]')).not.toBeNull();
    expect(container.querySelector('[data-transfer-owner]')).toBeNull();
  });
});

describe('group categories (H23)', () => {
  it('adds categories as rows of Home’s category editor, each empty and ready to type (H42b)', () => {
    // The group's categories are its settings sheet's Group tab (0059).
    window.history.replaceState(null, '', '/group/p-a?settings=group');
    const { container, getByText } = ground(A);
    window.history.replaceState(null, '', '/');
    const doc = container.ownerDocument;
    const editor = doc.querySelector('[data-group-categories-editor]')!;
    const before = editor.querySelectorAll('[data-category-row]').length;
    for (const name of ['Books', 'Walks']) {
      fireEvent.click(getByText('+ Add category'));
      const fields = editor.querySelectorAll<HTMLInputElement>('[aria-label="Category name"]');
      const field = fields[fields.length - 1]!;
      expect(field.value).toBe('');
      fireEvent.change(field, { target: { value: name } });
    }
    const names = [
      ...editor.querySelectorAll<HTMLInputElement>('[aria-label="Category name"]'),
    ].map((f) => f.value);
    expect(names).toHaveLength(before + 2);
    expect(names.slice(-2)).toEqual(['Books', 'Walks']);
  });
});

describe('Just mine in the group (0014)', () => {
  it('is a mark in its group category’s column, never a band', () => {
    setView('category');
    const { container } = ground(A);
    expect(
      container.querySelector('[data-category-piece="s-own"][data-cell="l-media"]'),
    ).not.toBeNull();
    expect(container.querySelector('[data-joint-band="s-own"]')).toBeNull();
  });

  it('is a mark in my column in Members', () => {
    setView('members');
    const { container } = ground(A);
    expect(
      container.querySelector(`[data-category-piece="s-own"][data-cell="${ME}"]`),
    ).not.toBeNull();
  });
});

describe('a diary’s views (review, H78g)', () => {
  it('opens every visit on the Calendar, whatever was viewed before; only the tabs switch views', () => {
    // A view chosen on an earlier visit, as the old build kept it: no longer read.
    window.localStorage.setItem('weming.group-view', 'members');
    const { container } = render(
      <GroupActivityProvider items={ACTIVITY} groups={GROUPS}>
        <InputSheetProvider>
          <GroupGround view={A} me={ME} today="2026-10-23" timeZone={TZ} />
        </InputSheetProvider>
      </GroupActivityProvider>,
    );
    const selected = (): string | null =>
      container
        .querySelector('[data-view-option][aria-selected="true"]')!
        .getAttribute('data-view-option');
    expect(
      [...container.querySelectorAll('[data-view-option]')].map((o) =>
        o.getAttribute('data-view-option'),
      ),
    ).toEqual(['board', 'members', 'category', 'date']);
    // Every visit opens on the Calendar (review).
    expect(selected()).toBe('board');
    expect(container.querySelector('[data-month-board]')).not.toBeNull();
    // The stack stays beside or beneath it, as in the Category view.
    expect(container.querySelector('[data-stack-card]')).not.toBeNull();
    // The diary's own icon is a marker, not a switch (H78g): no button, no
    // tab stop, and a tap changes nothing, on a phone or the desktop rail.
    for (const slot of ['phone', 'wide']) {
      const mark = container.querySelector(`[data-home-foot="${slot}"] [data-group-tab]`)!;
      expect(mark.tagName).toBe('SPAN');
      expect(mark.getAttribute('aria-current')).toBe('page');
      expect(mark.hasAttribute('tabindex')).toBe(false);
      expect(mark.getAttribute('role')).toBeNull();
      fireEvent.click(mark);
      expect(selected()).toBe('board');
    }
    // The tabs are the one way between views.
    fireEvent.click(container.querySelector('[data-view-option="members"]')!);
    expect(selected()).toBe('members');
    // Not kept on the device: the next visit opens on the Calendar again.
    expect(window.localStorage.getItem('weming.group-view')).toBe('members');
  });
});

describe('a group category’s header (review)', () => {
  it('opens its category page, as a category’s header does on Home', () => {
    setView('category');
    const { container } = ground(A);
    const header = container.querySelector('[data-category-header="l-food"]')!;
    expect(header.getAttribute('href')).toBe('/group/p-a/category/l-food');
  });

  it('opens nothing for a member’s column in Members', () => {
    setView('members');
    const { container } = ground(A);
    expect(container.querySelector(`[data-category-header="${MINA}"]`)!.tagName).not.toBe('A');
  });
});

describe('faces (0018)', () => {
  it('writes authors out by name in the Date view, never as initials', () => {
    setView('date');
    const { container } = ground(A);
    const rows = [...container.querySelectorAll('[data-row-author]')].map((a) => a.textContent);
    expect(new Set(rows)).toEqual(new Set(['Yoonji Lee', 'Mina']));
  });

  const PEOPLE = {
    [ME]: { name: 'Yoonji Lee', photo: 'https://signed/me' },
    [MINA]: { name: 'Mina Kim', photo: 'https://signed/mina' },
    [GONE]: { name: 'Gone', photo: null },
  };
  const faces = (view: GroupView) =>
    render(
      <PeopleProvider me={ME} people={PEOPLE}>
        <InputSheetProvider>
          <GroupGround
            view={view}
            me={ME}
            today="2026-10-23"
            timeZone={TZ}
            initialView={startView}
          />
        </InputSheetProvider>
      </PeopleProvider>,
    );
  const srcs = (root: Element | null) =>
    [...(root?.querySelectorAll('img') ?? [])].map((img) => img.getAttribute('src'));

  it('shows each member’s photo in the header, the Members headers and the members sheet', () => {
    setView('members');
    const { container } = faces(A);
    expect(srcs(container.querySelector('[data-place-faces]'))).toEqual([
      'https://signed/me',
      'https://signed/mina',
    ]);
    expect(srcs(container.querySelector(`[data-category-header="${MINA}"]`))).toEqual([
      'https://signed/mina',
    ]);
    // A renamed member reads by their new name.
    expect(container.querySelector(`[data-category-header="${MINA}"]`)!.textContent).toContain(
      'Mina Kim',
    );
    fireEvent.click(container.querySelector(`[data-place-face="${MINA}"]`)!);
    expect(srcs(container.querySelector(`[data-member="${MINA}"]`))).toEqual([
      'https://signed/mina',
    ]);
    // A former member has no photo for me: initials.
    expect(container.querySelector(`[data-member="${GONE}"]`)!.textContent).toContain('GO');
  });

  it('names each author on their column, written out', () => {
    setView('members');
    const { container } = faces(A);
    expect(container.querySelector('[data-category-header="u-mina"]')!.textContent).toContain(
      'Mina Kim',
    );
  });
});

describe('moving a group’s page to another category (0020, review)', () => {
  function Mover({
    id,
    to,
  }: {
    id: string;
    to: { id: string; icon: string; name: string } | null;
  }) {
    const { markEdited, clearEdited } = useInputSheet();
    useEffect(() => {
      if (to) markEdited(id, { title: 'Lost Ruins of Arnak', icon: '🏛️', groupCategory: to });
      else clearEdited(id);
    }, [id, to, markEdited, clearEdited]);
    return null;
  }
  const FOOD = { id: 'l-food', icon: '🍽️', name: 'Food' };
  const moved = (to: typeof FOOD | null) =>
    render(
      <InputSheetProvider>
        <Mover id="s-joint" to={to} />
        <GroupGround view={A} me={ME} today="2026-10-23" timeZone={TZ} initialView={startView} />
      </InputSheetProvider>,
    );

  it('shows the move at once: its mark in the new category, its tag and chip naming it', () => {
    setView('category');
    const { container } = moved(FOOD);
    expect(
      container.querySelector('[data-category-piece="s-joint"][data-cell="l-food"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[data-category-piece="s-joint"][data-cell="l-media"]'),
    ).toBeNull();
  });

  it('goes back where it was when the edit is taken back', () => {
    setView('category');
    const { container, rerender } = moved(FOOD);
    rerender(
      <InputSheetProvider>
        <Mover id="s-joint" to={null} />
        <GroupGround view={A} me={ME} today="2026-10-23" timeZone={TZ} initialView={startView} />
      </InputSheetProvider>,
    );
    expect(
      container.querySelector('[data-category-piece="s-joint"][data-cell="l-media"]'),
    ).not.toBeNull();
  });

  it('names the new category on its Date-view row at once', () => {
    setView('date');
    const { container } = moved(FOOD);
    expect(container.querySelector('[data-pill="s-joint"]')!.textContent).toContain('Food');
  });
});

describe('a conversion shows at once (0022)', () => {
  function Convert({ id, kind }: { id: string; kind: 'joint' | 'own' }) {
    const { markEdited } = useInputSheet();
    useEffect(
      () =>
        markEdited(id, {
          title: 'Fried egg',
          icon: null,
          kind,
          groupCategory: { id: 'l-food', icon: '🍽️', name: 'Food' },
        }),
      [id, kind, markEdited],
    );
    return null;
  }

  it('my placed page made joint is a band across Members at once', () => {
    setView('members');
    const { container } = render(
      <InputSheetProvider>
        <Convert id="s-mine" kind="joint" />
        <GroupGround view={A} me={ME} today="2026-10-23" timeZone={TZ} initialView={startView} />
      </InputSheetProvider>,
    );
    expect(container.querySelector('[data-category-band="s-mine"]')).not.toBeNull();
    expect(container.querySelector('[data-category-piece="s-mine"]')).toBeNull();
  });
  it('a joint page made mine is a mark under my name at once', () => {
    setView('members');
    const { container } = render(
      <InputSheetProvider>
        <Convert id="s-joint" kind="own" />
        <GroupGround view={A} me={ME} today="2026-10-23" timeZone={TZ} initialView={startView} />
      </InputSheetProvider>,
    );
    expect(container.querySelector('[data-joint-band="s-joint"]')).toBeNull();
    expect(
      container.querySelector(`[data-category-piece="s-joint"][data-cell="${ME}"]`),
    ).not.toBeNull();
  });
});

describe('a joint page reads as the group’s at a glance (review)', () => {
  it('draws its label by Auto in the Category view, as a post of one person (H79)', () => {
    setView('category');
    const { container } = ground(A);
    const auto = AUTO_WEIGHTS.map(([style]) => style as string);
    for (const id of ['s-joint', 's-mine']) {
      const piece = container.querySelector(`[data-category-piece="${id}"] [data-board-piece]`)!;
      expect(auto).toContain(piece.getAttribute('data-label'));
    }
  });
  it('is a plain row in the List view, as every other: no pill, no background (review)', () => {
    setView('date');
    const { container } = ground(A);
    const row = container.querySelector('[data-pill="s-joint"]')!;
    expect(row.hasAttribute('data-joint-pill')).toBe(true);
    expect(row.className).not.toMatch(/rounded-full|bg-/);
    const plain = container.querySelector('[data-pill="s-mine"]')!;
    expect(plain.hasAttribute('data-joint-pill')).toBe(false);
    expect(plain.className).not.toMatch(/rounded-full|bg-|border-b/);
  });

  it('groups rows under a date divider: the day and its weekday, then a thin line', () => {
    setView('date');
    const { container } = ground(A);
    const divider = container.querySelector('[data-day-row="2026-10-20"]')!;
    expect(divider.textContent).toContain('20');
    expect(divider.querySelector('[data-day-divider]')!.className).toContain('bg-white/20');
  });
  it('is not marked joint-filled with Everyone off and nobody besides its maker picked (0033)', () => {
    setView('date');
    const { container } = ground({ ...A, together: { 's-joint': [MINA] } });
    const row = container.querySelector('[data-pill="s-joint"]')!;
    expect(row.hasAttribute('data-joint-pill')).toBe(false);
  });
  it('is a pill for my record with someone with it in this group, a plain row without (0035)', () => {
    setView('date');
    const plain = ground(A);
    expect(
      plain.container.querySelector('[data-pill="s-mine"]')!.hasAttribute('data-joint-pill'),
    ).toBe(false);
    plain.unmount();
    const { container } = ground({ ...A, placementTogether: { 's-mine': [MINA] } });
    expect(container.querySelector('[data-pill="s-mine"]')!.hasAttribute('data-joint-pill')).toBe(
      true,
    );
  });

  it('is a pill with Everyone on, even in a group of one (0033)', () => {
    setView('date');
    const { container } = ground({
      ...A,
      pages: A.pages.map((s) => (s.id === 's-joint' ? { ...s, joint_invite_all: true } : s)),
      together: { 's-joint': [MINA] },
    });
    expect(container.querySelector('[data-pill="s-joint"]')!.hasAttribute('data-joint-pill')).toBe(
      true,
    );
  });
});

describe('the joint surface is solid, and the faces’ ring is its colour (review)', () => {
  const SURFACE = 'bg-joint';
  const RING = 'ring-joint';
  const faces = (root: Element) => [
    ...root.querySelectorAll('[data-joint-faces] > :not([data-joint-more])'),
  ];

  it('on the Members band: the Calendar’s band, its faces ringed in the joint colour', () => {
    setView('members');
    const band = ground(EVERYONE).container.querySelector('[data-category-band="s-joint"]')!;
    expect(band.querySelector('[data-board-band]')!.className).toContain('bg-white/20');
    const ringed = [...band.querySelectorAll('[data-board-faces] *')].filter((el) =>
      el.className.toString().includes(RING),
    );
    expect(ringed.length).toBeGreaterThan(0);
  });
  it('on the List view’s row: no surface, its faces ringed in the joint colour', () => {
    setView('date');
    const row = ground(A).container.querySelector('[data-pill="s-joint"]')!;
    expect(row.className).not.toContain(SURFACE);
    expect(faces(row).every((face) => face.className.includes(RING))).toBe(true);
  });
});

describe('a day reads newest first, bands and marks alike (review)', () => {
  // An older post of mine on the joint page's day (Oct 20), written before it.
  const C: GroupView = {
    ...A,
    pages: [
      ...A.pages,
      page({
        id: 's-old',
        title: 'Older',
        declared_start: '2026-10-20',
        created_at: '2026-10-19T18:00:00.000Z',
      }),
    ],
    notes: [
      ...A.notes,
      note({
        id: 'r-old',
        page_id: 's-old',
        occurred_on: '2026-10-20',
        created_at: '2026-10-19T18:00:00.000Z',
      }),
    ],
    placements: [
      ...A.placements,
      { pageId: 's-old', groupId: 'p-a', groupCategoryId: 'l-food', shared: true, ownerId: ME },
    ],
  };

  it('puts the newer band above the older piece of the same day, the date named once', () => {
    setView('members');
    const { container } = ground({ ...C, pages: C.pages.map(everyoneOn) });
    const band = container.querySelector('[data-category-band="s-joint"]')!;
    const older = container.querySelector('[data-category-piece="s-old"]')!;
    expect(band.compareDocumentPosition(older) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Oct 20 is named on the band's rail; the row after it leaves the rail blank.
    expect(container.querySelectorAll('[data-day-row="2026-10-20"]')).toHaveLength(1);
    expect(container.querySelector('[data-day-continued="2026-10-20"]')).not.toBeNull();
  });
});

describe('a joint band on top of the stack reads as the top card does (review)', () => {
  it('bobs once it is the post being read (review)', async () => {
    setView('members');
    const { container } = ground(EVERYONE);
    const tape = () => container.querySelector('[data-category-band="s-joint"] [data-board-tape]')!;
    expect(tape().hasAttribute('data-heading')).toBe(false);
    fireEvent.click(container.querySelector('[data-category-band="s-joint"] [data-board-pick]')!);
    await waitFor(() => expect(tape().hasAttribute('data-heading')).toBe(true));
  });
});

describe('a group drawn with the Calendar’s pieces (review)', () => {
  const ids = (root: Element): string[] => [
    ...[...root.querySelectorAll('[data-category-piece]')].map((el) =>
      el.getAttribute('data-category-piece')!,
    ),
    ...[...root.querySelectorAll('[data-category-band]')].map((el) =>
      el.getAttribute('data-category-band')!,
    ),
  ];

  it('draws every record once in the Category view and in Members, a band once', () => {
    for (const view of ['category', 'members'] as const) {
      setView(view);
      const { container } = ground(EVERYONE);
      const seen = ids(container);
      expect(new Set(seen).size, view).toBe(seen.length);
      expect(seen.sort(), view).toEqual(
        EVERYONE.pages
          .map((s) => s.id)
          .filter((id) => seen.includes(id))
          .sort(),
      );
      expect(seen).toContain('s-joint');
      cleanup();
    }
  });

  it('spans Members with a member’s own record shared here with Everyone on', () => {
    setView('members');
    const open: GroupView = {
      ...A,
      placements: A.placements.map((p) => (p.pageId === 's-mina' ? { ...p, inviteAll: true } : p)),
    };
    const { container } = ground(open);
    expect(container.querySelectorAll('[data-category-band="s-mina"]')).toHaveLength(1);
    expect(container.querySelector('[data-category-piece="s-mina"]')).toBeNull();
    // In the Category view it stays a piece in its group category.
    cleanup();
    setView('category');
    expect(
      ground(open).container.querySelector('[data-category-piece="s-mina"][data-cell="l-food"]'),
    ).not.toBeNull();
  });

  it('keeps a photo hidden by the group’s Category layout off the Category view', () => {
    setView('category');
    const pictured: GroupView = {
      ...A,
      notes: A.notes.map((r) =>
        r.page_id === 's-mine' ? { ...r, media: [`${ME}/a.webp`, `${ME}/b.webp`] } : r,
      ),
      categoryLayouts: { 's-mine': { photos: { [`${ME}/a.webp`]: { hidden: true } } } },
    };
    const { container } = ground(pictured);
    const piece = container.querySelector('[data-category-piece="s-mine"]')!;
    expect(piece.querySelector(`[data-board-photo-card="${ME}/a.webp"]`)).toBeNull();
    expect(piece.querySelector(`[data-board-photo-card="${ME}/b.webp"]`)).not.toBeNull();
  });
});

describe('Members layouts (0047)', () => {
  it('applies a band’s own layout to the band: label across the full width, icon; no wave (H41)', () => {
    setView('members');
    const laidOut: GroupView = {
      ...EVERYONE,
      membersLayouts: {
        's-joint': {
          label: { x: 0.5, y: 1, tilt: 5, fontSize: 14 },
          icon: { size: 2 },
          wave: { on: true },
        },
      },
    };
    const { container } = ground(laidOut);
    const band = container.querySelector('[data-category-band="s-joint"]')!;
    const tape = band.querySelector<HTMLElement>('[data-board-tape]')!;
    const words = band.querySelector<HTMLElement>('[data-board-band]')!;
    // X is a share of the band's full width.
    const half = parseFloat(tape.style.width) / 2;
    expect(words.style.transform).toContain(`translate(${half}px`);
    expect(words.style.transform).toContain('rotate(5deg)');
    expect(words.style.fontSize).toBe('14px');
    expect(band.querySelector<HTMLElement>('[data-band-icon]')!.style.fontSize).toBe('34px');
    expect(band.querySelector('[data-board-wave]')).toBeNull();
  });

  it('draws the Calendar’s and the Category view’s layouts nowhere in Members', () => {
    setView('members');
    const elsewhere: GroupView = {
      ...EVERYONE,
      layouts: { 's-joint': { label: { tilt: 9 } } },
      categoryLayouts: { 's-joint': { label: { tilt: 9 } } },
    };
    const words = ground(elsewhere).container.querySelector<HTMLElement>(
      '[data-category-band="s-joint"] [data-board-band]',
    )!;
    expect(words.style.transform ?? '').not.toContain('rotate(9deg)');
  });
});

describe('whose a record is, in a group (review)', () => {
  const authored = (root: Element) =>
    [...root.querySelectorAll('[data-board-author]')].map((el) =>
      el.closest('[data-board-piece]')!.getAttribute('data-board-piece'),
    );

  it('puts its author’s face after the title in the Category view, mine included; never on a joint record', () => {
    setView('category');
    const { container } = ground(A);
    const ids = authored(container);
    expect(ids).toEqual(expect.arrayContaining(['s-mine', 's-mina']));
    expect(ids).not.toContain('s-joint');
    const face = container.querySelector<HTMLElement>(
      '[data-category-piece="s-mina"] [data-board-author] > *',
    )!;
    expect(['12px', '14px']).toContain(face.style.width);
  });

  it('in the Calendar too', () => {
    setView('board');
    const { container } = ground(A);
    expect(
      container.querySelector('[data-board-piece="s-mina"] [data-board-author]'),
    ).not.toBeNull();
  });

  it('in the List, before the name', () => {
    setView('date');
    const { container } = ground(A);
    const row = container.querySelector('[data-pill="s-mina"]')!;
    const face = row.querySelector('[data-row-author-face]')!;
    expect(face).not.toBeNull();
    expect(
      face.compareDocumentPosition(row.querySelector('[data-row-author]')!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(container.querySelector('[data-pill="s-joint"] [data-row-author-face]')).toBeNull();
  });

  it('never in Members, whose column says who', () => {
    setView('members');
    expect(ground(A).container.querySelector('[data-board-author]')).toBeNull();
  });
});

describe('the header, Home’s in shape (0059)', () => {
  it('is the group, the bell, its members’ faces, the invite, the gear; then the four views', () => {
    const { container } = ground(A);
    const header = container.querySelector('[data-group-header]')!;
    expect(header.querySelector('[data-place-title]')!.textContent).toBe('Our Group');
    const row = header.querySelector('[data-place-header-row]')!;
    const order = [
      ...row.querySelectorAll(
        '[data-notifications-bell], [data-place-face], [data-group-invite], [data-place-settings]',
      ),
    ].map((el) =>
      el.hasAttribute('data-notifications-bell')
        ? 'bell'
        : el.hasAttribute('data-place-face')
          ? 'face'
          : el.hasAttribute('data-group-invite')
            ? 'invite'
            : 'gear',
    );
    expect(order[0]).toBe('bell');
    expect(order.slice(-2)).toEqual(['invite', 'gear']);
    expect(order.filter((o) => o === 'face').length).toBeGreaterThan(0);
    expect(
      [...header.querySelectorAll('[data-place-tabs] [data-view-option]')].map(
        (o) => o.textContent,
      ),
    ).toEqual(['Calendar', 'Members', 'Category', 'List']);
    // No category glyph or settings link beside the views any more.
    expect(
      container.querySelector('[data-manage-group-categories], [data-group-settings]'),
    ).toBeNull();
  });
});
