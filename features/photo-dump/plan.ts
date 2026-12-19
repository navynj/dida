import type { TakenAt } from '@/lib/exif-date';
import { todayIn, type IsoDate } from '@/lib/time';

/**
 * The photo dump's plan (H88): photos picked together, shelved one page per
 * day they were taken. Pure, so the grouping is tested apart from any file.
 */

/** Photos one page holds: the server stores them as notes of eight. */
export const PAGE_PHOTOS_MAX = 40;
/** Photos one dump takes. */
export const DUMP_PHOTOS_MAX = 60;

/** What the dump's gallery takes: HEIC by name, so an iPhone hands it over as it is. */
export const DUMP_ACCEPT = 'image/heic,image/heif,image/jpeg,image/png,image/webp,image/gif';

/** One picked photo, by when it was taken. */
export type DumpPhoto = {
  key: string;
  /** Its local day: EXIF first, else the file's own time in my zone, else today. */
  day: IsoDate;
  /** Its moment for ordering inside a day ("09:41:07"), or "" when unknown. */
  time: string;
  /** Where the day came from, so the review can say a guess is a guess. */
  source: 'exif' | 'file' | 'today';
};

/** One page to be: a day's photos, its date movable by hand in the review. */
export type DumpDay = {
  key: string;
  date: IsoDate;
  photos: string[];
};

/** A photo's day: the camera's own, else the file's last change in my zone, else today. */
export function photoDay(
  taken: TakenAt | null,
  lastModified: number | null,
  timeZone: string,
  today: IsoDate,
): Pick<DumpPhoto, 'day' | 'time' | 'source'> {
  if (taken) return { day: taken.date, time: taken.time, source: 'exif' };
  if (lastModified && Number.isFinite(lastModified) && lastModified > 0) {
    const day = todayIn(timeZone, new Date(lastModified));
    // A file stamped in the future is a clock that lies: today instead.
    if (day <= today) {
      const time = new Intl.DateTimeFormat('en-GB', {
        timeZone,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      }).format(new Date(lastModified));
      return { day, time, source: 'file' };
    }
  }
  return { day: today, time: '', source: 'today' };
}

/**
 * One page per day, oldest day first (the review reads forward through
 * time), each day's photos in the order they were taken. A day with more
 * than `PAGE_PHOTOS_MAX` photos goes on as a second page of the same day.
 */
export function planDays(photos: DumpPhoto[]): DumpDay[] {
  const byDay = new Map<IsoDate, DumpPhoto[]>();
  photos.forEach((photo) => {
    const list = byDay.get(photo.day) ?? [];
    list.push(photo);
    byDay.set(photo.day, list);
  });
  const days: DumpDay[] = [];
  [...byDay.keys()].sort().forEach((date) => {
    // Stable: photos with no clock keep the order they were picked in.
    const ordered = [...byDay.get(date)!].sort((a, b) =>
      a.time && b.time ? a.time.localeCompare(b.time) : 0,
    );
    for (let at = 0; at < ordered.length; at += PAGE_PHOTOS_MAX) {
      const part = at / PAGE_PHOTOS_MAX;
      days.push({
        key: part === 0 ? date : `${date}#${part}`,
        date,
        photos: ordered.slice(at, at + PAGE_PHOTOS_MAX).map((p) => p.key),
      });
    }
  });
  return days;
}

/** A page's photos in notes of at most eight, the limit one note takes. */
export function inNotes<T>(photos: T[], size = 8): T[][] {
  const notes: T[][] = [];
  for (let at = 0; at < photos.length; at += size) notes.push(photos.slice(at, at + size));
  return notes;
}
