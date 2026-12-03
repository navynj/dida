// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/group/new',
  useRouter: () => ({ push: () => {}, replace: () => {}, back: () => {}, refresh: () => {} }),
}));
const { created } = vi.hoisted(() => ({ created: [] as unknown[] }));
vi.mock('@/features/group/actions', () => ({
  createGroup: (input: unknown) => {
    created.push(input);
    return Promise.resolve({ ok: true, id: 'p-new' });
  },
}));
vi.mock('@/features/categories/actions', () => ({
  saveCategory: () => Promise.resolve({ ok: true, id: 'c-made' }),
}));

import { CreateFlow } from '@/features/group/create-flow';

afterEach(cleanup);

function addCategory(root: HTMLElement, name: string): void {
  // With no categories yet the editor's form is already open; after that, + Add category.
  const add = root.querySelector('[data-add-category]');
  if (add) fireEvent.click(add);
  fireEvent.change(root.querySelector('[aria-label="Category name"]')!, {
    target: { value: name },
  });
  fireEvent.click(root.querySelector('[data-save-category]')!);
}

const categoryNames = (root: HTMLElement): string[] =>
  [...root.querySelectorAll('[data-draft-category]')].map((el) => el.textContent ?? '');

const button = (root: HTMLElement) =>
  root.querySelector('[data-create-step="1"] [data-primary]') as HTMLButtonElement;

describe('opening a new group (review)', () => {
  it('is one screen: name, photo and categories, with no category matching and no step 2', () => {
    const { container } = render(<CreateFlow />);
    expect(container.querySelector('[data-create-step="1"]')).not.toBeNull();
    expect(container.querySelector('[data-create-step="2"]')).toBeNull();
    expect(container.querySelector('[data-match-select]')).toBeNull();
    expect(container.querySelector('[data-create-connect]')).toBeNull();
    expect(container.querySelector('[data-group-name]')).not.toBeNull();
    expect(container.querySelector('[data-group-photo-field]')).not.toBeNull();
    // Every group is private: there is nothing to choose (2026-10-28).
    expect(container.querySelector('[data-visibility]')).toBeNull();
  });

  it('starts with the five preset categories, in order', () => {
    const { container } = render(<CreateFlow />);
    expect(categoryNames(container)).toEqual(['☀️Day', '🍽️Food', '📍Place', '🎧Music', '👀Others']);
  });

  it('moves the open category earlier or later', () => {
    const { container } = render(<CreateFlow />);
    fireEvent.click(container.querySelector('[data-draft-category="preset-food"]')!);
    fireEvent.click(container.querySelector('[data-move-category="earlier"]')!);
    expect(categoryNames(container).slice(0, 2)).toEqual(['🍽️Food', '☀️Day']);
    fireEvent.click(container.querySelector('[data-move-category="later"]')!);
    expect(categoryNames(container).slice(0, 2)).toEqual(['☀️Day', '🍽️Food']);
  });

  it('deletes all categories at once, offers Undo, and hides the button when empty', () => {
    const { container } = render(<CreateFlow />);
    fireEvent.click(container.querySelector('[data-clear-categories]')!);
    expect(categoryNames(container)).toEqual([]);
    expect(container.querySelector('[data-clear-categories]')).toBeNull();
    fireEvent.click(container.querySelector('[data-undo-clear-categories]')!);
    expect(categoryNames(container)).toHaveLength(5);
    expect(container.querySelector('[data-undo-clear-categories]')).toBeNull();
  });

  it('opens the group only once it has a name and a category', () => {
    const { container } = render(<CreateFlow />);
    fireEvent.click(container.querySelector('[data-clear-categories]')!);
    expect(button(container).disabled).toBe(true);
    fireEvent.change(container.querySelector('[data-group-name]')!, {
      target: { value: 'Sarang' },
    });
    expect(button(container).disabled).toBe(true);
    addCategory(container, 'Trips');
    expect(button(container).disabled).toBe(false);
    expect(button(container).textContent).toBe('Open the group diary');
  });

  it('sends the name and the group categories only: no category of mine, no earlier records', async () => {
    created.length = 0;
    const { container } = render(<CreateFlow />);
    fireEvent.change(container.querySelector('[data-group-name]')!, {
      target: { value: '  Sarang ' },
    });
    fireEvent.click(container.querySelector('[data-clear-categories]')!);
    addCategory(container, 'Trips');
    fireEvent.click(button(container));
    await waitFor(() => expect(created).toHaveLength(1));
    const input = created[0] as {
      name: string;
      categories: { name: string; icon: string | null; description: string | null }[];
    };
    expect(input.name).toBe('Sarang');
    expect(Object.keys(input).sort()).toEqual(['categories', 'name']);
    expect(input.categories).toHaveLength(1);
    expect(input.categories[0].name).toBe('Trips');
    expect(Object.keys(input.categories[0]).sort()).toEqual(['description', 'icon', 'name']);
  });
});
