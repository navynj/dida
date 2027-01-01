import { fromShortId, isUuid, toShortId } from '@/lib/short-id';

/** Links carry short ids, and routes read them back to the uuid that queries use. */

/** Passes through anything that isn't a uuid, such as the ids in render tests. */
export function urlId(id: string): string {
  return isUuid(id) ? toShortId(id) : id;
}

/** No record has this id, so a malformed id ends up as not found. */
const NO_RECORD = '00000000-0000-0000-0000-000000000000';

/** Accepts a short id or a uuid, which older links still carry. */
export function idFromUrl(segment: string): string {
  if (isUuid(segment)) return segment.toLowerCase();
  return fromShortId(segment) ?? NO_RECORD;
}

export function pagePath(id: string): string {
  return `/page/${urlId(id)}`;
}

export function categoryPath(id: string): string {
  return `/category/${urlId(id)}`;
}

export function groupPath(id: string): string {
  return `/group/${urlId(id)}`;
}

export function groupPagePath(groupId: string, pageId: string): string {
  return `${groupPath(groupId)}/page/${urlId(pageId)}`;
}

export function groupCategoryPath(groupId: string, categoryId: string): string {
  return `${groupPath(groupId)}/category/${urlId(categoryId)}`;
}

/** Segments followed by an id. */
const KEYED = new Set(['group', 'page', 'category']);

/** The short-id version of an old path that carries a uuid, or null if it has none. */
export function canonicalPath(pathname: string): string | null {
  const segments = pathname.split('/');
  let changed = false;
  const out = segments.map((segment, i) => {
    if (i > 0 && KEYED.has(segments[i - 1]) && isUuid(segment)) {
      changed = true;
      return toShortId(segment);
    }
    return segment;
  });
  return changed ? out.join('/') : null;
}
