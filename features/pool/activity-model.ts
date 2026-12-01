/**
 * The diary dot's data (H86), shared by the server that reads it and the
 * browser that draws it.
 */

/** One thing someone else did in a pool: on which splash, and when. */
export type PoolActivityItem = { poolId: string; splashId: string; at: string };

/** What I have seen, as the server has it (0078): by splash, and by pool. */
export type SeenMarks = { splashes: Record<string, string>; pools: Record<string, string> };
