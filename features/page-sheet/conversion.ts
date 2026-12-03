import type { GroupScope } from '@/features/group/compose-scope';

/**
 * What the edit sheet, opened in a group, does to a record's place there
 * (0020, 0033). Pure, so the rules are tested here and the sheet only draws
 * them. Nothing changes kind: a record becomes joint only by being written
 * so, and leaves a group through Audience (H45).
 */
export type PageKind = 'mine' | 'own' | 'joint';

/** One database act, or nothing to do. */
export type Conversion =
  | { op: 'none' }
  | { op: 'move_group'; groupCategoryId: string } // move_group_page (0020)
  | { op: 'set_category'; myCategoryId: string | null; placeOn: string | null };

/** Where the record stands now, as the sheet loaded it. */
export type Current = {
  kind: PageKind;
  /** Joint: its group category; group record: its placement's group category. */
  groupCategoryId: string | null;
  /** Mine: its declared category. */
  declaredCategoryId: string | null;
  /** Mine: where it is shared now, group by group. */
  sharedIn: { groupId: string; groupCategoryId: string }[];
};

/**
 * From a group screen (0033): that group's category chips. A joint record and my
 * group record move among the group's categories; my Home record is placed on the
 * category chosen there.
 */
export function planFromGroup(
  current: Current,
  scope: GroupScope,
  groupCategoryId: string,
): Conversion {
  if (!scope.categories.some((l) => l.id === groupCategoryId)) return { op: 'none' };
  if (current.kind === 'joint' || current.kind === 'own') {
    return current.groupCategoryId === groupCategoryId
      ? { op: 'none' }
      : { op: 'move_group', groupCategoryId };
  }
  const here = current.sharedIn.find((s) => s.groupId === scope.groupId)?.groupCategoryId ?? null;
  return here === groupCategoryId
    ? { op: 'none' }
    : { op: 'set_category', myCategoryId: current.declaredCategoryId, placeOn: groupCategoryId };
}

/** From Home, my Home record's category: a change of category moves no placement (0033). */
export function planFromHome(current: Current, myCategoryId: string | null): Conversion {
  if (current.kind !== 'mine' || !myCategoryId || myCategoryId === current.declaredCategoryId) {
    return { op: 'none' };
  }
  return { op: 'set_category', myCategoryId, placeOn: null };
}
