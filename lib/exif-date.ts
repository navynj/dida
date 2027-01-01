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
  const start = tiffStart(new Uint8Array(buffer));
  return start < 0 ? null : tiffTakenAt(buffer, start);
}

/** The moment in a TIFF structure (EXIF's) starting at `start`, or null. */
export function tiffTakenAt(buffer: ArrayBuffer, start: number): TakenAt | null {
  const bytes = new Uint8Array(buffer);
  if (start < 0 || start + 8 > bytes.length) return null;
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

/**
 * Where a HEIC keeps its Exif item: the item info names an item of type
 * `Exif`, and the item locations say where its bytes are in the file. An
 * iPhone puts them anywhere in `mdat`, so they are found, not scanned for.
 * Read from the file's first bytes, which hold the `meta` box.
 */
export function heicExifRange(buffer: ArrayBuffer): { offset: number; length: number } | null {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const type = (at: number): string => String.fromCharCode(...bytes.subarray(at + 4, at + 8));
  /** The boxes between `from` and `to`: each its type, where its content starts, and its end. */
  const boxes = (from: number, to: number): Array<{ type: string; body: number; end: number }> => {
    const found: Array<{ type: string; body: number; end: number }> = [];
    let at = from;
    while (at + 8 <= to) {
      let size = view.getUint32(at);
      let body = at + 8;
      if (size === 1) {
        if (at + 16 > to) break;
        size = Number(view.getBigUint64(at + 8));
        body = at + 16;
      } else if (size === 0) size = to - at;
      if (size < 8) break;
      found.push({ type: type(at), body, end: Math.min(at + size, to) });
      at += size;
    }
    return found;
  };
  try {
    const meta = boxes(0, bytes.length).find((b) => b.type === 'meta');
    if (!meta) return null;
    // A full box: version and flags before its children.
    const inside = boxes(meta.body + 4, meta.end);
    const iinf = inside.find((b) => b.type === 'iinf');
    const iloc = inside.find((b) => b.type === 'iloc');
    if (!iinf || !iloc) return null;

    const infVersion = bytes[iinf.body];
    const entries = infVersion === 0 ? 2 : 4;
    let exifId: number | null = null;
    for (const infe of boxes(iinf.body + 4 + entries, iinf.end)) {
      if (infe.type !== 'infe') continue;
      const v = bytes[infe.body];
      if (v < 2) continue;
      const id = v === 2 ? view.getUint16(infe.body + 4) : view.getUint32(infe.body + 4);
      const typeAt = infe.body + 4 + (v === 2 ? 2 : 4) + 2;
      if (String.fromCharCode(...bytes.subarray(typeAt, typeAt + 4)) === 'Exif') exifId = id;
    }
    if (exifId === null) return null;

    const v = bytes[iloc.body];
    let at = iloc.body + 4;
    const offsetSize = bytes[at] >> 4;
    const lengthSize = bytes[at] & 15;
    const baseSize = bytes[at + 1] >> 4;
    const indexSize = v === 1 || v === 2 ? bytes[at + 1] & 15 : 0;
    at += 2;
    const read = (size: number): number => {
      let n = 0;
      for (let k = 0; k < size; k++) n = n * 256 + bytes[at + k];
      at += size;
      return n;
    };
    const count = v < 2 ? read(2) : read(4);
    for (let item = 0; item < count; item++) {
      const id = v < 2 ? read(2) : read(4);
      const method = v === 1 || v === 2 ? read(2) & 15 : 0;
      read(2); // data reference index
      const base = read(baseSize);
      const extents = read(2);
      let first: { offset: number; length: number } | null = null;
      for (let e = 0; e < extents; e++) {
        if (indexSize > 0) read(indexSize);
        const offset = read(offsetSize);
        const length = read(lengthSize);
        first ??= { offset: base + offset, length };
      }
      // In the file itself (method 0); one extent is what every camera writes.
      if (id === exifId) return method === 0 && first ? first : null;
    }
    return null;
  } catch {
    return null;
  }
}

/** When the file was taken, from its EXIF; null when it carries none or cannot be read. */
export async function readTakenAt(file: Blob): Promise<TakenAt | null> {
  try {
    const head = await file.slice(0, HEAD_BYTES).arrayBuffer();
    const range = heicExifRange(head);
    if (range && range.length > 8) {
      // The item opens with where its TIFF header starts, past "Exif\0\0".
      const item = await file.slice(range.offset, range.offset + range.length).arrayBuffer();
      const skip = new DataView(item).getUint32(0);
      const taken = tiffTakenAt(item, 4 + skip);
      if (taken) return taken;
    }
    return exifTakenAt(head);
  } catch {
    return null;
  }
}
