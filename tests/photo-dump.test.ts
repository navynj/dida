import { describe, expect, it } from 'vitest';

import { exifTakenAt, parseExifStamp } from '@/lib/exif-date';
import {
  inNotes,
  PAGE_PHOTOS_MAX,
  photoDay,
  planDays,
  type DumpPhoto,
} from '@/features/photo-dump/plan';

/** A minimal JPEG: SOI, an APP1 Exif segment with IFD0 → ExifIFD → DateTimeOriginal. */
function jpegWithDate(stamp: string, little = true): ArrayBuffer {
  const tiff: number[] = [];
  const u16 = (n: number): number[] => (little ? [n & 255, n >> 8] : [n >> 8, n & 255]);
  const u32 = (n: number): number[] =>
    little
      ? [n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24]
      : [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255];
  // Header, IFD0 at 8 with one entry (ExifIFD pointer), Exif IFD at 26, string at 44.
  tiff.push(...(little ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8));
  tiff.push(...u16(1), ...u16(0x8769), ...u16(4), ...u32(1), ...u32(26), ...u32(0));
  tiff.push(...u16(1), ...u16(0x9003), ...u16(2), ...u32(20), ...u32(44), ...u32(0));
  tiff.push(...[...`${stamp}\0`].map((c) => c.charCodeAt(0)));
  const exif = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const len = exif.length + 2;
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, len >> 8, len & 255, ...exif, 0xff, 0xd9]).buffer;
}

describe('exif date', () => {
  it('reads DateTimeOriginal from a JPEG, either byte order', () => {
    expect(exifTakenAt(jpegWithDate('2026:12:03 21:14:05'))).toEqual({
      date: '2026-12-03',
      time: '21:14:05',
    });
    expect(exifTakenAt(jpegWithDate('2025:01:31 08:00:00', false))).toEqual({
      date: '2025-01-31',
      time: '08:00:00',
    });
  });

  it('gives nothing for a file without EXIF or with a blank stamp', () => {
    expect(exifTakenAt(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]).buffer)).toBeNull();
    expect(exifTakenAt(jpegWithDate('0000:00:00 00:00:00'))).toBeNull();
    expect(parseExifStamp('nonsense')).toBeNull();
  });

  it('never throws on a truncated file', () => {
    const whole = new Uint8Array(jpegWithDate('2026:12:03 21:14:05'));
    expect(exifTakenAt(whole.slice(0, 30).buffer)).toBeNull();
  });
});

describe('photo dump plan', () => {
  const photo = (key: string, day: string, time = ''): DumpPhoto => ({
    key,
    day,
    time,
    source: 'exif',
  });

  it('makes one page per day, oldest first, photos in the order taken', () => {
    const days = planDays([
      photo('a', '2026-12-10', '18:00:00'),
      photo('b', '2026-12-08', '09:00:00'),
      photo('c', '2026-12-10', '07:30:00'),
    ]);
    expect(days.map((d) => [d.date, d.photos])).toEqual([
      ['2026-12-08', ['b']],
      ['2026-12-10', ['c', 'a']],
    ]);
  });

  it('splits a day past the page limit into a second page of the same day', () => {
    const many = Array.from({ length: PAGE_PHOTOS_MAX + 2 }, (_, i) =>
      photo(`p${i}`, '2026-12-01'),
    );
    const days = planDays(many);
    expect(days).toHaveLength(2);
    expect(days[1]).toMatchObject({ date: '2026-12-01', key: '2026-12-01#1' });
    expect(days[1].photos).toHaveLength(2);
  });

  it('falls back to the file time in my zone, and to today past it', () => {
    expect(
      photoDay(null, Date.parse('2026-12-03T05:00:00Z'), 'America/Vancouver', '2026-12-18'),
    ).toMatchObject({
      day: '2026-12-02',
      source: 'file',
    });
    expect(
      photoDay(null, Date.parse('2027-01-01T00:00:00Z'), 'Asia/Seoul', '2026-12-18'),
    ).toMatchObject({
      day: '2026-12-18',
      source: 'today',
    });
    expect(
      photoDay({ date: '2026-11-01', time: '10:00:00' }, 0, 'Asia/Seoul', '2026-12-18').source,
    ).toBe('exif');
  });

  it('cuts photos into notes of eight', () => {
    expect(inNotes([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]).map((n) => n.length)).toEqual([8, 2]);
    expect(inNotes([])).toEqual([]);
  });
});
