// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const drops: Record<string, unknown>[] = [];
/** What was written, in order: the page, then its description. */
const written: string[] = [];
const described: [string, string][] = [];
vi.mock('@/features/page/actions', () => ({
  dropPage: (input: Record<string, unknown>) => {
    drops.push(input);
    written.push('page');
    return Promise.resolve({ ok: true, page: { id: 's-new', title: input.title } });
  },
  setPageDescription: (id: string, text: string) => {
    described.push([id, text]);
    written.push('description');
    return Promise.resolve({ ok: true });
  },
}));
const placed: { pageId: string; picks: { groupId: string; groupCategoryId: string }[] }[] = [];
const joints: Record<string, unknown>[] = [];
const owns: Record<string, unknown>[] = [];
vi.mock('@/features/group/actions', () => ({
  placeNewPage: (pageId: string, picks: { groupId: string; groupCategoryId: string }[]) => {
    placed.push({ pageId, picks });
    return Promise.resolve({ ok: true });
  },
  createJointPage: (input: Record<string, unknown>) => {
    joints.push(input);
    return Promise.resolve({ ok: true, id: input.id });
  },
  dropOwnGroupPage: (input: Record<string, unknown>) => {
    owns.push(input);
    return Promise.resolve({ ok: true, id: input.id });
  },
}));
const pathname = '/';
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => pathname,
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}));
vi.mock('@/lib/compress-image', async (actual) => ({
  ...(await actual<typeof import('@/lib/compress-image')>()),
  compressImage: (file: File) =>
    Promise.resolve({ full: { blob: file, size: { w: 4, h: 3 } }, display: null }),
}));
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'a1' } } }) },
    storage: { from: () => ({ upload: () => Promise.resolve({ error: null }) }) },
  }),
}));

import { ownGroupColumn } from '@/features/home/grid';
import { InputSheetProvider, type PendingDrop } from '@/features/input-sheet/sheet-provider';
import { PeopleProvider } from '@/features/people/people-provider';
import type { AudienceGroup } from '@/features/group/audience-sheet';
import type { GroupScope } from '@/features/group/compose-scope';
import { SHEET_MAX_HEIGHT, PageSheet, type DropHandoff } from '@/features/page-sheet/page-sheet';
import type { PageSummary } from '@/features/page/summary';
import { composeDrop, splitTitle } from '@/features/page-sheet/split-title';
import type { MyCategory } from '@/lib/queries/profile';

const TZ = 'America/Vancouver';
const TODAY = '2026-09-25';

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
  category('c-place', 'Place', '📍', 0),
  category('c-mood', 'Mood', '🌤️', 1),
  category('c-day', 'Day', '🖋', 2),
];
/** The groups I am in, with their categories: Audience's rows and chips. */
const GROUPS: AudienceGroup[] = [
  {
    id: 'p-ours',
    name: 'Our Group',
    categories: [
      { id: 'pl-trips', name: 'Trips', icon: '🏕' },
      { id: 'pl-notes', name: 'Notes', icon: '📓' },
    ],
  },
  {
    id: 'p-crew',
    name: 'Crew',
    categories: [
      { id: 'cr-out', name: 'Outings', icon: '🚲' },
      { id: 'cr-chat', name: 'Chat', icon: '💬' },
    ],
  },
];
/** Nothing about a category is kept on the device any more (H75, 2026-11-04). */
const kept = (): string[] =>
  Object.keys(window.localStorage).filter((key) => key.startsWith('weming.audience'));

beforeEach(() => {
  drops.length = 0;
  placed.length = 0;
  joints.length = 0;
  owns.length = 0;
  handoffs.length = 0;
  window.URL.createObjectURL = () => 'blob:preview';
  window.localStorage.clear();
});
afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

/** The handoffs the sheet made: the post as the ground should show it, and its month. */
const handoffs: { page: PageSummary; month: string }[] = [];

function sheet({ groups = GROUPS }: { groups?: AudienceGroup[] } = {}) {
  const onDrop = vi.fn((drop: DropHandoff) => {
    handoffs.push({ page: drop.page, month: drop.month });
    void drop.commit();
  });
  const view = render(
    <PageSheet
      context={{
        categories: CATEGORIES,
        timeZone: TZ,
        today: TODAY,
        groups,
        initials: 'YL',
      }}
      onClose={() => {}}
      onDrop={onDrop}
    />,
  );
  return { ...view, onDrop, drop: () => view.getByText('Drop') as HTMLButtonElement };
}

describe('the composer’s top line and the description (review)', () => {
  beforeEach(() => {
    written.length = 0;
    described.length = 0;
  });

  it('shows `…` at the end of the title’s row, nothing above it, and no face of mine; no description field unasked', () => {
    const view = sheet();
    const titleRow = view.container.querySelector('[data-sheet-title]')!.parentElement!;
    expect(view.container.querySelector('[data-compose-author]')).toBeNull();
    expect(titleRow.lastElementChild!.querySelector('[data-compose-more]')).not.toBeNull();
    // The sheet opens on the title: no line of its own above it.
    const composer = view.container.querySelector('[data-page-composer]')!;
    expect(composer.firstElementChild).toBe(titleRow);
    expect(view.container.querySelector('[data-compose-description-field]')).toBeNull();
    expect(view.container.textContent).not.toContain('Add page description');
  });

  it('adds the description from `…`, faint until written, and saves it after the page', async () => {
    const view = sheet();
    fireEvent.click(view.container.querySelector('[data-compose-more]')!);
    fireEvent.click(view.container.querySelector('[data-compose-description="add"]')!);
    const field = view.container.querySelector<HTMLTextAreaElement>(
      '[data-compose-description-field]',
    )!;
    expect(document.activeElement).toBe(field);
    expect(field.className).toContain('placeholder:opacity-30');
    // A divider under it, as on the post's page, between it and the body.
    expect(field.className).toMatch(/\bborder-b\b/);
    expect(field.className).toContain('border-gray-100');
    fireEvent.change(field, { target: { value: '  Three days up north.  ' } });
    fireEvent.change(view.getByLabelText('Title'), { target: { value: 'Whistler' } });
    fireEvent.click(view.drop());
    await waitFor(() => expect(described).toHaveLength(1));
    expect(written).toEqual(['page', 'description']);
    expect(described[0][1]).toBe('Three days up north.');
    expect(described[0][0]).toBe(drops.at(-1)!.id);
    expect(handoffs.at(-1)!.page).toMatchObject({ description: 'Three days up north.' });
    // The next page starts without one.
    expect(view.container.querySelector('[data-compose-description-field]')).toBeNull();
  });

  it('drops nothing of a description hidden again', async () => {
    const view = sheet();
    fireEvent.click(view.container.querySelector('[data-compose-more]')!);
    fireEvent.click(view.container.querySelector('[data-compose-description="add"]')!);
    fireEvent.change(view.container.querySelector('[data-compose-description-field]')!, {
      target: { value: 'Not this' },
    });
    fireEvent.click(view.container.querySelector('[data-compose-more]')!);
    fireEvent.click(view.container.querySelector('[data-compose-description="hide"]')!);
    expect(view.container.querySelector('[data-compose-description-field]')).toBeNull();
    fireEvent.change(view.getByLabelText('Title'), { target: { value: 'Whistler' } });
    fireEvent.click(view.drop());
    await waitFor(() => expect(written).toEqual(['page']));
    expect(described).toEqual([]);
  });
});

describe('the first line is the title (SPEC 6)', () => {
  it('splits at the first Enter, and a single line is untitled', () => {
    expect(splitTitle('Whistler\nsea to sky\nfog the whole way')).toEqual({
      title: 'Whistler',
      body: 'sea to sky\nfog the whole way',
    });
    expect(splitTitle('coffee went cold')).toEqual({ title: '', body: 'coffee went cold' });
    expect(splitTitle('Just a title\n')).toEqual({ title: 'Just a title', body: '' });
    // Across the two fields: a title alone is a titled post with nothing in
    // it yet, never an untitled block; the dump is a line in the content alone.
    expect(composeDrop('Whistler', '')).toEqual({ title: 'Whistler', body: '' });
    expect(composeDrop('Whistler', 'sea to sky')).toEqual({
      title: 'Whistler',
      body: 'sea to sky',
    });
    expect(composeDrop('', 'coffee went cold')).toEqual({
      title: '',
      body: 'coffee went cold',
    });
  });

  it('commits a title alone as a titled post with nothing in it yet', async () => {
    const view = sheet();
    fireEvent.change(view.getByLabelText('Title'), { target: { value: 'Whistler' } });
    fireEvent.click(view.drop());
    await waitFor(() => expect(drops).toHaveLength(1));
    expect(drops[0]).toMatchObject({ title: 'Whistler', body: '' });
    expect(handoffs[0].page).toMatchObject({ title: 'Whistler', count: 0, ghostTitle: null });
  });

  it('keeps a title-only post’s date as its own declaration, with no note to carry it', async () => {
    const view = sheet();
    fireEvent.change(view.getByLabelText('Title'), { target: { value: 'Whistler' } });
    fireEvent.change(view.getByLabelText('Date'), { target: { value: '2026-09-20' } });
    fireEvent.click(view.drop());
    await waitFor(() => expect(drops).toHaveLength(1));
    expect(drops[0]).toMatchObject({ declaredStart: '2026-09-20', declaredEnd: null, body: '' });
  });

  it('puts the date on the post, never on its first note (H24)', async () => {
    const view = sheet();
    fireEvent.change(view.getByLabelText('Content'), { target: { value: 'a' } });
    fireEvent.click(view.drop());
    await waitFor(() => expect(drops).toHaveLength(1));
    expect(drops[0]).toMatchObject({ declaredStart: TODAY, declaredEnd: null });
    expect(drops[0]).not.toHaveProperty('occurredOn');
    expect(drops[0]).not.toHaveProperty('occurredTime');
  });

  it('commits a line in the content alone as an untitled post whose line is its block', async () => {
    const view = sheet();
    expect(view.drop().disabled).toBe(true);
    fireEvent.change(view.getByLabelText('Content'), { target: { value: 'coffee went cold' } });
    fireEvent.click(view.drop());
    await waitFor(() => expect(drops).toHaveLength(1));
    expect(drops[0]).toMatchObject({
      title: '',
      body: 'coffee went cold',
      declaredCategoryId: null,
      sessionId: null,
      // Today is in the field from the start: the post's date (H24).
      declaredStart: TODAY,
    });
    // Handed over at once, the post as the ground should show it: a real id,
    // an untitled post of one block resting on today.
    expect(handoffs).toHaveLength(1);
    expect(handoffs[0].month).toBe('2026-09');
    expect(handoffs[0].page).toMatchObject({ title: '', count: 1, orphan: false });
    expect(handoffs[0].page.ghostTitle).toBe('coffee went cold');
    expect(handoffs[0].page.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(drops[0]).toMatchObject({ id: handoffs[0].page.id });
  });

  it('commits the title field as the title and the body field as the first block', async () => {
    const view = sheet();
    fireEvent.change(view.getByLabelText('Title'), { target: { value: 'Whistler' } });
    fireEvent.change(view.getByLabelText('Content'), {
      target: { value: 'sea to sky\n\nfog the whole way' },
    });
    fireEvent.click(view.drop());
    await waitFor(() => expect(drops).toHaveLength(1));
    expect(drops[0]).toMatchObject({ title: 'Whistler', body: 'sea to sky\n\nfog the whole way' });
  });

  it('takes the post\u2019s own icon, one glyph, and leaves it empty for the category to stand in', async () => {
    const view = sheet();
    const icon = view.getByLabelText('Icon');
    expect(icon.getAttribute('data-emoji-input')).not.toBeNull();
    fireEvent.change(icon, { target: { value: '🎬🍿' } });
    expect((icon as HTMLInputElement).value).toBe('🎬');
    fireEvent.change(view.getByLabelText('Title'), { target: { value: 'Toy Story 5' } });
    fireEvent.click(view.drop());
    await waitFor(() => expect(drops).toHaveLength(1));
    expect(drops[0]).toMatchObject({ title: 'Toy Story 5', icon: '🎬' });
    fireEvent.change(view.getByLabelText('Title'), { target: { value: 'No icon' } });
    fireEvent.click(view.drop());
    await waitFor(() => expect(drops).toHaveLength(2));
    expect(drops[1]).toMatchObject({ title: 'No icon', icon: null });
  });

  it('puts the content first: the cursor in it, a small optional title above (H75)', () => {
    const { container } = sheet();
    const title = container.querySelector<HTMLTextAreaElement>('[data-sheet-title]')!;
    const body = container.querySelector<HTMLTextAreaElement>('[data-sheet-body]')!;
    expect(title.placeholder).toBe('Title');
    expect(body.placeholder).toBe('Enter the content');
    expect(document.activeElement).toBe(body);
    expect(title.className).toContain('text-lg');
    expect(title.className).not.toContain('text-3xl');
    expect(body.className).toContain('text-lg');
    expect(title.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('drops a line with no title as an untitled post: no title is made up (H21)', async () => {
    const view = sheet();
    fireEvent.change(view.getByLabelText('Content'), { target: { value: 'a line, no title' } });
    fireEvent.click(view.getByText('Day'));
    fireEvent.click(view.drop());
    await waitFor(() => expect(drops).toHaveLength(1));
    expect(drops[0]).toMatchObject({ title: '', body: 'a line, no title' });
  });

  it('moves from the title to the content on Enter: the first line stays the title', () => {
    const { container } = sheet();
    const title = container.querySelector<HTMLTextAreaElement>('[data-sheet-title]')!;
    const body = container.querySelector<HTMLTextAreaElement>('[data-sheet-body]')!;
    title.focus();
    fireEvent.keyDown(title, { key: 'Enter' });
    expect(document.activeElement).toBe(body);
    fireEvent.change(title, { target: { value: 'two\nlines' } });
    expect(title.value).toBe('twolines');
  });

  it('stays in the title while an IME is composing: that Enter commits the character', () => {
    const { container } = sheet();
    const title = container.querySelector<HTMLTextAreaElement>('[data-sheet-title]')!;
    title.focus();
    fireEvent.keyDown(title, { key: 'Enter', isComposing: true });
    expect(document.activeElement).toBe(title);
    fireEvent.keyDown(title, { key: 'Enter', keyCode: 229 });
    expect(document.activeElement).toBe(title);
  });

  it('walks back to the end of the title on Backspace at the start of the content', () => {
    const { container } = sheet();
    const title = container.querySelector<HTMLTextAreaElement>('[data-sheet-title]')!;
    const body = container.querySelector<HTMLTextAreaElement>('[data-sheet-body]')!;
    fireEvent.change(title, { target: { value: 'Whistler' } });
    fireEvent.change(body, { target: { value: 'sea to sky' } });
    body.focus();
    body.setSelectionRange(0, 0);
    fireEvent.keyDown(body, { key: 'Backspace' });
    expect(document.activeElement).toBe(title);
    expect(title.selectionStart).toBe('Whistler'.length);
    expect(body.value).toBe('sea to sky');

    // Anywhere else in the body, Backspace is Backspace.
    body.focus();
    body.setSelectionRange(3, 3);
    fireEvent.keyDown(body, { key: 'Backspace' });
    expect(document.activeElement).toBe(body);
  });

  it('opens with today as the post’s date, days only; removed, the post still rests on today', async () => {
    const view = sheet();
    expect((view.getByLabelText('Date') as HTMLInputElement).value).toBe(TODAY);
    // The post's days have no clock (H24).
    expect(view.queryByLabelText('Time')).toBeNull();
    fireEvent.click(view.getByLabelText('Remove the time'));
    expect(view.getByText('+ Add Date')).toBeTruthy();
    fireEvent.change(view.getByLabelText('Content'), { target: { value: 'a' } });
    fireEvent.click(view.drop());
    await waitFor(() => expect(drops).toHaveLength(1));
    expect(drops[0]).toMatchObject({ declaredStart: TODAY });
  });
});

describe('the sheet’s shape', () => {
  it('is one white sheet on the dimmed ground, capped near fullscreen by the safe area', () => {
    const { container, getByRole } = sheet();
    const dialog = getByRole('dialog');
    expect(dialog.className).toContain(SHEET_MAX_HEIGHT);
    expect(SHEET_MAX_HEIGHT).toMatch(/100dvh/);
    expect(SHEET_MAX_HEIGHT).toMatch(/safe-area-inset-top/);
    expect(dialog.className).toContain('bg-white');
    // One neutral backdrop in every theme (H78s).
    expect(container.querySelector('[aria-label="Close"]')!.className).toContain('scrim');
    expect(getByRole('dialog').querySelector('textarea')!.getAttribute('placeholder')).toBe(
      'Title',
    );
  });

  it('fills the selected category chip with the accent and declares it (H21f, H78j)', async () => {
    const view = sheet();
    fireEvent.click(view.getByText('Place'));
    expect(view.getByText('Place').className).toContain('bg-(--accent-fill)');
    expect(view.getByText('Place').className).not.toContain('bg-main-900');
    // A chip alone is a valid post: the zero-character diary (E1).
    expect(view.drop().disabled).toBe(false);
    fireEvent.click(view.drop());
    await waitFor(() => expect(drops).toHaveLength(1));
    expect(drops[0]).toMatchObject({ declaredCategoryId: 'c-place', body: '' });
  });

  it('has no Timer, no per-note audience, no mode toggle, no Add to Page', () => {
    const { queryByText, queryByRole, container } = sheet();
    expect(queryByText('Timer')).toBeNull();
    // The post's Share to row is the one audience here (H75); notes have none.
    expect(container.querySelectorAll('[data-share-to]')).toHaveLength(1);
    expect(container.querySelector('[data-audience-chip]')).toBeNull();
    expect(queryByText(/everyone/i)).toBeNull();
    expect(queryByRole('group', { name: 'View' })).toBeNull();
    expect(queryByText('+ Add to page')).toBeNull();
  });
});

describe('the affordances under the text', () => {
  it('dates the post, and the ground scopes to that month on commit', async () => {
    const view = sheet();
    fireEvent.change(view.getByLabelText('Content'), { target: { value: 'a' } });
    fireEvent.change(view.getByLabelText('Date'), { target: { value: '2026-08-17' } });
    fireEvent.click(view.drop());
    await waitFor(() => expect(drops).toHaveLength(1));
    expect(drops[0]).toMatchObject({ declaredStart: '2026-08-17' });
    expect(handoffs[0].month).toBe('2026-08');
    expect(handoffs[0].page.range).toEqual({ start: '2026-08-17', end: '2026-08-17' });
  });

  it('gives the first block a day inside the post’s range, and none without a range (0031)', async () => {
    const view = sheet();
    fireEvent.change(view.getByLabelText('Content'), { target: { value: 'surf' } });
    expect(view.queryByLabelText('Day')).toBeNull();
    fireEvent.change(view.getByLabelText('Date'), { target: { value: '2026-09-20' } });
    fireEvent.click(view.getByText('+ add end date'));
    fireEvent.change(view.getByLabelText('End date'), { target: { value: '2026-09-28' } });
    // Today (Sep 25) is inside Sep 20–28: the chip starts there, the range's days only.
    const day = view.getByLabelText('Day') as HTMLSelectElement;
    expect(day.value).toBe(TODAY);
    expect(day.options).toHaveLength(9);
    fireEvent.change(day, { target: { value: '2026-09-22' } });
    fireEvent.click(view.drop());
    await waitFor(() => expect(drops).toHaveLength(1));
    expect(drops[0]).toMatchObject({
      declaredStart: '2026-09-20',
      declaredEnd: '2026-09-28',
      blockDay: '2026-09-22',
    });
  });

  it('has no session field: sessions are date-based, a post is shelved by its dates', () => {
    const { queryByText, container } = sheet();
    expect(queryByText('+ Add to Session')).toBeNull();
    expect(container.querySelector('[data-session-chip]')).toBeNull();
  });

  it('offers + Add Image', () => {
    const { getByText, container } = sheet();
    expect(getByText('+ Add Image')).toBeTruthy();
    expect(container.querySelector('[data-media-input]')).not.toBeNull();
  });
});

describe('the Share to row (H75, revising H45(b))', () => {
  /** A phone (the category picker a bottom sheet) or a wide screen (a popover). */
  const media = (wide: boolean): void => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: (query: string) => ({
        matches: wide && query.includes('min-width'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
    });
  };
  beforeEach(() => media(false));
  const chip = (view: ReturnType<typeof sheet>, id: string) =>
    view.container.querySelector(`[data-share-group="${id}"]`) as HTMLElement;
  const on = (view: ReturnType<typeof sheet>, id: string) => chip(view, id).hasAttribute('data-on');
  const turn = (view: ReturnType<typeof sheet>, id: string) =>
    fireEvent.click(
      chip(view, id).matches('button') ? chip(view, id) : chip(view, id).querySelector('button')!,
    );
  const category = (view: ReturnType<typeof sheet>, id: string) =>
    chip(view, id).querySelector('[data-share-category]')?.textContent;

  it('starts with every group off and says only you can see it, for every category (H45)', () => {
    const view = sheet();
    for (const name of ['Place', 'Mood', 'Day']) {
      fireEvent.click(view.getAllByText(name)[0]);
      expect(on(view, 'p-ours')).toBe(false);
      expect(on(view, 'p-crew')).toBe(false);
      expect(view.container.querySelector('[data-share-private]')!.textContent).toBe(
        'Only you can see this',
      );
    }
  });

  it('turns a group on at once, its category as the category row’s own chip', () => {
    // A category remembered by an older build is never read.
    window.localStorage.setItem('weming.audience.lastPickByGroup', '{"p-crew":"cr-chat"}');
    const view = sheet();
    fireEvent.click(view.getByText('Day'));
    turn(view, 'p-crew');
    expect(on(view, 'p-crew')).toBe(true);
    expect(category(view, 'p-crew')).toBe('🚲Outings');
    // The category row's chip shape, with a chevron: it opens a picker.
    const nested = chip(view, 'p-crew').querySelector('[data-share-category]')!;
    expect(nested.className).toMatch(/rounded-full px-2\.5 py-1 text-xs/);
    expect(nested.getAttribute('aria-haspopup')).toBe('dialog');
    expect(nested.querySelector('svg')).not.toBeNull();
    expect(view.container.querySelector('[data-share-private]')).toBeNull();
  });

  it('else on the group category named as my category, else the group’s first: never waits on a category', () => {
    const named: AudienceGroup[] = [
      {
        id: 'p-pan',
        name: 'Pancake',
        categories: [
          { id: 'pk-food', name: 'Food', icon: '🍳' },
          { id: 'pk-day', name: 'day', icon: '🖋' },
        ],
      },
      ...GROUPS,
    ];
    const view = sheet({ groups: named });
    fireEvent.click(view.getByText('Day'));
    turn(view, 'p-pan');
    expect(category(view, 'p-pan')).toBe('🖋day');
    turn(view, 'p-crew');
    expect(category(view, 'p-crew')).toBe('🚲Outings');
    // Nothing is remembered.
    expect(kept()).toEqual([]);
  });

  it('changes a group’s category from its category chip, never toggling the group, remembering nothing', () => {
    const view = sheet();
    fireEvent.click(view.getByText('Day'));
    turn(view, 'p-crew');
    fireEvent.click(chip(view, 'p-crew').querySelector('[data-share-category]')!);
    expect(on(view, 'p-crew')).toBe(true);
    const categories = document.querySelector('[data-share-categories="p-crew"]')!;
    // The category row's chips, the current one selected.
    expect(categories.querySelectorAll('button[aria-pressed="true"]')).toHaveLength(1);
    expect(categories.querySelector('button[aria-pressed="true"]')!.textContent).toBe('🚲Outings');
    fireEvent.click(categories.querySelectorAll('button')[1]);
    expect(document.querySelector('[data-share-categories="p-crew"]')).toBeNull();
    expect(category(view, 'p-crew')).toBe('💬Chat');
    expect(kept()).toEqual([]);
    // On a phone the categories were a bottom sheet.
    fireEvent.click(chip(view, 'p-crew').querySelector('[data-share-category]')!);
    expect(document.querySelector('[data-group-sheet="Category in Crew"]')).not.toBeNull();
    fireEvent.click(document.querySelector('[data-share-categories="p-crew"] button')!);
    // Off again: nothing is shared.
    turn(view, 'p-crew');
    expect(on(view, 'p-crew')).toBe(false);
    expect(view.container.querySelector('[data-share-private]')).not.toBeNull();
  });

  it('closed and opened again, a group turned on starts auto again: a hand pick lasts one draft', () => {
    const first = sheet();
    fireEvent.click(first.getByText('Day'));
    turn(first, 'p-crew');
    fireEvent.click(chip(first, 'p-crew').querySelector('[data-share-category]')!);
    fireEvent.click(
      document.querySelector('[data-share-categories="p-crew"]')!.querySelectorAll('button')[1],
    );
    expect(category(first, 'p-crew')).toBe('💬Chat');
    // Closed: the sheet is gone, and its draft with it.
    first.unmount();
    const again = sheet();
    expect(on(again, 'p-crew')).toBe(false);
    fireEvent.click(again.getByText('Day'));
    turn(again, 'p-crew');
    // Crew has no Day category: its first, as auto — not the Chat picked before.
    expect(category(again, 'p-crew')).toBe('🚲Outings');
  });

  it('opens the categories as a popover on a wide screen, closed by Escape or a press outside', () => {
    media(true);
    const view = sheet();
    turn(view, 'p-crew');
    const open = () =>
      fireEvent.click(chip(view, 'p-crew').querySelector('[data-share-category]')!);
    open();
    expect(view.container.querySelector('[data-share-category-popover]')).not.toBeNull();
    expect(document.querySelector('[data-group-sheet]')).toBeNull();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(view.container.querySelector('[data-share-category-popover]')).toBeNull();
    open();
    fireEvent.pointerDown(document.body);
    expect(view.container.querySelector('[data-share-category-popover]')).toBeNull();
    expect(on(view, 'p-crew')).toBe(true);
  });

  it('keeps an auto group on its category when my new category has no namesake there', () => {
    const view = sheet();
    fireEvent.click(view.getByText('Place'));
    turn(view, 'p-ours');
    fireEvent.click(view.getAllByText('Day')[0]);
    expect(category(view, 'p-ours')).toBe('🏕Trips');
  });

  it('moves an auto group to the namesake of my new category; a picked one stays (H75)', () => {
    const named: AudienceGroup[] = [
      {
        id: 'p-pan',
        name: 'Pancake',
        categories: [
          { id: 'pk-mood', name: 'Mood', icon: '🌙' },
          { id: 'pk-day', name: 'Day', icon: '🖋' },
        ],
      },
      ...GROUPS,
    ];
    const view = sheet({ groups: named });
    fireEvent.click(view.getByText('Day'));
    turn(view, 'p-pan');
    expect(category(view, 'p-pan')).toBe('🖋Day');
    fireEvent.click(view.getAllByText('Mood')[0]);
    expect(category(view, 'p-pan')).toBe('🌙Mood');
    // Picked by hand: it stays through a category change.
    fireEvent.click(chip(view, 'p-pan').querySelector('[data-share-category]')!);
    fireEvent.click(
      document.querySelector('[data-share-categories="p-pan"]')!.querySelectorAll('button')[1],
    );
    fireEvent.click(view.getAllByText('Mood')[0]);
    fireEvent.click(view.getAllByText('Mood')[0]);
    expect(category(view, 'p-pan')).toBe('🖋Day');
  });

  it('places the dropped record where the row says, on its group category', async () => {
    const view = sheet();
    fireEvent.change(view.getByLabelText('Content'), { target: { value: 'Twin Falls' } });
    fireEvent.click(view.getByText('Place'));
    turn(view, 'p-ours');
    fireEvent.click(view.drop());
    await waitFor(() => expect(placed).toHaveLength(1));
    expect(placed[0].picks).toEqual([{ groupId: 'p-ours', groupCategoryId: 'pl-trips' }]);
  });

  it('places nothing for a record that is Only me', async () => {
    const view = sheet();
    fireEvent.change(view.getByLabelText('Content'), { target: { value: 'private' } });
    fireEvent.click(view.getByText('Day'));
    fireEvent.click(view.drop());
    await waitFor(() => expect(drops).toHaveLength(1));
    expect(placed).toEqual([]);
  });

  it('is not there for someone in no group', () => {
    const view = sheet({ groups: [] });
    expect(view.container.querySelector('[data-share-to]')).toBeNull();
  });
});

describe('compose from a group (H23, 0033)', () => {
  const SCOPE: GroupScope = {
    groupId: 'p-ours',
    groupName: 'Our Group',
    categories: [
      { id: 'pl-trips', name: 'Trips', icon: '🏕' },
      { id: 'pl-notes', name: 'Notes', icon: '📓' },
    ],
    members: [
      { id: 'a1', name: 'Yoonji', initials: 'YL' },
      { id: 'u-mina', name: 'Mina', initials: 'MK' },
      { id: 'u-jae', name: 'Jae', initials: 'JP' },
    ],
  };
  /** What the group sheet handed over, Home's seating included. */
  const groupDrops: PendingDrop[] = [];
  beforeEach(() => {
    groupDrops.length = 0;
  });
  function groupSheet(scope: GroupScope = SCOPE) {
    const onDrop = vi.fn((drop: DropHandoff) => {
      groupDrops.push(drop as PendingDrop);
      void drop.commit();
    });
    const view = render(
      <PeopleProvider me="a1" people={{}}>
        <InputSheetProvider>
          <PageSheet
            context={{
              categories: CATEGORIES,
              timeZone: TZ,
              today: TODAY,
              groups: GROUPS,
              initials: 'YL',
            }}
            group={scope}
            onClose={() => {}}
            onDrop={onDrop}
          />
        </InputSheetProvider>
      </PeopleProvider>,
    );
    return { ...view, onDrop, drop: () => view.getByText('Drop') as HTMLButtonElement };
  }
  type View = ReturnType<typeof groupSheet>;
  const pickCategory = (view: View, id: string) =>
    fireEvent.click(view.container.querySelector(`[data-pick-group-category="${id}"]`)!);
  const face = (view: View, id: string) =>
    view.container.querySelector(`[data-together-face="${id}"]`) as HTMLButtonElement | null;
  const everyone = (view: View) =>
    view.container.querySelector('[data-together-everyone] [role="switch"]') as HTMLButtonElement;
  const pressed = (el: Element | null) => el?.getAttribute('aria-pressed');
  const hint = (view: View) => view.container.querySelector('[data-landing-hint]')!.textContent;

  it('shows the group’s categories alone, with no My categories tab, no Audience and no Just mine', () => {
    const view = groupSheet();
    expect(view.container.querySelector('[data-share-to]')).toBeNull();
    expect(view.queryByRole('tab', { name: 'My categories' })).toBeNull();
    expect(view.container.querySelectorAll('[data-pick-group-category]')).toHaveLength(2);
    expect(view.container.querySelector('[data-audience-chip]')).toBeNull();
    expect(view.queryByRole('switch', { name: 'Just mine' })).toBeNull();
    pickCategory(view, 'pl-trips');
    expect(view.container.querySelector('[data-audience-chip]')).toBeNull();
  });

  it('offers With: Everyone with its switch, then the other members’ faces, never mine', () => {
    const view = groupSheet();
    const together = view.container.querySelector('[data-together]')!;
    expect(together.textContent).toContain('With');
    expect(together.textContent).not.toContain('Together');
    expect(view.container.querySelector('[data-together-everyone]')!.textContent).toBe('@everyone');
    expect(everyone(view).getAttribute('aria-checked')).toBe('false');
    expect(face(view, 'a1')).toBeNull();
    expect(pressed(face(view, 'u-mina'))).toBe('false');
    expect(pressed(face(view, 'u-jae'))).toBe('false');
  });

  it('with nobody in Together, drops my group record on the chosen group category', async () => {
    const view = groupSheet();
    expect(view.drop().disabled).toBe(true);
    fireEvent.change(view.getByLabelText('Content'), { target: { value: 'my notes' } });
    // A group category must be chosen, or it would not land in the group.
    expect(view.drop().disabled).toBe(true);
    pickCategory(view, 'pl-notes');
    expect(hint(view)).toBe('Yours · in Our Group');
    fireEvent.click(view.drop());
    await waitFor(() => expect(owns).toHaveLength(1));
    expect(owns[0]).toMatchObject({
      groupId: 'p-ours',
      groupCategoryId: 'pl-notes',
      body: 'my notes',
      declaredStart: TODAY,
    });
    expect(joints).toEqual([]);
    expect(drops).toEqual([]);
    expect(placed).toEqual([]);
  });

  it('with faces picked, drops a joint record inviting them', async () => {
    const view = groupSheet();
    fireEvent.change(view.getByLabelText('Content'), { target: { value: 'Rematch Friday' } });
    pickCategory(view, 'pl-trips');
    fireEvent.click(face(view, 'u-mina')!);
    expect(pressed(face(view, 'u-mina'))).toBe('true');
    expect(hint(view)).toBe('Together with Mina');
    fireEvent.click(view.drop());
    await waitFor(() => expect(joints).toHaveLength(1));
    // The record carries the group category and the date; my note carries no category (H24).
    expect(joints[0]).toMatchObject({
      groupId: 'p-ours',
      groupCategoryId: 'pl-trips',
      declaredStart: TODAY,
      invitees: ['u-mina'],
      everyone: false,
    });
    expect(joints[0]).not.toHaveProperty('myCategoryId');
    expect(owns).toEqual([]);
    expect(placed).toEqual([]);
  });

  it('Everyone picks every face and drops a joint record with everyone', async () => {
    const view = groupSheet();
    fireEvent.change(view.getByLabelText('Content'), { target: { value: 'Game night' } });
    pickCategory(view, 'pl-notes');
    fireEvent.click(everyone(view));
    expect(everyone(view).getAttribute('aria-checked')).toBe('true');
    expect(pressed(face(view, 'u-mina'))).toBe('true');
    expect(pressed(face(view, 'u-jae'))).toBe('true');
    expect(hint(view)).toBe('Together with everyone');
    fireEvent.click(view.drop());
    await waitFor(() => expect(joints).toHaveLength(1));
    expect(joints[0]).toMatchObject({ groupCategoryId: 'pl-notes', invitees: [], everyone: true });
  });

  it('deselecting a face turns Everyone off and keeps the others picked', async () => {
    const view = groupSheet();
    fireEvent.change(view.getByLabelText('Content'), { target: { value: 'Hike' } });
    pickCategory(view, 'pl-trips');
    fireEvent.click(everyone(view));
    fireEvent.click(face(view, 'u-mina')!);
    expect(everyone(view).getAttribute('aria-checked')).toBe('false');
    expect(pressed(face(view, 'u-mina'))).toBe('false');
    expect(pressed(face(view, 'u-jae'))).toBe('true');
    expect(hint(view)).toBe('Together with Jae');
    fireEvent.click(view.drop());
    await waitFor(() => expect(joints).toHaveLength(1));
    expect(joints[0]).toMatchObject({ invitees: ['u-jae'], everyone: false });
  });

  it('picking every face by hand leaves Everyone off', async () => {
    const view = groupSheet();
    fireEvent.change(view.getByLabelText('Content'), { target: { value: 'Hike' } });
    pickCategory(view, 'pl-trips');
    fireEvent.click(face(view, 'u-mina')!);
    fireEvent.click(face(view, 'u-jae')!);
    expect(everyone(view).getAttribute('aria-checked')).toBe('false');
    expect(hint(view)).toBe('Together with Mina, Jae');
    fireEvent.click(view.drop());
    await waitFor(() => expect(joints).toHaveLength(1));
    expect(joints[0]).toMatchObject({ invitees: ['u-mina', 'u-jae'], everyone: false });
  });

  it('turning Everyone off picks nobody: back to my group record', async () => {
    const view = groupSheet();
    fireEvent.change(view.getByLabelText('Content'), { target: { value: 'solo' } });
    pickCategory(view, 'pl-notes');
    fireEvent.click(everyone(view));
    fireEvent.click(everyone(view));
    expect(pressed(face(view, 'u-mina'))).toBe('false');
    expect(hint(view)).toBe('Yours · in Our Group');
    fireEvent.click(view.drop());
    await waitFor(() => expect(owns).toHaveLength(1));
    expect(joints).toEqual([]);
  });

  it('starts on Everyone where the group invites all by default, and again after a drop', async () => {
    const view = groupSheet({ ...SCOPE, inviteAllByDefault: true });
    expect(everyone(view).getAttribute('aria-checked')).toBe('true');
    expect(pressed(face(view, 'u-mina'))).toBe('true');
    expect(pressed(face(view, 'u-jae'))).toBe('true');
    fireEvent.change(view.getByLabelText('Content'), { target: { value: 'Rematch' } });
    pickCategory(view, 'pl-trips');
    expect(hint(view)).toBe('Together with everyone');
    fireEvent.click(view.drop());
    await waitFor(() => expect(joints).toHaveLength(1));
    expect(joints[0]).toMatchObject({ invitees: [], everyone: true });
    expect(everyone(view).getAttribute('aria-checked')).toBe('true');
  });

  it('with the group’s switch off, starts without Everyone (H61)', () => {
    const view = groupSheet({ ...SCOPE, inviteAllByDefault: false });
    expect(everyone(view).getAttribute('aria-checked')).toBe('false');
  });

  it('in a group of one with the switch off, shows With, no faces, and starts without Everyone (H61)', () => {
    const view = groupSheet({
      ...SCOPE,
      inviteAllByDefault: false,
      members: [{ id: 'a1', name: 'Yoonji', initials: 'YL' }],
    });
    expect(view.container.querySelector('[data-together]')).not.toBeNull();
    expect(view.container.querySelectorAll('[data-together-face]')).toHaveLength(0);
    expect(everyone(view).getAttribute('aria-checked')).toBe('false');
    fireEvent.change(view.getByLabelText('Content'), { target: { value: 'Mine alone' } });
    pickCategory(view, 'pl-trips');
    expect(hint(view)).toBe('Yours · in Our Group');
  });

  it('in a group of one with the switch on, starts on Everyone and drops a joint record', async () => {
    const view = groupSheet({
      ...SCOPE,
      inviteAllByDefault: true,
      members: [{ id: 'a1', name: 'Yoonji', initials: 'YL' }],
    });
    expect(everyone(view).getAttribute('aria-checked')).toBe('true');
    fireEvent.change(view.getByLabelText('Content'), { target: { value: 'Alone' } });
    pickCategory(view, 'pl-trips');
    expect(hint(view)).toBe('Together with everyone');
    fireEvent.click(view.drop());
    await waitFor(() => expect(joints).toHaveLength(1));
    expect(joints[0]).toMatchObject({ invitees: [], everyone: true });
  });

  it('in a group of one, Everyone turned off drops my group record', async () => {
    const view = groupSheet({
      ...SCOPE,
      inviteAllByDefault: true,
      members: [{ id: 'a1', name: 'Yoonji', initials: 'YL' }],
    });
    fireEvent.click(everyone(view));
    expect(everyone(view).getAttribute('aria-checked')).toBe('false');
    fireEvent.change(view.getByLabelText('Content'), { target: { value: 'Mine alone' } });
    pickCategory(view, 'pl-trips');
    expect(hint(view)).toBe('Yours · in Our Group');
  });

  it('seats a joint record in the group’s column on Home: nothing is filed yet (H45)', async () => {
    const view = groupSheet();
    fireEvent.change(view.getByLabelText('Content'), { target: { value: 'Twin Falls' } });
    pickCategory(view, 'pl-trips');
    fireEvent.click(face(view, 'u-mina')!);
    fireEvent.click(view.drop());
    await waitFor(() => expect(joints).toHaveLength(1));
    expect(groupDrops[0].home?.card).toMatchObject({
      column: ownGroupColumn('p-ours'),
      joint: true,
    });
    expect(groupDrops[0].home?.column).toMatchObject({ id: ownGroupColumn('p-ours') });
    expect(groupDrops[0].group).toMatchObject({ groupId: 'p-ours', card: { column: 'pl-trips' } });
  });

  it('seats my group record in the group’s column, with the category’s emoji', async () => {
    const view = groupSheet();
    fireEvent.change(view.getByLabelText('Content'), { target: { value: 'Chapter 3' } });
    pickCategory(view, 'pl-notes');
    fireEvent.click(view.drop());
    await waitFor(() => expect(owns).toHaveLength(1));
    expect(groupDrops[0].home?.card).toMatchObject({
      column: ownGroupColumn('p-ours'),
      category: { icon: '📓', name: 'Our Group' },
    });
    expect(groupDrops[0].home?.column).toMatchObject({
      id: ownGroupColumn('p-ours'),
      name: 'Our Group',
    });
  });

  it('renders one filled row — the category chips — and no link row', () => {
    const view = groupSheet();
    pickCategory(view, 'pl-trips');
    const filled = [...view.container.querySelectorAll('[data-group-category-picker] .bg-ink')];
    // Only the chosen category chip is filled in ink: faces are off, Everyone is text.
    expect(filled.map((el) => el.getAttribute('data-pick-group-category'))).toEqual(['pl-trips']);
    expect(view.container.querySelector('[data-joint-unlinked]')).toBeNull();
    expect(view.container.querySelector('[data-link-it]')).toBeNull();
  });
});
