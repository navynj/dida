// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { OUTLINE_CHIP_CLASS } from '@/components/ui/chips/category-chip';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/',
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}));
const placed = vi.hoisted(() => [] as unknown[][]);
const moved = vi.hoisted(() => [] as unknown[][]);
vi.mock('@/features/group/actions', () => ({
  setPlacement: (...args: unknown[]) => {
    placed.push(args);
    return Promise.resolve({ ok: true });
  },
  setPlacementTogether: () => Promise.resolve({ ok: true }),
  moveToHome: (...args: unknown[]) => {
    moved.push(args);
    return Promise.resolve({ ok: true });
  },
}));
vi.mock('@/features/categories/actions', () => ({
  saveCategory: () => Promise.resolve({ ok: true, id: 'c-new' }),
}));

import { ToastProvider } from '@/components/ui/toast';
import { PeopleProvider } from '@/features/people/people-provider';
import { ShellDataProvider } from '@/features/home/shell-data';
import { PageAudience } from '@/features/group/page-audience';

afterEach(() => {
  cleanup();
  placed.length = 0;
  moved.length = 0;
});

const GROUPS = [
  {
    id: 'p-alpha',
    name: 'Alpha',
    categories: [
      { id: 'a1', name: 'Days', icon: '☀️' },
      { id: 'a2', name: 'Trips', icon: null },
    ],
  },
  { id: 'p-beta', name: 'Beta', categories: [{ id: 'b1', name: 'Walks', icon: null }] },
];
const CATEGORIES = [
  { id: 'c-day', name: 'Day', icon: '🌤' },
  { id: 'c-swim', name: 'Swim', icon: '🏊' },
];
const SHARED = [
  { groupId: 'p-alpha', groupCategoryId: 'a1' },
  { groupId: 'p-beta', groupCategoryId: 'b1' },
];

/** My record written in Alpha, shared to Beta too; or my Home record, with no lock. */
function audience({ group = true, filed = null as string | null } = {}) {
  const view = render(
    <ToastProvider>
      <PeopleProvider me="u-me" people={{}}>
        <PageAudience
          pageId="s1"
          myCategoryId={null}
          shared={SHARED}
          groups={GROUPS}
          locked={group ? 'p-alpha' : null}
          moveHome={group ? { categories: CATEGORIES, filed } : null}
        />
      </PeopleProvider>
    </ToastProvider>,
  );
  fireEvent.click(view.container.querySelector('[data-audience-chip]')!);
  return view;
}

const row = (id: string) => document.querySelector(`[data-audience-row="${id}"]`)!;
const toggle = (id: string) => row(id).querySelector<HTMLButtonElement>('[role="switch"]')!;
const openMove = () => {
  fireEvent.click(document.querySelector('[data-audience-more]')!);
  fireEvent.click(document.querySelector('[data-audience-move-home]')!);
};

describe('my record written in a group: its Audience (0056, H45)', () => {
  it('keeps its origin locked on by default, its category still changeable', async () => {
    audience();
    expect(row('p-alpha').querySelector('[data-audience-origin]')!.textContent).toBe(
      'Written here, always shared',
    );
    expect(toggle('p-alpha').disabled).toBe(true);
    expect(toggle('p-beta').disabled).toBe(false);
    fireEvent.click(row('p-alpha').querySelector('[data-audience-category="a2"]')!);
    await waitFor(() => expect(placed).toEqual([['s1', 'p-alpha', true, 'a2']]));
  });

  it('ends in Done, which closes the sheet (review, 2026-10-31)', () => {
    audience();
    const done = document.querySelector<HTMLButtonElement>('[data-audience-done]')!;
    expect(done.textContent).toBe('Done');
    fireEvent.click(done);
    expect(document.querySelector('[data-audience-row]')).toBeNull();
  });

  it('offers Move to Home in the header’s … with its hint; a Home record has no …', () => {
    audience();
    fireEvent.click(document.querySelector('[data-audience-more]')!);
    const item = document.querySelector('[data-audience-move-home]')!;
    expect(item.textContent).toContain('Move to Home');
    expect(item.textContent).toContain(
      'Keeps it shared here, and lets you turn this group off later.',
    );
    cleanup();
    audience({ group: false });
    expect(document.querySelector('[data-audience-more]')).toBeNull();
    expect(document.querySelector('[data-audience-origin]')).toBeNull();
  });

  it('asks which of my categories, starting where I filed it; saving moves it, every group kept, the origin unlocked', async () => {
    audience({ filed: 'c-swim' });
    openMove();
    const ask = document.querySelector('[data-move-to-home]')!;
    expect(ask.textContent).toContain('Keep it in which of your categories?');
    const swim = [...ask.querySelectorAll('button')].find((b) => b.textContent?.includes('Swim'))!;
    expect(swim.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(ask.querySelector('[data-move-to-home-go]')!);
    await waitFor(() => expect(moved).toEqual([['s1', 'c-swim']]));
    // Nothing switched off; the origin is now a group like any other.
    expect(placed).toEqual([]);
    expect(toggle('p-alpha').getAttribute('aria-checked')).toBe('true');
    expect(toggle('p-beta').getAttribute('aria-checked')).toBe('true');
  });

  it('moves into a new category made there', async () => {
    audience();
    openMove();
    fireEvent.click(document.querySelector('[data-move-new-category]')!);
    fireEvent.change(document.querySelector('[aria-label="New category icon"]')!, {
      target: { value: '🌊' },
    });
    fireEvent.change(document.querySelector('[data-move-new-category-name]')!, {
      target: { value: 'Sea' },
    });
    fireEvent.click(document.querySelector('[data-move-to-home-go]')!);
    await waitFor(() => expect(moved).toEqual([['s1', 'c-new']]));
  });

  it('cancel changes nothing: the origin stays locked', () => {
    audience();
    openMove();
    fireEvent.click(
      [...document.querySelectorAll('[data-move-to-home] button')].find(
        (b) => b.textContent === 'Cancel',
      )!,
    );
    expect(document.querySelector('[data-move-to-home]')).toBeNull();
    expect(toggle('p-alpha').disabled).toBe(true);
    expect(moved).toEqual([]);
  });
});

describe('my record shared nowhere, on its header (H75)', () => {
  // A pick remembered by an earlier test would start a group on it.
  beforeEach(() => window.localStorage.clear());

  function header(shared: { groupId: string; groupCategoryId: string }[]) {
    return render(
      <ToastProvider>
        <PeopleProvider me="u-me" people={{}}>
          <PageAudience pageId="s1" myCategoryId={null} shared={shared} groups={GROUPS} invite />
        </PeopleProvider>
      </ToastProvider>,
    );
  }

  it('reads Only me with a Share that opens the groups, and shares the moment one is on (H75)', () => {
    const view = header([]);
    const quiet = view.container.querySelector('[data-audience-private]')!;
    expect(quiet.textContent).toBe('Only meShare');
    fireEvent.click(view.getByText('Share'));
    expect(toggle('p-alpha').getAttribute('aria-checked')).toBe('false');
    // No category to pick first: the group's first category, shared at once.
    fireEvent.click(toggle('p-alpha'));
    expect(placed).toEqual([['s1', 'p-alpha', true, 'a1']]);
    expect(
      document.querySelector('[data-audience-category="a1"]')!.getAttribute('aria-pressed'),
    ).toBe('true');
    // Changed afterward, in the same sheet.
    fireEvent.click(document.querySelector('[data-audience-category="a2"]')!);
    expect(placed.at(-1)).toEqual(['s1', 'p-alpha', true, 'a2']);
  });

  it('starts a group on the category named as mine', () => {
    render(
      <ToastProvider>
        <PeopleProvider me="u-me" people={{}}>
          <ShellDataProvider
            value={{
              categories: [
                {
                  id: 'c-trips',
                  user_id: 'u-me',
                  name: 'trips',
                  icon: '🏕',
                  default_mode: 'drop',
                  position: 0,
                  created_at: '2026-01-01T00:00:00Z',
                },
              ],
            }}
          >
            <PageAudience pageId="s1" myCategoryId="c-trips" shared={[]} groups={GROUPS} invite />
          </ShellDataProvider>
        </PeopleProvider>
      </ToastProvider>,
    );
    fireEvent.click(document.querySelector('[data-audience-chip]')!);
    fireEvent.click(toggle('p-alpha'));
    expect(placed).toEqual([['s1', 'p-alpha', true, 'a2']]);
  });

  it('keeps the groups chip once it is shared anywhere', () => {
    const view = header([{ groupId: 'p-beta', groupCategoryId: 'b1' }]);
    expect(view.container.querySelector('[data-audience-private]')).toBeNull();
    expect(view.container.querySelector('[data-audience-chip]')!.textContent).toBe('Beta · Walks');
  });

  it('is an outline chip on the record, not the ink fill, and still opens Audience (H80)', () => {
    const view = header([{ groupId: 'p-beta', groupCategoryId: 'b1' }]);
    const chip = view.container.querySelector('[data-audience-chip]')!;
    expect(chip.hasAttribute('data-outline')).toBe(true);
    // The category's outline chip, exactly (OUTLINE_CHIP_CLASS).
    expect(chip.className).toContain(OUTLINE_CHIP_CLASS);
    expect(chip.className).toContain('text-gray-500');
    expect(chip.className).not.toContain('bg-ink');
    expect(chip.className).not.toContain('text-white');
    fireEvent.click(chip);
    expect(toggle('p-beta').getAttribute('aria-checked')).toBe('true');
  });

  it('says N diaries on the outline chip when shared to several (H78)', () => {
    const view = header([
      { groupId: 'p-alpha', groupCategoryId: 'a1' },
      { groupId: 'p-beta', groupCategoryId: 'b1' },
    ]);
    expect(view.container.querySelector('[data-audience-chip]')!.textContent).toBe('2 groups');
  });
});
