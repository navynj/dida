'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';

import { CategoryChip } from '@/components/ui/chips/category-chip';
import { usePeople } from '@/features/people/people-provider';
import type { AudienceGroup } from '@/features/group/audience-sheet';
import { resolvePick } from '@/features/group/group-pick';
import { GroupCategoryPicker } from '@/features/group/group-category-picker';
import { followHomeCategory } from '@/features/group/share-draft';
import type { Composer } from '@/features/page-sheet/use-composer';

type Category = { id: string; icon: string | null; name: string };

/**
 * The composer's category row (H80, ninth pass): the full width, a search
 * button at the left, then every category on one line that scrolls
 * sideways in the author's order, grey with the chosen one filled where it
 * stands (H85: never moved to the front). A fade at the right
 * edge says more are off-screen. The search button turns the row into a
 * field in place that filters the chips on the same line; × or Escape
 * closes it and keeps the choice. No popover, no sheet. From a group, its
 * categories; once one is chosen, Together under the row (0033).
 */
export function DraftCategoryRow({
  composer: c,
  groups,
}: {
  composer: Composer;
  groups: AudienceGroup[];
}) {
  const { me } = usePeople();
  const { categories, group } = c;
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);

  const choices: Category[] = group ? group.categories : categories;
  const selectedId = group ? (c.pick?.groupCategoryId ?? null) : c.categoryId;
  const needle = query.trim().toLowerCase();
  const shown = choices.filter((l) => !searching || l.name.toLowerCase().includes(needle));

  // Together's state, as the group's picker reads it, for a category chosen here.
  const others = group ? group.members.filter((m) => m.id !== me).map((m) => m.id) : [];
  const everyone = c.together.everyone;
  const picked = everyone ? others : c.together.picked;

  const choose = (id: string): void => {
    const off = id === selectedId;
    if (group) {
      c.setPick(off ? null : resolvePick(id, picked, everyone));
      return;
    }
    // Tapping the chosen one lets go of it: no category is a valid state.
    const next = off ? null : id;
    c.setCategoryId(next);
    // Auto groups follow to a category of the same name, else stay (H75).
    const name = categories.find((cat) => cat.id === next)?.name ?? null;
    c.setShare((draft) => followHomeCategory(draft, name, groups));
  };

  const close = (): void => {
    setSearching(false);
    setQuery('');
  };

  useEffect(() => {
    if (searching) field.current?.focus();
  }, [searching]);

  // The fade shows while chips lie past the right edge.
  useLayoutEffect(() => {
    const el = line.current;
    if (!el) return;
    const measure = (): void => setMore(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    measure();
    el.addEventListener('scroll', measure, { passive: true });
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(el);
    return () => {
      el.removeEventListener('scroll', measure);
      observer?.disconnect();
    };
  }, [shown.length, searching, selectedId]);

  // The chosen chip stays where it is (H85); brought into view if it lies
  // past an edge (chosen with the search, the line scrolled away).
  useEffect(() => {
    if (!selectedId) return;
    line.current
      ?.querySelector(`[data-pick-category="${CSS.escape(selectedId)}"]`)
      ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [selectedId, searching]);

  return (
    <div className="flex shrink-0 flex-col gap-2 px-5 pt-2">
      <div data-draft-category-row className="flex min-w-0 items-center gap-1.5">
        {searching ? (
          <label
            data-category-search-field
            className="flex w-36 shrink-0 items-center gap-1.5 rounded-full bg-gray-100 py-1 pr-1 pl-2.5 text-gray-500"
          >
            <Search aria-hidden size={13} className="shrink-0" />
            <input
              ref={field}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
                // The search's own Escape: never the card's or the sheet's.
                event.stopPropagation();
                event.preventDefault();
                close();
              }}
              placeholder="Search"
              aria-label="Search categories"
              enterKeyHint="done"
              // 16px: a phone zooms into a smaller field.
              className="text-ink min-w-0 flex-1 bg-transparent text-base/5 outline-none placeholder:text-gray-500 placeholder:opacity-60"
            />
            <button
              type="button"
              aria-label="Close search"
              data-category-search-close
              onClick={close}
              className="-m-0.5 shrink-0 rounded-full p-1"
            >
              <X aria-hidden size={12} />
            </button>
          </label>
        ) : (
          <button
            type="button"
            aria-label="Search categories"
            data-category-search
            onClick={() => setSearching(true)}
            className="hover:text-ink flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-500"
          >
            <Search aria-hidden size={13} />
          </button>
        )}
        <div
          ref={line}
          role="group"
          aria-label="Category"
          data-category-line
          data-more={more ? '' : undefined}
          className={`no-scrollbar flex min-w-0 flex-1 gap-1.5 overflow-x-auto ${
            more ? '[mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)]' : ''
          }`}
        >
          {shown.map((category) => (
            <CategoryChip
              key={category.id}
              icon={category.icon}
              name={category.name}
              selected={category.id === selectedId}
              data-pick-category={category.id}
              onSelect={() => choose(category.id)}
            />
          ))}
          {shown.length === 0 ? (
            <span data-category-none className="py-1 text-xs whitespace-nowrap text-gray-500">
              No category matches
            </span>
          ) : null}
        </div>
      </div>
      {group && c.pick ? (
        <GroupCategoryPicker
          scope={group}
          pick={c.pick}
          onPick={c.setPick}
          together={c.together}
          onTogether={c.setTogether}
          categories={false}
        />
      ) : null}
    </div>
  );
}
