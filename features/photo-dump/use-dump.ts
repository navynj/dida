'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { readTakenAt } from '@/lib/exif-date';
import type { IsoDate } from '@/lib/time';

import type { DumpBatch } from './batch';
import type { DayDraft } from './handoff';
import { photoDay, planDays, type DumpPhoto } from './plan';

/**
 * The dump's review state (H88): each photo's day read from its EXIF, the
 * days planned from them, and every hand edit made after — a day's date,
 * its words and category, a photo taken off.
 */
export function useDump(
  batch: DumpBatch,
  { today, timeZone }: { today: IsoDate; timeZone: string },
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
      setDays(planDays(read).map((day) => ({ ...day, title: '', body: '', categoryId: null })));
    });
    return () => {
      live = false;
    };
  }, [batch, today, timeZone]);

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

  const all = days.flatMap((day) => day.photos);
  return {
    ready: photos !== null,
    photos: photos ?? {},
    days,
    update,
    removePhoto,
    total: all.length,
    up: batch.uploader.upCount(all),
    failed: all.filter((k) => batch.uploader.state(k).status === 'failed').length,
    version,
  };
}

export type Dump = ReturnType<typeof useDump>;
