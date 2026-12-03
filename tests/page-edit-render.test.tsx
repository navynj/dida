// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/',
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, back: () => {} }),
}));
const saved: Record<string, unknown>[] = [];
/** Our Group's categories, as the Audience sheet and a joint record's own categories show them. */
const OUR_CATEGORIES = [
  { id: 'l-games', name: 'Games', icon: '🎲' },
  { id: 'l-media', name: 'Media', icon: '🎬' },
];
const JOINT = {
  ok: true,
  kind: 'joint',
  title: 'Arnak league',
  icon: '🏛️',
  declaredStart: null,
  declaredEnd: null,
  declaredCategoryId: null,
  shared: [],
  groupId: 'p-ours',
  annotation: null,
  groupCategories: OUR_CATEGORIES,
  groupCategoryId: 'l-games',
  sharedIn: [],
  // Mina wrote here too: from Home it stays among its group's categories (0022).
  othersWrote: true,
  invitees: [],
  inviteAll: false,
  isMaker: false,
  writerIds: ['me', 'u-mina'],
  categoryNames: {
    'l-games': { name: 'Games', icon: '🎲', groupId: 'p-ours' },
    'l-media': { name: 'Media', icon: '🎬', groupId: 'p-ours' },
  },
};
const loaded = vi.hoisted(() => ({ state: null as unknown }));
/** What the next save resolves to; unset is a plain success. */
const outcome = vi.hoisted(() => ({
  next: null as Promise<{ ok: true } | { ok: false; message: string }> | null,
}));
const filed = vi.hoisted(() => [] as unknown[][]);
vi.mock('@/features/home/filing-actions', () => ({
  fileOnHome: (...args: unknown[]) => {
    filed.push(args);
    return Promise.resolve({ ok: true });
  },
}));
vi.mock('@/features/page-sheet/edit-actions', () => ({
  loadPageEdit: () => Promise.resolve(loaded.state ?? JOINT),
  savePageEdit: (input: Record<string, unknown>) => {
    saved.push(input);
    return outcome.next ?? Promise.resolve({ ok: true });
  },
}));

import { CardMenu } from '@/features/home/card-menu';
import { placeCard } from '@/features/home/grid';
import { InputSheetProvider, useInputSheet } from '@/features/input-sheet/sheet-provider';
import { PeopleProvider } from '@/features/people/people-provider';
import type { GroupScope } from '@/features/group/compose-scope';
import { PageEditSheet } from '@/features/page-sheet/page-edit-sheet';
import type { PageSummary } from '@/features/page/summary';

afterEach(() => {
  cleanup();
  loaded.state = null;
  outcome.next = null;
  saved.length = 0;
  filed.length = 0;
  // The last Audience pick on this device (0033): kept apart between tests.
  window.localStorage.clear();
});

const SUMMARY = {
  id: 's-joint',
  title: 'Arnak league',
  ghostTitle: null,
  description: null,
  declaredCategoryId: null,
  icon: '🏛️',
  categoryIds: [],
  declaredRange: null,
  range: { start: '2026-10-22', end: '2026-10-22' },
  count: 1,
  blocks: [],
  latestCreatedAt: '2026-10-22T18:00:00Z',
  writtenOn: '2026-10-22',
  ownGroupId: null,
  open: true,
  createdAt: '2026-10-22T18:00:00Z',
  pinnedAt: null,
  sessionId: null,
  orphan: false,
} satisfies PageSummary;

describe('the card menu’s Edit (review)', () => {
  it('shows only where I can edit', () => {
    const card = placeCard(SUMMARY, '', 'UTC');
    const menu = (editable: boolean) => {
      const view = render(
        <InputSheetProvider>
          <CardMenu
            card={{ ...card, editable }}
            pinned={false}
            onPin={() => {}}
            onDelete={() => {}}
          />
        </InputSheetProvider>,
      );
      fireEvent.click(view.container.querySelector('[data-card-menu-button]')!);
      return view;
    };
    expect(menu(true).container.querySelector('[data-card-edit]')).not.toBeNull();
    cleanup();
    expect(menu(false).container.querySelector('[data-card-edit]')).toBeNull();
  });
});

function Probe() {
  const { pendingEdits, dropMessage } = useInputSheet();
  return (
    <>
      <span data-pending>{JSON.stringify(pendingEdits)}</span>
      <span data-drop-message>{dropMessage ?? ''}</span>
    </>
  );
}

describe('editing a joint record (review)', () => {
  it('offers title, icon and dates (H74), saves them, and shows them at once', async () => {
    const view = render(
      <InputSheetProvider>
        <PageEditSheet
          pageId="s-joint"
          context={{
            categories: [],
            timeZone: 'UTC',
            today: '2026-10-23',
            groups: [{ id: 'p-ours', name: 'Our Group', categories: OUR_CATEGORIES }],
            initials: 'YL',
          }}
          onClose={() => {}}
        />
        <Probe />
      </InputSheetProvider>,
    );
    await waitFor(() =>
      expect(view.container.querySelector('[data-edit-form="joint"]')).not.toBeNull(),
    );
    // Its dates are any member's (H74); no category of mine, no audience.
    expect(view.container.querySelector('[data-edit-date]')).not.toBeNull();
    expect(view.container.querySelector('[data-audience-chip]')).toBeNull();
    const save = view.container.querySelector('[data-edit-save]') as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.change(view.getByLabelText('Title'), { target: { value: 'Arnak finals' } });
    expect(save.disabled).toBe(false);
    await act(async () => {
      fireEvent.click(save);
    });
    expect(saved[0]).toMatchObject({
      id: 's-joint',
      kind: 'joint',
      title: 'Arnak finals',
      icon: '🏛️',
    });
    expect(view.container.querySelector('[data-pending]')!.textContent).toContain('Arnak finals');
  });
});

const CONTEXT = {
  categories: [],
  timeZone: 'America/Vancouver',
  today: '2026-10-23',
  groups: [{ id: 'p-ours', name: 'Our Group', categories: OUR_CATEGORIES }],
  initials: 'YL',
};

/** Our Group, as its screen opens the sheet: a joint record moves among its categories there. */
const OURS: GroupScope = {
  groupId: 'p-ours',
  groupName: 'Our Group',
  categories: OUR_CATEGORIES,
  members: [{ id: 'me', name: 'Yoonji', initials: 'YL' }],
};

async function open(state: Record<string, unknown>, group: GroupScope | null = null) {
  loaded.state = { ...JOINT, ...state };
  const view = render(
    <PeopleProvider me="me" people={{}}>
      <InputSheetProvider>
        <PageEditSheet pageId="s-1" context={CONTEXT} group={group} onClose={() => {}} />
      </InputSheetProvider>
    </PeopleProvider>,
  );
  await waitFor(() => expect(view.container.querySelector('[data-edit-form]')).not.toBeNull());
  return view;
}

const save = async (view: ReturnType<typeof render>) => {
  await act(async () => {
    fireEvent.click(view.container.querySelector('[data-edit-save]')!);
  });
};

describe('no description in the edit sheet (H48)', () => {
  it('has no description field or "+ Add description", even on one that has words', async () => {
    const view = await open({
      kind: 'mine',
      title: 'Coffee',
      description: 'Kept on the page',
      declaredStart: '2026-10-20',
      annotation: { date: '2026-10-20', time: null, endDate: null, endTime: null },
    });
    expect(view.queryByLabelText('Description')).toBeNull();
    expect(view.container.textContent).not.toContain('Add description');
    // Saving a title sends nothing about it, so the page's stays as it is.
    fireEvent.change(view.getByLabelText('Title'), { target: { value: 'Coffee, again' } });
    await save(view);
    expect(saved[0]).not.toHaveProperty('description');
  });
});

describe('a page’s date in the edit sheet (review)', () => {
  it('edits the post’s own days, with no clock: never a note’s date (H24)', async () => {
    const view = await open({
      kind: 'mine',
      title: 'Coffee',
      declaredStart: '2026-10-20',
      annotation: { date: '2026-10-20', time: null, endDate: null, endTime: null },
    });
    expect((view.getByLabelText('Date') as HTMLInputElement).value).toBe('2026-10-20');
    expect(view.queryByLabelText('Time')).toBeNull();
    expect((view.container.querySelector('[data-edit-save]') as HTMLButtonElement).disabled).toBe(
      true,
    );

    fireEvent.change(view.getByLabelText('Date'), { target: { value: '2026-10-21' } });
    await save(view);
    expect(saved[0]).toMatchObject({ declaredStart: '2026-10-21', declaredEnd: null });
    expect(saved[0]).not.toHaveProperty('block');
  });

  it('opens a declared range as its days, with no clock, and saves the declaration', async () => {
    const view = await open({
      kind: 'mine',
      title: 'Whistler',
      declaredStart: '2026-10-10',
      declaredEnd: '2026-10-12',
      annotation: { date: '2026-10-10', time: null, endDate: '2026-10-12', endTime: null },
    });
    expect((view.getByLabelText('Date') as HTMLInputElement).value).toBe('2026-10-10');
    expect((view.getByLabelText('End date') as HTMLInputElement).value).toBe('2026-10-12');
    expect(view.queryByText('+ add time')).toBeNull();
    fireEvent.change(view.getByLabelText('End date'), { target: { value: '2026-10-13' } });
    await save(view);
    expect(saved[0]).toMatchObject({
      declaredStart: '2026-10-10',
      declaredEnd: '2026-10-13',
    });
  });
});

describe('a joint record’s group category in the edit sheet, from its group (0020)', () => {
  it('offers only its group’s categories, and saves a move', async () => {
    const view = await open({}, OURS);
    const categories = view.container.querySelector('[data-edit-group-categories]')!;
    expect(categories.textContent).toContain('Games');
    expect(categories.textContent).toContain('Media');
    fireEvent.click(view.container.querySelector('[data-pick-group-category="l-media"]')!);
    await save(view);
    expect(saved[0]).toMatchObject({
      kind: 'joint',
      conversion: { op: 'move_group', groupCategoryId: 'l-media' },
    });
  });

  it('sends no move when the category is unchanged', async () => {
    const view = await open({}, OURS);
    fireEvent.change(view.getByLabelText('Title'), { target: { value: 'Renamed' } });
    await save(view);
    expect(saved[0]).toMatchObject({ conversion: { op: 'none' } });
  });

  it('keeps my own category chips, not the group’s, for my Home record shared to a group', async () => {
    const view = await open({ kind: 'mine', groupCategories: [], groupCategoryId: null });
    expect(view.container.querySelector('[data-edit-group-categories]')).toBeNull();
  });
});

describe('a group-category move from the edit sheet (review)', () => {
  async function moveTo(result: { ok: true } | { ok: false; message: string }) {
    let settle!: (value: typeof result) => void;
    outcome.next = new Promise((resolve) => (settle = resolve));
    loaded.state = { ...JOINT };
    const view = render(
      <PeopleProvider me="me" people={{}}>
        <InputSheetProvider>
          <PageEditSheet pageId="s-joint" context={CONTEXT} group={OURS} onClose={() => {}} />
          <Probe />
        </InputSheetProvider>
      </PeopleProvider>,
    );
    await waitFor(() => expect(view.container.querySelector('[data-edit-form]')).not.toBeNull());
    fireEvent.click(view.container.querySelector('[data-pick-group-category="l-media"]')!);
    await act(async () => {
      fireEvent.click(view.container.querySelector('[data-edit-save]')!);
    });
    const pending = () =>
      JSON.parse(view.container.querySelector('[data-pending]')!.textContent!) as Record<
        string,
        { groupCategory?: { id: string } }
      >;
    // Shown before the server answers.
    expect(pending()['s-joint']?.groupCategory?.id).toBe('l-media');
    await act(async () => settle(result));
    return { view, pending };
  }

  it('shows the move before the save returns', async () => {
    await moveTo({ ok: true });
  });

  it('takes the move back and says why when the save is refused', async () => {
    const { view, pending } = await moveTo({
      ok: false,
      message: 'that category is not in this group',
    });
    expect(pending()['s-joint']).toBeUndefined();
    expect(view.container.querySelector('[data-drop-message]')!.textContent).toBe(
      'that category is not in this group',
    );
  });
});

describe('converting from the edit sheet (0022, 0033)', () => {
  const SCOPE: GroupScope = {
    groupId: 'p-ours',
    groupName: 'Our Group',
    categories: [
      { id: 'l-games', name: 'Games', icon: '🎲' },
      { id: 'l-media', name: 'Media', icon: '🎬' },
    ],
    members: [
      { id: 'me', name: 'Yoonji', initials: 'YL' },
      { id: 'u-mina', name: 'Mina', initials: 'MK' },
      { id: 'u-jae', name: 'Jae', initials: 'JP' },
    ],
  };
  const MINE_SHARED = {
    kind: 'mine',
    title: 'Arnak night',
    declaredCategoryId: 'c-games',
    shared: ['p-ours', 'p-other'],
    sharedIn: [
      { groupId: 'p-ours', groupCategoryId: 'l-games' },
      { groupId: 'p-other', groupCategoryId: 'o-play' },
    ],
    groupId: null,
    groupCategories: [],
    groupCategoryId: null,
    othersWrote: false,
    categoryNames: {
      'l-games': { name: 'Games', icon: '🎲', groupId: 'p-ours' },
      'o-play': { name: 'Play', icon: '🃏', groupId: 'p-other' },
    },
  };
  const CTX = {
    ...CONTEXT,
    categories: [
      { id: 'c-games', name: 'Games', icon: '🎲' },
      { id: 'c-day', name: 'Day', icon: '🖋' },
    ],
    groups: [
      {
        id: 'p-ours',
        name: 'Our Group',
        categories: OUR_CATEGORIES,
        members: [{ id: 'u-mina', name: 'Mina', initials: 'MI' }],
      },
      {
        id: 'p-other',
        name: 'Other Group',
        categories: [{ id: 'o-play', name: 'Play', icon: '🃏' }],
      },
    ],
  } as unknown as typeof CONTEXT;

  async function sheet(state: Record<string, unknown>, group: GroupScope | null) {
    loaded.state = { ...JOINT, ...state };
    const view = render(
      <PeopleProvider me="me" people={{}}>
        <InputSheetProvider>
          <PageEditSheet pageId="s-1" context={CTX} group={group} onClose={() => {}} />
          <Probe />
        </InputSheetProvider>
      </PeopleProvider>,
    );
    await waitFor(() => expect(view.container.querySelector('[data-edit-form]')).not.toBeNull());
    return view;
  }
  const face = (view: ReturnType<typeof render>, id: string) =>
    view.container.querySelector(`[data-together-face="${id}"]`) as HTMLButtonElement;
  const everyone = (view: ReturnType<typeof render>) =>
    view.container.querySelector('[data-together-everyone] [role="switch"]') as HTMLButtonElement;
  const hint = (view: ReturnType<typeof render>) =>
    view.container.querySelector('[data-landing-hint]')!.textContent;
  const warnings = (view: ReturnType<typeof render>) =>
    [...view.container.querySelectorAll('[data-edit-warning]')].map((w) => w.textContent);

  it('from a group: my Home record and my group record show their Audience', async () => {
    const home = await sheet(MINE_SHARED, SCOPE);
    expect(home.container.querySelector('[data-audience-chip]')).not.toBeNull();
    cleanup();
    const own = await sheet(
      {
        ...MINE_SHARED,
        kind: 'own',
        groupId: 'p-ours',
        groupCategoryId: 'l-media',
        sharedIn: [],
        ownShared: [{ groupId: 'p-ours', groupCategoryId: 'l-media' }],
        ownTogether: { everyone: false, picked: [] },
      },
      SCOPE,
    );
    expect(own.container.querySelector('[data-audience-chip]')).not.toBeNull();
  });

  it('from a group: my Home record offers no With there; it never becomes joint here', async () => {
    const view = await sheet(MINE_SHARED, SCOPE);
    expect(view.container.querySelector('[data-together]')).toBeNull();
    expect(view.container.querySelector('[data-together-face]')).toBeNull();
  });

  it('from a group: my group record’s With sets who may add their side, never joint (0035)', async () => {
    const view = await sheet(
      {
        ...MINE_SHARED,
        kind: 'own',
        groupId: 'p-ours',
        groupCategoryId: 'l-media',
        sharedIn: [],
        ownShared: [],
        ownTogether: { everyone: false, picked: [] },
      },
      SCOPE,
    );
    fireEvent.click(face(view, 'u-mina'));
    await save(view);
    expect(saved[0]).toMatchObject({
      conversion: { op: 'none' },
      ownTogether: { everyone: false, picked: ['u-mina'] },
    });
    expect(view.container.querySelector('[data-joint-confirm]')).toBeNull();
  });

  it('from a group: moving my Home record to another group category places it there, nothing more', async () => {
    const view = await sheet(MINE_SHARED, SCOPE);
    fireEvent.click(view.container.querySelector('[data-pick-group-category="l-media"]')!);
    await save(view);
    expect(saved[0]).toMatchObject({ conversion: { op: 'set_category', placeOn: 'l-media' } });
    expect(view.container.querySelector('[data-joint-confirm]')).toBeNull();
  });

  it('from a group: with nobody picked, moves my group record among the group categories', async () => {
    const view = await sheet(
      {
        ...MINE_SHARED,
        kind: 'own',
        groupId: 'p-ours',
        groupCategoryId: 'l-media',
        sharedIn: [],
        ownShared: [],
      },
      SCOPE,
    );
    fireEvent.click(view.container.querySelector('[data-pick-group-category="l-games"]')!);
    await save(view);
    expect(saved[0]).toMatchObject({
      conversion: { op: 'move_group', groupCategoryId: 'l-games' },
    });
    expect(view.container.querySelector('[data-joint-confirm]')).toBeNull();
  });

  it('from a group: a joint record keeps the faces already invited and adds new ones', async () => {
    const view = await sheet({ othersWrote: true, invitees: ['me', 'u-mina'] }, SCOPE);
    expect(face(view, 'u-mina').getAttribute('aria-pressed')).toBe('true');
    expect(face(view, 'u-mina').disabled).toBe(true);
    expect(face(view, 'u-jae').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(face(view, 'u-jae'));
    expect(hint(view)).toBe('Together with Mina, Jae');
    await save(view);
    expect(saved[0]).toMatchObject({
      kind: 'joint',
      invite: ['u-jae'],
      inviteEveryone: false,
      conversion: { op: 'none' },
    });
  });

  it('from a group: a joint record with everyone has Everyone fixed on', async () => {
    const view = await sheet({ othersWrote: true, inviteAll: true }, SCOPE);
    expect(everyone(view).getAttribute('aria-checked')).toBe('true');
    expect(everyone(view).disabled).toBe(true);
    expect(face(view, 'u-jae').disabled).toBe(true);
  });

  it('from a group: its maker turns Everyone off and keeps some; a writer taken off is named (0043)', async () => {
    const view = await sheet({ othersWrote: true, inviteAll: true, isMaker: true }, SCOPE);
    expect(everyone(view).getAttribute('aria-checked')).toBe('true');
    expect(everyone(view).disabled).toBe(false);
    // Deselecting a face turns Everyone off and keeps the rest.
    fireEvent.click(face(view, 'u-mina'));
    expect(everyone(view).getAttribute('aria-checked')).toBe('false');
    expect(warnings(view).join(' ')).toContain('Mina has written here. What they wrote stays.');
    await save(view);
    expect(saved[0]).toMatchObject({
      kind: 'joint',
      jointTogether: { everyone: false, picked: ['u-jae'] },
      invite: [],
      inviteEveryone: false,
    });
  });

  it('from a group: its maker takes off someone picked who has not written, with no note', async () => {
    const view = await sheet(
      { othersWrote: true, invitees: ['me', 'u-jae'], isMaker: true },
      SCOPE,
    );
    expect(face(view, 'u-jae').disabled).toBe(false);
    fireEvent.click(face(view, 'u-jae'));
    expect(warnings(view).join(' ')).not.toContain('written here');
    await save(view);
    expect(saved[0]).toMatchObject({ jointTogether: { everyone: false, picked: [] } });
  });

  it('from a group: a joint record offers no Make it mine — that is done from Home', async () => {
    for (const othersWrote of [true, false]) {
      const view = await sheet({ othersWrote }, SCOPE);
      expect(view.container.querySelector('[data-make-mine]')).toBeNull();
      expect(view.queryByRole('switch', { name: 'Make it mine' })).toBeNull();
      view.unmount();
    }
  });

  it('from Home: changing my shared Home record’s category says nothing and moves no placement', async () => {
    const view = await sheet(MINE_SHARED, null);
    expect(view.container.querySelector('[data-edit-my-categories]')).not.toBeNull();
    fireEvent.click(view.getByText('Day'));
    expect(warnings(view)).toEqual([]);
    await save(view);
    expect(saved[0]).toMatchObject({
      conversion: { op: 'set_category', myCategoryId: 'c-day', placeOn: null },
      share: [],
    });
  });

  it('from Home: a group turned on in Audience shows its With; a face picked is saved with it (0035)', async () => {
    const view = await sheet({ ...MINE_SHARED, shared: [], sharedIn: [] }, null);
    fireEvent.click(view.container.querySelector('[data-audience-chip]')!);
    expect(view.container.querySelector('[data-audience-with]')).toBeNull();
    fireEvent.click(view.getByRole('switch', { name: 'Shared to Our Group' }));
    // On a category at once (H75): its With shows with it.
    const line = view.container.querySelector('[data-audience-with="p-ours"]')!;
    expect(line.textContent).toContain('With');
    expect(line.querySelector('[role="switch"]')!.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(line.querySelector('[data-audience-face="u-mina"]')!);
    await save(view);
    expect(saved[0]).toMatchObject({
      share: [
        {
          groupId: 'p-ours',
          on: true,
          groupCategoryId: 'l-games',
          together: { everyone: false, picked: ['u-mina'] },
        },
      ],
    });
  });

  it('from Home: turning a group on in Audience shares it at once on a category, still changeable (H75)', async () => {
    const view = await sheet({ ...MINE_SHARED, shared: [], sharedIn: [] }, null);
    const chip = view.container.querySelector('[data-audience-chip]') as HTMLButtonElement;
    fireEvent.click(chip);
    fireEvent.click(view.getByRole('switch', { name: 'Shared to Our Group' }));
    // No category of mine named as one of the group's: its first.
    expect(
      view.container
        .querySelector('[data-audience-category="l-games"]')!
        .getAttribute('aria-pressed'),
    ).toBe('true');
    expect(chip.textContent).toBe('Our Group · 🎲 Games');
    fireEvent.click(view.container.querySelector('[data-audience-category="l-media"]')!);
    expect(chip.textContent).toBe('Our Group · 🎬 Media');
  });

  it('from Home: turning a group off in Audience saves it off', async () => {
    const view = await sheet(MINE_SHARED, null);
    const chip = view.container.querySelector('[data-audience-chip]') as HTMLButtonElement;
    expect(chip.textContent).toBe('2 groups');
    fireEvent.click(chip);
    fireEvent.click(view.getByRole('switch', { name: 'Shared to Other Group' }));
    expect(chip.textContent).toBe('Our Group · 🎲 Games');
    await save(view);
    expect(saved[0]).toMatchObject({
      share: [{ groupId: 'p-other', on: false, groupCategoryId: null }],
    });
  });

  const chipOf = (view: ReturnType<typeof render>, sel: string) =>
    view.container.querySelector(sel) as HTMLButtonElement;
  const HOME = {
    group: { id: 'p-ours', name: 'Our Group', photo: null },
    groupCategory: { name: 'Games', icon: '🎲' },
    filed: null,
  };

  it('from Home: a joint record shows its group’s chip, then my categories, and files at once (H45)', async () => {
    const view = await sheet({ othersWrote: false, home: HOME, id: 's-1' }, null);
    expect(view.container.querySelector('[data-edit-my-categories]')).toBeNull();
    expect(view.container.querySelector('[data-edit-group-categories]')).toBeNull();
    const group = chipOf(view, '[data-filing-group="p-ours"]');
    expect(group.textContent).toContain('Our Group');
    expect(group.getAttribute('aria-pressed')).toBe('true');
    expect(view.container.textContent).not.toMatch(/Make it mine|Move to Home/);
    fireEvent.click(view.getByText('Day'));
    await waitFor(() => expect(filed).toEqual([['s-1', 'c-day']]));
    expect(group.getAttribute('aria-pressed')).toBe('false');
    // On Home its mark moves at once; nothing to save.
    const pending = JSON.parse(view.container.querySelector('[data-pending]')!.textContent!);
    expect(pending['s-1'].homeColumn).toEqual({
      column: 'c-day',
      category: { icon: '🖋', name: 'Day' },
    });
    expect(saved).toEqual([]);
    // The group's chip takes it back.
    fireEvent.click(group);
    await waitFor(() =>
      expect(filed).toEqual([
        ['s-1', 'c-day'],
        ['s-1', null],
      ]),
    );
  });

  it('from Home: my group record files on Home, and its Audience keeps its group locked, Move to Home in its … (H45)', async () => {
    const view = await sheet(
      {
        ...MINE_SHARED,
        kind: 'own',
        id: 's-1',
        groupId: 'p-ours',
        groupCategoryId: 'l-media',
        sharedIn: [],
        ownShared: [
          {
            groupId: 'p-ours',
            groupCategoryId: 'l-media',
            together: { everyone: false, picked: [] },
          },
        ],
        home: { ...HOME, filed: 'c-games' },
      },
      null,
    );
    expect(chipOf(view, '[data-filing-group="p-ours"]').getAttribute('aria-pressed')).toBe('false');
    expect(view.container.querySelector('[data-edit-just-mine]')).toBeNull();
    fireEvent.click(view.container.querySelector('[data-audience-chip]')!);
    expect(view.container.querySelector('[data-audience-origin]')!.textContent).toBe(
      'Written here, always shared',
    );
    const origin = view.getByRole('switch', { name: 'Shared to Our Group' }) as HTMLButtonElement;
    expect(origin.disabled).toBe(true);
    // Move to Home, from the header's …, starts on the category I filed it in.
    fireEvent.click(view.container.querySelector('[data-audience-more]')!);
    fireEvent.click(view.container.querySelector('[data-audience-move-home]')!);
    const games = [...view.container.querySelectorAll('[data-move-to-home] button')].find((b) =>
      b.textContent?.includes('Games'),
    )!;
    expect(games.getAttribute('aria-pressed')).toBe('true');
  });

  it('from Home: someone’s record I wrote on offers only where it shows on my Home (H45)', async () => {
    const view = await sheet({ kind: 'theirs', id: 's-1', home: HOME }, null);
    expect(view.container.querySelector('[data-edit-title]')).toBeNull();
    expect(view.container.querySelector('[data-edit-save]')).toBeNull();
    expect(view.container.querySelector('[data-filing-chips]')).not.toBeNull();
    fireEvent.click(view.getByText('Games'));
    await waitFor(() => expect(filed).toEqual([['s-1', 'c-games']]));
  });
});
