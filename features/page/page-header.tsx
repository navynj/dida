'use client';

import { useState, useTransition, type ReactNode } from 'react';

import { OutlineChip } from '@/components/ui/chips/category-chip';
import { AnnotationControl, QuietAffordance } from '@/features/input-sheet/annotation-control';
import { CategoryChips } from '@/features/input-sheet/category-chips';
import { EmojiInput } from '@/features/categories/emoji-input';
import type { MyCategory } from '@/lib/queries/profile';
import type { IsoDate } from '@/lib/time';

import { cardDate } from '@/features/home/grid';

import { shortDay } from './block';
import { HeaderMenu } from './header-menu';
import type { DateRange, PageSummary } from './summary';

/** The title's size and weight on a post's page; the top card on Home reads at the same (review). */
export const DETAIL_TITLE_CLASS = 'text-3xl font-semibold';

/** The date's words, the draft card's (H80): the accent, small, medium. */
const DATE_WORDS = 'text-main-900 text-sm font-medium tabular-nums';

export type HeaderEdit = {
  title: string;
  /** The post's own icon (0008), or none. */
  icon: string | null;
  declaredStart: IsoDate | null;
  declaredEnd: IsoDate | null;
  declaredCategoryId: string | null;
};

/**
 * A post's header (SPEC 5), the composer's skeleton (H80, ninth pass): the
 * date as the card writes it at the left of the top row, the share status
 * and the quiet menu (pin, Delete) at its right; the icon inline before the
 * title at display scale; the meta row, who wrote it at the left and the
 * category's chip at the right. Under them, everyone in it once others have added theirs, and
 * where it sits in a group (H75). Title, icon, declared date and declared
 * category are edited in place.
 */
export function PageHeader({
  page,
  categories,
  today,
  onEdit,
  onPin,
  onDelete,
  audience = null,
  editLevel = 'all',
  canPin = true,
  canDelete = true,
  categoryChip = undefined,
  description = null,
  author = null,
  place = null,
}: {
  page: PageSummary;
  categories: MyCategory[];
  today: IsoDate;
  onEdit: (edit: HeaderEdit) => Promise<void>;
  onPin: (pinned: boolean) => Promise<void>;
  onDelete: () => Promise<void>;
  /** The Audience chip (H23), beside the category tags; absent when I am in no group. */
  audience?: ReactNode;
  /**
   * What may be edited in place (review): all of it on my own page; the
   * title, icon and dates on a joint page (any current member, H74);
   * nothing on someone else's.
   */
  editLevel?: 'all' | 'title' | 'none';
  canPin?: boolean;
  canDelete?: boolean;
  /** In a group: the group category's chip in place of my category tags (others' categories are theirs). */
  categoryChip?: { icon: string | null; name: string } | null;
  /**
   * The description's field, asked for from the menu (review): hidden until
   * Add description, and Hide description takes it away again. Null where
   * it is not mine to write.
   */
  description?: { shown: boolean; onToggle: () => void } | null;
  /** Who wrote it, at the left of the meta row. */
  author?: ReactNode;
  /** Where it sits in a group ("Group · 🏕 category"), on its own line under the meta row (H75). */
  place?: ReactNode;
}) {
  const [editingTitle, setEditingTitle] = useState(false);
  const [title, setTitle] = useState(page.title);
  const [icon, setIcon] = useState(page.icon ?? '');
  const [editingDate, setEditingDate] = useState(false);
  const [range, setRange] = useState<{ start: IsoDate; end: IsoDate | null } | null>(
    // Every post has a date (H24): its own, else the day it was made. An end
    // on the start's day reads as one field, the drop sheet's (oneDay).
    page.range ? { start: page.range.start, end: oneDay(page.range) } : null,
  );
  const [editingCategory, setEditingCategory] = useState(false);
  const [, startTransition] = useTransition();

  const header = (over: Partial<HeaderEdit> = {}): HeaderEdit => ({
    title: title.trim(),
    icon: page.icon,
    declaredStart: range?.start ?? null,
    declaredEnd: range ? oneDay(range) : null,
    declaredCategoryId: page.declaredCategoryId,
    ...over,
  });
  const run = (work: () => Promise<void>): void => startTransition(work);

  const tags = page.categoryIds
    .map((id) => categories.find((c) => c.id === id))
    .filter((c): c is MyCategory => Boolean(c));
  const displayRange: DateRange | null = page.range;

  return (
    <header data-page-header className="flex flex-col gap-2 pb-6">
      {/* The composer's skeleton (H80, ninth pass): the date as the card
          writes it at the left, edited in place; the share status and the
          menu at the right, as they were. */}
      <div data-page-top-row className="flex min-h-7 items-center justify-between gap-3">
        <div data-page-date className="min-w-0 flex-1">
          {editLevel === 'none' ? (
            displayRange ? (
              <span data-range className={DATE_WORDS}>
                {cardRange(displayRange)}
              </span>
            ) : (
              <span />
            )
          ) : editingDate ? (
            <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
              {/* The drop sheet's own date control (H24: a date is changed, never removed). */}
              <AnnotationControl
                annotation={{
                  date: range?.start ?? today,
                  time: null,
                  endDate: range?.end ?? null,
                  endTime: null,
                }}
                today={today}
                onChange={(next) => next && setRange({ start: next.date, end: next.endDate })}
                clock={false}
                removable={false}
              />
              <button
                type="button"
                onClick={() => {
                  const next = range ?? { start: today, end: null };
                  setRange(next);
                  setEditingDate(false);
                  run(() =>
                    onEdit(header({ declaredStart: next.start, declaredEnd: oneDay(next) })),
                  );
                }}
                className="text-main-900 font-medium"
              >
                Done
              </button>
            </div>
          ) : displayRange ? (
            <button
              type="button"
              aria-label="Edit the declared date"
              data-range
              onClick={() => setEditingDate(true)}
              className={`${DATE_WORDS} text-left`}
            >
              {cardRange(displayRange)}
            </button>
          ) : (
            <QuietAffordance onClick={() => setEditingDate(true)} label="+ Add Date" />
          )}
        </div>

        {audience}

        <HeaderMenu
          pinned={page.pinnedAt !== null}
          count={page.count}
          canPin={canPin}
          canDelete={canDelete}
          description={description}
          onPin={onPin}
          onDelete={onDelete}
        />
      </div>

      {/* The title, edited where it is read; the compact bar shows once it is gone (H75). */}
      <div data-page-title-row className="flex items-start gap-1.5">
        {/* The post's own icon inline before the title at its size, as the
          composer has it (0008): one glyph, saved as it is chosen; emptied,
          the category's emoji stands for the post again. */}
        {editLevel === 'none' ? (
          page.icon ? (
            <span aria-hidden data-page-icon className="shrink-0 text-3xl/9">
              {page.icon}
            </span>
          ) : null
        ) : (
          <EmojiInput
            value={icon}
            onChange={(next) => {
              setIcon(next);
              if ((next || null) !== page.icon) run(() => onEdit(header({ icon: next || null })));
            }}
            label="Icon"
            placeholder={categories.find((c) => c.id === page.categoryIds[0])?.icon ?? '🙂'}
            className="h-9 w-10 shrink-0 bg-transparent text-center text-3xl/9"
          />
        )}
        <div className="min-w-0 flex-1">
          {editLevel === 'none' ? (
            <h1 data-page-title className={`text-ink ${DETAIL_TITLE_CLASS}`}>
              {page.title.trim() ? (
                page.title
              ) : (
                <span className="opacity-30">{page.ghostTitle ?? 'Untitled'}</span>
              )}
            </h1>
          ) : editingTitle ? (
            <input
              value={title}
              autoFocus
              aria-label="Title"
              maxLength={120}
              onChange={(event) => setTitle(event.target.value)}
              onBlur={() => {
                setEditingTitle(false);
                if (title.trim() !== page.title.trim()) run(() => onEdit(header()));
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur();
                if (event.key === 'Escape') {
                  setTitle(page.title);
                  setEditingTitle(false);
                }
              }}
              className={`writing-field text-ink w-full ${DETAIL_TITLE_CLASS} outline-none`}
            />
          ) : (
            <button
              type="button"
              aria-label="Edit the title"
              onClick={() => setEditingTitle(true)}
              className="text-left"
            >
              <h1 data-page-title className={`text-ink ${DETAIL_TITLE_CLASS}`}>
                {page.title.trim() ? (
                  page.title
                ) : (
                  <span className="opacity-30">{page.ghostTitle ?? 'Untitled'}</span>
                )}
              </h1>
            </button>
          )}
        </div>
      </div>

      {/* The meta row (H80, ninth pass): who wrote it at the left, the
          category's outline chip at the right, edited in place; the
          category's chips open under the row. */}
      <div data-page-meta-row className="flex items-center justify-between gap-3">
        <div data-page-owner className="min-w-0 flex-1">
          {author}
        </div>
        {/* The post's category (H24): every block takes it. Tapping it edits it. */}
        {editLevel !== 'all' ? (
          <span
            data-category-tags
            className="flex min-h-5 min-w-0 flex-wrap items-center justify-end gap-1"
          >
            {categoryChip ? (
              <OutlineChip icon={categoryChip.icon} name={categoryChip.name} />
            ) : (
              tags.map((category) => (
                <OutlineChip key={category.id} icon={category.icon} name={category.name} />
              ))
            )}
          </span>
        ) : editingCategory ? null : (
          <button
            type="button"
            aria-label="Edit the declared category"
            data-category-tags
            onClick={() => setEditingCategory(true)}
            className="flex min-h-5 min-w-0 flex-wrap items-center justify-end gap-1"
          >
            {tags.map((category) => (
              <OutlineChip key={category.id} icon={category.icon} name={category.name} />
            ))}
            {/* A record written in a group has no category: no placeholder either. */}
            {tags.length === 0 && !page.ownGroupId ? (
              <span className="text-[10px] text-gray-500">+ Category</span>
            ) : null}
          </button>
        )}
      </div>

      {editLevel === 'all' && editingCategory ? (
        // The chips open under the row, full width, as the draft's picker.
        <div data-category-picker className="flex min-w-0 flex-col gap-2">
          <CategoryChips
            categories={categories}
            selectedId={page.declaredCategoryId}
            surface="white"
            onSelect={(id) => {
              setEditingCategory(false);
              run(() => onEdit(header({ declaredCategoryId: id })));
            }}
          />
          <button
            type="button"
            onClick={() => setEditingCategory(false)}
            className="self-start text-xs text-gray-500"
          >
            Done
          </button>
        </div>
      ) : null}

      {place ? (
        // Where it sits in a group, on a line of its own (H75). Who wrote
        // each note is said on the note (H80, twelfth pass), not here.
        <div data-page-byline className="flex flex-col gap-1.5 pt-1">
          <div className="min-w-0">{place}</div>
        </div>
      ) : null}
    </header>
  );
}

/** The date as the card writes it (H80): "Oct 2 (FRI)", a range "Nov 14 – Nov 16". */
export function cardRange(range: DateRange): string {
  return range.end > range.start
    ? `${shortDay(range.start)} – ${shortDay(range.end)}`
    : cardDate(range.start);
}

/** A range's end, or none when it ends on its start's day: a one-day post stores no end. */
export function oneDay(range: { start: IsoDate; end: IsoDate | null }): IsoDate | null {
  return range.end === range.start ? null : range.end;
}
