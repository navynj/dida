/**
 * A record's audience (H23, 0033, H45): where it is shared, group by group,
 * each on one of that group's categories, set record by record. Notes have none
 * of their own; they follow their record. A Home record starts "Only me".
 * The shape leaves room for a Followers row later.
 */

/** Who my record is with in one group (0035): Everyone, or faces picked. */
export type PickTogether = { everyone: boolean; picked: string[] };

/** One group a record is shared to, on which of its categories, and with whom there. */
export type AudiencePick = { groupId: string; groupCategoryId: string; together?: PickTogether };

/** Nobody picked, Everyone off: the default With (0035). */
export const NOBODY: PickTogether = { everyone: false, picked: [] };

/** "Only me", the group's name, or "N groups". */
export function audienceLabel(groupNames: string[]): string {
  if (groupNames.length === 0) return 'Only me';
  if (groupNames.length === 1) return groupNames[0];
  return `${groupNames.length} groups`;
}

/**
 * The group category a group starts on when it is turned on — in the composer's
 * Share to row and in every Audience sheet (H75, revising H45(b)): sharing
 * is never held up by a category. The group category named as my category; else the
 * group's first. Nothing remembered: a category picked by hand lasts the draft
 * or sheet it was picked in (H75, 2026-11-04). It only fills the category once
 * I turn a group on; it never turns sharing on by itself. None only when
 * the group has no categories at all.
 */
export function fallbackCategory(
  myCategoryName: string | null,
  groupCategories: { id: string; name: string }[],
): string | null {
  return sameNamedCategory(myCategoryName, groupCategories) ?? groupCategories[0]?.id ?? null;
}

/** The group category named as my category, case and edge spaces aside; none without one. */
export function sameNamedCategory(
  myCategoryName: string | null,
  groupCategories: { id: string; name: string }[],
): string | null {
  const named = myCategoryName?.trim().toLowerCase();
  if (!named) return null;
  return groupCategories.find((l) => l.name.trim().toLowerCase() === named)?.id ?? null;
}

/** The audience with one group switched: on a group category, or off (null). */
export function withPick(
  audience: AudiencePick[],
  groupId: string,
  groupCategoryId: string | null,
): AudiencePick[] {
  const was = audience.find((a) => a.groupId === groupId);
  const rest = audience.filter((a) => a.groupId !== groupId);
  return groupCategoryId
    ? [...rest, { groupId, groupCategoryId, ...(was?.together ? { together: was.together } : {}) }]
    : rest;
}

/** The audience with one group's With set (0035). */
export function withTogether(
  audience: AudiencePick[],
  groupId: string,
  together: PickTogether,
): AudiencePick[] {
  return audience.map((a) => (a.groupId === groupId ? { ...a, together } : a));
}

/** Whether a pick's With names anyone (Everyone, or a face). */
export function invitesAnyone(together: PickTogether | undefined): boolean {
  return Boolean(together && (together.everyone || together.picked.length > 0));
}
