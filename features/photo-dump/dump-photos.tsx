'use client';

import { AlertCircle, CalendarDays, Loader2, X } from 'lucide-react';

import { DateButton } from '@/features/home/draft-pickers';

import type { DumpBatch } from './batch';
import type { DayDraft } from './handoff';
import type { Dump } from './use-dump';

/**
 * A page's photos in the review (H88), each kept to its own ratio: its
 * upload's state, a calendar to move it to another day, and its ×.
 */
export function DumpPhotos({ day, dump, batch }: { day: DayDraft; dump: Dump; batch: DumpBatch }) {
  return (
    <ul data-dump-photos className="no-scrollbar -mx-7 flex gap-2 overflow-x-auto px-7">
      {day.photos.map((key) => {
        const state = batch.uploader.state(key);
        const preview = batch.uploader.preview(key);
        return (
          <li
            key={key}
            className="relative flex h-40 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gray-100"
          >
            {/* Never cropped: each photo keeps its own ratio (SPEC, review 2026-10-27). */}
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="" className="h-full w-auto max-w-[70vw] object-contain" />
            ) : (
              // Not made ready yet: its place held at a print's ratio.
              <span aria-hidden className="block h-full w-30" />
            )}
            {state.status === 'waiting' || state.status === 'sending' ? (
              <span className="absolute bottom-1.5 left-1.5 rounded-full bg-white/85 p-1 text-gray-500">
                <Loader2
                  aria-label="Uploading"
                  size={12}
                  className="animate-spin motion-reduce:animate-none"
                />
              </span>
            ) : state.status === 'failed' ? (
              <span
                role="img"
                aria-label={`Would not upload: ${state.reason}`}
                title={state.reason}
                className="text-ink absolute bottom-1.5 left-1.5 rounded-full bg-white/85 p-1"
              >
                <AlertCircle aria-hidden size={12} />
              </span>
            ) : null}
            {/* To another day: the date's own picker, the photo moving to that day's page. */}
            <span className="absolute top-1.5 left-1.5 flex">
              <DateButton
                value={day.date}
                label="Move photo to another day"
                data={{ 'data-dump-move': key }}
                onChange={(date) => dump.movePhoto(day.key, key, date)}
                className="text-ink rounded-full bg-white/85 p-1"
              >
                <CalendarDays aria-hidden size={12} />
              </DateButton>
            </span>
            <button
              type="button"
              aria-label="Remove photo"
              data-dump-remove
              onClick={() => dump.removePhoto(day.key, key)}
              className="text-ink absolute top-1.5 right-1.5 rounded-full bg-white/85 p-1"
            >
              <X aria-hidden size={12} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
