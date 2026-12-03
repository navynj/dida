// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
  usePathname: () => '/',
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
}));
const pins: [string, boolean][] = [];
const deleted: string[] = [];
vi.mock('@/features/page/actions', () => ({
  setPagePinned: (id: string, pinned: boolean) => {
    pins.push([id, pinned]);
    return Promise.resolve({ ok: true });
  },
  deletePage: (id: string) => {
    deleted.push(id);
    return Promise.resolve({ ok: true });
  },
  // Save on the draft card (H80): held by the test, to answer it.
  dropPage: (input: { id: string; title: string; declaredStart: string }) =>
    new Promise((resolve) => {
      saves.push({ input, resolve });
    }),
  setPageDescription: () => Promise.resolve({ ok: true }),
}));
const saves: {
  input: { id: string; title: string; declaredStart: string };
  resolve: (result: unknown) => void;
}[] = [];
vi.mock('@/features/group/actions', () => ({
  placeNewPage: () => Promise.resolve({ ok: true }),
  createJointPage: () => Promise.resolve({ ok: true }),
  dropOwnGroupPage: () => Promise.resolve({ ok: true }),
}));
vi.mock('@/features/note-sheet/actions', () => ({
  deleteNote: (id: string) => {
    deleted.push(id);
    return Promise.resolve({ ok: true });
  },
}));
const savedCategories: unknown[] = [];
const orders: string[][] = [];
vi.mock('@/features/categories/actions', () => ({
  saveCategory: (category: unknown) => {
    savedCategories.push(category);
    return Promise.resolve({ ok: true });
  },
  reorderCategories: (ids: string[]) => {
    orders.push(ids);
    return Promise.resolve({ ok: true });
  },
  // Settled by the test, so the optimistic state can be observed in flight.
  deleteCategory: (id: string) =>
    new Promise((resolve) => {
      deletes.push({ id, resolve });
    }),
}));
const deletes: { id: string; resolve: (outcome: unknown) => void }[] = [];

import { byNewest, placeCard, type Card } from '@/features/home/grid';
import { HomeGround } from '@/features/home/home-ground';
import { ShellDataProvider } from '@/features/home/shell-data';
import { PeopleProvider } from '@/features/people/people-provider';
import type { HomeView } from '@/features/home/view-toggle';

/** The view a test's Home opens on: a visit opens on the Calendar (review); these choose. */
let homeView: HomeView = 'category';
import { InputSheetProvider, useInputSheet } from '@/features/input-sheet/sheet-provider';
import { SheetHost } from '@/features/input-sheet/sheet-host';
import {
  summarizePage,
  type Page,
  type PageBlock,
  type PageSummary,
} from '@/features/page/summary';
import { DETAIL_TITLE_CLASS } from '@/features/page/page-header';
import type { MyCategory } from '@/lib/queries/profile';
import { written } from './written-on';

const TZ = 'America/Vancouver';
const NOW = new Date('2026-09-25T20:00:00.000Z');
const TODAY = '2026-09-25';

const scrolled: ScrollToOptions[] = [];
beforeEach(() => {
  scrolled.length = 0;
  window.localStorage.clear();
  // A visit opens on the Calendar (review); these read the Category view unless they choose.
  homeView = 'category';
  window.sessionStorage.clear();
  Element.prototype.scrollTo = function scrollTo(
    this: Element,
    options?: ScrollToOptions | number,
  ) {
    if (typeof options === 'object') scrolled.push(options);
  } as Element['scrollTo'];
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
});
afterEach(cleanup);

/** A wide screen, where the top card reads in full (H42f: a phone's is compact). */
function wideScreen(): void {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: query.includes('min-width'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      onchange: null,
      dispatchEvent: () => false,
    }),
  });
}

function category(id: string, name: string, icon: string, position: number): MyCategory {
  return {
    id,
    user_id: 'a1',
    name,
    icon,
    default_mode: 'drop',
    position,
    created_at: '2026-01-01T00:00:00Z',
  };
}
const CATEGORIES = [
  category('c-food', 'Food', '🍜', 0),
  category('c-place', 'Place', '📍', 1),
  category('c-day', 'Day', '🖋', 2),
];

/** A block, carrying the category its post is given here (a block has none of its own, 0042). */
type CategorizedBlock = PageBlock & { category: string };
function block(id: string, day: string, category = 'c-day', note = id): CategorizedBlock {
  return {
    id,
    category: category,
    body: note,
    occurred_on: day,
    occurred_time: null,
    created_at: `${day}T16:00:00.000Z`,
  };
}
/**
 * A post as 0028 leaves it (H24): its range is its blocks' days and its category
 * is theirs — the post owns both, and the blocks take them.
 */
function post(
  id: string,
  title: string,
  blocks: CategorizedBlock[],
  over: Partial<Page> = {},
): PageSummary {
  const days = blocks.flatMap((b) => (b.occurred_on ? [b.occurred_on] : [])).sort();
  const last = days[days.length - 1];
  return summarizePage(
    written({
      id,
      owner_id: 'a1',
      title,
      declared_start: days[0] ?? null,
      declared_end: last && last !== days[0] ? last : null,
      declared_category_id: blocks[0]?.category ?? null,
      session_id: null,
      icon: null,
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
      created_at: '2026-09-01T16:00:00.000Z',
      ...over,
    }),
    blocks,
    TZ,
    NOW,
  );
}

const POSTS = [
  post('late', 'Toy Story 5', [block('l', '2026-09-20', 'c-food')]),
  post('early', 'Arnak', [
    block('e1', '2026-09-03'),
    block('e2', '2026-09-04'),
    block('e3', '2026-09-05'),
  ]),
  post('mid', '', [
    block('m', '2026-09-12', 'c-place', 'coffee went cold while I read the whole thing'),
  ]),
  post('soup', 'Beef Short Rib Soup & Alfa Tea', [block('s', '2026-09-08', 'c-food')]),
  post('aug', 'Whistler', [block('a', '2026-08-17', 'c-place')], {
    pinned_at: '2026-09-01T00:00:00Z',
  }),
];

function Dropper({ page, month }: { page: PageSummary; month: string }) {
  const { markDropped } = useInputSheet();
  useEffect(() => markDropped({ page, month, note: null }), [page, month, markDropped]);
  return null;
}

/** The sheet host lives in the shell; here the provider's state stands in for it. */
function SheetProbe() {
  const { sheet } = useInputSheet();
  return sheet ? <span data-sheet-open={sheet.kind} /> : null;
}

function Deleter({ id }: { id: string }) {
  const { markDeleted } = useInputSheet();
  useEffect(() => markDeleted(id), [id, markDeleted]);
  return null;
}

function cards(posts: PageSummary[]): Card[] {
  return posts
    .map((p) =>
      placeCard(
        p,
        p.ghostTitle ?? '',
        TZ,
        p.blocks.map((_, i) => ({ id: `${p.id}-r${i}`, note: `${p.id} ${i}`, createdAt: '' })),
      ),
    )
    .sort(byNewest);
}

function ground(
  posts = POSTS,
  dropped: PageSummary | null = null,
  deleted: string | null = null,
  categories = CATEGORIES,
  month: string | null = null,
  board: 'stair' | 'flip' = 'stair',
  topParam: string | null = null,
) {
  return render(
    <PeopleProvider me="u-me" people={{ 'u-me': { name: 'Yoonji Lee', photo: null } }}>
      <InputSheetProvider>
        {dropped ? <Dropper page={dropped} month={month ?? '2026-09'} /> : null}
        {deleted ? <Deleter id={deleted} /> : null}
        <SheetProbe />
        <ShellDataProvider
          value={{
            categories,
            compose: { categories, timeZone: TZ, today: TODAY, groups: [], initials: 'YL' },
          }}
        >
          <HomeGround
            initialView={homeView}
            cards={cards(posts)}
            pinned={posts.filter((p) => p.pinnedAt)}
            categories={categories}
            today={TODAY}
            timeZone={TZ}
            initials="YL"
            scrollToMonth={month}
            topParam={topParam}
            board={board}
          />
        </ShellDataProvider>
      </InputSheetProvider>
    </PeopleProvider>,
  );
}

// The Category view draws each post as its board piece (0045): found by its
// category and day, tapped by its pick.
const markIds = (root: Element): (string | null)[] =>
  [...root.querySelectorAll('[data-category-piece]')].map((el) =>
    el.getAttribute('data-category-piece'),
  );
const cellOf = (mark: Element): HTMLElement => mark.closest<HTMLElement>('[data-cell]')!;
const rowOf = (mark: Element): HTMLElement => {
  // A row is the rail cell and the pieces' strip after it.
  let el: Element | null = mark.closest('[data-category-pieces]') ?? cellOf(mark);
  while (el && !el.hasAttribute('data-day-row')) el = el.previousElementSibling;
  return el as HTMLElement;
};
const topCard = (root: Element): HTMLElement =>
  root.querySelector<HTMLElement>('[data-stack-card][data-slot="0"]')!;
/** The pile's strips, newest-turned first (the page-turn board). */
const pile = (root: Element): (string | null)[] =>
  [...root.querySelectorAll('[data-pile-strip][data-pile-slot]')]
    .sort(
      (a, b) => Number(a.getAttribute('data-pile-slot')) - Number(b.getAttribute('data-pile-slot')),
    )
    .map((el) => el.getAttribute('data-pile-strip'));
/** Nothing moving or turning. */
const settled = (root: Element): Promise<void> =>
  waitFor(() => {
    expect(root.querySelector('[data-moving]')).toBeNull();
    expect(root.querySelector('[data-turning]')).toBeNull();
  });
/** A stair's cards, nearest the top first. */
const stair = (root: Element, which: 'up' | 'down'): (string | null)[] =>
  [...root.querySelectorAll(`[data-stack-card][data-stair="${which}"]`)]
    .sort((a, b) => Number(a.getAttribute('data-step')) - Number(b.getAttribute('data-step')))
    .map((el) => el.getAttribute('data-stack-card'));
const scaleOf = (el: Element): number =>
  Number(/scale\(([\d.]+)\)/.exec((el as HTMLElement).style.transform)?.[1] ?? 1);
/** Translucent posts: none since the Category view is drawn with pieces (0045). */
const water = (root: Element): (string | null)[] =>
  [...root.querySelectorAll('[data-category-piece] [data-dived]')].map((el) =>
    el.closest('[data-category-piece]')!.getAttribute('data-category-piece'),
  );
/** The post the stack heads to bobs on the board (0045): one at a time. */
const bobbing = (root: Element): (string | null)[] =>
  [...root.querySelectorAll('[data-category-piece] [data-board-piece][data-heading]')].map((el) =>
    el.getAttribute('data-board-piece'),
  );
/** The ring arrives once the mark has been brought into view. */
const ringed = (root: Element, id: string): Promise<void> =>
  waitFor(() =>
    expect(root.querySelector(`[data-category-piece="${id}"][data-ring]`)).not.toBeNull(),
  );
/** The window reaches every day once the grid has measured where its end is. */
const grown = (root: Element): Promise<void> =>
  waitFor(() => expect(root.querySelector('[data-day-row="2026-08-17"]')).not.toBeNull());
describe('the water ground (H22)', () => {
  it('is the blue ground: the grid above, the diving board below, white carrying content', () => {
    const { container } = ground();
    expect(container.querySelector('[data-home-ground]')!.className).toContain('water-ground');
    const grid = container.querySelector('[data-category-grid]')!;
    const board = container.querySelector('[data-diving-board]')!;
    expect(grid.compareDocumentPosition(board) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    for (const mark of container.querySelectorAll('[data-mark]')) {
      expect(mark.className).toContain('bg-white');
    }
    // No face floats above the categories on Home (review). Settings are the
    // header's gear (0059); the strip has none.
    expect(container.querySelector('[data-avatar-row]')).toBeNull();
    expect(container.querySelector('[data-home-header] [data-place-settings]')).not.toBeNull();
    expect(container.querySelector('[data-strip-settings]')).toBeNull();
  });

  it('titles Home alone: my face is only between the bell and the gear', () => {
    const { container } = ground();
    const row = container.querySelector('[data-home-header] [data-place-header-row]')!;
    const title = row.querySelector('[data-place-title]')!;
    expect(title.textContent).toBe('Home');
    // Only Dida's mark before the title (H78): the face that stood beside it is gone.
    expect(row.firstElementChild?.hasAttribute('data-dida-mark')).toBe(true);
    expect(row.firstElementChild?.nextElementSibling).toBe(title);
    expect(row.querySelectorAll('[data-place-face]')).toHaveLength(1);
    expect(row.querySelector('[data-place-faces] [data-place-face="me"]')).not.toBeNull();
  });
});

describe('the category grid', () => {
  it('places every post exactly once, on its category\u2019s column and its day\u2019s row', async () => {
    const { container } = ground();
    await grown(container);
    const ids = markIds(container);
    expect([...ids].sort()).toEqual(['aug', 'early', 'late', 'mid', 'soup']);
    expect(
      cellOf(container.querySelector('[data-category-piece="late"]')!).getAttribute('data-cell'),
    ).toBe('c-food');
    expect(
      rowOf(container.querySelector('[data-category-piece="late"]')!).getAttribute('data-day-row'),
    ).toBe('2026-09-20');
    // A post sits on the last day of its range (H22): Arnak's third block.
    expect(
      rowOf(container.querySelector('[data-category-piece="early"]')!).getAttribute('data-day-row'),
    ).toBe('2026-09-05');
    expect(
      cellOf(container.querySelector('[data-category-piece="early"]')!).getAttribute('data-cell'),
    ).toBe('c-day');
  });

  it('reads newest day first, names only the days with something, and the month on the first named day', async () => {
    const { container } = ground();
    await grown(container);
    const rows = [...container.querySelectorAll('[data-day-row]')].map((r) =>
      r.getAttribute('data-day-row'),
    );
    // A run of empty days is one short gap, with no date (review).
    expect(rows[0]).toBe('2026-09-25');
    expect(rows[1]).toBe('2026-09-20');
    const gap = container.querySelector('[data-day-row="2026-09-25"]')!;
    expect(gap.getAttribute('data-gap')).toBe('');
    expect(gap.getAttribute('data-day-to')).toBe('2026-09-21');
    expect(gap.textContent).toBe('');
    expect(rows).toContain('2026-08-17');
    const named = [...container.querySelectorAll('[data-day-row][data-labelled]')].map((r) =>
      r.getAttribute('data-day-row'),
    );
    expect(named).toEqual(['2026-09-20', '2026-09-12', '2026-09-08', '2026-09-05', '2026-08-17']);
    expect(container.querySelector('[data-day-row="2026-09-20"]')!.textContent).toContain('SUN');
    const monthLabelled = [...container.querySelectorAll('[data-day-row]')]
      .filter((r) => r.querySelector('[data-month-label]'))
      .map((r) => r.getAttribute('data-day-row'));
    expect(monthLabelled).toEqual(['2026-09-20', '2026-08-17']);
  });

  it('heads each column with its emoji over its name, in category order, a rope down each', () => {
    const { container } = ground();
    const headers = [...container.querySelectorAll('[data-category-header]')];
    expect(headers.map((h) => h.getAttribute('data-category-header'))).toEqual([
      'c-food',
      'c-place',
      'c-day',
    ]);
    expect(headers[0].textContent).toBe('🍜Food');
    // A rope runs beside each category, between it and the next; none at the rail's side (review).
    const strip = container.querySelector('[data-category-pieces="2026-09-20"]')!;
    const ropes = [...strip.querySelectorAll<HTMLElement>('[data-rope]')];
    expect(ropes).toHaveLength(2);
    for (const rope of ropes) expect(parseFloat(rope.style.left)).toBeGreaterThan(0);
  });

  it('renders an empty month as one compressed gap of empty ropes, with no copy', () => {
    const { container, queryByText } = ground([]);
    expect(container.querySelectorAll('[data-day-row]')).toHaveLength(1);
    expect(container.querySelector('[data-day-row][data-gap]')).not.toBeNull();
    expect(container.querySelectorAll('[data-rope]').length).toBeGreaterThan(0);
    expect(container.querySelector('[data-mark]')).toBeNull();
    expect(queryByText(/quiet|fresh page|nothing/i)).toBeNull();
    expect(container.querySelector('[data-diving-board] [data-stack]')).toBeNull();
    expect(container.querySelector('[data-compose]')).not.toBeNull();
  });

  it('stacks two posts on one category and day within the row', () => {
    const twin = post('twin', 'Second soup', [block('t', '2026-09-08', 'c-food')]);
    const { container } = ground([...POSTS, twin]);
    const soup = container.querySelector('[data-category-piece="soup"]')!;
    const row = soup.closest('[data-category-pieces]')!;
    const inFood = [...row.querySelectorAll('[data-category-piece][data-cell="c-food"]')];
    expect(inFood.map((p) => p.getAttribute('data-category-piece')).sort()).toEqual([
      'soup',
      'twin',
    ]);
  });

  it('places a post by its declared category over the category its blocks took', () => {
    const declared = post('decl', 'Declared', [block('d', '2026-09-10', 'c-day')], {
      declared_category_id: 'c-place',
    });
    const { container } = ground([declared]);
    expect(
      cellOf(container.querySelector('[data-category-piece="decl"]')!).getAttribute('data-cell'),
    ).toBe('c-place');
  });

  it('gives a post on no category of mine one unlabelled column at the end, only when any', () => {
    const { container: plain } = ground();
    expect(plain.querySelector('[data-category-header=""]')).toBeNull();
    const stray = post('stray', 'Stray', [block('x', '2026-09-09', 'c-gone')]);
    const { container } = ground([stray]);
    expect(container.querySelector('[data-category-header=""]')).not.toBeNull();
    expect(
      cellOf(container.querySelector('[data-category-piece="stray"]')!).getAttribute('data-cell'),
    ).toBe('');
  });

  // Unmeasured in jsdom, the grid is a phone's: four share it, a fifth scrolls (review).
  it('shares a phone’s width among four categories or fewer, and scrolls the columns from the fifth', () => {
    const four = Array.from({ length: 4 }, (_, i) => category(`l${i}`, `Category ${i}`, '🌊', i));
    const { container: even } = ground([], null, null, four);
    const grid = even.querySelector<HTMLElement>('[data-category-grid]')!;
    expect(grid.getAttribute('data-columns')).toBe('even');
    expect(grid.querySelector<HTMLElement>('[data-grid]')!.style.gridTemplateColumns).toContain(
      'repeat(4, minmax(0, 1fr))',
    );
    cleanup();
    const five = [...four, category('l4', 'Category 4', '🌊', 4)];
    const { container: fixed } = ground([], null, null, five);
    const wide = fixed.querySelector<HTMLElement>('[data-category-grid]')!;
    expect(wide.getAttribute('data-columns')).toBe('fixed');
    // Unmeasured in jsdom, a column falls back to its fixed width.
    expect(wide.querySelector<HTMLElement>('[data-grid]')!.style.gridTemplateColumns).toContain(
      'repeat(5, 56px)',
    );
    // One axis per scroller: the outer moves only up and down with the header
    // bar sticky at its top; the inner moves only sideways, the rail sticky
    // at its left.
    expect(wide.className).toContain('overflow-x-hidden');
    expect(wide.className).toContain('overflow-y-auto');
    const across = wide.querySelector<HTMLElement>('[data-x-scroller]')!;
    expect(across.className).toContain('overflow-x-auto');
    expect(across.className).toContain('overflow-y-hidden');
    expect(across.querySelector('[data-day-row]')!.className).toContain('sticky left-0');
    expect(wide.querySelector('[data-grid-header]')!.className).toContain('sticky top-0');
    expect(across.querySelector('[data-category-header]')).toBeNull();
    // The header bar follows the columns sideways.
    across.scrollLeft = 40;
    fireEvent.scroll(across);
    expect(wide.querySelector<HTMLElement>('[data-grid-head]')!.style.transform).toBe(
      'translateX(-40px)',
    );
  });

  it('writes the short title under each mark, at six categories and at eight', () => {
    const five = [
      ...CATEGORIES,
      category('l3', 'Category 3', '🌊', 3),
      category('l4', 'Category 4', '🌊', 4),
    ];
    const { container } = ground(POSTS, null, null, five);
    // Its title is its label's words (0045).
    const title = container.querySelector<HTMLElement>(
      '[data-category-piece="late"] [data-board-text]',
    )!;
    expect(title.textContent).toContain('Toy Story 5');
    cleanup();
    const eight = [...five, ...[5, 6, 7].map((i) => category(`l${i}`, `Category ${i}`, '🌊', i))];
    const { container: fixed } = ground(POSTS, null, null, eight);
    expect(fixed.querySelector('[data-category-grid]')!.getAttribute('data-columns')).toBe('fixed');
    expect(
      fixed.querySelector('[data-category-piece="late"] [data-board-text]')!.textContent,
    ).toContain('Toy Story 5');
  });

  it('links each category header to its category page', () => {
    const { container } = ground();
    expect(container.querySelector('[data-category-header="c-food"]')!.getAttribute('href')).toBe(
      '/category/c-food',
    );
    expect(container.querySelector('[data-category-detail]')).toBeNull();
  });

  it('keeps my categories in the settings sheet’s Home tab (0059), and the new-category sheet on the +', () => {
    window.history.replaceState(null, '', '/?settings=home');
    const { container, getByLabelText, getByRole } = ground();
    expect(
      container.querySelector(
        '[data-settings-sheet="home"] ~ * [data-categories-editor], [data-settings-panel="home"] [data-categories-editor]',
      ),
    ).not.toBeNull();
    expect(container.querySelector('[data-manage-categories]')).toBeNull();
    window.history.replaceState(null, '', '/');
    cleanup();
    const again = ground();
    fireEvent.click(again.getByLabelText('New category'));
    expect(again.getByRole('dialog', { name: 'New category' })).toBeTruthy();
    void getByLabelText;
    void getByRole;
  });
});

describe('the diving board, a staircase', () => {
  it('reads the newest post as the top card, with its mark ringed on first render', async () => {
    const { container } = ground();
    expect(topCard(container).getAttribute('data-stack-card')).toBe('late');
    expect(topCard(container).getAttribute('data-stair')).toBe('top');
    await ringed(container, 'late');
    // The ring is the Calendar's bob on the post being read (0045).
    expect(bobbing(container)).toEqual(['late']);
  });

  it('steps the unread cards down below the top, each smaller by 0.94, three at most; no strip, no chevron', () => {
    const { container } = ground();
    expect(stair(container, 'down')).toEqual(['mid', 'soup', 'early']);
    expect(stair(container, 'up')).toEqual([]);
    const scales = stair(container, 'down').map((id) =>
      scaleOf(container.querySelector(`[data-stack-card="${id}"]`)!),
    );
    expect(scales[0]).toBeCloseTo(0.94, 3);
    expect(scales[1]).toBeCloseTo(0.94 ** 2, 3);
    expect(scales[2]).toBeCloseTo(0.94 ** 3, 3);
    expect(scaleOf(topCard(container))).toBe(1);
    const behind = container.querySelector('[data-stack-card="mid"]')!;
    expect(behind.textContent).toContain('📍');
    expect(behind.textContent).toContain('coffee went cold');
    expect(container.querySelector('[data-surfaced]')).toBeNull();
    expect(container.querySelector('[data-tab]')).toBeNull();
    expect(pile(container)).toEqual([]);
  });

  it('reads the top card on a wide screen: the title at the detail title size, then the date, the chip, the initials and the body', () => {
    wideScreen();
    const { container } = ground();
    const card = topCard(container);
    expect(card.querySelector('[data-card-title]')!.className).toContain(DETAIL_TITLE_CLASS);
    expect(card.querySelector('[data-card-date]')!.textContent).toBe('Sep 20 (SUN)');
    expect(card.textContent).toContain('Food');
    expect(card.textContent).toContain('🍜');
    expect(card.textContent).toContain('Toy Story 5');
    expect(card.textContent).toContain('YL');
    expect(card.querySelector('[data-card-link]')!.getAttribute('href')).toBe('/page/late');
    const behind = container.querySelector('[data-stack-card="mid"] [data-card-title]')!;
    expect(behind.className).not.toContain('text-3xl');
  });

  it('reads the top card on a phone as the page’s rows, then the first lines under the fade (H42f, H80)', () => {
    const { container } = ground();
    const card = topCard(container);
    expect(card.querySelector('[data-card-compact]')).not.toBeNull();
    // The page's skeleton (H80, tenth and eleventh passes): date, title, then
    // the notes; my own page of mine alone has no meta row on a phone.
    const compact = card.querySelector('[data-card-compact]')!;
    expect(
      [...compact.children]
        .map((el) =>
          ['data-card-date-row', 'data-card-title', 'data-card-meta-row', 'data-card-body'].find(
            (a) => el.hasAttribute(a),
          ),
        )
        .filter(Boolean),
    ).toEqual(['data-card-date-row', 'data-card-title', 'data-card-body']);
    expect(card.querySelector('[data-card-title]')!.textContent).toContain('Toy Story 5');
    // The post's words, as the fixture's block carries them.
    expect(card.querySelector('[data-card-preview-text]')!.textContent).toBe('late 0');
    // No thread or replies: the first lines alone.
    expect(card.querySelector('[data-note-thread]')).toBeNull();
    const body = card.querySelector('[data-card-body]')!;
    expect(body.className).toContain('flex-1');
    expect(body.className).toContain('overflow-hidden');
    expect(body.querySelector('[data-card-fade]')).not.toBeNull();
    expect(card.querySelector('[data-card-link]')!.getAttribute('href')).toBe('/page/late');
    // The peeking cards keep their one title line.
    const behind = container.querySelector('[data-stack-card="mid"]')!;
    expect(behind.querySelector('[data-card-title]')).not.toBeNull();
    expect(behind.querySelector('[data-card-preview], [data-card-compact]')).toBeNull();
  });

  it('flips forward from a tap on the first lower card: the top goes up one step, the ring moves', async () => {
    const { container } = ground();
    fireEvent.click(container.querySelector('[data-step-card="mid"]')!);
    await settled(container);
    expect(topCard(container).getAttribute('data-stack-card')).toBe('mid');
    expect(stair(container, 'up')).toEqual(['late']);
    expect(stair(container, 'down')).toEqual(['soup', 'early', 'aug']);
    // Drawn with pieces, nothing is translucent (0045).
    expect(water(container)).not.toContain('mid');
    await ringed(container, 'mid');
    expect(container.querySelectorAll('[data-ring]')).toHaveLength(1);
  });

  it('flips back from a tap on the upper card: the upper stair empties', async () => {
    const { container } = ground();
    fireEvent.click(container.querySelector('[data-step-card="mid"]')!);
    await settled(container);
    fireEvent.click(container.querySelector('[data-step-card="late"]')!);
    await settled(container);
    expect(topCard(container).getAttribute('data-stack-card')).toBe('late');
    expect(stair(container, 'up')).toEqual([]);
    expect(water(container)).not.toContain('late');
    await ringed(container, 'late');
  });

  it('brings up the next card on a tap anywhere in the lower stair, the bands being too thin to aim at', async () => {
    const { container } = ground();
    fireEvent.click(container.querySelector('[data-step-card="early"]')!);
    await settled(container);
    expect(topCard(container).getAttribute('data-stack-card')).toBe('mid');
    expect(stair(container, 'up')).toEqual(['late']);
  });

  it('brings a deeper card up from its mark, one read card above and the rest at their marks', async () => {
    const { container } = ground();
    fireEvent.click(container.querySelector('[data-board-pick=\"soup\"]')!);
    await settled(container);
    expect(topCard(container).getAttribute('data-stack-card')).toBe('soup');
    expect(stair(container, 'up')).toEqual(['mid']);
    expect(water(container)).not.toContain('soup');
  });

  it('brings a tapped mark\u2019s card to the top with the same motion, read cards above it', async () => {
    const { container } = ground();
    await grown(container);
    fireEvent.click(container.querySelector('[data-board-pick=\"aug\"]')!);
    await settled(container);
    expect(topCard(container).getAttribute('data-stack-card')).toBe('aug');
    expect(stair(container, 'up')).toEqual(['early']);
    expect(water(container)).toHaveLength(0);
    expect(water(container)).not.toContain('aug');
    await ringed(container, 'aug');
    fireEvent.click(container.querySelector('[data-board-pick=\"mid\"]')!);
    await settled(container);
    expect(topCard(container).getAttribute('data-stack-card')).toBe('mid');
    expect(stair(container, 'up')).toEqual(['late']);
  });

  it('offers open, pin and delete from the top card\u2019s menu; pin shows on the bar at once', async () => {
    pins.length = 0;
    const { container, getByRole } = ground(POSTS.filter((p) => !p.pinnedAt));
    expect(container.querySelector('[data-pinned-cards]')).toBeNull();
    fireEvent.click(topCard(container).querySelector('[data-card-menu-button]')!);
    const menu = container.querySelector('[data-card-menu]')!;
    expect(menu.querySelector('a[href="/page/late"]')!.textContent).toBe('Open');
    fireEvent.click(getByRole('menuitem', { name: 'Pin' }));
    await waitFor(() =>
      expect(container.querySelector('[data-pinned-card="late"]')).not.toBeNull(),
    );
    await waitFor(() => expect(pins).toEqual([['late', true]]));
  });

  it('deletes from the top card\u2019s menu behind a confirm: gone from the board and the grid at once', async () => {
    deleted.length = 0;
    const { container, getByRole, getByText } = ground();
    fireEvent.click(topCard(container).querySelector('[data-card-menu-button]')!);
    fireEvent.click(getByRole('menuitem', { name: 'Delete' }));
    expect(container.querySelector('[data-card-delete-confirm]')!.textContent).toContain(
      'Deletes the page and its 1 block.',
    );
    fireEvent.click(getByText('Delete', { selector: '[data-card-delete-confirm] button' }));
    await waitFor(() => expect(container.querySelector('[data-category-piece="late"]')).toBeNull());
    expect(container.querySelector('[data-stack-card="late"]')).toBeNull();
    expect(topCard(container).getAttribute('data-stack-card')).toBe('mid');
    await waitFor(() => expect(deleted).toEqual(['late']));
  });

  it('opens a draft card on the stack from the compose disc on a wide screen: white, a blue plus; no sheet, no nav (H80)', () => {
    wideScreen();
    const { container } = ground();
    expect(container.querySelector('[data-drop-bar]')).toBeNull();
    expect(container.querySelector('[data-ground-nav]')).toBeNull();
    expect(container.querySelector('[data-stack] [data-compose]')).toBeNull();
    const compose = container.querySelector('[data-board-column] [data-compose]')!;
    expect(compose.className).toContain('bg-white');
    expect(compose.className).toContain('text-main-900');
    fireEvent.click(compose);
    expect(container.querySelector('[data-sheet-open]')).toBeNull();
    expect(container.querySelector('[data-stack] [data-draft-card]')).not.toBeNull();
  });

  it('opens the composer sheet on a phone instead, and seats no draft on the stack (H80)', () => {
    const { container } = ground();
    fireEvent.click(container.querySelector('[data-board-column] [data-compose]')!);
    expect(container.querySelector('[data-sheet-open]')).not.toBeNull();
    expect(container.querySelector('[data-draft-card]')).toBeNull();
    expect(container.querySelector('[data-stack] [data-writing]')).toBeNull();
  });

  it('keeps its height whatever is on top, so the grid never moves', async () => {
    const { container } = ground();
    const stack = container.querySelector<HTMLElement>('[data-stack]')!;
    const height = stack.style.height;
    fireEvent.click(container.querySelector('[data-step-card="soup"]')!);
    await settled(container);
    expect(stack.style.height).toBe(height);
  });

  it('turns pages onto a pile instead when the page-turn board is chosen', async () => {
    const { container } = ground(POSTS, null, null, CATEGORIES, null, 'flip');
    expect(container.querySelector('[data-board="flip"]')).not.toBeNull();
    fireEvent.click(container.querySelector('[data-board-pick=\"mid\"]')!);
    await settled(container);
    expect(topCard(container).getAttribute('data-stack-card')).toBe('mid');
    expect(pile(container)).toEqual(['late']);
    await ringed(container, 'mid');
  });
});

describe('the stair under a finger (touch)', () => {
  const touch = { pointerId: 1, isPrimary: true, pointerType: 'touch', button: 0 } as const;
  /** A finger on the element, dragged by `dy` in a few frames, and lifted. */
  async function swipe(el: Element, dy: number): Promise<void> {
    fireEvent.pointerDown(el, { ...touch, clientX: 200, clientY: 600 });
    for (let k = 1; k <= 8; k += 1) {
      fireEvent.pointerMove(window, { ...touch, clientX: 200, clientY: 600 + (dy * k) / 8 });
      await new Promise((r) => setTimeout(r, 16));
    }
    fireEvent.pointerUp(window, { ...touch, clientX: 200, clientY: 600 + dy });
  }

  it('flips forward on a tap of the first lower card', async () => {
    const { container } = ground();
    const step = container.querySelector('[data-step-card="mid"]')!;
    fireEvent.pointerDown(step, { ...touch, clientX: 200, clientY: 700 });
    fireEvent.pointerUp(step, { ...touch, clientX: 200, clientY: 700 });
    fireEvent.click(step);
    await settled(container);
    expect(topCard(container).getAttribute('data-stack-card')).toBe('mid');
  });

  it('flips forward on a swipe up and back on a swipe down, and keeps answering after', async () => {
    const { container } = ground();
    await swipe(topCard(container), -160);
    await settled(container);
    expect(topCard(container).getAttribute('data-stack-card')).toBe('mid');
    // The second gesture is the one that went dead (review): the stack must
    // have settled, not stayed in flight.
    expect(container.querySelector('[data-moving]')).toBeNull();
    await swipe(topCard(container), 160);
    await settled(container);
    expect(topCard(container).getAttribute('data-stack-card')).toBe('late');
    await swipe(topCard(container), -160);
    await settled(container);
    expect(topCard(container).getAttribute('data-stack-card')).toBe('mid');
    fireEvent.click(container.querySelector('[data-step-card="soup"]')!);
    await settled(container);
    expect(topCard(container).getAttribute('data-stack-card')).toBe('soup');
  });

  it('springs back on a short swipe, and ignores a drag that starts across the stair', async () => {
    const { container } = ground();
    await swipe(topCard(container), -30);
    await settled(container);
    expect(topCard(container).getAttribute('data-stack-card')).toBe('late');
    const el = topCard(container);
    fireEvent.pointerDown(el, { ...touch, clientX: 100, clientY: 600 });
    for (let k = 1; k <= 8; k += 1) {
      fireEvent.pointerMove(window, { ...touch, clientX: 100 + k * 25, clientY: 600 - k * 4 });
      await new Promise((r) => setTimeout(r, 16));
    }
    fireEvent.pointerUp(window, { ...touch, clientX: 300, clientY: 568 });
    await settled(container);
    expect(topCard(container).getAttribute('data-stack-card')).toBe('late');
  });
});

describe('the staircase on a wide screen', () => {
  const wide = (): void => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: (query: string) => ({
        matches: query.includes('min-width'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        onchange: null,
        dispatchEvent: () => false,
      }),
    });
  };

  it('runs up and down as on a phone, the column’s height going to the top card (review)', async () => {
    wide();
    const { container } = ground();
    expect(container.querySelector('[data-stack]')!.getAttribute('data-axis')).toBe('y');
    fireEvent.click(container.querySelector('[data-step-card="mid"]')!);
    await settled(container);
    expect(container.querySelector('[data-stack-card="late"]')!.getAttribute('data-stair')).toBe(
      'up',
    );
    // No spines: the sideways stair is off.
    expect(container.querySelector('[data-card-spine]')).toBeNull();
  });

  it('brings the clicked step\u2019s own card to the top', async () => {
    wide();
    const { container } = ground();
    fireEvent.click(container.querySelector('[data-step-card="mid"]')!);
    await settled(container);
    expect(topCard(container).getAttribute('data-stack-card')).toBe('mid');
  });

  it('flips with the arrow keys when the stack has focus', async () => {
    wide();
    const { container } = ground();
    const stack = container.querySelector('[data-stack]')!;
    fireEvent.keyDown(stack, { key: 'ArrowRight' });
    await settled(container);
    expect(topCard(container).getAttribute('data-stack-card')).toBe('mid');
    fireEvent.keyDown(stack, { key: 'ArrowLeft' });
    await settled(container);
    expect(topCard(container).getAttribute('data-stack-card')).toBe('late');
  });

  it('flips with the up and down arrows too, as the stair now runs', async () => {
    wide();
    const { container } = ground();
    const stack = container.querySelector('[data-stack]')!;
    fireEvent.keyDown(stack, { key: 'ArrowDown' });
    await settled(container);
    expect(topCard(container).getAttribute('data-stack-card')).toBe('mid');
    fireEvent.keyDown(stack, { key: 'ArrowUp' });
    await settled(container);
    expect(topCard(container).getAttribute('data-stack-card')).toBe('late');
  });
});

describe('the post just dropped', () => {
  it('is on the grid at once with the ring, and lands on top of the stack', async () => {
    const fresh = post('fresh', 'Just dropped', [block('f', '2026-09-25', 'c-place')]);
    const { container } = ground(POSTS, fresh);
    expect(
      cellOf(container.querySelector('[data-category-piece="fresh"]')!).getAttribute('data-cell'),
    ).toBe('c-place');
    await settled(container);
    expect(topCard(container).getAttribute('data-stack-card')).toBe('fresh');
    expect(stair(container, 'up')).toEqual([]);
    expect(water(container)).not.toContain('fresh');
    await ringed(container, 'fresh');
    expect(bobbing(container)).toEqual(['fresh']);
  });

  it('takes a deleted post off the grid, the stack and the pinned bar at once', () => {
    const { container } = ground(POSTS, null, 'aug');
    expect(markIds(container)).not.toContain('aug');
    expect(container.querySelector('[data-stack-card="aug"]')).toBeNull();
    expect(container.querySelector('[data-pinned-cards]')).toBeNull();
  });
});

describe('?m= as a scroll target', () => {
  it('opens with the month\u2019s newest post on top, and scrolls the grid to the month', () => {
    const { container } = ground(POSTS, null, null, CATEGORIES, '2026-08');
    expect(topCard(container).getAttribute('data-stack-card')).toBe('aug');
    expect(scrolled.length).toBeGreaterThan(0);
  });
});

it('leaves the ring whole in the Date view: the day rail is not filled over it', () => {
  homeView = 'date';
  const { container } = ground(POSTS);
  const rail = container.querySelector<HTMLElement>('[data-day-row]')!;
  expect(rail.closest('[data-cell]') ?? rail).toBeTruthy();
  expect(rail.className).not.toMatch(/bg-|sticky|overflow-hidden/);
  homeView = 'board';
});

it('leaves the ring whole in the Date view: the day rail is not filled over it', () => {
  homeView = 'date';
  const { container } = ground(POSTS);
  const rail = container.querySelector<HTMLElement>('[data-day-row]')!;
  expect(container.querySelector('[data-cell="date"]')).not.toBeNull();
  expect(rail.className).not.toMatch(/bg-|sticky|overflow-hidden/);
  homeView = 'board';
});

describe('pinned posts as cards (round 3)', () => {
  const pinnedPosts = (): PageSummary[] =>
    POSTS.map((p) =>
      ['aug', 'soup'].includes(p.id) ? { ...p, pinnedAt: '2026-09-01T00:00:00Z' } : p,
    );

  it('sits under the header and above the grid on a phone, a card per pinned post', () => {
    const { container } = ground(pinnedPosts());
    const strip = container.querySelector('[data-pinned-cards="phone"]')!;
    const cardsIn = strip.querySelectorAll('[data-pinned-card]');
    expect(cardsIn).toHaveLength(2);
    const card = strip.querySelector<HTMLElement>('[data-pinned-card="aug"]')!;
    expect(card.className).toContain('bg-white/20');
    // The category plainly, no chip; the title large; initials and the latest note.
    const category = card.querySelector<HTMLElement>('[data-pinned-category]')!;
    expect(category.className).not.toMatch(/bg-|rounded/);
    expect(card.querySelector('[data-pinned-title]')!.className).toContain('text-2xl');
    expect(card.textContent).toContain('Whistler');
    expect(card.textContent).toContain('Place');
    expect(card.textContent).toContain('YL');
    const header = container.querySelector('[data-home-header]')!;
    const grid = container.querySelector('[data-category-grid]')!;
    expect(header.compareDocumentPosition(strip) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(strip.compareDocumentPosition(grid) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Several: the next card peeks at the right edge.
    expect(card.closest('li')!.className).toContain('w-[calc(100%-2.5rem)]');
  });

  it('sits under the header on a phone in the Board view too', () => {
    homeView = 'board';
    const { container } = ground(pinnedPosts());
    expect(container.querySelector('[data-board-frame]')).not.toBeNull();
    const strip = container.querySelector('[data-pinned-cards="phone"]')!;
    expect(strip.querySelectorAll('[data-pinned-card]')).toHaveLength(2);
  });

  it('is absent when nothing is pinned', () => {
    const { container } = ground(POSTS.filter((p) => !p.pinnedAt));
    expect(container.querySelector('[data-pinned-cards]')).toBeNull();
  });

  it('brings a tapped pinned card\u2019s post to the top, with the ring at its mark', async () => {
    const { container } = ground(pinnedPosts());
    await grown(container);
    fireEvent.click(
      container.querySelector('[data-pinned-cards="phone"] [data-pinned-card="aug"]')!,
    );
    await settled(container);
    expect(topCard(container).getAttribute('data-stack-card')).toBe('aug');
    await ringed(container, 'aug');
  });

  it('renders both slots from the start and lets CSS show the one for the width: no move after load', () => {
    const { container } = ground(pinnedPosts());
    const phone = container.querySelector('[data-pinned-cards="phone"]')!;
    const wide = container.querySelector('[data-pinned-cards="wide"]')!;
    expect(phone.className).toContain('lg:hidden');
    expect(wide.className).toContain('hidden lg:block');
    // The wide slot sits in the stack's column, above the stack.
    expect(wide.closest('[data-board-column]')).not.toBeNull();
    const board = container.querySelector('[data-diving-board]')!;
    expect(wide.compareDocumentPosition(board) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(phone.closest('[data-board-column]')).toBeNull();
  });
});

describe('the header and the Date view (round 3)', () => {
  it('is the shared header (0059): Home, the bell, my face, the gear, then the views', () => {
    const { container } = ground();
    const header = container.querySelector('[data-home-header]')!;
    expect(header.querySelector('[data-place-title]')!.textContent).toBe('Home');
    const row = header.querySelector('[data-place-header-row]')!;
    expect(
      [
        ...row.querySelectorAll(
          '[data-notifications-bell], [data-place-face], [data-place-settings]',
        ),
      ].map(
        (el) =>
          el.getAttribute('data-place-face') ??
          (el.hasAttribute('data-place-settings') ? 'gear' : 'bell'),
      ),
    ).toEqual(['bell', 'me', 'gear']);
    expect(header.querySelector('[data-group-invite]')).toBeNull();
    expect(
      [...header.querySelectorAll('[data-place-tabs] [data-view-option]')].map(
        (o) => o.textContent,
      ),
    ).toEqual(['Calendar', 'Category', 'List']);
    const categories = header.querySelector('[data-view-option="category"]')!;
    expect(categories.getAttribute('aria-selected')).toBe('true');
    expect(categories.className).toContain('bg-white');
    expect(categories.className).toContain('text-main-900');
  });

  it('switches to the Date view, kept while I stay, not on the device', () => {
    const { container } = ground();
    fireEvent.click(container.querySelector('[data-view-option="date"]')!);
    expect(window.localStorage.getItem('weming.home-view')).toBeNull();
    expect(container.querySelector('[data-pill]')).not.toBeNull();
    expect(container.querySelector('[data-category-header]')).toBeNull();
    cleanup();
    // The next visit opens on the Calendar again (review).
    homeView = 'board';
    const { container: again } = ground();
    expect(again.querySelector('[data-view-option="board"]')!.getAttribute('aria-selected')).toBe(
      'true',
    );
  });

  it('opens a visit on the Calendar even where an earlier build kept another view', () => {
    window.localStorage.setItem('weming.home-view', 'category');
    const { container } = render(
      <InputSheetProvider>
        <HomeGround
          cards={[]}
          pinned={[]}
          categories={CATEGORIES}
          today={TODAY}
          timeZone={TZ}
          initials="YL"
          scrollToMonth={null}
        />
      </InputSheetProvider>,
    );
    expect(
      container.querySelector('[data-view-option="board"]')!.getAttribute('aria-selected'),
    ).toBe('true');
  });

  it('lists every post exactly once under its day, newest first, a pill per line', async () => {
    homeView = 'date';
    const { container } = ground();
    await grown(container);
    const pills = [...container.querySelectorAll('[data-pill]')].map((p) =>
      p.getAttribute('data-pill'),
    );
    expect([...pills].sort()).toEqual(['aug', 'early', 'late', 'mid', 'soup']);
    expect(pills).toEqual(['late', 'mid', 'soup', 'early', 'aug']);
    const late = container.querySelector('[data-pill="late"]')!;
    expect(late.textContent).toContain('Toy Story 5');
    expect(late.textContent).toContain('Food');
    let row: Element | null = late.closest('[data-cell]');
    while (row && !row.hasAttribute('data-day-row')) row = row.previousElementSibling;
    expect(row!.getAttribute('data-day-row')).toBe('2026-09-20');
  });

  it('spaces every day alike: no gap rows, the month on a line of its own', async () => {
    homeView = 'date';
    const { container } = ground();
    await grown(container);
    expect(container.querySelector('[data-day-row][data-gap]')).toBeNull();
    const cells = [...container.querySelectorAll<HTMLElement>('[data-cell="date"]')];
    expect(new Set(cells.map((c) => c.className)).size).toBe(1);
    const months = [...container.querySelectorAll('[data-month-label]')];
    expect(months.map((m) => m.textContent)).toEqual(['2026 SEP', '2026 AUG']);
    for (const month of months) expect(month.hasAttribute('data-day-row')).toBe(false);
  });

  it('rings the top card\u2019s pill, and a tapped pill comes to the top', async () => {
    homeView = 'date';
    const { container } = ground();
    await waitFor(() =>
      expect(container.querySelector('[data-pill="late"][data-ring]')).not.toBeNull(),
    );
    fireEvent.click(container.querySelector('[data-pill="soup"]')!);
    await settled(container);
    expect(topCard(container).getAttribute('data-stack-card')).toBe('soup');
    await waitFor(() =>
      expect(container.querySelector('[data-pill="soup"][data-ring]')).not.toBeNull(),
    );
  });

  it('puts a dropped post\u2019s pill under today with the ring', async () => {
    homeView = 'date';
    const fresh = post('fresh', 'Just dropped', [block('f', '2026-09-25', 'c-place')]);
    const { container } = ground(POSTS, fresh);
    await waitFor(() =>
      expect(container.querySelector('[data-pill="fresh"][data-ring]')).not.toBeNull(),
    );
    let row: Element | null = container
      .querySelector('[data-pill="fresh"]')!
      .closest('[data-cell]');
    while (row && !row.hasAttribute('data-day-row')) row = row.previousElementSibling;
    expect(row!.getAttribute('data-day-row')).toBe(TODAY);
  });
});

describe('a post\u2019s own icon (0008)', () => {
  it('stands for the post on its mark, its pill and its card, before its category\u2019s emoji', () => {
    const withIcon = POSTS.map((p) => (p.id === 'late' ? { ...p, icon: '🎬' } : p));
    const { container } = ground(withIcon);
    expect(container.querySelector('[data-category-piece="late"]')!.textContent).toContain('🎬');
    expect(container.querySelector('[data-category-piece="soup"]')!.textContent).toContain('🍜');
    expect(topCard(container).querySelector('[data-card-title]')!.textContent).toContain('🎬');
    cleanup();
    homeView = 'date';
    const { container: list } = ground(withIcon);
    expect(list.querySelector('[data-pill="late"]')!.textContent).toContain('🎬');
  });
});

describe('the Home button at the foot', () => {
  it('walks Board → Category → Date on each tap, the header toggle following', () => {
    homeView = 'board';
    const { container } = ground();
    expect(
      [...container.querySelectorAll('[data-view-option]')].map((o) =>
        o.getAttribute('data-view-option'),
      ),
    ).toEqual(['board', 'category', 'date']);
    // Nothing remembered yet: Home opens on the Board.
    expect(container.querySelector('[data-month-board]')).not.toBeNull();
    // The stack stays beside or beneath it, as in the Category view.
    expect(container.querySelector('[data-stack-card]')).not.toBeNull();
    // Home is my face, first on the strip, ringed: I am here.
    const home = container.querySelector('[data-home-foot] [data-home-tab]')!;
    expect(home.getAttribute('aria-current')).toBe('page');
    // A marker, not a switch (H78g): no button, no tab stop, its name the place.
    expect(home.tagName).toBe('SPAN');
    expect(home.hasAttribute('tabindex')).toBe(false);
    expect(home.textContent).toContain('Home');
    expect(home.textContent).not.toMatch(/tap|showing/i);
    fireEvent.click(home);
    expect(container.querySelector('[data-month-board]')).not.toBeNull();
    expect(
      container.querySelector('[data-view-option="board"]')!.getAttribute('aria-selected'),
    ).toBe('true');
    // The tabs are the one way between views.
    fireEvent.click(container.querySelector('[data-view-option="category"]')!);
    expect(container.querySelector('[data-month-board]')).toBeNull();
    expect(container.querySelector('[data-category-piece]')).not.toBeNull();
  });
});

describe('coming back from a post\u2019s page', () => {
  it('opens with the post the page sent it back to on top', () => {
    const { container } = ground(POSTS, null, null, CATEGORIES, null, 'stair', 'soup');
    expect(topCard(container).getAttribute('data-stack-card')).toBe('soup');
  });

  it('links the top card to its page, which opens as a sheet over Home (review)', () => {
    const { container } = ground();
    expect(topCard(container).querySelector('[data-card-link]')!.getAttribute('href')).toBe(
      '/page/late',
    );
  });

  it('finds the card that was on top in this tab when opened bare', async () => {
    window.sessionStorage.setItem('weming.home-top', 'early');
    const { container } = ground();
    await waitFor(() => expect(topCard(container).getAttribute('data-stack-card')).toBe('early'));
  });
});

describe('the top card\u2019s notes as a thread (round 3)', () => {
  it('reads one person’s notes plain, each under the last: the face once, on the meta row (H80)', () => {
    wideScreen();
    const { container } = ground();
    fireEvent.click(container.querySelector('[data-board-pick=\"early\"]')!);
    return settled(container).then(() => {
      const thread = topCard(container).querySelector('[data-note-thread]')!;
      expect(thread.hasAttribute('data-plain')).toBe(true);
      expect(thread.querySelectorAll('[data-thread-entry]')).toHaveLength(3);
      expect(thread.querySelectorAll('[data-thread-avatar], [data-thread-line]')).toHaveLength(0);
      expect(
        topCard(container).querySelectorAll('[data-card-meta-row] [data-card-author]'),
      ).toHaveLength(1);
    });
  });

  it('draws no lone avatar for a single note', () => {
    wideScreen();
    const { container } = ground();
    const thread = topCard(container).querySelector('[data-note-thread]')!;
    expect(thread.querySelectorAll('[data-thread-avatar]')).toHaveLength(0);
    expect(thread.querySelectorAll('[data-thread-line]')).toHaveLength(0);
  });
});

describe('Just mine on Home (0014)', () => {
  function homeWith(columns: { id: string; name: string; monogram: string }[]) {
    const own = {
      ...post('own', 'Arnak notes', [block('own-b', '2026-09-20')]),
      ownGroupId: 'p-ours',
    };
    return render(
      <InputSheetProvider>
        <HomeGround
          initialView={homeView}
          cards={cards([...POSTS, own])}
          pinned={[]}
          categories={CATEGORIES}
          today={TODAY}
          timeZone={TZ}
          initials="YL"
          scrollToMonth={null}
          groupColumns={columns.map((c) => ({ ...c, icon: null, href: null }))}
        />
      </InputSheetProvider>,
    );
  }

  it('sits in a trailing column for its group, headed by the group’s monogram and name, unbadged', () => {
    const { container } = homeWith([
      { id: 'group:p-ours', name: 'Our Group', monogram: 'Our Group' },
    ]);
    const headers = [...container.querySelectorAll('[data-category-header]')].map((h) =>
      h.getAttribute('data-category-header'),
    );
    expect(headers.at(-1)).toBe('group:p-ours');
    const header = container.querySelector('[data-category-header="group:p-ours"]')!;
    expect(header.textContent).toContain('Our Group');
    expect(header.querySelector('[data-monogram="OU"]')).not.toBeNull();
    const mark = container.querySelector('[data-category-piece="own"][data-cell="group:p-ours"]');
    expect(mark).not.toBeNull();
    expect(mark!.querySelector('[data-mark-group]')).toBeNull();
  });

  it('reads "A group you left" with a neutral tile once the group is gone from me', () => {
    const { container } = homeWith([
      { id: 'group:p-ours', name: 'A group you left', monogram: '' },
    ]);
    const header = container.querySelector('[data-category-header="group:p-ours"]')!;
    expect(header.textContent).toContain('A group you left');
    expect(header.querySelector('[data-monogram=""]')).not.toBeNull();
  });
});

describe('a post just dropped from a group (review)', () => {
  function GroupDropper({ page }: { page: PageSummary }) {
    const { markDropped } = useInputSheet();
    useEffect(
      () =>
        markDropped({
          page,
          month: '2026-09',
          note: null,
          home: {
            card: {
              column: 'group:p-ours',
              category: { icon: '🎲', name: 'Our Group' },
              groups: ['Our Group'],
            },
            column: {
              id: 'group:p-ours',
              name: 'Our Group',
              icon: null,
              monogram: 'Our Group',
              href: null,
            },
          },
        }),
      [page, markDropped],
    );
    return null;
  }

  it('sits in its group’s column at once, headed by the monogram, with the group category’s emoji', () => {
    // A joint page written as a title alone: no note, no category of mine.
    const shell = { ...post('shell', '테스트', []), declaredCategoryId: null };
    const { container } = render(
      <InputSheetProvider>
        <GroupDropper page={shell} />
        <HomeGround
          initialView={homeView}
          cards={cards(POSTS)}
          pinned={[]}
          categories={CATEGORIES}
          today={TODAY}
          timeZone={TZ}
          initials="YL"
          scrollToMonth={null}
        />
      </InputSheetProvider>,
    );
    const header = container.querySelector('[data-category-header="group:p-ours"]')!;
    expect(header.querySelector('[data-monogram="OU"]')).not.toBeNull();
    const mark = container.querySelector('[data-category-piece="shell"][data-cell="group:p-ours"]');
    expect(mark).not.toBeNull();
    expect(mark!.textContent).toContain('🎲');
  });
});

describe('?view= (review)', () => {
  it('opens Home on the view a category page’s tab named, else the Calendar', async () => {
    const { homeViewParam } = await import('@/features/home/scope');
    const { groupViewParam } = await import('@/features/group/group-views');
    expect([
      homeViewParam('category'),
      homeViewParam('date'),
      homeViewParam('board'),
      homeViewParam(undefined),
      homeViewParam('x'),
    ]).toEqual(['category', 'date', 'board', 'board', 'board']);
    expect([
      groupViewParam('members'),
      groupViewParam('category'),
      groupViewParam('date'),
      groupViewParam(undefined),
    ]).toEqual(['members', 'category', 'date', 'board']);
  });
});

describe('author faces stay off Home (review)', () => {
  it('shows no author face on any piece or row', () => {
    homeView = 'category';
    const category = ground();
    expect(category.container.querySelector('[data-board-author]')).toBeNull();
    cleanup();
    homeView = 'date';
    expect(ground().container.querySelector('[data-row-author-face]')).toBeNull();
  });
});

describe('the Category view draws no band across its categories (review)', () => {
  it('draws a joint record and an Everyone record each as one piece in one category column', () => {
    homeView = 'category';
    const drawn = cards(POSTS).map((card) =>
      card.page.id === 'late'
        ? { ...card, joint: true, together: true }
        : card.page.id === 'soup'
          ? { ...card, everyone: true, together: true }
          : card,
    );
    const { container } = render(
      <PeopleProvider me="u-me" people={{ 'u-me': { name: 'Yoonji Lee', photo: null } }}>
        <InputSheetProvider>
          <HomeGround
            initialView="category"
            cards={drawn}
            pinned={[]}
            categories={CATEGORIES}
            today={TODAY}
            timeZone={TZ}
            initials="YL"
            scrollToMonth={null}
            topParam={null}
            board="stair"
          />
        </InputSheetProvider>
      </PeopleProvider>,
    );
    expect(container.querySelectorAll('[data-category-band]')).toHaveLength(0);
    for (const id of ['late', 'soup']) {
      const pieces = container.querySelectorAll(`[data-category-piece="${id}"]`);
      expect(pieces, id).toHaveLength(1);
      expect(cellOf(pieces[0]).getAttribute('data-cell'), id).toBeTruthy();
    }
  });
});

describe('the draft card (H80)', () => {
  // A wide screen writes on the stack; a phone, in the sheet (compose-sheet tests).
  beforeEach(() => {
    saves.length = 0;
    wideScreen();
  });
  const draftOf = (root: Element): HTMLElement | null =>
    root.querySelector<HTMLElement>('[data-draft-card]');
  async function compose(root: Element): Promise<string> {
    fireEvent.click(root.querySelector('[data-board-column] [data-compose]')!);
    await settled(root);
    return draftOf(root)!.getAttribute('data-draft-card')!;
  }
  const field = (root: Element, label: string): HTMLTextAreaElement =>
    draftOf(root)!.querySelector<HTMLTextAreaElement>(`[aria-label="${label}"]`)!;
  /** The date chip set, and the stack's seat after it has rested. */
  async function dated(root: Element, day: string): Promise<void> {
    // The date's own input, the one its tap opens the picker of (H80).
    fireEvent.change(draftOf(root)!.querySelector('input[aria-label="Date"]')!, {
      target: { value: day },
    });
    await waitFor(() => expect(draftOf(root)!.closest('[data-moving]')).toBeNull(), {
      timeout: 2000,
    });
  }

  it('is the top card, in edit mode, looking like the card it becomes: … on top, the date and category, the title, the body, then the images, Share to and Cancel … Save', async () => {
    const opened: string[] = [];
    const proto = HTMLInputElement.prototype as HTMLInputElement & { showPicker?: () => void };
    const had = proto.showPicker;
    proto.showPicker = function (this: HTMLInputElement) {
      opened.push(this.getAttribute('aria-label') ?? '');
    };
    try {
      const { container } = ground();
      const id = await compose(container);
      expect(topCard(container).getAttribute('data-stack-card')).toBe(id);
      const draft = draftOf(container)!;
      // The page's skeleton (H80, ninth pass): the date with `…` at the end
      // of its row; then the icon and the title; then the category row.
      expect(draft.querySelector('[data-draft-top]')).toBeNull();
      const header = draft.querySelector('[data-draft-header]')!;
      expect(header.firstElementChild!.querySelector('[data-draft-date]')).not.toBeNull();
      expect(header.lastElementChild!.hasAttribute('data-compose-top')).toBe(true);
      const titleRow = draft.querySelector('[data-draft-title-row]')!;
      expect(
        header.compareDocumentPosition(titleRow) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(titleRow.querySelector('[data-emoji-input]')).not.toBeNull();
      expect(titleRow.querySelector('[aria-label="Title"]')).not.toBeNull();
      expect(titleRow.querySelector('[data-compose-more]')).toBeNull();
      const row = draft.querySelector('[data-draft-category-row]')!;
      expect(titleRow.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(
        row.compareDocumentPosition(draft.querySelector('[aria-label="Content"]')!) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      // Cancel and Save at the bottom, Cancel first; one Save.
      const footer = draft.querySelector('[data-draft-footer]')!;
      const cancel = footer.querySelector('[data-draft-cancel]')!;
      const save = footer.querySelector<HTMLButtonElement>('[data-draft-save]')!;
      expect(cancel.textContent).toBe('Cancel');
      expect(save.textContent).toBe('Save');
      expect(cancel.compareDocumentPosition(save) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(draft.querySelectorAll('[data-draft-save]')).toHaveLength(1);
      // The primary action, its disabled look while there is nothing to save.
      expect(save.disabled).toBe(true);
      expect(save.className).toContain('bg-main-900');
      expect(save.className).toContain('disabled:opacity-30');
      // Save takes the rest of the row.
      expect(save.className).toContain('flex-1');
      // The header as the finished card writes it.
      expect(draft.querySelector('[data-draft-date]')!.textContent).toBe('Sep 25 (FRI)');
      // No + Category: every category is on the row (H80, ninth pass).
      expect(draft.querySelector('[data-draft-category]')).toBeNull();
      expect(draft.textContent).not.toContain('+ Category');
      const title = draft.querySelector<HTMLTextAreaElement>('[aria-label="Title"]')!;
      // Just Title (2026-11-15): optional goes without saying (H21).
      expect(title.getAttribute('placeholder')).toBe('Title');
      expect(title.className).toContain('text-3xl');
      // The title never scrolls or shows a bar.
      expect(title.className).toContain('overflow-hidden');
      // The icon inline, no 56px disc.
      expect(draft.querySelector('[data-emoji-input]')!.className).not.toContain('h-14');
      expect(draft.querySelector('[aria-label="Content"]')!.className).toContain('flex-1');
      // The image row: a square tile with the gallery icon, on its own row above the rest.
      const images = footer.querySelector('[data-draft-images]')!;
      expect(images.querySelector('[data-draft-add-image]')!.className).toContain('h-14 w-14');
      expect(images.querySelector('[data-draft-add-image] svg')).not.toBeNull();
      expect(footer.textContent).not.toContain('+ Add Image');
      // No diary to share to: no Share to row and no private marker (H78d);
      // the image row runs straight on to Cancel and Save.
      expect(footer.querySelector('[data-share-to]')).toBeNull();
      expect(footer.querySelector('[data-share-private]')).toBeNull();
      expect(footer.textContent).not.toContain('Only you can see this');
      expect(
        images.compareDocumentPosition(cancel) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      // Something to save: Save is the one filled thing on the card (H20f).
      fireEvent.change(field(container, 'Content'), { target: { value: 'a walk' } });
      expect(save.disabled).toBe(false);
      expect(draft.querySelectorAll('.bg-main-900')).toHaveLength(1);
      fireEvent.change(field(container, 'Content'), { target: { value: '' } });
      // The newest was on top; the draft, written today, comes before it.
      expect(stair(container, 'down')[0]).toBe('late');
      // One tap on the date opens its picker itself: no panel between.
      fireEvent.click(draft.querySelector('[data-draft-date]')!);
      expect(opened).toEqual(['Date']);
      expect(document.querySelector('[role="dialog"][aria-label="Date"]')).toBeNull();
      expect(draft.querySelector('input[aria-label="Date"]')!.getAttribute('value')).toBe(TODAY);
      // + Add end date, on the same line, opens the end's picker straight away.
      const addEnd = draft.querySelector('[data-draft-add-end]')!;
      expect(addEnd.className).toContain('text-(--text-inactive)');
      // Smaller and lighter than the date it follows.
      expect(addEnd.className).toContain('text-xs');
      expect(addEnd.className).toContain('font-light');
      fireEvent.click(addEnd);
      expect(opened).toEqual(['Date', 'End date']);
      fireEvent.change(draft.querySelector('input[aria-label="End date"]')!, {
        target: { value: '2026-09-27' },
      });
      // A range: each date its own tap, and a × for the end.
      expect(draft.querySelector('[data-draft-date]')!.textContent).toBe('Sep 25');
      expect(draft.querySelector('[data-draft-end]')!.textContent).toBe('Sep 27');
      // The first note's own day, in place under the line (0031).
      expect(draft.querySelector('[data-day-chip]')).not.toBeNull();
      fireEvent.click(draft.querySelector('[data-draft-end]')!);
      expect(opened).toEqual(['Date', 'End date', 'End date']);
      fireEvent.click(draft.querySelector('[data-draft-remove-end]')!);
      expect(draft.querySelector('[data-draft-end]')).toBeNull();
      expect(draft.querySelector('[data-draft-date]')!.textContent).toBe('Sep 25 (FRI)');
      // The category: picked on the row itself, no popover; the choice
      // filled where it stands, the order unchanged (H85).
      const group = draft.querySelector('[data-category-line]')!;
      expect(group.className).not.toContain('flex-wrap');
      expect(group.className).toContain('overflow-x-auto');
      const order = () =>
        [...group.querySelectorAll('[data-pick-category]')].map((c) =>
          c.getAttribute('data-pick-category'),
        );
      const before = order();
      const category = CATEGORIES[1];
      fireEvent.click(group.querySelector(`[data-pick-category="${category.id}"]`)!);
      expect(document.querySelector('[role="dialog"][aria-label="Category"]')).toBeNull();
      expect(order()).toEqual(before);
      expect(
        group.querySelector(`[data-pick-category="${category.id}"]`)!.getAttribute('aria-pressed'),
      ).toBe('true');
      // The ring sits on the draft's day.
      await ringed(container, id);
    } finally {
      if (had) proto.showPicker = had;
      else Reflect.deleteProperty(proto, 'showPicker');
    }
  });

  it('holds the stack still: no step to tap, no card menu, no arrow keys', async () => {
    const { container } = ground();
    await compose(container);
    expect(container.querySelector('[data-step-card]')).toBeNull();
    expect(container.querySelector('[data-card-menu-button]')).toBeNull();
    fireEvent.keyDown(container.querySelector('[data-stack]')!, { key: 'ArrowDown' });
    await settled(container);
    expect(draftOf(container)).not.toBeNull();
    expect(topCard(container).querySelector('[data-draft-card]')).not.toBeNull();
  });

  it('moves to its date’s slot once the date rests, staying on top, the stair re-formed around it', async () => {
    const { container } = ground();
    const id = await compose(container);
    // Between mid (Sep 12) and soup (Sep 8).
    await dated(container, '2026-09-10');
    await waitFor(() => expect(stair(container, 'up')).toEqual(['mid']), { timeout: 2000 });
    expect(topCard(container).getAttribute('data-stack-card')).toBe(id);
    expect(stair(container, 'down')[0]).toBe('soup');
    // The ring follows it to its new day.
    await ringed(container, id);
    await settled(container);
    // On a day with a post already, written now, it comes first.
    await dated(container, '2026-09-12');
    await waitFor(() => expect(stair(container, 'up')).toEqual(['late']), { timeout: 2000 });
    expect(stair(container, 'down')[0]).toBe('mid');
  });

  it('discards at once when empty; asks inside the card when written, never a browser dialog', async () => {
    const confirm = vi.spyOn(window, 'confirm');
    const { container } = ground();
    await compose(container);
    fireEvent.click(container.querySelector('[data-draft-cancel]')!);
    await waitFor(() => expect(draftOf(container)).toBeNull());

    await compose(container);
    fireEvent.change(field(container, 'Content'), { target: { value: 'a walk' } });
    fireEvent.click(container.querySelector('[data-draft-cancel]')!);
    const ask = container.querySelector('[data-draft-confirm]')!;
    expect(ask.textContent).toContain('Discard this page?');
    fireEvent.click(ask.querySelector('[data-draft-keep]')!);
    expect(container.querySelector('[data-draft-confirm]')).toBeNull();
    expect(field(container, 'Content').value).toBe('a walk');
    fireEvent.click(container.querySelector('[data-draft-cancel]')!);
    fireEvent.click(container.querySelector('[data-draft-discard]')!);
    await waitFor(() => expect(draftOf(container)).toBeNull());
    expect(confirm).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it('discards on Esc', async () => {
    const { container } = ground();
    await compose(container);
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(draftOf(container)).toBeNull());
  });

  it('saves in place: the same card, out of edit mode, under its own id, the ring at its mark', async () => {
    const { container } = ground();
    const id = await compose(container);
    await dated(container, '2026-09-10');
    fireEvent.change(field(container, 'Title'), { target: { value: 'Sea wall' } });
    fireEvent.change(field(container, 'Content'), { target: { value: 'windy' } });
    fireEvent.click(container.querySelector('[data-draft-save]')!);
    expect(saves).toHaveLength(1);
    expect(saves[0].input.id).toBe(id);
    expect(saves[0].input.declaredStart).toBe('2026-09-10');
    // Out of edit mode at once, in the same seat.
    expect(draftOf(container)).toBeNull();
    expect(topCard(container).getAttribute('data-stack-card')).toBe(id);
    expect(topCard(container).querySelector('[data-card-title]')!.textContent).toContain(
      'Sea wall',
    );
    expect(stair(container, 'up')).toEqual(['mid']);
    await ringed(container, id);
    saves[0].resolve({ ok: true, page: { id } });
  });

  it('opens the draft again, its fields intact, when the save is refused, and says why', async () => {
    const { container } = ground();
    const id = await compose(container);
    fireEvent.change(field(container, 'Title'), { target: { value: 'Sea wall' } });
    fireEvent.click(container.querySelector('[data-draft-save]')!);
    expect(draftOf(container)).toBeNull();
    saves[0].resolve({ ok: false, message: 'The server said no.' });
    await waitFor(() => expect(draftOf(container)).not.toBeNull());
    expect(draftOf(container)!.getAttribute('data-draft-card')).toBe(id);
    expect(field(container, 'Title').value).toBe('Sea wall');
    expect(container.querySelector('[data-draft-error]')!.textContent).toBe('The server said no.');
    expect(topCard(container).getAttribute('data-stack-card')).toBe(id);
  });
});

describe('compose on a phone: the page sheet (H80)', () => {
  beforeEach(() => {
    saves.length = 0;
  });
  const COMPOSE = {
    categories: CATEGORIES,
    timeZone: TZ,
    today: TODAY,
    groups: [],
    initials: 'YL',
  };
  /** Home with the shell's sheet host beside it, as the shell mounts them. */
  function withSheet() {
    return render(
      <PeopleProvider me="u-me" people={{ 'u-me': { name: 'Yoonji Lee', photo: null } }}>
        <InputSheetProvider>
          <SheetProbe />
          <ShellDataProvider value={{ categories: CATEGORIES, compose: COMPOSE }}>
            <HomeGround
              initialView={homeView}
              cards={cards(POSTS)}
              pinned={[]}
              categories={CATEGORIES}
              today={TODAY}
              timeZone={TZ}
              initials="YL"
              scrollToMonth={null}
              board="stair"
            />
            <SheetHost context={COMPOSE} />
          </ShellDataProvider>
        </InputSheetProvider>
      </PeopleProvider>,
    );
  }
  const sheetOf = (): HTMLElement | null =>
    document.querySelector<HTMLElement>('[data-page-modal] [data-compose-sheet]');
  const field = (label: string): HTMLTextAreaElement =>
    sheetOf()!.querySelector<HTMLTextAreaElement>(`[aria-label="${label}"]`)!;
  function compose(root: Element): HTMLElement {
    fireEvent.click(root.querySelector('[data-board-column] [data-compose]')!);
    return sheetOf()!;
  }

  it('is the page sheet — its grabber, its frame — holding the draft card’s fields in the card’s order', () => {
    const { container } = withSheet();
    const sheet = compose(container);
    expect(sheet.getAttribute('role')).toBe('dialog');
    expect(sheet.getAttribute('aria-label')).toBe('New page');
    expect(sheet.hasAttribute('data-page-sheet')).toBe(true);
    expect(sheet.querySelector('[data-sheet-handle]')).not.toBeNull();
    expect(sheet.className).toContain('rounded-t-[32px]');
    // Not seated on the stack: the stack is not held for writing.
    expect(container.querySelector('[data-stack] [data-draft-card]')).toBeNull();
    expect(container.querySelector('[data-stack]')!.hasAttribute('data-writing')).toBe(false);
    const card = sheet.querySelector('[data-draft-card]')!;
    expect(card.querySelector('[data-draft-title-row] [aria-label="Icon"]')).not.toBeNull();
    expect(card.querySelector('[data-draft-title-row] [aria-label="Title"]')).not.toBeNull();
    expect(card.querySelector('[data-draft-header] [data-draft-date]')).not.toBeNull();
    expect(card.querySelector('[data-draft-header] [data-compose-more]')).not.toBeNull();
    const content = card.querySelector('[aria-label="Content"]')!;
    const footer = card.querySelector('[data-draft-footer]')!;
    // Date, title, category row, content: the page's order.
    const order = [
      '[data-draft-header]',
      '[data-draft-title-row]',
      '[data-draft-category-row]',
      '[aria-label="Content"]',
    ].map((s) => card.querySelector(s)!);
    for (let k = 1; k < order.length; k += 1) {
      expect(
        order[k - 1].compareDocumentPosition(order[k]) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
    expect(content.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(footer.querySelector('[data-draft-cancel]')).not.toBeNull();
    expect(footer.querySelector('[data-draft-save]')).not.toBeNull();
  });

  it('closes at once when nothing is written, by the dimmed screen', () => {
    const { container } = withSheet();
    compose(container);
    fireEvent.click(document.querySelector('[data-page-modal] [data-sheet-scrim]')!);
    expect(container.querySelector('[data-sheet-open]')).toBeNull();
  });

  it('asks Discard this page? when written, from the dimmed screen, Escape or Cancel', () => {
    const { container } = withSheet();
    compose(container);
    fireEvent.change(field('Content'), { target: { value: 'the sea wall' } });
    for (const leave of [
      () => fireEvent.click(document.querySelector('[data-page-modal] [data-sheet-scrim]')!),
      () => fireEvent.keyDown(window, { key: 'Escape' }),
      () => fireEvent.click(sheetOf()!.querySelector('[data-draft-cancel]')!),
    ]) {
      leave();
      const ask = sheetOf()!.querySelector('[data-draft-confirm]')!;
      expect(ask.getAttribute('aria-label')).toBe('Discard this page?');
      expect(container.querySelector('[data-sheet-open]')).not.toBeNull();
      fireEvent.click(ask.querySelector('[data-draft-keep]')!);
      expect(sheetOf()!.querySelector('[data-draft-confirm]')).toBeNull();
      expect(field('Content').value).toBe('the sea wall');
    }
    fireEvent.click(sheetOf()!.querySelector('[data-draft-cancel]')!);
    fireEvent.click(sheetOf()!.querySelector('[data-draft-discard]')!);
    expect(container.querySelector('[data-sheet-open]')).toBeNull();
  });

  it('saves: the sheet closes, the post is seated by its date and brought to the top, ringed', async () => {
    const { container } = withSheet();
    compose(container);
    const id = (await waitFor(() => sheetOf()!.querySelector('[data-draft-card]')!)).getAttribute(
      'data-draft-card',
    )!;
    fireEvent.change(field('Title'), { target: { value: 'Sea wall' } });
    fireEvent.click(sheetOf()!.querySelector('[data-draft-save]')!);
    expect(container.querySelector('[data-sheet-open]')).toBeNull();
    expect(saves).toHaveLength(1);
    expect(saves[0].input.id).toBe(id);
    await settled(container);
    expect(topCard(container).getAttribute('data-stack-card')).toBe(id);
    await ringed(container, id);
    saves[0].resolve({ ok: true, page: { id } });
  });

  it('opens the sheet again with its fields when the save is refused, and says why', async () => {
    const { container } = withSheet();
    compose(container);
    const id = sheetOf()!.querySelector('[data-draft-card]')!.getAttribute('data-draft-card');
    fireEvent.change(field('Title'), { target: { value: 'Sea wall' } });
    fireEvent.change(field('Content'), { target: { value: 'the long way round' } });
    fireEvent.click(sheetOf()!.querySelector('[data-draft-save]')!);
    expect(sheetOf()).toBeNull();
    saves[0].resolve({ ok: false, message: 'The server said no.' });
    await waitFor(() => expect(sheetOf()).not.toBeNull());
    expect(sheetOf()!.querySelector('[data-draft-card]')!.getAttribute('data-draft-card')).toBe(id);
    expect(field('Title').value).toBe('Sea wall');
    expect(field('Content').value).toBe('the long way round');
    expect(sheetOf()!.querySelector('[data-draft-error]')!.textContent).toBe('The server said no.');
  });

  it('is the same composer in the post sheet’s frame on a wide screen with no stack', () => {
    wideScreen();
    render(
      <InputSheetProvider>
        <Opener />
        <SheetHost context={COMPOSE} />
      </InputSheetProvider>,
    );
    fireEvent.click(document.querySelector('[data-open]')!);
    const sheet = document.querySelector('[data-sheet-frame] [data-compose-sheet]')!;
    expect(sheet.querySelector('[data-draft-card] [data-draft-save]')).not.toBeNull();
    expect(document.querySelector('[data-page-modal]')).toBeNull();
  });
});

function Opener() {
  const { openSheet } = useInputSheet();
  return <button type="button" data-open onClick={() => openSheet()} />;
}
