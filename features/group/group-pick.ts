/**
 * The choice when composing from a group (H23, 0033): a group category, and with
 * whom. With nobody picked in Together, my group record — mine, in this group,
 * no category of mine; with members picked, a joint record whose "Add your side"
 * slots are theirs.
 */
export type GroupPick =
  | { kind: 'joint'; groupCategoryId: string }
  /** My group record (once Just mine, 0014): mine, on that group category. */
  | { kind: 'own'; groupCategoryId: string }
  | null;

/** Where a pick lands, by Together: nobody is my group record; Everyone or anyone, joint. */
export function resolvePick(
  groupCategoryId: string,
  together: string[],
  everyone = false,
): Exclude<GroupPick, null> {
  return everyone || together.length > 0
    ? { kind: 'joint', groupCategoryId }
    : { kind: 'own', groupCategoryId };
}

/**
 * Together's state (0033): Everyone — dynamic, every current member, later
 * joiners too — and the faces picked one by one. Everyone shows every face
 * picked; deselecting any face turns it off and keeps the rest picked;
 * picking every face by hand does not turn it on.
 */
export type Together = { everyone: boolean; picked: string[] };

export function toggleFace(state: Together, id: string, others: string[]): Together {
  const shown = state.everyone ? others : state.picked;
  return shown.includes(id)
    ? { everyone: false, picked: shown.filter((x) => x !== id) }
    : { everyone: false, picked: [...shown, id] };
}

export function toggleEveryone(state: Together, others: string[]): Together {
  return state.everyone ? { everyone: false, picked: [] } : { everyone: true, picked: others };
}

/**
 * "Yours · in Our Group", "Together with everyone", or "Together with Mina,
 * Jae". No "category" on a compose screen (hotfix 2026-10-26).
 */
export function landingHint(groupName: string, togetherNames: string[], everyone = false): string {
  if (everyone) return 'Together with everyone';
  return togetherNames.length > 0
    ? `Together with ${togetherNames.join(', ')}`
    : `Yours · in ${groupName}`;
}
