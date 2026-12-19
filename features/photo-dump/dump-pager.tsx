'use client';

import { useEffect, useRef } from 'react';
import { ChevronLeft } from 'lucide-react';

import type { AudienceGroup } from '@/features/group/audience-sheet';

import type { DumpBatch } from './batch';
import { DumpDay, type DumpCategory } from './dump-day';
import type { Dump } from './use-dump';

/** The review: one page at a time, swiped sideways (scroll snap), its place in the dump at the top. */
export function DumpPager({
  dump,
  batch,
  categories,
  required = false,
  groups,
  at,
  onAt,
  onBack,
}: {
  dump: Dump;
  batch: DumpBatch;
  categories: DumpCategory[];
  required?: boolean;
  groups: AudienceGroup[];
  at: number;
  onAt: (at: number) => void;
  onBack: () => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const count = dump.days.length;

  // Opened on a day: that slide, with no animation.
  useEffect(() => {
    const el = track.current;
    if (el) el.scrollTo({ left: at * el.clientWidth });
    // Only on opening: after that the swipe moves the track and `at` follows it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const go = (next: number): void => {
    const el = track.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left: next * el.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center justify-between">
        <button
          type="button"
          data-dump-back
          onClick={onBack}
          className="text-main-900 -ml-1 flex items-center gap-0.5 text-sm font-medium"
        >
          <ChevronLeft aria-hidden size={16} />
          All days
        </button>
        <div className="flex items-center gap-3">
          <span data-dump-position className="text-sm text-gray-500 tabular-nums">
            {at + 1} / {count}
          </span>
          {at < count - 1 ? (
            <button
              type="button"
              data-dump-next
              onClick={() => go(at + 1)}
              className="text-main-900 text-sm font-medium"
            >
              Next
            </button>
          ) : null}
        </div>
      </div>
      <div
        ref={track}
        data-dump-track
        onScroll={(event) => {
          const el = event.currentTarget;
          const next = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
          if (next !== at) onAt(next);
        }}
        className="no-scrollbar -mx-7 flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
      >
        {dump.days.map((day) => (
          <div key={day.key} className="w-full shrink-0 snap-start px-7">
            <DumpDay
              day={day}
              dump={dump}
              batch={batch}
              categories={categories}
              groups={groups}
              required={required}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
