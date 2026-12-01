'use client';

import { useEffect, useSyncExternalStore } from 'react';

import { markSeen } from './seen-sync';

/**
 * When I last saw each splash, so a ripple of mine with reactions or
 * replies newer than that carries a dot beside its avatar until I see it
 * (H25). The record is on the server (H86, 0078: every device reads it
 * back, `adoptSeen`); browser storage is the quick copy the dots read the
 * moment something is seen, so every read and write survives storage being
 * unavailable.
 */
const SEEN = 'weming.response-seen';
const SEEN_EVENT = 'weming:response-seen';

/** What each splash's last open was before this one, in this tab: the open page's dots. */
const before = new Map<string, string | null>();

function read(): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(SEEN) ?? '{}');
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/**
 * Seen as of now — its page opened, its card read on top, its notification
 * listed — here and on the server (H86). An open page keeps the dots it
 * opened with.
 */
export function rememberSeen(
  splashIds: string | string[],
  at: Date = new Date(),
  /** Only listed in the bell: seen, its notifications left as they are. */
  listed = false,
): void {
  const ids = typeof splashIds === 'string' ? [splashIds] : splashIds;
  if (ids.length === 0) return;
  const all = read();
  for (const id of ids) {
    if (!before.has(id)) before.set(id, all[id] ?? null);
    all[id] = at.toISOString();
  }
  try {
    window.localStorage.setItem(SEEN, JSON.stringify(all));
  } catch {
    // Not remembered on this device, then; the server has it.
  }
  window.dispatchEvent(new Event(SEEN_EVENT));
  markSeen({ splashes: ids, listed });
}

/**
 * What the server says I have seen (H86), from any device: taken into this
 * device's copy wherever it is newer, never moving a mark back.
 */
export function adoptSeen(server: Record<string, string>): void {
  const all = read();
  let changed = false;
  for (const [id, at] of Object.entries(server)) {
    if (!all[id] || at > all[id]) {
      all[id] = at;
      changed = true;
    }
  }
  if (!changed) return;
  try {
    window.localStorage.setItem(SEEN, JSON.stringify(all));
  } catch {
    return;
  }
  window.dispatchEvent(new Event(SEEN_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('storage', onChange);
  window.addEventListener(SEEN_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(SEEN_EVENT, onChange);
  };
}

function raw(): string {
  try {
    return window.localStorage.getItem(SEEN) ?? '';
  } catch {
    return '';
  }
}

/**
 * When I last opened each splash on this device — or null on the server and
 * during hydration, which cannot know this device: no dot renders until the
 * browser has it.
 */
export function useSeen(): Record<string, string> | null {
  const value = useSyncExternalStore(subscribe, raw, () => null);
  if (value === null) return null;
  try {
    const parsed: unknown = JSON.parse(value || '{}');
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/** On the open page: what the last open was before this one (undefined until the page remembers it). */
export function useSeenBefore(splashId: string): string | null | undefined {
  // Re-read when the page remembers the open, which fills `before`.
  useSeen();
  return before.has(splashId) ? before.get(splashId)! : undefined;
}

/** A dot: something from someone else newer than the last open; never opened counts as new. */
export function isUnseen(latest: string | undefined, seenAt: string | null | undefined): boolean {
  if (!latest || seenAt === undefined) return false;
  return seenAt === null || latest > seenAt;
}

/** How long a card stays on top before it counts as read there (H86). */
const READ_ON_TOP_MS = 1500;

/**
 * The stack's top card is read in full (SPEC 5): once it has been on top a
 * moment, leaving it — flipping on, opening another place, closing the app
 * — counts as seeing its splash (H86), here and on every device. Not at
 * once, so a card's dots stay while it is being read, and a card flipped
 * past is not. `read`: the card shows its replies and reactions in full (a
 * wide screen), so its notifications are read with it; the phone's card
 * shows one line of them and leaves them unread.
 */
export function useSeenOnTop(splashId: string | null, read: boolean): void {
  useEffect(() => {
    if (!splashId) return;
    const since = Date.now();
    let done = false;
    const leave = (): void => {
      if (done || Date.now() - since < READ_ON_TOP_MS) return;
      done = true;
      rememberSeen(splashId, new Date(), !read);
    };
    const hidden = (): void => {
      if (document.visibilityState === 'hidden') leave();
    };
    document.addEventListener('visibilitychange', hidden);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      leave();
    };
  }, [splashId, read]);
}
