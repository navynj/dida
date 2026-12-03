'use client';

import { createContext, useContext, type ReactNode } from 'react';

import type { GroupScope } from './compose-scope';

/**
 * Which group a screen belongs to, for the edit sheet (review, 0022): opened
 * from a group, a page is edited with that group's category chips and Together;
 * opened from Home (no scope), with my own categories.
 */
const Context = createContext<GroupScope | null>(null);

export function GroupEditScope({ scope, children }: { scope: GroupScope; children: ReactNode }) {
  return <Context.Provider value={scope}>{children}</Context.Provider>;
}

export function useGroupEditScope(): GroupScope | null {
  return useContext(Context);
}
