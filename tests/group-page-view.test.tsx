// @vitest-environment jsdom
import { existsSync, readFileSync } from 'node:fs';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/group/p/page/s-joint',
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, back: () => {} }),
}));
vi.mock('@/features/page/actions', () => ({}));
vi.mock('@/features/input-sheet/commit', () => ({}));
vi.mock('@/features/note-sheet/actions', () => ({}));
vi.mock('@/features/group/actions', () => ({}));
vi.mock('@/lib/compress-image', async (actual) => ({
  ...(await actual<typeof import('@/lib/compress-image')>()),
  compressImage: (file: File) =>
    Promise.resolve({ full: { blob: file, size: { w: 4, h: 3 } }, display: null }),
}));
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({}) }));

import { InputSheetProvider } from '@/features/input-sheet/sheet-provider';
import { PageView, type GroupContext } from '@/features/page/page-view';
import { summarizePage, type Page } from '@/features/page/summary';
import type { NoteWithPage } from '@/lib/queries/notes';

beforeEach(() => {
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

const ME = 'u-me';
const MINA = 'u-mina';

const JOINT: Page = {
  id: 's-joint',
  owner_id: null,
  group_id: 'p',
  group_category_id: 'l-media',
  own_group_id: null,
  joint_invite_all: false,
  is_welcome: false,
  description: null,
  created_by: MINA,
  title: 'Lost Ruins of Arnak',
  declared_start: null,
  declared_end: null,
  declared_category_id: null,
  icon: '🏛️',
  session_id: null,
  pinned_at: null,
  type: 'free',
  prompt: null,
  ends_at: null,
  created_at: '2026-10-22T18:00:00.000Z',
  written_on: '2026-10-22',
};

function note(
  id: string,
  author: string | null,
  note: string | null,
  createdAt = '2026-10-22T18:00:00.000Z',
): NoteWithPage {
  return {
    id,
    author_id: author,
    thread_group_id: null,
    video_previews: true,
    is_welcome: false,
    media_meta: {},
    body: note,
    media: [],
    occurred_on: null,
    occurred_time: null,
    started_at: null,
    ended_at: null,
    planned: false,
    participants: [],
    created_at: createdAt,
    written_on: '2026-10-22',
    parent_note_id: null,
    page_id: 's-joint',
    page: { declared_start: null, title: 'Lost Ruins of Arnak' },
  };
}

const BLOCKS = [
  // Mina wrote first: the order is when each was written (H42g).
  note('r-mina', MINA, 'Mina won by two', '2026-10-22T17:00:00.000Z'),
  note('r-me', ME, 'I want the expansion'),
];
const GROUP: GroupContext = {
  groupId: 'p',
  me: ME,
  scope: 'joint',
  initialsOf: { [ME]: 'YO', [MINA]: 'MI' },
  categoryChip: { icon: '🎬', name: 'Media' },
  canDeleteJoint: false,
  zoneOf: { [ME]: 'America/Vancouver', [MINA]: 'Asia/Seoul' },
};

function page(
  blocks: NoteWithPage[] = BLOCKS,
  group: GroupContext = GROUP,
  sideGroup: string | null = null,
) {
  return render(
    <InputSheetProvider>
      <PageView
        page={summarizePage(JOINT, blocks, 'America/Vancouver', new Date('2026-10-23T00:00:00Z'))}
        blocks={blocks}
        photos={{}}
        lockedIds={[]}
        categories={[]}
        timeZone="America/Vancouver"
        today="2026-10-23"
        initials="YO"
        groupTags={['Our Group · 🎬 Media']}
        group={group}
        sideGroup={sideGroup}
      />
    </InputSheetProvider>,
  );
}

describe('adding yours, not replying (H75)', () => {
  const field = (view: ReturnType<typeof page>) =>
    view.container.querySelector<HTMLTextAreaElement>('[data-add-field]')!;

  it('asks for my side on someone’s record I am invited on', () => {
    const view = page([note('r-mina', MINA, 'Mina’s record')], { ...GROUP, scope: 'theirs' }, 'p');
    expect(field(view).placeholder).toBe('Add yours too');
  });

  it('adds to my own page', () => {
    const view = page([note('r-me', ME, 'mine')], { ...GROUP, scope: 'mine' });
    expect(field(view).placeholder).toBe('Add to this page');
  });

  it('opens the row with the photos picked on it', () => {
    window.URL.createObjectURL = () => 'blob:preview';
    const view = page([note('r-me', ME, 'mine')], { ...GROUP, scope: 'mine' });
    const file = new File(['x'], 'a.jpg', { type: 'image/jpeg' });
    fireEvent.change(view.container.querySelector('[data-add-row] [data-media-input]')!, {
      target: { files: [file] },
    });
    expect(view.container.querySelector('[data-add-row]')!.hasAttribute('data-open')).toBe(true);
    expect(view.container.querySelector('[data-add-drop]')).not.toBeNull();
  });

  it('keeps Reply under each note, apart from the add row', () => {
    const view = page([note('r-me', ME, 'mine')], { ...GROUP, scope: 'mine' });
    expect(view.container.querySelector('[data-add-slot]')!.textContent).not.toMatch(/reply/i);
  });
});

describe('who wrote it: the meta row, then each note’s own line (H80, twelfth pass)', () => {
  // No "In this page" list any more: each note names its author.
  const authors = (view: ReturnType<typeof page>) =>
    [...view.container.querySelectorAll('[data-thread-entry] [data-note-author]')].map((a) =>
      a.getAttribute('data-note-author'),
    );
  const top = (view: ReturnType<typeof page>) =>
    view.container
      .querySelector('[data-page-meta-row] [data-byline-author]')
      ?.getAttribute('data-byline-author');

  it('puts the author at the left of the meta row, the category at its right', () => {
    const view = page(BLOCKS);
    const row = view.container.querySelector('[data-page-meta-row]')!;
    expect(row.firstElementChild!.hasAttribute('data-page-owner')).toBe(true);
    expect(row.lastElementChild!.hasAttribute('data-category-tags')).toBe(true);
    expect(top(view)).toBe(MINA);
  });

  it('names a joint record’s writers in the order of their first block, never a removed part', () => {
    const view = page([...BLOCKS, note('r-gone', null, null)]);
    expect(top(view)).toBe(MINA);
    expect(authors(view)).toEqual([MINA, ME]);
  });

  it('names someone’s record by its owner on the meta row, each note by its own author (H80)', () => {
    const side = {
      ...note('r-side', ME, 'my side', '2026-10-22T16:00:00.000Z'),
      thread_group_id: 'p',
    };
    const view = page([side, note('r-mina', MINA, 'Mina’s record')], {
      ...GROUP,
      scope: 'theirs',
    });
    expect(top(view)).toBe(MINA);
    // Each note's first line names its author, in the notes' order (mine was written first).
    expect(authors(view)).toEqual([ME, MINA]);
    expect(view.container.querySelector('[data-page-authors]')).toBeNull();
    expect(view.container.textContent).not.toContain('In this page');
  });

  it('names me on my own', () => {
    const view = page([note('r-me', ME, 'mine')], { ...GROUP, scope: 'mine' });
    expect(top(view)).toBe(ME);
    // Alone in it (H75(c)): the meta row says it; no name beside the note.
    expect(authors(view)).toEqual([]);
    expect(view.container.querySelector('[data-note-byline]')).toBeNull();
    expect(view.container.querySelector('[data-page-authors]')).toBeNull();
  });
});

describe('a group’s page on Home’s page (review)', () => {
  it('opens the inline editor on my note and none on another member’s', () => {
    const { container } = page();
    const mina = container.querySelector('[data-block="r-mina"]')!;
    expect(mina.hasAttribute('data-read-only')).toBe(true);
    expect(mina.tagName).not.toBe('BUTTON');
    fireEvent.click(container.querySelector('button[data-block="r-me"]')!);
    expect(container.querySelector('[data-block-editor="r-me"]')).not.toBeNull();
  });

  it('shows every note’s author and the origin tag, with no back chip (the sheet closes it)', () => {
    const { container, getByText } = page();
    const avatars = [...container.querySelectorAll('[data-thread-avatar]')].map(
      (a) => a.textContent,
    );
    expect(avatars).toEqual(['MI', 'YO']);
    expect(getByText('Our Group · 🎬 Media')).toBeTruthy();
    expect(container.querySelector('[data-back-chip]')).toBeNull();
  });

  it('lets a member edit a joint page’s title and dates (H74), not its category, and hides delete while others wrote in it', () => {
    const { container, queryByLabelText, getByLabelText } = page();
    expect(getByLabelText('Edit the title')).toBeTruthy();
    expect(queryByLabelText('Edit the declared date')).not.toBeNull();
    expect(queryByLabelText('Edit the declared category')).toBeNull();
    fireEvent.click(getByLabelText('More'));
    expect(container.querySelector('[data-header-menu]')!.textContent).not.toContain('Delete');
  });

  it('reads in one column at every width, as on Home (H75)', () => {
    const { container } = page();
    expect(container.querySelector('[data-page-view]')!.className).not.toContain('lg:grid');
  });

  it('is the same component on Home and in a group: no group-only detail remains', () => {
    // Both are read into the same detail, in the same sheet (review).
    const group = readFileSync('features/group/group-page.tsx', 'utf8');
    const home = readFileSync('features/page/home-page.tsx', 'utf8');
    for (const source of [group, home]) {
      expect(source).toContain("import { PageView } from '@/features/page/page-view'");
    }
    for (const route of [
      'app/(shell)/group/[id]/page/[sid]/page.tsx',
      'app/(shell)/page/[id]/page.tsx',
      'app/(shell)/@modal/(.)group/[id]/page/[sid]/page.tsx',
      'app/(shell)/@modal/(.)page/[id]/page.tsx',
    ]) {
      expect(readFileSync(route, 'utf8')).toContain('<PageModal');
    }
    expect(existsSync('features/group/group-page-view.tsx')).toBe(false);
  });
});

describe('a part removed by a hand-over (0061, H46)', () => {
  it('reads "This part was removed" in its note’s place, with no author, words or editor', () => {
    // Its owner's note came first; members' notes follow it, as before.
    const removed = note('r-gone', null, null, '2026-10-22T16:00:00.000Z');
    const view = page([removed, ...BLOCKS]);
    const entries = [...view.container.querySelectorAll('[data-block-entry]')].map((e) =>
      e.getAttribute('data-block-entry'),
    );
    expect(entries).toEqual(['r-gone', 'r-mina', 'r-me']);
    const part = view.container.querySelector('[data-block-entry="r-gone"]')!;
    expect(part.querySelector('[data-removed-part]')!.textContent).toBe('This part was removed');
    expect(part.textContent).not.toContain('YO');
    // No face: its thread entry draws no avatar.
    const entry = view.container.querySelector('[data-thread-entry="r-gone"]')!;
    expect(entry.querySelector('[data-thread-removed]')).not.toBeNull();
    expect(
      entry.querySelector('[data-thread-avatar] [data-avatar], [data-thread-avatar] img'),
    ).toBeNull();
    expect(entry.querySelector('[data-thread-avatar]')!.textContent).toBe('');
    expect(part.querySelector('button[aria-label="Edit"]')).toBeNull();
  });
});
