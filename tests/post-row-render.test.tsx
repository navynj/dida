// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { Card } from '@/features/home/grid';
import { PostRow } from '@/features/home/post-row';

afterEach(cleanup);

/** The fields a List row reads, and nothing else. */
function row(over: Partial<Card> = {}): Card {
  return {
    page: { id: 's1', title: 'Hoppers', ghostTitle: null, icon: null },
    ...over,
  } as unknown as Card;
}

const draw = (card: Card) =>
  render(<PostRow card={card} category={null} current ring={null} onPick={() => {}} />);

describe('a List row says where a record is shared, and nothing when it is not (H78)', () => {
  it('draws no marker for Only me: private is the default', () => {
    const { container } = draw(row());
    expect(container.querySelector('[data-row-group]')).toBeNull();
    expect(container.querySelector('[data-only-me]')).toBeNull();
    expect(container.querySelector('svg.lucide-lock')).toBeNull();
  });

  it('names every group my record is shared to', () => {
    const { container } = draw(
      row({
        sharedGroups: [
          { name: 'Pancake', photo: null },
          { name: 'Crew', photo: null },
        ],
      }),
    );
    expect(container.querySelectorAll('[data-row-group]')).toHaveLength(2);
  });

  it('names a group’s own record by its group', () => {
    const { container } = draw(row({ groups: ['Pancake'], groupPhoto: null }));
    expect(container.querySelectorAll('[data-row-group]')).toHaveLength(1);
  });
});
