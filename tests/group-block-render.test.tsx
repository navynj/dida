// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  usePathname: () => '/sign-in',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import { SAMPLE_CATEGORIES, SAMPLE_PAGES } from '@/app/sign-in/sample-group';
import { GroupBlock } from '@/features/auth/group-block';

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

describe('the sign-in screen’s group block (H67)', () => {
  it('draws the sample categories and pages with Home’s grid, as a picture', () => {
    const { container } = render(
      <GroupBlock categories={SAMPLE_CATEGORIES} pages={SAMPLE_PAGES} />,
    );
    const block = container.querySelector('[data-group-block]')!;
    // No line of its own: the tagline sits above the block (H78).
    expect(block.querySelector('p')).toBeNull();
    const grid = block.querySelector('[data-category-grid]')!;
    expect(grid.getAttribute('aria-hidden')).toBe('true');
    expect(grid.hasAttribute('inert')).toBe(true);
    expect([...grid.querySelectorAll('[data-category-header]')].map((h) => h.textContent)).toEqual([
      '☀️Day',
      '🍽️Food',
      '📍Place',
      '🎧Music',
    ]);
    // No category opens its page from here, and nothing adds a category.
    expect(grid.querySelector('a')).toBeNull();
    expect(grid.querySelector('[data-new-category]')).toBeNull();
    // Drawn as Home draws them now: pieces with labels, never the older marks.
    expect(grid.querySelectorAll('[data-board-piece]')).toHaveLength(SAMPLE_PAGES.length);
    expect(grid.querySelector('[data-mark]')).toBeNull();
  });
});
