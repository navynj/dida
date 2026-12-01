'use client';

import { createClient } from '@/lib/supabase/client';

/**
 * What I have seen, on the server (H86, 0078): every device reads it back,
 * so what I saw on the PC is seen on the phone. Browser storage stays the
 * quick copy the dots read the moment something is seen; this is the record
 * behind it. A write that fails is a dot shown once more, never an error.
 */

/** The bell's count after a mark, for whoever holds it (the notifications provider). */
export const UNREAD_EVENT = 'weming:unread';

const pending = {
  /** Seen, their notifications read with them. */
  read: new Set<string>(),
  /** Seen in the bell's list only: their notifications stay as they are. */
  listed: new Set<string>(),
  pools: new Set<string>(),
};
let timer: ReturnType<typeof setTimeout> | null = null;
/** A moment to gather marks made together (a page opened inside a pool) into one call. */
const GATHER_MS = 300;

function send(splashes: string[], pools: string[], read: boolean): void {
  if (splashes.length === 0 && pools.length === 0) return;
  try {
    void createClient()
      .rpc('mark_seen', { p_splashes: splashes, p_pools: pools, p_read: read })
      .then(
        ({ data, error }) => {
          if (error || typeof data !== 'number') return;
          // Opening a record reads its notifications: the bell follows.
          window.dispatchEvent(new CustomEvent(UNREAD_EVENT, { detail: data }));
        },
        () => {},
      );
  } catch {
    // No client here (no configuration): the copy on this device stands.
  }
}

function flush(): void {
  timer = null;
  const read = [...pending.read];
  const listed = [...pending.listed].filter((id) => !pending.read.has(id));
  const pools = [...pending.pools];
  pending.read.clear();
  pending.listed.clear();
  pending.pools.clear();
  send(read, pools, true);
  send(listed, [], false);
}

/**
 * Seen as of now, on the server: these splashes (their notifications read,
 * unless `listed`: only seen in the bell's list) and pools.
 */
export function markSeen(marks: { splashes?: string[]; pools?: string[]; listed?: boolean }): void {
  if (typeof window === 'undefined') return;
  const into = marks.listed ? pending.listed : pending.read;
  for (const id of marks.splashes ?? []) into.add(id);
  for (const id of marks.pools ?? []) pending.pools.add(id);
  if (!timer) timer = setTimeout(flush, GATHER_MS);
}
