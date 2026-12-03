// @vitest-environment jsdom
import { ThemeProvider } from '@/features/people/theme-provider';
import type { Theme } from '@/lib/theme';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/',
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, prefetch: () => {} }),
}));
const saved: { pageId: string; groupId: string | null; patch: unknown; clear: string[] }[] = [];
const reverted: string[] = [];
vi.mock('@/features/month-board/actions', () => ({
  setBoardLayout: (input: (typeof saved)[number]) => {
    saved.push(input);
    return Promise.resolve({ ok: true, layout: {} });
  },
  revertToGroupLayout: (id: string) => {
    reverted.push(id);
    return Promise.resolve({ ok: true, layout: {} });
  },
}));
vi.mock('@/lib/media', () => ({ signBoardPhotos: () => Promise.resolve({}) }));
vi.mock('@/features/page/actions', () => ({
  setPagePinned: () => Promise.resolve({ ok: true }),
  deletePage: () => Promise.resolve({ ok: true }),
}));
vi.mock('@/features/note-sheet/actions', () => ({
  deleteNote: () => Promise.resolve({ ok: true }),
}));
vi.mock('@/features/categories/actions', () => ({
  saveCategory: () => Promise.resolve({ ok: true }),
  reorderCategories: () => Promise.resolve({ ok: true }),
  deleteCategory: () => Promise.resolve({ ok: true }),
}));

import { autoLabel } from '@/features/month-board/auto-label';
import { placeCard, type Card } from '@/features/home/grid';
import { HomeGround } from '@/features/home/home-ground';
import { InputSheetProvider } from '@/features/input-sheet/sheet-provider';
import type { BoardLayoutJson } from '@/features/month-board/board-layout';
import { layoutWeekBoard } from '@/features/month-board/layout';
import { zOf } from '@/features/month-board/stacking';
import { MonthBoard } from '@/features/month-board/month-board';
import { LAYOUT_SAVE_MS } from '@/features/month-board/use-layout-drafts';
import { summarizePage, type Page } from '@/features/page/summary';
import type { MyCategory } from '@/lib/queries/profile';
import { written } from './written-on';

const TZ = 'America/Vancouver';
const TODAY = '2026-10-23';
const CATEGORIES: MyCategory[] = [
  {
    id: 'c-food',
    user_id: 'a1',
    name: 'Food',
    icon: '🍜',
    default_mode: 'drop',
    position: 0,
    created_at: '2026-01-01T00:00:00Z',
  },
];

function card(id: string, title: string, day: string, over: Partial<Card> = {}): Card {
  const page = summarizePage(
    written({
      id,
      owner_id: 'a1',
      title,
      // A post owns its date and category (H24); its block takes them.
      declared_start: day,
      declared_end: null,
      declared_category_id: 'c-food',
      session_id: null,
      icon: null,
      pinned_at: null,
      group_id: null,
      group_category_id: null,
      own_group_id: null,
      created_by: null,
      type: 'free',
      prompt: null,
      ends_at: null,
      created_at: `${day}T18:00:00.000Z`,
    } as Page),
    [
      {
        id: `${id}-b`,
        body: id,
        occurred_on: day,
        occurred_time: null,
        created_at: `${day}T18:00:00.000Z`,
      },
    ],
    TZ,
    new Date('2026-10-26T20:00:00.000Z'),
  );
  return { ...placeCard(page, '', TZ), ...over };
}

function media(wide: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: wide && query.includes('min-width'),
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

/** The blue water these were written on, named, not the app's default (H78x). */
const BLUE_WATER: Theme = { color: 'blue', mode: 'dark' };

function home(cards: Card[], theme: Theme = BLUE_WATER) {
  const view = render(
    <ThemeProvider initial={{ home: theme.color, mode: theme.mode, everywhere: false }}>
      <InputSheetProvider>
        <HomeGround
          cards={cards}
          pinned={[]}
          categories={CATEGORIES}
          today={TODAY}
          timeZone={TZ}
          initials="YL"
          scrollToMonth={null}
        />
      </InputSheetProvider>
    </ThemeProvider>,
  );
  // The popover is portaled to the body (review): every query reads the page.
  return { ...view, container: document.body as HTMLElement };
}

/**
 * The layout, as a desktop opens it (review): the top card's piece tapped,
 * which makes it active and shows the edit toolbar, then the toolbar's More.
 */
function openLayout(root: ParentNode, id?: string): Element {
  const piece = id
    ? root.querySelector(`[data-board-piece="${id}"], [data-board-tape="${id}"]`)!
    : root.querySelector('[data-board-piece], [data-board-tape]')!;
  // Its label, else whatever of it is drawn: an icon, a photo, a tape.
  const label =
    piece.querySelector(
      '[data-board-label], [data-board-band], [data-board-sticker], [data-board-photo-card]',
    ) ?? piece;
  // A first tap brings a record to the top; a tap on the top one edits it.
  fireEvent.click(label);
  if (!root.querySelector('[data-edit-more]')) fireEvent.click(label);
  fireEvent.click(root.querySelector('[data-edit-more]')!);
  return root.querySelector('[data-layout-panel]')!;
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  saved.length = 0;
  reverted.length = 0;
  Element.prototype.scrollTo = function scrollTo() {} as Element['scrollTo'];
  Element.prototype.scrollIntoView = function scrollIntoView() {} as Element['scrollIntoView'];
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const ONE = [card('s1', 'Grand Austria Hotel', '2026-10-21')];

describe('the Layout panel (review)', () => {
  it('is no panel under the stack: the edit toolbar’s More opens it as a popover', () => {
    media(true);
    const { container } = home(ONE);
    expect(container.querySelector('[data-layout-panel]')).toBeNull();
    expect(container.querySelector('[data-layout-toggle]')).toBeNull();
    const panel = openLayout(container);
    expect(panel.getAttribute('data-layout-panel')).toBe('s1');
    expect(panel.getAttribute('role')).toBe('dialog');
    // The toolbar's own card: white, its radius and shadow.
    expect(panel.className).toContain('surface');
    expect(panel.className).toContain('rounded-[20px]');
    expect(panel.className).toContain('shadow-md');
    expect(panel.querySelector('[data-layout-body]')!.className).toContain('overflow-y-auto');
    for (const group of ['Position', 'Icon', 'Label']) {
      expect(panel.querySelector(`[data-layout-group="${group}"]`), group).not.toBeNull();
    }
    expect(panel.querySelector('[data-layout-reset-all]')).not.toBeNull();
    // No wave (H41).
    expect(panel.querySelector('[data-layout-group="Wave"]')).toBeNull();
  });

  it('closes on More again, on Done, on Escape and on a tap outside, never on the toolbar', () => {
    media(true);
    const { container } = home(ONE);
    const open = () => container.querySelector('[data-layout-panel]');
    openLayout(container);
    fireEvent.click(container.querySelector('[data-edit-more]')!);
    expect(open()).toBeNull();
    fireEvent.click(container.querySelector('[data-edit-more]')!);
    fireEvent.click(container.querySelector('[data-layout-done]')!);
    expect(open()).toBeNull();
    fireEvent.click(container.querySelector('[data-edit-more]')!);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(open()).toBeNull();
    // Escape closed the popover alone: the piece is still being edited.
    expect(container.querySelector('[data-edit-toolbar]')).not.toBeNull();
    fireEvent.click(container.querySelector('[data-edit-more]')!);
    fireEvent.pointerDown(container.querySelector('[data-edit-undo]')!);
    expect(open()).not.toBeNull();
    fireEvent.pointerDown(document.body);
    expect(open()).toBeNull();
  });

  it('follows the toolbar’s tab: Label shows Position and Label, Icon Position and Icon', () => {
    media(true);
    const { container } = home(ONE);
    openLayout(container);
    const groups = () =>
      [...container.querySelectorAll('[data-layout-panel] [data-layout-group]')].map((g) =>
        g.getAttribute('data-layout-group'),
      );
    expect(groups()).toEqual(expect.arrayContaining(['Position', 'Icon', 'Label']));
    const tab = (name: string) =>
      [...container.querySelectorAll('[data-edit-parts] [role="tab"]')].find(
        (t) => t.textContent?.trim() === name,
      );
    if (tab('Label')) {
      fireEvent.click(tab('Label')!);
      expect(groups()).toEqual(['Position', 'Label']);
    }
    if (tab('Icon')) {
      fireEvent.click(tab('Icon')!);
      expect(groups()).toEqual(['Position', 'Icon']);
    }
    expect(tab('Label') ?? tab('Icon'), 'a piece of more than one part').toBeDefined();
  });

  it('shows Inline as the board drew it while unset: off for a sticker, on inline', () => {
    media(true);
    const seen = new Set<string>();
    for (const id of ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8']) {
      const { container } = home([card(id, 'Grand Austria Hotel', '2026-10-21')]);
      openLayout(container);
      const recipe = container
        .querySelector(`[data-board-piece="${id}"]`)!
        .getAttribute('data-recipe')!;
      const on = container
        .querySelector('[data-layout-switch="Inline"]')!
        .getAttribute('aria-checked');
      expect(on, `${id} drawn ${recipe}`).toBe(recipe === 'B' ? 'false' : 'true');
      seen.add(recipe);
      cleanup();
    }
    // Both kinds came up, so the check is not one-sided.
    expect([...seen].sort()).toEqual(['A', 'B']);
  });

  it('is absent at a phone’s width, the layouts still drawn there', () => {
    media(false);
    const laid = [
      card('s1', 'Grand Austria Hotel', '2026-10-21', { layout: { label: { x: 0.2, tilt: 4 } } }),
    ];
    const { container } = home(laid);
    expect(container.querySelector('[data-layout-panel]')).toBeNull();
    const label = container.querySelector<HTMLElement>(
      '[data-board-piece="s1"] [data-board-label]',
    )!;
    expect(label.style.transform).toMatch(/translate\(.*\) rotate\(4deg\)/);
  });

  it('moves the board at once as a slider moves, and saves when it rests', async () => {
    vi.useFakeTimers();
    media(true);
    const { container } = home(ONE);
    openLayout(container);
    const tilt = container.querySelector<HTMLInputElement>('input[aria-label="Label tilt"]')!;
    fireEvent.change(tilt, { target: { value: '7' } });
    const label = container.querySelector<HTMLElement>(
      '[data-board-piece="s1"] [data-board-label]',
    )!;
    expect(label.style.transform).toContain('rotate(7deg)');
    expect(saved).toHaveLength(0);
    await act(async () => {
      vi.advanceTimersByTime(LAYOUT_SAVE_MS);
      await Promise.resolve();
    });
    expect(saved).toEqual([
      { pageId: 's1', groupId: null, patch: { label: { tilt: 7 } }, clear: [], view: 'calendar' },
    ]);
  });

  it('hides a photo from the board with "Show on board", and shows it again (0044)', async () => {
    vi.useFakeTimers();
    media(true);
    const photos = [0, 1].map((at) => ({ noteId: 's1-b', path: `a1/s1-${at}.webp` }));
    const { container } = home([{ ...ONE[0], photos }]);
    openLayout(container);
    const row = container.querySelector('[data-layout-photo="a1/s1-1.webp"]')!;
    const show = row.querySelector<HTMLElement>('[data-layout-switch="Show on board"]')!;
    expect(show.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(show);
    // Off the board at once; the panel keeps its row, to turn it back on.
    expect(
      container.querySelector('[data-board-piece="s1"] [data-board-photo-card="a1/s1-1.webp"]'),
    ).toBeNull();
    expect(container.querySelector('[data-layout-photo="a1/s1-1.webp"]')).not.toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(LAYOUT_SAVE_MS);
      await Promise.resolve();
    });
    expect(saved.at(-1)).toMatchObject({
      patch: { photos: { 'a1/s1-1.webp': { hidden: true } } },
    });
    cleanup();

    // Stored hidden: the switch reads off, and turning it on clears the field.
    const hidden = { photos: { 'a1/s1-1.webp': { hidden: true } } };
    const again = home([{ ...ONE[0], photos, layout: hidden }]);
    openLayout(again.container);
    const off = again.container.querySelector<HTMLElement>(
      '[data-layout-photo="a1/s1-1.webp"] [data-layout-switch="Show on board"]',
    )!;
    expect(off.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(off);
    expect(
      again.container.querySelector(
        '[data-board-piece="s1"] [data-board-photo-card="a1/s1-1.webp"]',
      ),
    ).not.toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(LAYOUT_SAVE_MS);
      await Promise.resolve();
    });
    expect(saved.at(-1)).toMatchObject({ clear: ['photos.a1/s1-1.webp.hidden'] });
  });

  it('says whose layout Home draws, and gives a joint page back to its group’s', () => {
    media(true);
    const joint = card('j1', 'Ours', '2026-10-21', {
      joint: true,
      together: true,
      layout: { label: { y: 1 } },
      layoutSource: 'home',
      groupLayout: { label: { y: -1 } },
    });
    const { container } = home([joint]);
    openLayout(container);
    expect(container.querySelector('[data-layout-source]')!.textContent).toBe('Home override');
    fireEvent.click(container.querySelector('[data-layout-use-group]')!);
    expect(reverted).toEqual(['j1']);
    expect(container.querySelector('[data-layout-source]')!.textContent).toBe('Using group layout');
  });
});

describe('a label’s width and style in the panel (review)', () => {
  it('widens the label as Width moves, and swaps a joint label’s fill as Style is picked; Auto hands it back', async () => {
    vi.useFakeTimers();
    media(true);
    const { container } = home([{ ...ONE[0], joint: true, together: true, layoutSource: 'group' }]);
    openLayout(container);
    const label = () =>
      container.querySelector<HTMLElement>('[data-board-piece="s1"] [data-board-label]')!;
    const before = parseFloat(label().style.width);
    fireEvent.change(container.querySelector('input[aria-label="Width"]')!, {
      target: { value: '1.5' },
    });
    expect(parseFloat(label().style.width)).toBeGreaterThan(before);
    // Auto never draws Black (H79): picking it always changes the label.
    const auto = label().className;
    const other = 'ink';
    fireEvent.click(container.querySelector(`[data-layout-choice="${other}"]`)!);
    expect(label().className).toContain('bg-ink');
    await act(async () => {
      vi.advanceTimersByTime(LAYOUT_SAVE_MS);
      await Promise.resolve();
    });
    expect(saved.at(-1)!.patch).toEqual({ label: { width: 1.5, style: other } });
    fireEvent.click(container.querySelector('[data-layout-control="Style"] button')!);
    expect(label().className).toBe(auto);
  });

  it('marks the set style with a dot under its chip, every chip keeping its look (review)', () => {
    media(true);
    const { container } = home([{ ...ONE[0], together: true }]);
    openLayout(container);
    const style = container.querySelector('[data-layout-control="Style"]')!;
    const marked = () =>
      [...style.querySelectorAll('[data-chosen-dot]')].map((dot) => dot.parentElement!);
    // Unset: Auto carries the one dot.
    expect(marked()).toHaveLength(1);
    expect(marked()[0].textContent).toBe('Auto');
    const looks = [...style.querySelectorAll('button')].map((b) => b.className);
    fireEvent.click(style.querySelector('[data-layout-choice="ink"]')!);
    expect(marked()).toHaveLength(1);
    expect(marked()[0].getAttribute('data-layout-choice')).toBe('ink');
    // Picking changes no chip's look: only the dot moved.
    expect([...style.querySelectorAll('button')].map((b) => b.className)).toEqual(looks);
  });

  it('offers Style on my side of someone else’s record too, as on any record (0058)', () => {
    media(true);
    const { container } = home([{ ...ONE[0], side: true, groups: ['Our Group'] }]);
    openLayout(container);
    expect(container.querySelector('[data-layout-control="Style"]')).not.toBeNull();
  });

  it('offers Style, White or Black, on my own record once someone is invited on it (0035)', () => {
    media(true);
    const { container } = home([{ ...ONE[0], together: true }]);
    openLayout(container);
    const style = container.querySelector('[data-layout-control="Style"]')!;
    expect(style).not.toBeNull();
    expect(style.querySelector('[data-layout-choice="white"]')!.textContent).toBe('White');
    expect(style.querySelector('[data-layout-choice="ink"]')!.textContent).toBe('Black');
    // Unset, Auto's pick by the id (H79).
    expect(container.querySelector('[data-board-piece="s1"]')!.getAttribute('data-label')).toBe(
      autoLabel('s1'),
    );
  });

  it('names the white fill after my theme colour in light mode, where it shows as that colour', () => {
    media(true);
    const { container } = home([{ ...ONE[0], together: true }], { color: 'pink', mode: 'light' });
    openLayout(container);
    expect(container.querySelector('[data-layout-choice="white"]')!.textContent).toBe('Pink');
    expect(container.querySelector('[data-layout-choice="ink"]')!.textContent).toBe('Black');
    expect(container.querySelector('[data-layout-choice="outline"]')!.textContent).toBe('Outline');
  });

  it('names the fills after what they show in pastel mode, in the order they look (0036, H72)', () => {
    media(true);
    const { container } = home([{ ...ONE[0], together: true }], { color: 'pink', mode: 'pastel' });
    openLayout(container);
    expect(container.querySelector('[data-layout-choice="white"]')!.textContent).toBe('Pink');
    const style = container.querySelector('[data-layout-control="Style"]')!;
    expect(
      [...style.querySelectorAll('[data-layout-choice]')].map((b) => [
        b.getAttribute('data-layout-choice'),
        b.textContent,
      ]),
    ).toEqual([
      ['white', 'Pink'],
      ['outline', 'Black'],
      ['glass', 'Outline'],
      ['ink', 'Glass'],
      ['none', 'None'],
    ]);
  });

  it('offers Style on any record, with the five styles in order and Auto (0058, H55)', () => {
    media(true);
    for (const cards of [ONE, [{ ...ONE[0], joint: true, together: false }]]) {
      const view = home(cards);
      openLayout(view.container);
      const style = view.container.querySelector('[data-layout-control="Style"]')!;
      expect(
        [...style.querySelectorAll('[data-layout-choice]')].map((b) =>
          b.getAttribute('data-layout-choice'),
        ),
      ).toEqual(['white', 'ink', 'outline', 'glass', 'none']);
      expect(style.querySelector('button')!.textContent).toBe('Auto');
      view.unmount();
    }
  });

  it('turns the icon by Icon tilt, inline or a sticker', () => {
    media(true);
    const { container } = home(ONE);
    openLayout(container);
    fireEvent.change(container.querySelector('input[aria-label="Icon tilt"]')!, {
      target: { value: '9' },
    });
    const icon = container.querySelector<HTMLElement>(
      '[data-board-piece="s1"] [data-board-icon], [data-board-piece="s1"] [data-board-sticker]',
    )!;
    expect(icon.style.transform).toContain('rotate(9deg)');
  });

  it('has no border on a slider’s bar', () => {
    media(true);
    const { container } = home(ONE);
    openLayout(container);
    const range = container.querySelector<HTMLInputElement>('input[aria-label="Width"]')!;
    expect(range.className).toContain('layout-range');
    expect(range.style.getPropertyValue('--fill')).toMatch(/%$/);
  });
});

describe('a period’s layout (review)', () => {
  const PERIOD = {
    ...ONE[0],
    page: { ...ONE[0].page, range: { start: '2026-10-20', end: '2026-10-22' } },
  } as Card;

  it('offers only Text size for a period: it is a tape along its days', () => {
    media(true);
    const { container } = home([PERIOD]);
    openLayout(container);
    const controls = [...container.querySelectorAll('[data-layout-control]')].map((c) =>
      c.getAttribute('data-layout-control'),
    );
    expect(controls).toEqual(['Text size']);
    expect(container.querySelector('[data-layout-group="Icon"]')).toBeNull();
    expect(container.querySelector('[data-layout-group="Wave"]')).toBeNull();
  });

  it('draws a period’s words at its text size, the tape growing and pushing the row down', () => {
    const at = (fontSize?: number) =>
      layoutWeekBoard(
        [
          { ...PERIOD, layout: fontSize ? { label: { fontSize } } : {} },
          card('s2', 'Lynn Canyon', '2026-10-21'),
        ],
        TODAY,
        { width: 980 },
      );
    const plain = at();
    const big = at(16);
    expect(plain.tapes[0].size).toBe(10);
    expect(big.tapes[0].size).toBe(16);
    expect(big.tapes[0].h).toBeGreaterThan(plain.tapes[0].h);
    // The day's label below starts under the taller tape, never on it.
    const below = big.pieces.find((p) => p.id === 's2')!;
    expect(below.y).toBeGreaterThanOrEqual(big.tapes[0].y + big.tapes[0].h);
    cleanup();
    const { container } = board([{ ...PERIOD, layout: { label: { fontSize: 16 } } }]);
    expect(container.querySelector<HTMLElement>('[data-board-band]')!.style.fontSize).toBe('16px');
  });
});

function board(cards: Card[]) {
  return render(
    <MonthBoard
      cards={cards}
      month="2026-10"
      onMonth={() => {}}
      today={TODAY}
      onPick={() => {}}
      categories={CATEGORIES}
    />,
  );
}

describe('hand-set layouts on the calendar (review)', () => {
  it('draws no wave, even one stored as on (H41)', () => {
    media(false);
    const wave: BoardLayoutJson = { wave: { on: true, weight: 3, span: 0.5 } };
    const { container } = board([{ ...ONE[0], layout: wave }]);
    expect(container.querySelector('[data-board-label]')).not.toBeNull();
    expect(container.querySelector('[data-board-wave]')).toBeNull();
  });

  it('grows the label with its text: at 18px the title fits whole, and the label is taller than at 10', () => {
    const at = (fontSize: number) =>
      layoutWeekBoard([{ ...ONE[0], layout: { label: { fontSize } } }], TODAY, { width: 980 })
        .pieces[0];
    const big = at(18);
    const small = at(10);
    expect(big.type.size).toBe(18);
    expect(big.type.lines).toBe(4);
    // Whole: fewer lines than its cap, so no ellipsis.
    expect(big.captionLines).toBeLessThan(big.type.lines);
    expect(big.labelBox.h).toBe(big.pad.top + big.captionLines * big.type.line + big.pad.bottom);
    expect(big.labelBox.h).toBeGreaterThan(small.labelBox.h);
    // On a phone: scaled by the boards' base ratio, never under the floor.
    expect(
      layoutWeekBoard([{ ...ONE[0], layout: { label: { fontSize: 10 } } }], TODAY, { width: 358 })
        .pieces[0].type.size,
    ).toBeGreaterThanOrEqual(10);
  });

  it('draws a hand-set width as set, across the next category when wider than its own, for every recipe', () => {
    for (const layout of [
      { label: { width: 1.5 } },
      { label: { width: 1.5 }, icon: { inline: false } },
      { label: { width: 0.5 }, icon: { inline: true } },
    ] satisfies BoardLayoutJson[]) {
      const piece = layoutWeekBoard([{ ...ONE[0], layout }], TODAY, { width: 980 }).pieces[0];
      const column = 980 / 7;
      expect(piece.labelBox.w).toBeCloseTo(layout.label.width * column, -1);
    }
  });

  it('moves the whole piece and orders it by its layer: every part together, its own steps kept (0038, 0051)', () => {
    media(true);
    // An earlier day, moved by hand and set a layer up; a later day left as it is.
    const moved = { ...ONE[0], layout: { label: { x: 0.1 }, piece: { x: 0.2, y: -1, layer: 2 } } };
    const later = card('s2', 'Lynn Canyon', '2026-10-22');
    const { container } = home([later, moved]);
    const z = (id: string, part: string): string =>
      container.querySelector<HTMLElement>(`[data-board-piece="${id}"] [data-board-${part}]`)!.style
        .zIndex;
    const label = container.querySelector<HTMLElement>(
      '[data-board-piece="s1"] [data-board-label]',
    )!;
    // The label's own X and the piece's add up; Y is the piece's alone.
    expect(label.style.transform).toMatch(/^translate\(/);
    expect(label.style.transform).toContain('px');
    // One order for the view (stacking.ts): its layer puts it over the later
    // day's piece; the label, at the back of its post (0055), and its tap on rank 1.
    expect(z('s1', 'label')).toBe(String(zOf(1, 1)));
    expect(z('s1', 'pick')).toBe(String(zOf(1, 1)));
    expect(z('s2', 'label')).toBe(String(zOf(0, 1)));
    // The piece itself carries no transform or z: no stacking context of its own.
    const piece = container.querySelector<HTMLElement>('[data-board-piece="s1"]')!;
    expect(piece.style.transform).toBe('');
    expect(piece.style.zIndex).toBe('');
  });

  it('a piece moved by hand keeps its place in the order: a later day still draws over it', () => {
    media(true);
    const moved = { ...ONE[0], layout: { photos: {}, label: { x: 0.4 } } };
    const later = card('s2', 'Lynn Canyon', '2026-10-22');
    const { container } = home([later, moved]);
    const z = (id: string): number =>
      Number(
        container.querySelector<HTMLElement>(`[data-board-piece="${id}"] [data-board-label]`)!.style
          .zIndex,
      );
    expect(z('s2')).toBeGreaterThan(z('s1'));
  });

  it('offers Position — X, Y and Layer, under 0 too — and saves it as the piece’s', async () => {
    vi.useFakeTimers();
    media(true);
    // The top card is the later day's; its Layer under 0 sends it beneath the earlier one.
    const { container } = home([card('s2', 'Lynn Canyon', '2026-10-22'), ONE[0]]);
    const z = (id: string): string =>
      container.querySelector<HTMLElement>(`[data-board-piece="${id}"] [data-board-label]`)!.style
        .zIndex;
    expect(z('s2')).toBe(String(zOf(1, 1)));
    openLayout(container, 's2');
    expect(container.querySelector('[data-layout-group="Position"]')).not.toBeNull();
    const slider = container.querySelector<HTMLInputElement>('input[aria-label="Layer"]')!;
    expect(slider.min).toBe('-20');
    expect(slider.max).toBe('20');
    fireEvent.change(slider, { target: { value: '-1' } });
    expect(z('s2')).toBe(String(zOf(0, 1)));
    expect(z('s1')).toBe(String(zOf(1, 1)));
    expect(container.querySelector('[data-layout-control="Layer"]')!.textContent).toContain(
      'Under −1',
    );
    await act(async () => {
      vi.advanceTimersByTime(LAYOUT_SAVE_MS);
      await Promise.resolve();
    });
    expect(saved.at(-1)!.patch).toEqual({ piece: { layer: -1 } });
  });

  it('draws every style set by hand on joint and other records alike; unset, the rule (0058)', () => {
    for (const style of ['none', 'white', 'ink', 'outline', 'glass'] as const) {
      const joint = { ...ONE[0], joint: true, together: true, layout: { label: { style } } };
      const plain = { ...ONE[0], layout: { label: { style } } };
      expect(layoutWeekBoard([joint], TODAY, { width: 980 }).pieces[0].label).toBe(style);
      expect(layoutWeekBoard([plain], TODAY, { width: 980 }).pieces[0].label).toBe(style);
    }
    // Auto: plain and joint alike, the pick by the id (H79).
    expect(layoutWeekBoard([ONE[0]], TODAY, { width: 980 }).pieces[0].label).toBe(autoLabel('s1'));
    const joint = { ...ONE[0], joint: true, together: true };
    expect(layoutWeekBoard([joint], TODAY, { width: 980 }).pieces[0].label).toBe(autoLabel('s1'));
  });

  it('keeps a joint record’s faces whatever its style (0058)', () => {
    media(true);
    const joint = {
      ...ONE[0],
      joint: true,
      together: true,
      writers: [{ authorId: 'u-mina', initials: 'MK' }],
      layout: { label: { style: 'none' as const } },
    };
    const { container } = home([joint]);
    const piece = container.querySelector('[data-board-piece="s1"]')!;
    expect(piece.getAttribute('data-label')).toBe('none');
    expect(
      piece.querySelector('[data-board-label] [data-faces], [data-board-label] .bg-joint-face'),
    ).not.toBeNull();
  });

  it('lets Inline pick the recipe and a hand-set size fix the sticker', () => {
    const b = layoutWeekBoard(
      [{ ...ONE[0], layout: { icon: { inline: false, size: 3 } } }],
      TODAY,
      {
        width: 980,
      },
    ).pieces[0];
    expect(b.recipe).toBe('B');
    expect(b.stickerBox!.w).toBe(Math.round(3 * b.type.line));
    const a = layoutWeekBoard([{ ...ONE[0], layout: { icon: { inline: true } } }], TODAY, {
      width: 980,
    }).pieces[0];
    expect(a.recipe).toBe('A');
  });
});

describe('hiding the icon or the label, and the order within a post (0055)', () => {
  const settle = async () =>
    act(async () => {
      vi.advanceTimersByTime(LAYOUT_SAVE_MS);
      await Promise.resolve();
    });
  const open = (cards: Card[]) => {
    const view = home(cards);
    openLayout(view.container);
    return view;
  };
  const control = (root: Element, name: string) =>
    root.querySelector<HTMLButtonElement>(`[data-layout-switch="${name}"]`)!;

  it('hides the label from the board, saved as label.hidden', async () => {
    vi.useFakeTimers();
    media(true);
    const { container } = open(ONE);
    fireEvent.click(control(container, 'Show label on board'));
    await settle();
    expect(saved.at(-1)!.patch).toEqual({ label: { hidden: true } });
    vi.useRealTimers();
  });

  it('keeps at least one of photos, icon and label: the last one’s switch is off', () => {
    media(true);
    const { container } = open([{ ...ONE[0], layout: { label: { hidden: true } } }]);
    const iconSwitch = control(container, 'Show icon on board');
    expect(iconSwitch.disabled).toBe(true);
    expect(iconSwitch.textContent).toContain('Keep at least one');
    expect(control(container, 'Show label on board').disabled).toBe(false);
  });

  it('moves a part up within the post, the whole order saved back to front', async () => {
    vi.useFakeTimers();
    media(true);
    // A stored wave is no part of the order (H41).
    const { container } = open([{ ...ONE[0], layout: { wave: { on: true } } }]);
    const items = () =>
      [...container.querySelectorAll('[data-part-order-item]')].map((b) =>
        b.getAttribute('data-part-order-item'),
      );
    // Front first: its sticker over the label, by default.
    expect(items()).toEqual(['icon', 'label']);
    fireEvent.click(container.querySelector('[data-part-order-item="label"]')!);
    fireEvent.click(container.querySelector('[data-part-order-up]')!);
    // Drawn at once, saved when it rests.
    expect(items()).toEqual(['label', 'icon']);
    await settle();
    expect(saved.at(-1)!.patch).toEqual({ order: ['icon', 'label'] });
    vi.useRealTimers();
  });
});
