'use client';

import { DUMP_PHOTOS_MAX } from './plan';
import { DumpUploader } from './uploader';

export type PickedPhoto = { key: string; file: File; preview: string };

/** Photos picked for a dump, already going up (H88). */
export type DumpBatch = {
  id: string;
  photos: PickedPhoto[];
  uploader: DumpUploader;
  /** Picked past `DUMP_PHOTOS_MAX`, and left behind. */
  leftOut: number;
};

/**
 * Starts a dump from the gallery's pick, in the tap's own handler rather
 * than a render or an effect, so a photo is never sent twice. Images only;
 * at most `DUMP_PHOTOS_MAX`.
 */
export function startDump(list: FileList | File[]): DumpBatch | null {
  const images = Array.from(list).filter(
    (file) => file.type.startsWith('image/') || /\.(hei[cf]|jpe?g|png|webp|gif)$/i.test(file.name),
  );
  if (images.length === 0) return null;
  const kept = images.slice(0, DUMP_PHOTOS_MAX);
  const photos = kept.map((file, at) => ({
    key: `p${at}`,
    file,
    preview: URL.createObjectURL(file),
  }));
  return {
    id: crypto.randomUUID(),
    photos,
    uploader: new DumpUploader(photos.map((p) => [p.key, p.file])),
    leftOut: images.length - kept.length,
  };
}

/** The previews' object URLs, let go once the sheet is gone. */
export function releaseDump(batch: DumpBatch): void {
  batch.photos.forEach((p) => URL.revokeObjectURL(p.preview));
}
