'use client';

import { useMemo } from 'react';

import { placeCard, type GridColumn } from '@/features/home/grid';
import { CategoryGrid } from '@/features/home/category-grid';
import type { PageSummary } from '@/features/page/summary';
import type { IsoDate } from '@/lib/time';

export type SampleCategory = { id: string; name: string; icon: string };
export type SamplePage = {
  id: string;
  title: string;
  category: string;
  day: IsoDate;
  /** Grouped with others, so its label is filled (the theme colour); else no fill. */
  together?: boolean;
  /** A photo the app ships (`app:` path), drawn on the board as Home draws one. */
  photo?: string;
  /** Its icon inline before the words, as a person can set it (Inline). */
  inline?: boolean;
  /** A label style set by hand, as a person can (0058): Outline. */
  outline?: boolean;
  /** The whole piece moved by hand (0038): x in category widths, a layer under 0 behind the rest. */
  piece?: { x?: number; y?: number; layer?: number };
};

const NONE = (): void => {};

/**
 * The sign-in screen's group block: "Group your days." over a few categories with
 * pages on them, drawn by Home's own grid in its decorative mode, so the
 * picture is the app's and cannot drift from it. Nothing in it is tapped,
 * focused or read out but its line.
 */
export function GroupBlock({
  categories,
  pages,
}: {
  categories: SampleCategory[];
  pages: SamplePage[];
}) {
  const { cards, columns, top, water } = useMemo(() => {
    // Each style pinned, so the picture never follows Auto's pick (H79):
    // the theme colour where grouped, Outline where set by hand, else none —
    // Mix in the last category above all, whose fill would run past the block.
    // Each label one category wide, as a person can set it.
    const cards = pages.map((s) => ({
      ...placeCard(summaryOf(s), '', 'UTC'),
      together: s.together === true,
      layout: {
        ...(s.piece ? { piece: s.piece } : {}),
        label: {
          width: 1,
          style: s.outline
            ? ('outline' as const)
            : s.together
              ? ('white' as const)
              : ('none' as const),
        },
        ...(s.inline ? { icon: { inline: true } } : {}),
      },
      ...(s.photo ? { photos: [{ noteId: s.id, path: s.photo }] } : {}),
    }));
    return {
      cards,
      // No header links: a category here is a picture of one.
      columns: categories.map((l): GridColumn => ({ ...l, href: null })),
      top: pages[0]?.day ?? '2026-10-12',
      // The newest is the solid mark; the rest read translucent, as on Home.
      water: new Set(pages.slice(1).map((s) => s.id)),
    };
  }, [categories, pages]);

  return (
    <div data-group-block className="sample-paper w-full overflow-hidden">
      <div className="flex h-64 flex-col pt-3">
        <CategoryGrid
          decorative
          // Drawn as Home draws them now: labels, not the older marks.
          pieces
          cards={cards}
          categories={columns}
          today={top}
          ring={null}
          waterIds={water}
          initials={null}
          scrollToMonth={null}
          onPick={NONE}
        />
      </div>
    </div>
  );
}

/** A sample page as the grid reads one: a one-day post on its category. */
function summaryOf({ id, title, category, day }: SamplePage): PageSummary {
  const at = `${day}T12:00:00.000Z`;
  return {
    id,
    title,
    ghostTitle: null,
    description: null,
    declaredCategoryId: category,
    icon: null,
    categoryIds: [category],
    declaredRange: null,
    range: null,
    count: 1,
    blocks: [],
    latestCreatedAt: at,
    writtenOn: day,
    ownGroupId: null,
    open: false,
    createdAt: at,
    pinnedAt: null,
    sessionId: null,
    orphan: false,
  };
}
