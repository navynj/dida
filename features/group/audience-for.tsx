import type { ReactNode } from 'react';

import { representativeCategory, type Page, type PageSummary } from '@/features/page/summary';
import type { Placement } from '@/lib/queries/groups';
import type { MyCategory } from '@/lib/queries/profile';

import type { AudienceGroup } from './audience-sheet';
import { PageAudience } from './page-audience';

/**
 * A record page's Audience chip (H23, 0033, H45), one rule for Home's page
 * and the group's: my Home record and my record written in a group get a row
 * per group I am in, each on a group category; the latter's own group always on
 * (0056) until Move to Home, in the sheet's `…`. Anything else has none.
 */
export function audienceFor({
  board,
  summary,
  me,
  categories,
  filed = null,
  groups,
  placements,
  picks = {},
}: {
  board: Page | null;
  summary: PageSummary;
  me: string;
  /** My categories, for Move to Home's "Keep it in which of your categories?". */
  categories: Pick<MyCategory, 'id' | 'name' | 'icon'>[];
  /** Where I filed it on Home (H45), if anywhere. */
  filed?: string | null;
  groups: AudienceGroup[];
  placements: Placement[];
  /** The faces I picked on it, by group (0035). */
  picks?: Record<string, string[]>;
}): ReactNode {
  if (!board || board.owner_id !== me) return null;
  if (groups.length === 0) return null;
  return (
    <PageAudience
      pageId={board.id}
      myCategoryId={summary.declaredCategoryId ?? representativeCategory(summary)}
      shared={placements
        .filter((p) => p.pageId === board.id && p.shared)
        .map((p) => ({
          groupId: p.groupId,
          groupCategoryId: p.groupCategoryId,
          together: { everyone: Boolean(p.inviteAll), picked: picks[p.groupId] ?? [] },
        }))}
      groups={groups}
      invite
      locked={board.own_group_id}
      moveHome={board.own_group_id ? { categories: categories, filed } : null}
    />
  );
}
