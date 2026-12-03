import { fromShortId, isUuid, toShortId } from '@/lib/short-id';

/**
 * The URL layer of ids (H62): a link carries a record's short id, a route
 * reads either form back to the uuid every query keys by. Nothing stored
 * changes.
 */

/**
 * An id as a link carries it. Anything not a uuid passes as it is: render
 * fixtures name records 'p-ours', and a link must never throw.
 */
export function urlId(id: string): string {
  return isUuid(id) ? toShortId(id) : id;
}

/** No record has it, so it reads as one that is gone. */
const NO_RECORD = '00000000-0000-0000-0000-000000000000';

/**
 * A route segment as the uuid it names: a short id decoded, a uuid (an old
 * link, a shared invite's landing) as it is. Anything else is the uuid of no
 * record, so a malformed id and a missing one are the same not-found.
 */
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

/** Segments whose next segment is an id. */
const KEYED = new Set(['group', 'page', 'category']);

/**
 * The short-id spelling of a path that carries a uuid after group, page or
 * category, for the proxy to redirect an old link to; null when it has none.
 * Says nothing about whether the record exists.
 */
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
