/**
 * Opens iPhone photos (HEIC) in browsers that can't draw them, by converting to JPEG.
 * heic2any is loaded only when it is needed.
 */

/** Checks the name too, because some pickers give no type. */
export function isHeic(file: Pick<File, 'type' | 'name'>): boolean {
  return /^image\/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
}

async function drawable(file: Blob): Promise<boolean> {
  if (typeof createImageBitmap !== 'function') return false;
  try {
    const bitmap = await createImageBitmap(file);
    bitmap.close();
    return true;
  } catch {
    return false;
  }
}

/**
 * A file this browser can draw. Returns the original if it needs no conversion, or if the
 * conversion fails; the caller then refuses it with a reason.
 */
export async function readableImage(file: File): Promise<File> {
  if (!isHeic(file) || (await drawable(file))) return file;
  try {
    const { default: heic2any } = await import('heic2any');
    const out = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.9 });
    const blob = Array.isArray(out) ? out[0] : out;
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}
