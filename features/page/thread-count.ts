/**
 * What a group's tab counts on my record (H75): what others left in that
 * group — their notes written there and their replies there. Mine are not
 * news to me; a reply from no group is mine, the owner's, by its rule (0053).
 */
export function threadCount(
  groupId: string,
  me: string,
  notes: { author_id: string | null; thread_group_id: string | null }[],
  replies: { author_id: string; thread_group_id: string | null }[],
): number {
  const theirs = (row: { author_id: string | null; thread_group_id: string | null }): boolean =>
    row.thread_group_id === groupId && row.author_id !== null && row.author_id !== me;
  return notes.filter(theirs).length + replies.filter(theirs).length;
}
