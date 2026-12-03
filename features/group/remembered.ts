'use client';

import { useSyncExternalStore } from 'react';

import { markSeen } from '@/features/responses/seen-sync';
import { readMovedKey } from '@/lib/moved-key';

import type { GroupActivityItem } from './activity-model';

/**
 * Per device (H23): the group I looked at last. When I last visited each
 * group (for the switcher's "new since my last visit" dot) is on the server
 * too (H86, 0078), every device reading it back (`adoptVisits`); this copy
 * is what the dot reads the moment a group is opened. The view a group
 * shows is no longer kept: every visit opens on the Calendar (review).
 * Browser storage only — a convenience, never a record — so
 * every read and write survives storage being unavailable.
 */
const LAST_GROUP = 'weming.last-group';
const VISITS = 'weming.group-visits';
// The names these were saved under before the rename; read once and moved.
const MOVED: Record<string, string> = {
  [LAST_GROUP]: 'weming.last-pool',
  [VISITS]: 'weming.pool-visits',
};
const VISIT_EVENT = 'weming:group-visit';

function read(key: string): string | null {
  return readMovedKey(key, MOVED[key]);
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Not remembered on this device, then.
  }
}

export function lastGroup(): string | null {
  return read(LAST_GROUP);
}

function visits(): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(read(VISITS) ?? '{}');
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/** Opening a group: it becomes the one the Group tab opens, and it is seen as of now. */
export function rememberVisit(groupId: string, at: Date = new Date()): void {
  write(LAST_GROUP, groupId);
  write(VISITS, JSON.stringify({ ...visits(), [groupId]: at.toISOString() }));
  // The dots clear the moment a group is opened.
  window.dispatchEvent(new Event(VISIT_EVENT));
  markSeen({ groups: [groupId] });
}

/** The server's visits (H86), from any device: taken in wherever newer. */
export function adoptVisits(server: Record<string, string>): void {
  const all = visits();
  let changed = false;
  for (const [id, at] of Object.entries(server)) {
    if (!all[id] || at > all[id]) {
      all[id] = at;
      changed = true;
    }
  }
  if (!changed) return;
  write(VISITS, JSON.stringify(all));
  window.dispatchEvent(new Event(VISIT_EVENT));
}

function subscribeVisits(onChange: () => void): () => void {
  window.addEventListener('storage', onChange);
  window.addEventListener(VISIT_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(VISIT_EVENT, onChange);
  };
}

/**
 * When I last opened each group on this device, by id — or null on the server
 * and during hydration, which cannot know this device: nothing that depends
 * on it may render until the browser has it (a dot drawn by the server and
 * taken away by the client is a hydration mismatch).
 */
export function useGroupVisits(): Record<string, string> | null {
  const raw = useSyncExternalStore(
    subscribeVisits,
    () => read(VISITS) ?? '',
    () => null,
  );
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw || '{}');
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/**
 * Something new in a group (H86): an item newer than my last visit to the
 * group and than the last time I saw its page anywhere — its page, its
 * card on top on Home, its notification in the bell. Never visited counts
 * as new when anything is there.
 */
export function isNewIn(
  groupId: string,
  items: GroupActivityItem[],
  visited: Record<string, string>,
  seen: Record<string, string>,
): boolean {
  const visit = visited[groupId];
  return items.some(
    (item) =>
      item.groupId === groupId &&
      (!visit || item.at > visit) &&
      (!seen[item.pageId] || item.at > seen[item.pageId]),
  );
}
