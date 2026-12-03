import Link from 'next/link';

import { WaveMark } from '@/components/ui/waves';
import type { MyCategory } from '@/lib/queries/profile';

import {
  formatPillDate,
  representativeCategory,
  type DateRange,
  type PageSummary,
} from './summary';

/** Where a pill sits: on the blue ground, or on a white page. */
export type PillGround = 'water' | 'page';

/**
 * A post as a pill (`_docs/mockups/home-ground.png`), as wide as its title
 * and no wider: the date small, the representative category's emoji with the
 * title, the wave mark at the right end
 * — white waves on a blue disc — scaled by block count. White on the ground,
 * where it carries content in the inverted channel (H21c); a quiet surface on
 * a white page, the same anatomy.
 *
 * A post of one — a lone block standing in as a post (H21a), or a post that
 * is only a title with no block yet — is the inverse: a blue pill with a
 * white/50 outer border, white text, and the mark a white disc with blue
 * waves. Both are the same weight on the rope: a single thing, not a bundle.
 * An untitled post shows its first block's first words as a ghost title.
 */
export function PagePill({
  page,
  range,
  categories,
  href,
  ground,
  ring = false,
}: {
  page: PageSummary;
  /** The date to show: the post's place on this shelf, or its range. */
  range: DateRange;
  categories: MyCategory[];
  href: string;
  ground: PillGround;
  /** True while the commit note plays here: the new post's pill (SPEC 6). */
  ring?: boolean;
}) {
  const category = categories.find((c) => c.id === representativeCategory(page)) ?? null;
  const title = page.title.trim();
  const lone = page.orphan || page.count === 0;
  const surface = lone
    ? 'bg-main-900 text-white border border-white/50'
    : ground === 'water'
      ? 'bg-white text-ink'
      : 'bg-gray-100 text-ink';
  const date = lone ? 'text-white/60' : 'text-gray-500';

  return (
    <Link
      href={href}
      data-page-pill={page.id}
      data-lone={lone ? '' : undefined}
      data-ring={ring ? '' : undefined}
      className={`relative flex max-w-full items-center gap-2 rounded-full py-1.5 pr-2 pl-3.5 ${surface}`}
    >
      <span className="flex min-w-0 flex-col">
        <span className={`text-[10px]/none font-medium tabular-nums ${date}`}>
          {formatPillDate(range)}
        </span>
        <span className="flex min-w-0 items-center gap-1 text-[13px]/tight font-medium">
          {category?.icon ? <span aria-hidden>{category.icon}</span> : null}
          {title ? (
            <span className="truncate">{title}</span>
          ) : (
            <span data-ghost-title className="truncate opacity-40">
              {page.ghostTitle ?? 'Untitled'}
            </span>
          )}
        </span>
      </span>
      <WaveMark count={page.count} tone={lone ? 'lone' : 'blue'} />
    </Link>
  );
}
