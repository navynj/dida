/**
 * The diary dot's data (H86), shared by the server that reads it and the
 * browser that draws it.
 */

/** One thing someone else did in a group: on which page, and when. */
export type GroupActivityItem = { groupId: string; pageId: string; at: string };

/** What I have seen, as the server has it (0078): by page, and by group. */
export type SeenMarks = { pages: Record<string, string>; groups: Record<string, string> };
