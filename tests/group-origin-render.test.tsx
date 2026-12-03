// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/group/p/settings',
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {}, back: () => {} }),
}));
const deleted: string[] = [];
vi.mock('@/features/group/actions', () => ({
  deleteGroup: (id: string) => {
    deleted.push(id);
    return Promise.resolve({ ok: true });
  },
}));

import { CardFace } from '@/features/home/card-face';
import { placeCard } from '@/features/home/grid';
import { DeleteGroup } from '@/features/group/delete-group';
import { originTag } from '@/features/group/origin-tag';
import type { PageSummary } from '@/features/page/summary';

afterEach(cleanup);

const SUMMARY = {
  id: 's',
  title: 'Arnak league',
  ghostTitle: null,
  description: null,
  declaredCategoryId: null,
  icon: null,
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

describe('the origin tag (0015)', () => {
  it('reads "<Group> · <emoji> <group category>"', () => {
    expect(originTag('Our Group', '🎲', 'Games')).toBe('Our Group · 🎲 Games');
    expect(originTag('Our Group', null, 'Games')).toBe('Our Group · Games');
  });

  it('is not repeated on the card: its diary chip and meta row carry it (H80, tenth pass)', () => {
    const card = {
      ...placeCard(SUMMARY, 'words', 'UTC'),
      origins: ['Our Group · 🎲 Games', 'Crew · 📍 Place'],
      sharedGroups: [
        { name: 'Our Group', photo: null },
        { name: 'Crew', photo: null },
      ],
    };
    const { container } = render(
      <CardFace card={card} category={null} initials="YL" edge="full" />,
    );
    expect(container.querySelector('[data-origin-tag]')).toBeNull();
    expect(container.querySelector('[data-card-diary-chip]')!.textContent).toBe('2 groups');
  });
});

describe('Delete Group (0015)', () => {
  it('stays shut until the group’s name is typed exactly', () => {
    const view = render(<DeleteGroup groupId="p" groupName="Our Group" />);
    fireEvent.click(view.getByText('Delete group'));
    expect(view.getByText('Delete Our Group for everyone?')).toBeTruthy();
    expect(
      view.getByText(/Joint pages go back to each writer as their own records\./),
    ).toBeTruthy();
    const confirm = view.container.ownerDocument.querySelector(
      '[data-delete-group-confirm]',
    ) as HTMLButtonElement;
    const field = view.container.ownerDocument.querySelector(
      '[data-delete-group-name]',
    ) as HTMLInputElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(field, { target: { value: 'our group' } });
    expect(confirm.disabled).toBe(true);
    fireEvent.change(field, { target: { value: 'Our Group' } });
    expect(confirm.disabled).toBe(false);
    fireEvent.click(confirm);
    expect(deleted).toEqual(['p']);
  });
});
