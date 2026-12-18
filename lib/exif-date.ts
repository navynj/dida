/**
 * When a photo was taken, read from its EXIF before the photo is drawn again
 * (lib/compress-image strips every tag, the date among them). The photo
 * dump (H88) shelves each photo on the day it was taken.
 *
 * DateTimeOriginal is the camera's wall clock, with no zone: the author's
 * local time where the photo was taken, which is the day a diary means.
 * Read from JPEG (APP1) and from HEIC and WebP, whose Exif payload carries
 * the same TIFF structure; only the first bytes are read.
 */

/** How much of a file is read: EXIF sits near the start of every format here. */
const HEAD_BYTES = 512 * 1024;

const DATE_TIME_ORIGINAL = 0x9003;
const DATE_TIME_DIGITIZED = 0x9004;
const DATE_TIME = 0x0132;
const EXIF_IFD = 0x8769;

/** A photo's moment as the camera wrote it: its local day and clock. */
export type TakenAt = { date: string; time: string };

/** "2026:12:18 09:41:07" → { date: "2026-12-18", time: "09:41:07" }, or null. */
export function parseExifStamp(stamp: string): TakenAt | null {
  const match = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(stamp.trim());
  if (!match) return null;
  const [, y, mo, d, h, mi, s] = match;
  if (y === '0000' || mo === '00' || d === '00') return null;
  const month = Number(mo);
  const day = Number(d);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { date: `${y}-${mo}-${d}`, time: `${h}:${mi}:${s}` };
}

/** Where a TIFF header ("II*\0" or "MM\0*") starts after an "Exif\0\0" marker, or -1. */
function tiffStart(bytes: Uint8Array): number {
  for (let i = 0; i + 10 < bytes.length; i++) {
    if (
      bytes[i] === 0x45 && // E
      bytes[i + 1] === 0x78 && // x
      bytes[i + 2] === 0x69 && // i
      bytes[i + 3] === 0x66 && // f
      bytes[i + 4] === 0 &&
      bytes[i + 5] === 0
    ) {
      const t = i + 6;
      const ii = bytes[t] === 0x49 && bytes[t + 1] === 0x49 && bytes[t + 2] === 0x2a;
      const mm = bytes[t] === 0x4d && bytes[t + 1] === 0x4d && bytes[t + 3] === 0x2a;
      if (ii || mm) return t;
    }
  }
  return webpExif(bytes);
}

/** A WebP's EXIF chunk holds the TIFF header with no "Exif\0\0" before it. */
function webpExif(bytes: Uint8Array): number {
  const ascii = (at: number, word: string): boolean =>
    [...word].every((ch, k) => bytes[at + k] === ch.charCodeAt(0));
  if (!ascii(0, 'RIFF') || !ascii(8, 'WEBP')) return -1;
  let at = 12;
  while (at + 8 <= bytes.length) {
    const size =
      bytes[at + 4] | (bytes[at + 5] << 8) | (bytes[at + 6] << 16) | (bytes[at + 7] << 24);
    if (ascii(at, 'EXIF')) return at + 8;
    at += 8 + size + (size % 2);
  }
  return -1;
}

/** The moment in an image file's bytes, or null when it carries none. */
export function exifTakenAt(buffer: ArrayBuffer): TakenAt | null {
  const bytes = new Uint8Array(buffer);
  const start = tiffStart(bytes);
  if (start < 0) return null;
  const view = new DataView(buffer);
  const little = bytes[start] === 0x49;
  const u16 = (at: number): number => view.getUint16(at, little);
  const u32 = (at: number): number => view.getUint32(at, little);
  const inside = (at: number, length: number): boolean => at >= 0 && at + length <= bytes.length;

  /** The tags of one IFD, as offsets of their entries. */
  const entries = (offset: number): Map<number, number> => {
    const found = new Map<number, number>();
    const at = start + offset;
    if (!inside(at, 2)) return found;
    const count = u16(at);
    for (let k = 0; k < count; k++) {
      const entry = at + 2 + k * 12;
      if (!inside(entry, 12)) break;
      found.set(u16(entry), entry);
    }
    return found;
  };

  const ascii = (entry: number | undefined): string | null => {
    if (entry === undefined) return null;
    const type = u16(entry + 2);
    const count = u32(entry + 4);
    if (type !== 2 || count < 19) return null;
    const at = count <= 4 ? entry + 8 : start + u32(entry + 8);
    if (!inside(at, 19)) return null;
    return String.fromCharCode(...bytes.subarray(at, at + 19));
  };

  try {
    if (!inside(start, 8)) return null;
    const ifd0 = entries(u32(start + 4));
    const exifPointer = ifd0.get(EXIF_IFD);
    const exif =
      exifPointer !== undefined ? entries(u32(exifPointer + 8)) : new Map<number, number>();
    for (const stamp of [
      ascii(exif.get(DATE_TIME_ORIGINAL)),
      ascii(exif.get(DATE_TIME_DIGITIZED)),
      ascii(ifd0.get(DATE_TIME)),
    ]) {
      const taken = stamp ? parseExifStamp(stamp) : null;
      if (taken) return taken;
    }
    return null;
  } catch {
    // A truncated or odd file: no date, never a thrown upload.
    return null;
  }
}

/** When the file was taken, from its EXIF; null when it carries none or cannot be read. */
export async function readTakenAt(file: Blob): Promise<TakenAt | null> {
  try {
    return exifTakenAt(await file.slice(0, HEAD_BYTES).arrayBuffer());
  } catch {
    return null;
  }
}
