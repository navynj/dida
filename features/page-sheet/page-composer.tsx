'use client';

import type { Card } from '@/features/home/grid';
import type { AudienceGroup } from '@/features/group/audience-sheet';
import type { GroupScope } from '@/features/group/compose-scope';
import type { PageSummary } from '@/features/page/summary';
import type { MyCategory } from '@/lib/queries/profile';
import type { IsoDate } from '@/lib/time';
import type { PendingDrop } from '@/features/input-sheet/sheet-provider';

import { ComposerFields } from './composer-fields';
import { SheetFooter } from './sheet-frame';
import { useComposer } from './use-composer';

export type SheetContext = {
  categories: MyCategory[];
  timeZone: string;
  today: IsoDate;
  /** The groups I am in now, with their categories, for the Audience sheet. */
  groups: AudienceGroup[];
  /** My initials, for a card dropped into a group. */
  initials: string;
};

/** A drop as the composer hands it over: the post as the screen should show it, and the action that makes it true. */
export type DropHandoff = {
  page: PageSummary;
  month: string;
  /** The first block's words, for the recent column to preview at once. */
  note: string | null;
  /** Dropped from a group (H23): the card that group seats at once; the page stays there. */
  group?: { groupId: string; card: Card };
  /** Dropped from a group: where Home seats it before the server has it (0033). */
  home?: PendingDrop['home'];
  /** `landed`: refused past the page itself — it exists, only a later step failed. */
  commit: () => Promise<{ ok: true } | { ok: false; message: string; landed?: true }>;
};

/**
 * The post sheet's composer (SPEC 6, H21, H75): the fields (`ComposerFields`)
 * and one full-width Drop. Dormant since the draft card (H80) took the
 * compose disc; kept with its tests, per the dormant-not-deleted rule.
 *
 * Drop hands over at once (CLAUDE.md, the principle): the post as the
 * ground should show it, its month, and the action that makes it real. The
 * fields clear the moment it is handed over.
 */
export function PageComposer({
  context,
  onDrop,
  autoFocus = true,
  group = null,
}: {
  context: SheetContext;
  onDrop: (drop: DropHandoff) => void;
  autoFocus?: boolean;
  /** Composing from a group (H23): its categories are the picker, and it is the default audience. */
  group?: GroupScope | null;
}) {
  const composer = useComposer({ context, group });
  return (
    <ComposerFields
      composer={composer}
      groups={context.groups}
      today={context.today}
      autoFocus={autoFocus}
      footer={
        // Blue means action: the one filled thing here commits (H20f).
        // Pinned to the sheet's bottom, in reach above the keyboard.
        <SheetFooter>
          <button
            type="button"
            disabled={!composer.canCommit}
            onClick={() => {
              onDrop(composer.handoff(crypto.randomUUID()));
              composer.reset();
            }}
            className="bg-main-900 w-full rounded-full py-2.5 text-xl font-medium text-white disabled:opacity-50"
          >
            Drop
          </button>
        </SheetFooter>
      }
    />
  );
}
