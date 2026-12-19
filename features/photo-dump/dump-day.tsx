'use client';

import { cardDate } from '@/features/home/grid';
import { DateButton } from '@/features/home/draft-pickers';
import type { MyCategory } from '@/lib/queries/profile';
import type { AudienceGroup } from '@/features/group/audience-sheet';

import type { DumpBatch } from './batch';
import { DumpPhotos } from './dump-photos';
import { DumpShare } from './dump-share';
import type { DayDraft } from './handoff';
import type { Dump } from './use-dump';

/** A category a page can be filed on: mine, or a group's. */
export type DumpCategory = Pick<MyCategory, 'id' | 'name' | 'icon'>;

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
  groups,
  required = false,
}: {
  day: DayDraft;
  dump: Dump;
  batch: DumpBatch;
  /** My categories, or from a group its categories. */
  categories: DumpCategory[];
  /** A group record needs its category: a chosen chip stays chosen. */
  required?: boolean;
  groups: AudienceGroup[];
}) {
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

      <DumpPhotos day={day} dump={dump} batch={batch} />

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
                onClick={() =>
                  dump.update(day.key, { categoryId: on && !required ? null : category.id })
                }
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
      <DumpShare
        groups={groups}
        share={day.share}
        categoryName={categories.find((c) => c.id === day.categoryId)?.name ?? null}
        onChange={(share) => dump.update(day.key, { share })}
      />
    </div>
  );
}
