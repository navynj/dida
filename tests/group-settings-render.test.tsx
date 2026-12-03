// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
  usePathname: () => '/group/p-a',
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}));
const renamed: [string, string][] = [];
const invitedAll: [string, boolean][] = [];
const onHome: [string, boolean][] = [];
const categoryWrites: unknown[] = [];
vi.mock('@/features/group/actions', () => ({
  renameGroup: (groupId: string, name: string) => {
    renamed.push([groupId, name]);
    return Promise.resolve({ ok: true });
  },
  setCategoryLinks: () => Promise.resolve({ ok: true }),
  setGroupInviteAll: (groupId: string, on: boolean) => {
    invitedAll.push([groupId, on]);
    return Promise.resolve({ ok: true });
  },
  setGroupOnHome: (groupId: string, on: boolean) => {
    onHome.push([groupId, on]);
    return Promise.resolve({ ok: true });
  },
  leaveGroup: () => Promise.resolve({ ok: true }),
  createInvite: () => Promise.resolve({ ok: false, message: 'not in tests' }),
  revokeInvite: () => Promise.resolve({ ok: true }),
  deleteGroup: () => Promise.resolve({ ok: true }),
  saveGroupCategory: (input: { id: string | null }) => {
    categoryWrites.push(['save', input]);
    return Promise.resolve({ ok: true, id: input.id ?? 'l-new' });
  },
  reorderGroupCategories: (groupId: string, ids: string[]) => {
    categoryWrites.push(['reorder', groupId, ids]);
    return Promise.resolve({ ok: true });
  },
}));
vi.mock('@/features/categories/actions', () => ({
  saveCategory: () => Promise.resolve({ ok: true }),
}));
const prefs: [string, unknown][] = [];
const groupPrefs = vi.hoisted(() => ({
  next: { groupDefaults: {}, mine: {}, paused: false } as Record<string, unknown>,
  home: [] as unknown[],
}));
vi.mock('@/features/notifications/actions', () => ({
  loadGroupNotificationPrefs: () => Promise.resolve(groupPrefs.next),
  loadMyGroupsNotificationPrefs: () => Promise.resolve(groupPrefs.home),
  loadNotificationSettings: () => Promise.resolve({ paused: false, showTitles: false }),
  setNotificationSettings: () => Promise.resolve({ ok: true }),
  setMyNotificationPref: (input: unknown) => {
    prefs.push(['mine', input]);
    return Promise.resolve({ ok: true });
  },
  setGroupNotificationDefault: (input: unknown) => {
    prefs.push(['default', input]);
    return Promise.resolve({ ok: true });
  },
}));

import { ShellDataProvider } from '@/features/home/shell-data';
import { InputSheetProvider } from '@/features/input-sheet/sheet-provider';
import { NotificationSettingsSheet } from '@/features/notifications/notification-settings-sheet';
import { GroupSettingsSheet } from '@/features/group/settings';
import type { GroupView } from '@/lib/queries/groups';

// The sheet asks whether motion is reduced.
window.matchMedia ??= ((query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener: () => {},
  removeListener: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => false,
})) as typeof window.matchMedia;

/** The group's settings sheet (0059), opened on a tab as its link would. */
function settings(of: GroupView, tab: 'group' | 'theme' | 'advanced' = 'group') {
  window.history.replaceState(null, '', `/group/p-a?settings=${tab}`);
  return render(
    <InputSheetProvider>
      <ShellDataProvider value={{ categories: [] }}>
        <GroupSettingsSheet view={of} me="u-me" />
      </ShellDataProvider>
    </InputSheetProvider>,
  );
}

afterEach(() => {
  cleanup();
  renamed.length = 0;
  invitedAll.length = 0;
  onHome.length = 0;
  prefs.length = 0;
  categoryWrites.length = 0;
});

const view = (ownerId: string, inviteAllByDefault = false): GroupView => ({
  group: { id: 'p-a', name: 'Our Group', ownerId, inviteAllByDefault },
  members: [],
  categories: [],
  placements: [],
  pages: [],
  notes: [],
  invites: [],
});

describe('the heading of the group’s settings', () => {
  it('ends in a small Log out that posts to the sign-out route', () => {
    const { container } = settings(view('u-me'), 'group');
    const out = container.ownerDocument.querySelector('[data-sign-out]')!;
    expect(out.textContent).toBe('Log out');
    const form = out.closest('form')!;
    expect(form.getAttribute('action')).toBe('/auth/sign-out');
    expect(form.getAttribute('method')).toBe('post');
    // On the title's own line.
    expect(form.parentElement?.querySelector('h2')?.textContent).toBe('Group settings');
  });
});

describe('renaming the group in settings (0021, 0059)', () => {
  it('is offered to its creator, shows at once, and saves trimmed', async () => {
    const { container } = settings(view('u-me'), 'group');
    const save = container.querySelector<HTMLButtonElement>('[data-save-name]')!;
    expect(save.disabled).toBe(true);
    const field = within(container).getByLabelText('Group name') as HTMLInputElement;
    fireEvent.change(field, { target: { value: '  Sarang  ' } });
    fireEvent.click(save);
    expect(field.value).toContain('Sarang');
    await waitFor(() => expect(renamed).toEqual([['p-a', 'Sarang']]));
  });

  it('is any current member’s too, not only its creator’s (0059)', async () => {
    const { container } = settings(view('u-other'), 'group');
    expect(container.querySelector('[data-settings-name]')).not.toBeNull();
    fireEvent.change(within(container).getByLabelText('Group name'), { target: { value: 'Ours' } });
    fireEvent.click(container.querySelector('[data-save-name]')!);
    await waitFor(() => expect(renamed).toEqual([['p-a', 'Ours']]));
  });

  it('keeps notifications out of every tab: they are the bell’s (0059)', () => {
    for (const tab of ['group', 'theme', 'advanced'] as const) {
      const { container, unmount } = settings(view('u-me'), tab);
      expect(container.ownerDocument.querySelector('[data-settings-notifications]')).toBeNull();
      expect(container.ownerDocument.querySelector('[data-notification-choice]')).toBeNull();
      unmount();
    }
  });
});

describe('inviting everyone to new posts by default (0033)', () => {
  const toggle = (root: HTMLElement) =>
    root.querySelector('[data-settings-invite-all] [role="switch"]') as HTMLButtonElement;

  it('starts as the group has it, and saves a flip at once', async () => {
    const { container } = settings(view('u-other'), 'advanced');
    expect(container.textContent).toContain('Invite everyone to new pages by default');
    // Any member changes it for all (H61): the hint says it is the group's.
    expect(container.textContent).toContain(
      'This is the group’s setting: changing it changes it for every member.',
    );
    expect(toggle(container).getAttribute('aria-checked')).toBe('false');
    fireEvent.click(toggle(container));
    expect(toggle(container).getAttribute('aria-checked')).toBe('true');
    await waitFor(() => expect(invitedAll).toEqual([['p-a', true]]));
  });

  it('turns off a group that has it on', async () => {
    const { container } = settings(view('u-me', true), 'advanced');
    expect(toggle(container).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(toggle(container));
    expect(toggle(container).getAttribute('aria-checked')).toBe('false');
    await waitFor(() => expect(invitedAll).toEqual([['p-a', false]]));
  });
});

describe('Connect your categories, hidden from Advanced (H44)', () => {
  it('is not offered, for the creator or a member; Advanced keeps its switches and Leave', () => {
    for (const owner of ['u-me', 'u-other']) {
      const { container, unmount } = settings(view(owner), 'advanced');
      expect(container.querySelector('[data-settings-advanced-toggle]')).toBeNull();
      expect(container.querySelector('[data-settings-advanced], [data-category-match]')).toBeNull();
      expect(container.textContent).not.toContain('Connect your categories');
      expect(container.querySelector('[data-settings-on-home]')).not.toBeNull();
      expect(container.querySelector('[data-settings-invite-all]')).not.toBeNull();
      unmount();
    }
  });
});

describe('my own settings for a group (0039)', () => {
  it('keeps what I wrote here off my Home with one switch, on by default', () => {
    const { container } = settings(view('u-other'), 'advanced');
    const toggle = container.querySelector('[data-settings-on-home] [role="switch"]')!;
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(toggle);
    expect(onHome).toEqual([['p-a', false]]);
  });

  it('offers a member Leave Group where the creator has Delete Group', () => {
    const member = settings(view('u-other'), 'advanced');
    expect(member.container.querySelector('[data-delete-group]')).toBeNull();
    fireEvent.click(member.container.querySelector('[data-settings-leave-group]')!);
    expect(member.getByText('Keep your records in this group?')).toBeTruthy();
    member.unmount();
    const creator = settings(view('u-me'), 'advanced');
    expect(creator.container.querySelector('[data-delete-group]')).not.toBeNull();
    expect(creator.container.querySelector('[data-settings-leave-group]')).toBeNull();
  });
});

/** The bell's settings sheet in a group (0059), its rows read in. */
async function notifications(
  isCreator: boolean,
  prefs: Record<string, unknown> = { groupDefaults: {}, mine: {}, paused: false },
) {
  groupPrefs.next = prefs;
  const view = render(
    <NotificationSettingsSheet
      place={{ groupId: 'p-a', name: 'Our Group', isCreator }}
      onClose={() => {}}
    />,
  );
  await waitFor(() =>
    expect(view.container.querySelector('[data-notification-choice]')).not.toBeNull(),
  );
  return view;
}

describe('notification settings, from the bell in a group (H32, 0059)', () => {
  it('starts every type of mine on Use group default, naming the group’s value', async () => {
    const { container } = await notifications(false, {
      groupDefaults: { reply: 'off' },
      mine: {},
      paused: false,
    });
    const pick = (data: string) =>
      container.querySelector<HTMLButtonElement>(`[data-notification-choice="${data}"]`)!;
    for (const type of ['new_post', 'reply', 'reaction']) {
      expect(pick(`mine-${type}-default`).getAttribute('aria-pressed')).toBe('true');
    }
    expect(pick('mine-new_post-default').textContent).toContain('Only when I’m invited');
    expect(pick('mine-reply-default').textContent).toContain('Off');
    expect(pick('mine-reaction-default').textContent).toContain('Off');
  });

  it('lets a member set their own, and shows the defaults read-only', async () => {
    const { container } = await notifications(false);
    // Mine first; the defaults behind their own tab (review).
    expect(
      container.querySelector('[data-notification-scope="mine"]')!.getAttribute('aria-selected'),
    ).toBe('true');
    expect(container.querySelector('[data-default]')).toBeNull();
    const all = container.querySelector<HTMLButtonElement>(
      '[data-notification-choice="mine-new_post-all"]',
    )!;
    fireEvent.click(all);
    expect(all.getAttribute('aria-pressed')).toBe('true');
    await waitFor(() =>
      expect(prefs).toEqual([['mine', { groupId: 'p-a', type: 'new_post', value: 'all' }]]),
    );
  });

  it('keeps each pick once it has saved, though the sheet read its rows only on opening', async () => {
    const { container } = await notifications(true);
    const choice = (data: string) =>
      container.querySelector<HTMLButtonElement>(`[data-notification-choice="${data}"]`)!;
    fireEvent.click(choice('mine-reply-off'));
    await waitFor(() => expect(prefs).toHaveLength(1));
    // The save's transition over: the pick stays, never the row read on opening.
    await act(async () => {});
    expect(choice('mine-reply-off').getAttribute('aria-pressed')).toBe('true');
    expect(choice('mine-reply-default').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(choice('mine-reply-default'));
    await waitFor(() => expect(prefs).toHaveLength(2));
    await act(async () => {});
    expect(choice('mine-reply-default').getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(container.querySelector('[data-notification-scope="defaults"]')!);
    fireEvent.click(choice('default-reaction-on'));
    await waitFor(() => expect(prefs).toHaveLength(3));
    await act(async () => {});
    expect(choice('default-reaction-on').getAttribute('aria-pressed')).toBe('true');
  });

  it('shows a member the defaults read-only, under their tab', async () => {
    const { container } = await notifications(false);
    fireEvent.click(container.querySelector('[data-notification-scope="defaults"]')!);
    expect(container.querySelector('[data-notification-choice^="default-"]')).toBeNull();
    expect(container.querySelector('[data-default="new_post"]')!.textContent).toContain(
      'Only when I’m invited',
    );
  });

  it('lets the creator set the defaults for members', async () => {
    const { container } = await notifications(true);
    fireEvent.click(container.querySelector('[data-notification-scope="defaults"]')!);
    const on = container.querySelector<HTMLButtonElement>(
      '[data-notification-choice="default-reaction-on"]',
    )!;
    expect(on.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(on);
    expect(on.getAttribute('aria-pressed')).toBe('true');
    await waitFor(() =>
      expect(prefs).toEqual([['default', { groupId: 'p-a', type: 'reaction', value: 'on' }]]),
    );
  });
});

describe('the group settings sheet’s shape (review)', () => {
  it('has underline tabs, the Group tab in two columns on a desktop, the switches under Advanced', () => {
    const group = settings(view('u-me'), 'group');
    const tab = (key: string) =>
      group.container.querySelector<HTMLElement>(`[data-settings-tab="${key}"]`)!;
    expect(tab('group').getAttribute('role')).toBe('tab');
    expect(tab('group').getAttribute('aria-selected')).toBe('true');
    // The chosen tab in the accent, the rest in text-inactive (H78j, H78l).
    expect(tab('group').className).toContain('text-(--accent)');
    expect(tab('group').querySelector('.bg-\\(--accent\\)')).not.toBeNull();
    expect(tab('theme').className).toContain('text-(--text-inactive)');
    // No hover colour on an inactive tab, the pointer kept (H78u).
    expect(tab('theme').className).not.toContain('hover:');
    expect(tab('theme').className).toContain('cursor-pointer');
    // Photo and name narrow at the left, the categories wide at the right.
    const columns = group.container.querySelector<HTMLElement>('[data-settings-group]')!;
    expect(columns.className).toContain('lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]');
    expect(
      [...columns.children].map((c) =>
        c.hasAttribute('data-settings-name')
          ? 'name'
          : c.hasAttribute('data-settings-categories')
            ? 'categories'
            : '?',
      ),
    ).toEqual(['name', 'categories']);
    expect(group.container.querySelector('[data-settings-on-home]')).toBeNull();
    group.unmount();
    const advanced = settings(view('u-me'), 'advanced');
    const order = [
      ...advanced.container.querySelectorAll(
        '[data-settings-on-home], [data-settings-invite-all], [data-settings-advanced]',
      ),
    ].map((el) =>
      el.hasAttribute('data-settings-on-home')
        ? 'on-home'
        : el.hasAttribute('data-settings-invite-all')
          ? 'invite-all'
          : 'connect',
    );
    // Connect your categories is hidden for now (H44).
    expect(order).toEqual(['on-home', 'invite-all']);
  });
});

describe('the group’s categories are Home’s category rows (H42b)', () => {
  const category = (id: string, name: string, position: number) => ({
    id,
    group_id: 'p-a',
    name,
    icon: '🌊',
    description: null,
    position,
  });
  const withCategories = (ownerId: string): GroupView => ({
    ...view(ownerId),
    categories: [category('l-a', 'Work', 0), category('l-b', 'Play', 1)],
  });

  it('reorders by the grip, for any current member, saved as one order at once', async () => {
    const { container } = settings(withCategories('u-other'), 'group');
    const editor = container.querySelector('[data-group-categories-editor]')!;
    expect(editor.querySelectorAll('[data-category-grip]')).toHaveLength(2);
    // No Delete: a group category's waits for roles.
    expect(within(editor as HTMLElement).queryByLabelText(/^Delete/)).toBeNull();
    fireEvent.keyDown(within(editor as HTMLElement).getByLabelText('Move Play'), {
      key: 'ArrowUp',
    });
    expect(
      [...editor.querySelectorAll('[data-category-row]')].map((r) =>
        r.getAttribute('data-category-row'),
      ),
    ).toEqual(['l-b', 'l-a']);
    // No Save: the move is the write.
    expect(editor.querySelector('[data-categories-save]')).toBeNull();
    await waitFor(() => expect(categoryWrites).toEqual([['reorder', 'p-a', ['l-b', 'l-a']]]));
  });

  it('saves each row as it is left, a new one then ordered by the id it is given', async () => {
    const { container } = settings(withCategories('u-me'), 'group');
    const editor = container.querySelector('[data-group-categories-editor]') as HTMLElement;
    fireEvent.click(editor.querySelector('[data-add-category]')!);
    const names = within(editor).getAllByLabelText('Category name') as HTMLInputElement[];
    expect(names).toHaveLength(3);
    const description = within(editor).getAllByLabelText('Category description')[0]!;
    fireEvent.change(description, { target: { value: 'Office days' } });
    fireEvent.blur(description);
    await waitFor(() =>
      expect(categoryWrites).toEqual([
        [
          'save',
          { id: 'l-a', groupId: 'p-a', name: 'Work', icon: '🌊', description: 'Office days' },
        ],
      ]),
    );
    fireEvent.change(names[2]!, { target: { value: '  Trips ' } });
    fireEvent.blur(names[2]!);
    await waitFor(() =>
      expect(categoryWrites.slice(1)).toEqual([
        ['save', { id: null, groupId: 'p-a', name: 'Trips', icon: null, description: null }],
        ['reorder', 'p-a', ['l-a', 'l-b', 'l-new']],
      ]),
    );
  });
});

describe('notification settings, from the bell on Home (H42h)', () => {
  const prefs = (mine: Record<string, string>) => ({ groupDefaults: {}, mine, paused: false });

  it('picks a group by underline tabs, the first chosen, one group’s notifications shown at a time', async () => {
    groupPrefs.home = [
      { groupId: 'p-a', name: 'Our Group', prefs: prefs({ reply: 'off' }) },
      { groupId: 'p-b', name: 'Study Crew', prefs: prefs({}) },
    ];
    const { container } = render(<NotificationSettingsSheet place={null} onClose={() => {}} />);
    await waitFor(() =>
      expect(container.querySelector('[data-notification-groups]')).not.toBeNull(),
    );
    const tab = (id: string) =>
      container.querySelector<HTMLButtonElement>(`[data-notification-group="${id}"]`)!;
    expect(tab('p-a').getAttribute('role')).toBe('tab');
    expect(tab('p-a').textContent).toBe('Our Group');
    expect(tab('p-a').getAttribute('aria-selected')).toBe('true');
    expect(tab('p-b').getAttribute('aria-selected')).toBe('false');
    const group = (id: string) =>
      container.querySelector(`[data-settings-notifications="${id}"]`)!.parentElement!;
    expect(group('p-a').hidden).toBe(false);
    expect(group('p-b').hidden).toBe(true);
    // The tab names the group: no heading of its own, and no members' defaults.
    expect(group('p-a').querySelector('h2')).toBeNull();
    expect(container.querySelector('[data-notification-scope]')).toBeNull();

    fireEvent.click(tab('p-b'));
    expect(tab('p-b').getAttribute('aria-selected')).toBe('true');
    expect(group('p-a').hidden).toBe(true);
    expect(group('p-b').hidden).toBe(false);
    groupPrefs.home = [];
  });
});
