import { sameNamedCategory, withPick, type AudiencePick } from './audience';

/**
 * Where a record being written is shared (H75): a pick per group turned on,
 * and which of those categories were chosen by hand. A category the composer gave
 * (`auto`) follows the Home category to a same-named group category; one picked in
 * the group's category picker (`manual`) stays for the rest of the draft. The
 * source lives only here, never in a row.
 */
export type ShareDraft = { picks: AudiencePick[]; manual: string[] };

export const NO_SHARE: ShareDraft = { picks: [], manual: [] };

/** A group turned on, on the category it starts on: auto, even if it was manual before. */
export function shareOn(draft: ShareDraft, groupId: string, categoryId: string): ShareDraft {
  return {
    picks: withPick(draft.picks, groupId, categoryId),
    manual: draft.manual.filter((id) => id !== groupId),
  };
}

/** A group turned off: its pick and its source go with it. */
export function shareOff(draft: ShareDraft, groupId: string): ShareDraft {
  return {
    picks: withPick(draft.picks, groupId, null),
    manual: draft.manual.filter((id) => id !== groupId),
  };
}

/** A category picked by hand in the group's category picker: manual from now on. */
export function shareCategory(draft: ShareDraft, groupId: string, categoryId: string): ShareDraft {
  return {
    picks: withPick(draft.picks, groupId, categoryId),
    manual: draft.manual.includes(groupId) ? draft.manual : [...draft.manual, groupId],
  };
}

/**
 * The Home category changed: every auto group moves to its category of the same
 * name, and one without such a category keeps the category it has — never back to
 * its first. Manual groups do not move.
 */
export function followHomeCategory(
  draft: ShareDraft,
  homeCategoryName: string | null,
  groups: { id: string; categories: { id: string; name: string }[] }[],
): ShareDraft {
  let picks = draft.picks;
  for (const pick of draft.picks) {
    if (draft.manual.includes(pick.groupId)) continue;
    const categories = groups.find((p) => p.id === pick.groupId)?.categories ?? [];
    const same = sameNamedCategory(homeCategoryName, categories);
    if (same && same !== pick.groupCategoryId) picks = withPick(picks, pick.groupId, same);
  }
  return picks === draft.picks ? draft : { ...draft, picks };
}
