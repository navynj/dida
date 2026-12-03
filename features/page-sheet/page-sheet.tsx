'use client';

import type { GroupScope } from '@/features/group/compose-scope';

import { SheetFrame } from './sheet-frame';
import { PageComposer, type DropHandoff, type SheetContext } from './page-composer';

export type { DropHandoff, SheetContext };

export { SHEET_MAX_HEIGHT } from './sheet-frame';

/**
 * The post sheet (SPEC 6, H21): the composer as a white bottom sheet on the
 * dimmed ground. Dormant since the one composer sheet (`ComposeSheet`, H80)
 * took its last entry — the category's page, the diary list, the ground loading;
 * kept with its tests, as `PageComposer` is.
 */
export function PageSheet({
  context,
  onClose,
  onDrop,
  group = null,
}: {
  context: SheetContext;
  onClose: () => void;
  onDrop: (drop: DropHandoff) => void;
  /** Opened from a group (H23): that group is the default. */
  group?: GroupScope | null;
}) {
  return (
    <SheetFrame label="Add new page" onClose={onClose} data={{ 'data-page-sheet': '' }} footer>
      <PageComposer context={context} onDrop={onDrop} group={group} />
    </SheetFrame>
  );
}
