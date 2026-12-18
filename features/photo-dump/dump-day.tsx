'use client';

import { AlertCircle, Loader2, X } from 'lucide-react';

import { cardDate } from '@/features/home/grid';
import { DateButton } from '@/features/home/draft-pickers';
import type { MyCategory } from '@/lib/queries/profile';

import type { DumpBatch } from './batch';
import type { DayDraft } from './handoff';
import type { Dump } from './use-dump';

/**
 * One page of the dump in the review (H88): its date, movable with the
 * date's own picker; its photos, each with its × and its upload's state;
 * its category; a title and words, both optional. A page of photos alone
 * is a complete page (SPEC 6).
 */
export function DumpDay({
  day,
  dump,
  batch,
  categories,
}: {
  day: DayDraft;
  dump: Dump;
  batch: DumpBatch;
  categories: MyCategory[];
}) {
  const previews = Object.fromEntries(batch.photos.map((p) => [p.key, p.preview]));
  const guessed = day.photos.some((key) => dump.photos[key]?.source !== 'exif');
  return (
    <div data-dump-day={day.key} className="flex flex-col gap-4">
      <div className="flex flex-col gap-0.5">
        <DateButton
          value={day.date}
          label="Date"
          data={{ 'data-dump-date': '' }}
          onChange={(date) => dump.update(day.key, { date })}
          className="text-main-900 text-sm font-medium tabular-nums"
        >
          {cardDate(day.date)}
        </DateButton>
        {guessed ? (
          <span className="text-xs text-gray-500">
            Some photos had no date taken; check this one.
          </span>
        ) : null}
      </div>

      <ul data-dump-photos className="no-scrollbar -mx-7 flex gap-2 overflow-x-auto px-7">
        {day.photos.map((key) => {
          const state = batch.uploader.state(key);
          return (
            <li
              key={key}
              className="relative flex h-40 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gray-100"
            >
              {/* Never cropped: each photo keeps its own ratio (SPEC, review 2026-10-27). */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previews[key]}
                alt=""
                className="h-full w-auto max-w-[70vw] object-contain"
              />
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

      {categories.length > 0 ? (
        <div
          role="radiogroup"
          aria-label="Category"
          className="no-scrollbar -mx-7 flex gap-1.5 overflow-x-auto px-7"
        >
          {categories.map((category) => {
            const on = category.id === day.categoryId;
            return (
              <button
                key={category.id}
                type="button"
                role="radio"
                aria-checked={on}
                data-dump-category={category.id}
                onClick={() => dump.update(day.key, { categoryId: on ? null : category.id })}
                className={`shrink-0 rounded-full px-3 py-1 text-sm whitespace-nowrap ${
                  on
                    ? 'bg-(--accent-fill) text-(--accent-contrast)'
                    : 'bg-gray-100 text-(--text-inactive)'
                }`}
              >
                {category.icon ? <span className="mr-1">{category.icon}</span> : null}
                {category.name}
              </button>
            );
          })}
        </div>
      ) : null}

      <input
        type="text"
        value={day.title}
        maxLength={120}
        placeholder="Title (optional)"
        aria-label="Title"
        data-dump-title
        onChange={(event) => dump.update(day.key, { title: event.target.value })}
        className="writing-field text-ink w-full bg-transparent text-xl font-semibold outline-none placeholder:text-(--text-inactive)"
      />
      <textarea
        value={day.body}
        maxLength={8000}
        rows={3}
        placeholder="Add a few words"
        aria-label="Words"
        data-dump-body
        onChange={(event) => dump.update(day.key, { body: event.target.value })}
        className="writing-field text-ink w-full resize-none bg-transparent text-base leading-relaxed outline-none placeholder:text-(--text-inactive)"
      />
    </div>
  );
}
