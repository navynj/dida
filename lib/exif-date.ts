/**
 * When a photo was taken, from the EXIF in a JPEG, WebP or HEIC. Read it before
 * lib/compress-image, which strips every tag. The time has no zone: it is the camera's clock.
 */

/** EXIF sits near the start of a file, so the rest is not read. */
const HEAD_BYTES = 512 * 1024;

const DATE_TIME_ORIGINAL = 0x9003;
const DATE_TIME_DIGITIZED = 0x9004;
const DATE_TIME = 0x0132;
const EXIF_IFD = 0x8769;

/** The camera's local date and time. */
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

/** Where the TIFF header ("II*" or "MM*") starts, or -1. In a JPEG it follows "Exif\0\0". */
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

/** A WebP has the TIFF header in an EXIF chunk, without "Exif\0\0" before it. */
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

/** For JPEG and WebP. Null if the file has no date. */
export function exifTakenAt(buffer: ArrayBuffer): TakenAt | null {
  const start = tiffStart(new Uint8Array(buffer));
  return start < 0 ? null : tiffTakenAt(buffer, start);
}

/** Reads the date from the TIFF structure that starts at `start`. */
export function tiffTakenAt(buffer: ArrayBuffer, start: number): TakenAt | null {
  const bytes = new Uint8Array(buffer);
  if (start < 0 || start + 8 > bytes.length) return null;
  const view = new DataView(buffer);
  const little = bytes[start] === 0x49;
  const u16 = (at: number): number => view.getUint16(at, little);
  const u32 = (at: number): number => view.getUint32(at, little);
  const inside = (at: number, length: number): boolean => at >= 0 && at + length <= bytes.length;

  /** The tags in one directory (IFD), each with the offset of its entry. */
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
    // A broken file has no date, but it must not stop the upload.
    return null;
  }
}

/**
 * Where a HEIC stores its EXIF. The `iinf` box gives the id of the Exif item, and `iloc`
 * gives the position of its bytes, which can be anywhere in the file.
 */
export function heicExifRange(buffer: ArrayBuffer): { offset: number; length: number } | null {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const type = (at: number): string => String.fromCharCode(...bytes.subarray(at + 4, at + 8));
  /** The boxes between two offsets, with where each one's content starts and ends. */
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
    // Skip the version and flags before the child boxes.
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
      // Method 0 means an offset in the file itself. Cameras write a single extent.
      if (id === exifId) return method === 0 && first ? first : null;
    }
    return null;
  } catch {
    return null;
  }
}

/** The date a photo was taken, or null if it has none or can't be read. */
export async function readTakenAt(file: Blob): Promise<TakenAt | null> {
  try {
    const head = await file.slice(0, HEAD_BYTES).arrayBuffer();
    const range = heicExifRange(head);
    if (range && range.length > 8) {
      // The first four bytes say how far the TIFF header is.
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
