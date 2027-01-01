import type { Bucket } from './types';

/** Bucket names and object paths. */

export const AVATAR_BUCKET = 'avatars' satisfies Bucket;
export const GROUP_PHOTO_BUCKET = 'group-photos' satisfies Bucket;
export const MEDIA_BUCKET = 'note-media' satisfies Bucket;

/** One photo per person, stored under their id. The database policies depend on this path. */
export function avatarPath(userId: string): string {
  return userId;
}

export const MEDIA_EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
} as const;

export type MediaType = keyof typeof MEDIA_EXTENSIONS;

/** A new path for a photo. Never uses the file's own name: Storage rejects Korean letters. */
export function mediaKey(userId: string, type: string): string {
  const ext = (MEDIA_EXTENSIONS as Record<string, string>)[type] ?? 'img';
  return `${userId}/${crypto.randomUUID()}.${ext}`;
}
