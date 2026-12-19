'use client';

import { DraftShare } from '@/features/home/draft-share';
import { fallbackCategory } from '@/features/group/audience';
import type { AudienceGroup } from '@/features/group/audience-sheet';
import { shareCategory, shareOff, shareOn, type ShareDraft } from '@/features/group/share-draft';

/**
 * Share to for the dump (H88, H75): the composer's own row, so a dump is
 * shared exactly as a page written on Home is — each group turned on starts
 * on its category named as mine, else its first, and a category picked by
 * hand stays. With no group to share to there is no row.
 */
export function DumpShare({
  groups,
  share,
  categoryName,
  onChange,
}: {
  groups: AudienceGroup[];
  share: ShareDraft;
  /** My category's name on this page, for the group category it starts on. */
  categoryName: string | null;
  onChange: (next: ShareDraft) => void;
}) {
  if (groups.length === 0) return null;
  return (
    <div data-dump-share>
      <DraftShare
        groups={groups}
        shared={share.picks}
        startCategory={(groupId) =>
          fallbackCategory(categoryName, groups.find((g) => g.id === groupId)?.categories ?? [])
        }
        onTurn={(groupId, groupCategoryId) =>
          onChange(
            groupCategoryId ? shareOn(share, groupId, groupCategoryId) : shareOff(share, groupId),
          )
        }
        onPick={(groupId, groupCategoryId) =>
          onChange(shareCategory(share, groupId, groupCategoryId))
        }
      />
    </div>
  );
}

/** Two pages shared the same way: the same groups on the same categories. */
export function sameShare(a: ShareDraft, b: ShareDraft): boolean {
  const key = (s: ShareDraft): string =>
    s.picks
      .map((p) => `${p.groupId}:${p.groupCategoryId}`)
      .sort()
      .join(',');
  return key(a) === key(b);
}
