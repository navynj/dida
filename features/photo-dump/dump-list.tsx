'use client';

import { cardDate } from '@/features/home/grid';
import type { AudienceGroup } from '@/features/group/audience-sheet';
import { NO_SHARE } from '@/features/group/share-draft';

import type { DumpBatch } from './batch';
import { DumpShare, sameShare } from './dump-share';
import type { Dump } from './use-dump';

/** The dump at a glance: each day as a row of its photos; a tap reviews from that day. */
export function DumpList({
  dump,
  batch,
  pages,
  groups,
  groupName = null,
  onOpen,
}: {
  dump: Dump;
  batch: DumpBatch;
  pages: number;
  groups: AudienceGroup[];
  /** Dumped from a group's ground: said, since every page is my record there. */
  groupName?: string | null;
  onOpen: (at: number) => void;
}) {
  // Every page shared alike: the row shows it; pages changed one by one read as mixed.
  const first = dump.days[0]?.share ?? NO_SHARE;
  const alike = dump.days.every((day) => sameShare(day.share, first));
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-ink text-xl font-semibold">Photo dump</h2>
        <p className="text-sm text-gray-500">
          {dump.total} {dump.total === 1 ? 'photo' : 'photos'} · {pages}{' '}
          {pages === 1 ? 'page' : 'pages'}, one for each day they were taken
          {groupName ? `, in ${groupName}` : ''}
        </p>
        {batch.leftOut > 0 ? (
          <p className="text-ink text-xs">
            {batch.leftOut} more {batch.leftOut === 1 ? 'was' : 'were'} left out: a dump takes{' '}
            {batch.photos.length} at most.
          </p>
        ) : null}
      </div>
      {groups.length > 0 ? (
        <div className="flex flex-col gap-1">
          <DumpShare
            groups={groups}
            share={alike ? first : NO_SHARE}
            categoryName={null}
            onChange={dump.shareAll}
          />
          {alike ? null : (
            <p className="text-xs text-gray-500">
              Pages are shared differently. A change here applies to every page.
            </p>
          )}
        </div>
      ) : null}
      <ul className="flex flex-col gap-4">
        {dump.days.map((day, at) => (
          <li key={day.key}>
            <button
              type="button"
              data-dump-row={day.key}
              onClick={() => onOpen(at)}
              className="flex w-full flex-col gap-1.5 text-left"
            >
              <span className="flex items-baseline justify-between gap-2">
                <span className="text-main-900 text-sm font-medium tabular-nums">
                  {cardDate(day.date)}
                </span>
                <span className="text-xs text-gray-500 tabular-nums">
                  {day.photos.length} {day.photos.length === 1 ? 'photo' : 'photos'}
                </span>
              </span>
              <span className="no-scrollbar flex gap-1.5 overflow-x-auto">
                {day.photos.map((key) => {
                  const preview = batch.uploader.preview(key);
                  return preview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={key}
                      src={preview}
                      alt=""
                      className="h-14 w-14 shrink-0 rounded-lg bg-gray-100 object-cover"
                    />
                  ) : (
                    <span
                      key={key}
                      aria-hidden
                      className="h-14 w-14 shrink-0 rounded-lg bg-gray-100"
                    />
                  );
                })}
              </span>
              {day.title.trim() || day.body.trim() ? (
                <span className="text-ink truncate text-sm">
                  {day.title.trim() || day.body.trim()}
                </span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
