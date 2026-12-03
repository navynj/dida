'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { CategoryChip } from '@/components/ui/chips/category-chip';
import { useWide } from '@/components/ui/use-wide';
import { PickerSearch } from '@/features/input-sheet/category-chips';
import { useStripGroups } from '@/features/group/activity';
import { AudiencePopover } from '@/features/group/audience-popover';
import type { AudienceGroup } from '@/features/group/audience-sheet';
import { SheetFrame } from '@/features/page-sheet/sheet-frame';
import { ShareGroupChip, categoryOf, type ShareProps } from '@/features/page-sheet/share-to-row';

/** The gap between the line's chips, `gap-1.5`. */
const GAP_PX = 6;

/**
 * How many chips of `widths` fit on `room`, in order: whole chips, and the
 * "+N" chip after them when any are left out.
 */
function fit(widths: number[], room: number, plus: number): number {
  for (let k = widths.length; k > 0; k -= 1) {
    const chips = widths.slice(0, k).reduce((sum, w) => sum + w, 0) + GAP_PX * (k - 1);
    const more = k < widths.length ? GAP_PX + plus : 0;
    if (chips + more <= room) return k;
  }
  return 0;
}

/**
 * The draft card's one line of diaries (H80): `full` and `compact` are each
 * chip's width with and without its category chip, the `selected` ones first.
 * Every selected chip with its category, as many others as fit, and "+N" for the
 * rest; when the selected ones do not all fit with their categories, each keeps
 * only its small chevron, which opens its categories in the picker.
 */
export function layoutLine(
  full: number[],
  compact: number[],
  selected: number,
  room: number,
  plus: number,
): { shown: number; categories: boolean } {
  const withCategories = fit(full, room, plus);
  if (withCategories >= selected) return { shown: withCategories, categories: true };
  return { shown: fit(compact, room, plus), categories: false };
}

/**
 * The diaries, to turn on and off (H75 inside H80): the search field on
 * top, always, then a chip per diary, wrapping onto rows — grey while off,
 * ink when on, its category chip with the chevron beside its name. The category
 * chip opens that diary's categories under the chips, inside the picker.
 */
function SharePicker({
  groups,
  shared,
  startCategory,
  onTurn,
  onPick,
  categoriesOf,
}: ShareProps & { categoriesOf: string | null }) {
  const [query, setQuery] = useState('');
  const [choosing, setChoosing] = useState<string | null>(categoriesOf);
  const photos = useStripGroups();
  const shown = groups.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()));
  const open = groups.find((p) => p.id === choosing && categoryOf(shared, p.id));
  return (
    <div data-share-picker className="flex flex-col gap-2">
      <PickerSearch value={query} onChange={setQuery} placeholder="Search groups" pill />
      <div role="group" aria-label="Share to" className="flex flex-wrap gap-1.5">
        {shown.map((group) => (
          <ShareGroupChip
            key={group.id}
            group={group}
            categoryId={categoryOf(shared, group.id)}
            start={startCategory(group.id)}
            photo={photos.find((p) => p.id === group.id)?.photo ?? null}
            choosing={choosing === group.id}
            onTurn={(groupCategoryId) => {
              if (!groupCategoryId && choosing === group.id) setChoosing(null);
              onTurn(group.id, groupCategoryId);
            }}
            onChoose={() => setChoosing(choosing === group.id ? null : group.id)}
          />
        ))}
        {shown.length === 0 ? (
          <p className="py-1 text-xs text-gray-500">No group called “{query.trim()}”</p>
        ) : null}
      </div>
      {open ? (
        <div
          data-share-categories={open.id}
          role="group"
          aria-label={`Category in ${open.name}`}
          className="flex flex-col gap-1.5 pt-1"
        >
          <span className="text-xs text-gray-500">Category in {open.name}</span>
          <div className="flex flex-wrap gap-1.5">
            {open.categories.map((category) => (
              <CategoryChip
                key={category.id}
                icon={category.icon}
                name={category.name}
                selected={category.id === categoryOf(shared, open.id)}
                onSelect={() => {
                  onPick(open.id, category.id);
                  setChoosing(null);
                }}
              />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Share to on the draft card (H80, H75): the diaries in view, on one line
 * that never wraps. Off, a diary reads as the card's other offers, "+ name"
 * in the muted fill — not shared yet, tap to add; on, it is ink (H20f), its
 * category chip beside it while the line has room. The diaries on come first,
 * so what is shared is never behind "+N"; "+N" takes the last slot when
 * the rest do not fit and opens the picker (a popover on a wide screen, a
 * bottom sheet on a phone, as the category's). With no diary to share to
 * there is no choice to make, and no row: private carries no marker (H78d),
 * and H75's explicit private is said only where a diary could be chosen.
 */
export function DraftShare(props: ShareProps) {
  const { groups, shared, startCategory, onTurn, onPick } = props;
  // The picker, and the diary whose categories it opens on.
  const [open, setOpenState] = useState<{ categoriesOf: string | null } | null>(null);
  // What opened it, for focus to go back to (H75, wide): +N, or a category chip.
  const trigger = useRef<HTMLElement | null>(null);
  const share = useRef<HTMLDivElement>(null);
  const setOpen = (next: { categoriesOf: string | null } | null): void => {
    if (next) {
      const at = document.activeElement;
      trigger.current =
        at instanceof HTMLElement && share.current?.contains(at) ? at : more.current;
    }
    setOpenState(next);
  };
  const more = useRef<HTMLButtonElement>(null);
  const wide = useWide();
  const photos = useStripGroups();
  const line = useRef<HTMLDivElement>(null);
  const ruler = useRef<HTMLDivElement>(null);
  // Unmeasured (the server, a test), every chip shows with its category.
  const [layout, setLayout] = useState<{ shown: number; categories: boolean } | null>(null);
  const on = groups.filter((group) => categoryOf(shared, group.id));
  const ordered = [...on, ...groups.filter((group) => !categoryOf(shared, group.id))];
  const key = JSON.stringify([groups.map((p) => p.id), shared]);

  useLayoutEffect(() => {
    const measure = (): void => {
      const box = line.current;
      const marks = ruler.current;
      if (!box || !marks) return;
      const room = box.clientWidth;
      if (room === 0) return setLayout(null);
      const width = (selector: string): number =>
        marks.querySelector<HTMLElement>(selector)?.offsetWidth ?? 0;
      setLayout(
        layoutLine(
          ordered.map((p) => width(`[data-ruler-full="${p.id}"]`)),
          ordered.map((p) => width(`[data-ruler-compact="${p.id}"]`)),
          on.length,
          room,
          width('[data-ruler-more]'),
        ),
      );
    };
    measure();
    if (typeof ResizeObserver === 'undefined' || !line.current) return;
    const watch = new ResizeObserver(measure);
    watch.observe(line.current);
    return () => watch.disconnect();
    // `key` stands for the diaries and what is shared: the same, the same measure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Esc closes the picker alone, not the draft under it (the popover's own on a wide screen).
  useEffect(() => {
    if (!open || wide) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.isComposing) return;
      event.stopPropagation();
      setOpen(null);
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open, wide]);

  if (groups.length === 0) return null;
  const photoOf = (id: string): string | null => photos.find((p) => p.id === id)?.photo ?? null;
  const shown = Math.min(layout?.shown ?? ordered.length, ordered.length);
  const categories = layout?.categories ?? true;
  const chip = (group: AudienceGroup, form: 'line' | 'full' | 'compact') => (
    <ShareGroupChip
      group={group}
      categoryId={categoryOf(shared, group.id)}
      start={startCategory(group.id)}
      photo={photoOf(group.id)}
      choosing={open?.categoriesOf === group.id}
      plus
      compact={form === 'compact' || (form === 'line' && !categories)}
      onTurn={(groupCategoryId) => onTurn(group.id, groupCategoryId)}
      onChoose={() => setOpen({ categoriesOf: group.id })}
    />
  );
  const close = (): void => setOpen(null);
  return (
    <div ref={share} data-share-to className="relative flex min-w-0 items-center gap-2">
      <span className="shrink-0 text-xs text-gray-500">Share to</span>
      <div
        ref={line}
        data-share-line
        className="flex min-w-0 flex-1 flex-nowrap items-center gap-1.5 overflow-hidden"
      >
        {ordered.slice(0, shown).map((group) => (
          <span key={group.id} className="contents">
            {chip(group, 'line')}
          </span>
        ))}
        {shown < ordered.length ? (
          <button
            ref={more}
            type="button"
            data-share-more
            aria-haspopup="dialog"
            aria-expanded={open !== null}
            aria-label={`${ordered.length - shown} more groups`}
            onClick={() => setOpen({ categoriesOf: null })}
            className="hover:text-ink shrink-0 rounded-full bg-gray-100 px-2.5 py-1 text-xs text-(--text-inactive)"
          >
            +{ordered.length - shown}
          </button>
        ) : null}
      </div>
      {/* The ruler: each chip as it would be, with its category and without, out of sight. */}
      <div
        ref={ruler}
        aria-hidden
        inert
        className="pointer-events-none invisible absolute top-0 left-0 flex gap-1.5"
      >
        {ordered.map((group) => (
          <span key={group.id} className="contents">
            <span data-ruler-full={group.id} className="inline-flex">
              {chip(group, 'full')}
            </span>
            <span data-ruler-compact={group.id} className="inline-flex">
              {chip(group, 'compact')}
            </span>
          </span>
        ))}
        <span data-ruler-more className="rounded-full px-2.5 py-1 text-xs">
          +{ordered.length}
        </span>
      </div>
      {open && wide ? (
        // The one Audience picker on a wide screen (H75, wide): over the
        // card's foot, so it opens upward.
        <AudiencePopover
          trigger={trigger}
          onClose={close}
          side="above"
          align="left"
          groups={groups}
          shared={shared}
          preselect={startCategory}
          locked={null}
          onChange={(groupId, groupCategoryId) => {
            if (groupCategoryId === null) onTurn(groupId, null);
            else if (categoryOf(shared, groupId)) onPick(groupId, groupCategoryId);
            else onTurn(groupId, groupCategoryId);
          }}
        />
      ) : null}
      {open && !wide ? (
        <SheetFrame label="Share to" onClose={close} bodyClassName="picker-surface px-6 pt-6">
          <SharePicker {...props} categoriesOf={open.categoriesOf} />
        </SheetFrame>
      ) : null}
    </div>
  );
}
