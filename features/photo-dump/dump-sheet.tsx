'use client';

import { useEffect, useState } from 'react';

import { SheetFooter, SheetFrame, SHEET_FULL_HEIGHT } from '@/features/page-sheet/sheet-frame';
import type { MyCategory } from '@/lib/queries/profile';
import type { GroupScope } from '@/features/group/compose-scope';
import type { AudienceGroup } from '@/features/group/audience-sheet';
import type { IsoDate } from '@/lib/time';

import type { DumpBatch } from './batch';
import { DumpList } from './dump-list';
import { DumpPager } from './dump-pager';
import { dumpHandoff, hasContent, type DumpHandoff } from './handoff';
import { useDump } from './use-dump';

const PRIMARY =
  'bg-main-900 rounded-full py-2.5 text-base font-medium text-white disabled:opacity-30';
const SECONDARY = 'text-ink rounded-full bg-gray-100 py-2.5 text-base font-medium';

/**
 * The photo dump (H88): photos picked together from the gallery, one page
 * per day they were taken, already uploading. The first view lists the days
 * with their photos; *Upload all* drops every page at once, no review
 * needed. *Review* swipes through the pages one at a time, to move a page's
 * date, take a photo off, choose a category or add a title and words.
 * Upload all is the optimistic drop (CLAUDE.md, the principle): the sheet
 * goes and the pages are seated at once, while the photos still going up
 * finish behind them.
 */
export function DumpSheet({
  batch,
  categories: mine,
  groups: shareable = [],
  group = null,
  today,
  timeZone,
  onClose,
  onCommit,
}: {
  batch: DumpBatch;
  categories: MyCategory[];
  /**
   * From a group's ground: every page my record there, filed on one of its
   * categories (the first until changed), and no Share to.
   */
  group?: GroupScope | null;
  /** The groups a dump from Home may be shared to (H75); none, no Share to. */
  groups?: AudienceGroup[];
  today: IsoDate;
  timeZone: string;
  /** Closed without dropping: the caller removes what went up. */
  onClose: () => void;
  onCommit: (handoff: DumpHandoff) => void;
}) {
  const categories = group ? group.categories : mine;
  const groups = group ? [] : shareable;
  const dump = useDump(batch, {
    today,
    timeZone,
    defaultCategory: group?.categories[0]?.id ?? null,
  });
  const [reviewing, setReviewing] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);
  const pages = dump.days.filter(hasContent);

  const ask = (): void => (dump.total > 0 ? setConfirming(true) : onClose());
  const commit = (): void =>
    onCommit(
      dumpHandoff(dump.days, batch.uploader, { today, timeZone, groupId: group?.groupId ?? null }),
    );

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      if (confirming) setConfirming(false);
      else ask();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const status =
    dump.total === 0
      ? null
      : dump.up === dump.total
        ? 'All photos are up'
        : `Uploading ${dump.up} of ${dump.total}${dump.failed ? ` · ${dump.failed} would not upload` : ''}`;

  return (
    <SheetFrame
      label="Photo dump"
      onClose={ask}
      data={{ 'data-dump-sheet': '' }}
      className={SHEET_FULL_HEIGHT}
      footer
    >
      {!dump.ready ? (
        <p className="pt-2 text-sm text-gray-500">Reading when each photo was taken…</p>
      ) : reviewing === null ? (
        <DumpList
          dump={dump}
          batch={batch}
          pages={pages.length}
          groups={groups}
          groupName={group?.groupName ?? null}
          onOpen={(at) => setReviewing(at)}
        />
      ) : (
        <DumpPager
          dump={dump}
          batch={batch}
          categories={categories}
          required={group !== null}
          groups={groups}
          at={Math.min(reviewing, Math.max(0, dump.days.length - 1))}
          onAt={setReviewing}
          onBack={() => setReviewing(null)}
        />
      )}

      <SheetFooter>
        {status ? (
          <p
            data-dump-status
            aria-live="polite"
            className="pb-2 text-center text-xs text-gray-500 tabular-nums"
          >
            {status}
          </p>
        ) : null}
        {confirming ? (
          <div data-dump-confirm className="flex flex-col gap-2">
            <p className="text-ink text-center text-sm">Discard this dump?</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className={`${SECONDARY} flex-1`}
              >
                Keep
              </button>
              <button
                type="button"
                data-dump-discard
                onClick={onClose}
                className={`${PRIMARY} flex-1`}
              >
                Discard
              </button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
            {reviewing === null ? (
              <button
                type="button"
                data-dump-review
                disabled={!dump.ready || pages.length === 0}
                onClick={() => setReviewing(0)}
                className={`${SECONDARY} flex-1 disabled:opacity-30`}
              >
                Review
              </button>
            ) : null}
            <button
              type="button"
              data-dump-upload
              disabled={!dump.ready || pages.length === 0}
              onClick={commit}
              className={`${PRIMARY} flex-[2]`}
            >
              {pages.length > 1 ? `Upload all ${pages.length}` : 'Upload'}
            </button>
          </div>
        )}
      </SheetFooter>
    </SheetFrame>
  );
}
