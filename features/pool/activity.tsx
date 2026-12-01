'use client';

import { createContext, useContext, useEffect, type ReactNode } from 'react';

import { adoptSeen, useSeen } from '@/features/responses/seen';

import type { PoolActivityItem, SeenMarks } from './activity-model';
import { adoptVisits, isNewIn, usePoolVisits } from './remembered';

type MyPoolName = { id: string; name: string; photo?: string | null };
type Activity = { items: PoolActivityItem[]; pools: MyPoolName[] };

/** My pools, and what others did in each that I may not have seen, loaded once by the shell. */
const Context = createContext<Activity>({ items: [], pools: [] });

export function PoolActivityProvider({
  items,
  seen = null,
  pools = [],
  children,
}: {
  items: PoolActivityItem[];
  /** The server's seen marks, taken into this device's copy (H86). */
  seen?: SeenMarks | null;
  pools?: MyPoolName[];
  children: ReactNode;
}) {
  useEffect(() => {
    if (!seen) return;
    adoptSeen(seen.splashes);
    adoptVisits(seen.pools);
  }, [seen]);
  return <Context.Provider value={{ items, pools }}>{children}</Context.Provider>;
}

/**
 * The pool strip's pools (review): every pool I am in now, in a fixed order —
 * the one I joined most recently first — so a place never moves when it is
 * tapped; each with whether it has something new for me: nothing seen in
 * the pool or on the record itself since (H86), known only in the browser.
 */
export function useStripPools(): (MyPoolName & { fresh: boolean })[] {
  const { items, pools } = useContext(Context);
  const visits = usePoolVisits();
  const seen = useSeen();
  return pools.map((pool) => ({
    ...pool,
    fresh: visits !== null && seen !== null && isNewIn(pool.id, items, visits, seen),
  }));
}

/**
 * The notification dot (review): small, white with the water's blue ring so
 * it reads on the ground, at the top right of what it marks.
 */
export function UnseenDot({ label = 'New in your diaries' }: { label?: string }) {
  return (
    <span
      role="status"
      aria-label={label}
      data-unseen-dot
      className="ring-main-900 absolute -top-0.5 right-0.5 h-2.5 w-2.5 rounded-full bg-white ring-2"
    />
  );
}
