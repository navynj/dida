'use client';

import { cardDate } from '@/features/home/grid';

import type { DumpBatch } from './batch';
import type { Dump } from './use-dump';

/** The dump at a glance: each day as a row of its photos; a tap reviews from that day. */
export function DumpList({
  dump,
  batch,
  pages,
  onOpen,
}: {
  dump: Dump;
  batch: DumpBatch;
  pages: number;
  onOpen: (at: number) => void;
}) {
  const previews = Object.fromEntries(batch.photos.map((p) => [p.key, p.preview]));
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-ink text-xl font-semibold">Photo dump</h2>
        <p className="text-sm text-gray-500">
          {dump.total} {dump.total === 1 ? 'photo' : 'photos'} · {pages}{' '}
          {pages === 1 ? 'page' : 'pages'}, one for each day they were taken
        </p>
        {batch.leftOut > 0 ? (
          <p className="text-ink text-xs">
            {batch.leftOut} more {batch.leftOut === 1 ? 'was' : 'were'} left out: a dump takes{' '}
            {batch.photos.length} at most.
          </p>
        ) : null}
      </div>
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
                {day.photos.map((key) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={key}
                    src={previews[key]}
                    alt=""
                    className="h-14 w-14 shrink-0 rounded-lg bg-gray-100 object-cover"
                  />
                ))}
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
