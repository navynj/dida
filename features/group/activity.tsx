'use client';

import { createContext, useContext, useEffect, type ReactNode } from 'react';

import { adoptSeen, useSeen } from '@/features/responses/seen';

import type { GroupActivityItem, SeenMarks } from './activity-model';
import { adoptVisits, isNewIn, useGroupVisits } from './remembered';

type MyGroupName = { id: string; name: string; photo?: string | null };
type Activity = { items: GroupActivityItem[]; groups: MyGroupName[] };

/** My groups, and what others did in each that I may not have seen, loaded once by the shell. */
const Context = createContext<Activity>({ items: [], groups: [] });

export function GroupActivityProvider({
  items,
  seen = null,
  groups = [],
  children,
}: {
  items: GroupActivityItem[];
  /** The server's seen marks, taken into this device's copy (H86). */
  seen?: SeenMarks | null;
  groups?: MyGroupName[];
  children: ReactNode;
}) {
  useEffect(() => {
    if (!seen) return;
    adoptSeen(seen.pages);
    adoptVisits(seen.groups);
  }, [seen]);
  return <Context.Provider value={{ items, groups }}>{children}</Context.Provider>;
}

/**
 * The group strip's groups (review): every group I am in now, in a fixed order —
 * the one I joined most recently first — so a place never moves when it is
 * tapped; each with whether it has something new for me: nothing seen in
 * the group or on the record itself since (H86), known only in the browser.
 */
export function useStripGroups(): (MyGroupName & { fresh: boolean })[] {
  const { items, groups } = useContext(Context);
  const visits = useGroupVisits();
  const seen = useSeen();
  return groups.map((group) => ({
    ...group,
    fresh: visits !== null && seen !== null && isNewIn(group.id, items, visits, seen),
  }));
}

/**
 * The notification dot (review): small, white with the water's blue ring so
 * it reads on the ground, at the top right of what it marks.
 */
export function UnseenDot({ label = 'New in your groups' }: { label?: string }) {
  return (
    <span
      role="status"
      aria-label={label}
      data-unseen-dot
      className="ring-main-900 absolute -top-0.5 right-0.5 h-2.5 w-2.5 rounded-full bg-white ring-2"
    />
  );
}
