'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { readTakenAt } from '@/lib/exif-date';
import type { IsoDate } from '@/lib/time';
import { NO_SHARE, type ShareDraft } from '@/features/group/share-draft';

import type { DumpBatch } from './batch';
import type { DayDraft } from './handoff';
import { PAGE_PHOTOS_MAX, photoDay, planDays, type DumpPhoto } from './plan';

/**
 * The dump's review state (H88): each photo's day read from its EXIF, the
 * days planned from them, and every hand edit made after — a day's date,
 * its words and category, a photo taken off.
 */
export function useDump(
  batch: DumpBatch,
  {
    today,
    timeZone,
    defaultCategory = null,
  }: {
    today: IsoDate;
    timeZone: string;
    /** The category every page starts on: from a group, its first (a group record needs one). */
    defaultCategory?: string | null;
  },
) {
  const [photos, setPhotos] = useState<Record<string, DumpPhoto> | null>(null);
  const [days, setDays] = useState<DayDraft[]>([]);

  useEffect(() => {
    let live = true;
    void Promise.all(
      batch.photos.map(async ({ key, file }) => {
        const taken = await readTakenAt(file);
        return { key, ...photoDay(taken, file.lastModified, timeZone, today) };
      }),
    ).then((read) => {
      if (!live) return;
      setPhotos(Object.fromEntries(read.map((p) => [p.key, p])));
      setDays(
        planDays(read).map((day) => ({
          ...day,
          title: '',
          body: '',
          categoryId: defaultCategory,
          share: NO_SHARE,
        })),
      );
    });
    return () => {
      live = false;
    };
  }, [batch, today, timeZone, defaultCategory]);

  // Each photo's upload, read as it changes.
  const version = useSyncExternalStore(
    useCallback((listener) => batch.uploader.subscribe(listener), [batch]),
    () => batch.uploader.version,
    () => 0,
  );

  const update = (key: string, patch: Partial<DayDraft>): void =>
    setDays((current) => current.map((day) => (day.key === key ? { ...day, ...patch } : day)));

  /** A photo off the dump; a day left with nothing written goes with its last photo. */
  const removePhoto = (dayKey: string, photo: string): void => {
    batch.uploader.drop(photo);
    setDays((current) =>
      current.flatMap((day) => {
        if (day.key !== dayKey) return [day];
        const next = { ...day, photos: day.photos.filter((p) => p !== photo) };
        return next.photos.length === 0 && !next.title.trim() && !next.body.trim() ? [] : [next];
      }),
    );
  };

  /** A photo moved to another day's page, or to a new page of its own on that day. */
  const movePhoto = (dayKey: string, photo: string, date: IsoDate): void =>
    setDays((current) => moveInDays(current, dayKey, photo, date, photos ?? {}));

  /** Shared the same way on every page: the list's Share to (H75); a page changed after is its own. */
  const shareAll = (share: ShareDraft): void =>
    setDays((current) => current.map((day) => ({ ...day, share })));

  const all = days.flatMap((day) => day.photos);
  return {
    ready: photos !== null,
    photos: photos ?? {},
    days,
    update,
    removePhoto,
    movePhoto,
    shareAll,
    total: all.length,
    up: batch.uploader.upCount(all),
    failed: all.filter((k) => batch.uploader.state(k).status === 'failed').length,
    version,
  };
}

export type Dump = ReturnType<typeof useDump>;

/**
 * A photo off one page and onto the page of `date` (H88): the first page on
 * that day with room, else a new page there, shared as the page it came
 * from. Pages stay in date order; a photo takes its place in the order
 * taken. A page left with nothing written goes with its last photo.
 */
export function moveInDays(
  days: DayDraft[],
  fromKey: string,
  photo: string,
  date: IsoDate,
  photos: Record<string, Pick<DumpPhoto, 'time'>>,
): DayDraft[] {
  const from = days.find((day) => day.key === fromKey);
  if (!from || from.date === date || !from.photos.includes(photo)) return days;
  const byTime = (a: string, b: string): number => {
    const ta = photos[a]?.time ?? '';
    const tb = photos[b]?.time ?? '';
    return ta && tb ? ta.localeCompare(tb) : 0;
  };
  const left = days.flatMap((day) => {
    if (day.key !== fromKey) return [day];
    const next = { ...day, photos: day.photos.filter((p) => p !== photo) };
    return next.photos.length === 0 && !next.title.trim() && !next.body.trim() ? [] : [next];
  });
  const target = left.find((day) => day.date === date && day.photos.length < PAGE_PHOTOS_MAX);
  if (target) {
    return left.map((day) =>
      day === target ? { ...day, photos: [...day.photos, photo].sort(byTime) } : day,
    );
  }
  const made: DayDraft = {
    key: `${date}~${photo}`,
    date,
    photos: [photo],
    title: '',
    body: '',
    categoryId: from.categoryId,
    share: from.share,
  };
  // Stable: pages of one day keep their order, the new one after them.
  return [...left, made].sort((a, b) => a.date.localeCompare(b.date));
}
