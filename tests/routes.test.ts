import { describe, expect, it } from 'vitest';

import {
  canonicalPath,
  idFromUrl,
  categoryPath,
  groupCategoryPath,
  groupPath,
  groupPagePath,
  pagePath,
  urlId,
} from '@/lib/routes';
import { toShortId } from '@/lib/short-id';

const GROUP = '3f2a9c1e-7b4d-4e8a-9c2f-1a2b3c4d5e6f';
const PAGE = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
const P = toShortId(GROUP);
const S = toShortId(PAGE);

describe('ids in URLs (H62)', () => {
  it('links carry short ids', () => {
    expect(pagePath(PAGE)).toBe(`/page/${S}`);
    expect(categoryPath(PAGE)).toBe(`/category/${S}`);
    expect(groupPath(GROUP)).toBe(`/group/${P}`);
    expect(groupPagePath(GROUP, PAGE)).toBe(`/group/${P}/page/${S}`);
    expect(groupCategoryPath(GROUP, PAGE)).toBe(`/group/${P}/category/${S}`);
  });

  it('passes an id that is not a uuid as it is', () => {
    expect(urlId('p-ours')).toBe('p-ours');
    expect(groupPagePath('p', 's')).toBe('/group/p/page/s');
  });

  it('reads both forms back to the uuid', () => {
    expect(idFromUrl(P)).toBe(GROUP);
    expect(idFromUrl(GROUP)).toBe(GROUP);
    expect(idFromUrl(GROUP.toUpperCase())).toBe(GROUP);
  });

  it('reads a malformed id as the uuid of no record, the same not-found as a missing one', () => {
    const none = '00000000-0000-0000-0000-000000000000';
    for (const bad of ['nope', 'z'.repeat(22), `${P}x`, '']) expect(idFromUrl(bad)).toBe(none);
  });

  it('respells an old uuid path, and leaves a short one alone', () => {
    expect(canonicalPath(`/page/${PAGE}`)).toBe(`/page/${S}`);
    expect(canonicalPath(`/group/${GROUP}`)).toBe(`/group/${P}`);
    expect(canonicalPath(`/group/${GROUP}/page/${PAGE}`)).toBe(`/group/${P}/page/${S}`);
    expect(canonicalPath(`/group/${P}/category/${PAGE}`)).toBe(`/group/${P}/category/${S}`);
    expect(canonicalPath(`/group/${GROUP}/settings`)).toBe(`/group/${P}/settings`);
    expect(canonicalPath(`/group/${P}/page/${S}`)).toBeNull();
    expect(canonicalPath('/group/new')).toBeNull();
    expect(canonicalPath('/')).toBeNull();
    // A uuid anywhere else is not an id this layer spells.
    expect(canonicalPath(`/join/${GROUP}`)).toBeNull();
  });
});
