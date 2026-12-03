'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ChevronRight, Settings } from 'lucide-react';

import { withEdits, type Card } from '@/features/home/grid';
import { DAY_LIST_TEMPLATE, DateDay } from '@/features/home/date-day';
import { GroundFoot } from '@/features/home/ground-foot';
import { CategoryIcon } from '@/features/home/category-icon';
import { HOME_VIEWS, SegmentedToggle } from '@/features/home/view-toggle';
import { GROUP_VIEWS } from '@/features/group/group-views';
import { useInputSheet } from '@/features/input-sheet/sheet-provider';
import { PostRow } from '@/features/home/post-row';
import { StairBoard } from '@/features/home/stair-board';
import { useFlip } from '@/features/home/use-flip';
import type { GroupScope } from '@/features/group/compose-scope';
import { deleteJointPage, saveGroupCategory } from '@/features/group/actions';
import { deleteNote } from '@/features/note-sheet/actions';
import { deletePage, setPagePinned } from '@/features/page/actions';
import { monthKey } from '@/features/page/summary';
import type { MyCategory } from '@/lib/queries/profile';
import { useOptimisticAction } from '@/lib/use-optimistic-action';

import { saveCategory } from './actions';
import { EmojiInput } from './emoji-input';
import { categoryPath, groupCategoryPath, groupPath, pagePath } from '@/lib/routes';

/**
 * A category's page (round 3, review): a breadcrumb, Home / the category; the category's
 * emoji large with its name under it; then every post on the category as a row
 * in the Date view's own day list — the day over its weekday on the rail,
 * the icon and the title, the month on a line of its own — newest first,
 * separated only by faint white lines. Beneath, Home's card
 * stack over this category's posts: the row of the card on top is the one at
 * full white, a row brings its post to the top, and the top card opens the
 * post's page, which comes back here with the same card on top.
 *
 * Tapping the emoji or the name edits them in place — the emoji as the
 * one-grapheme field, the name as text — with Save and Cancel, shown at
 * once (CLAUDE.md, the principle). Deleting and reordering categories stay in
 * category management, linked at the foot of the list.
 *
 * A group's category opens the same page from its header in the group (review):
 * the breadcrumb starts at the group, the posts are the group's on that category
 * with their authors, the rename is the group category's (any member's), and the
 * foot is the group's.
 */
export function CategoryPage({
  category,
  cards,
  categories = [category],
  initials = '',
  topParam = null,
  group,
}: {
  category: Pick<MyCategory, 'id' | 'name' | 'icon'> & { description?: string | null };
  /** This category's posts, newest first. */
  cards: Card[];
  categories?: Pick<MyCategory, 'id' | 'name' | 'icon'>[];
  /** A group's category: the group it is in, as the composer takes it. */
  group?: GroupScope;
  initials?: string;
  /** `?top=`: the post to open with on top, where a post's page sends this page back to. */
  topParam?: string | null;
}) {
  const router = useRouter();
  const { openSheet, pendingEdits, dropMessage } = useInputSheet();
  const saved = useOptimisticAction({ name: category.name, icon: category.icon ?? '' });
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(category.name);
  const [icon, setIcon] = useState(category.icon ?? '');

  // The stack, over this category's posts; deletes and pins show at once.
  const removed = useOptimisticAction<string[]>([]);
  const pins = useOptimisticAction<string[]>(
    cards.filter((card) => card.page.pinnedAt).map((card) => card.page.id),
  );
  const shown = useMemo(
    () =>
      withEdits(cards, pendingEdits).filter(
        (card) =>
          !removed.value.includes(card.page.id) &&
          // Moved to another of the group's categories a moment ago (0020): gone from here at once.
          !(
            group &&
            pendingEdits[card.page.id]?.groupCategory?.id !== undefined &&
            pendingEdits[card.page.id]?.groupCategory?.id !== category.id
          ),
      ),
    [cards, pendingEdits, removed.value, group, category.id],
  );
  const ids = useMemo(() => shown.map((card) => card.page.id), [shown]);
  const [initialTop] = useState(() =>
    topParam && ids.includes(topParam) ? topParam : (ids[0] ?? null),
  );
  const flip = useFlip(ids, initialTop, -1);
  const here = group ? groupCategoryPath(group.groupId, category.id) : categoryPath(category.id);

  function start(): void {
    setName(saved.value.name);
    setIcon(saved.value.icon);
    setEditing(true);
  }
  function save(): void {
    const next = { name: name.trim(), icon: icon.trim() };
    if (!next.name || !next.icon) return;
    setEditing(false);
    saved.run(
      () => next,
      () =>
        group
          ? saveGroupCategory({
              id: category.id,
              groupId: group.groupId,
              name: next.name,
              icon: next.icon,
              description: category.description ?? null,
            })
          : saveCategory({ id: category.id, name: next.name, icon: next.icon }),
    );
  }

  // Newest day first, each day's posts newest first.
  const days: { day: string; cards: Card[] }[] = [];
  for (const card of shown) {
    const last = days[days.length - 1];
    if (last && last.day === card.day) last.cards.push(card);
    else days.push({ day: card.day, cards: [card] });
  }
  const shownCategory = { ...category, name: saved.value.name, icon: saved.value.icon };

  return (
    // As Home on a wide screen (review): the list left, the stack right, the
    // nav as a vertical rail at the far right edge; a phone keeps one column.
    <div
      data-category-page={category.id}
      data-ground-row
      className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col lg:max-w-7xl lg:flex-row lg:gap-8"
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
    >
      <div
        data-grid-column
        // Two thirds, as every view on the left (review); the stack one third.
        className="no-scrollbar min-h-0 flex-1 overflow-y-auto pb-6 lg:min-w-0 lg:flex-[2]"
      >
        {/* The views' tabs stay as they were (review), Category chosen — this is
            a category — each tab back to the ground on that view. Placed as on
            the ground's header, so they do not move between the two. */}
        <header data-category-tabs className="flex shrink-0 items-center gap-3 px-4 pt-3 pb-6">
          <Link
            href={group ? groupPath(group.groupId) : '/?settings=home'}
            aria-label={group ? 'Group categories' : 'Categories'}
            className="flex h-9 w-9 shrink-0 items-center justify-center text-white"
          >
            <CategoryIcon size={20} />
          </Link>
          <div className="min-w-0 flex-1">
            <SegmentedToggle
              view="category"
              options={group ? GROUP_VIEWS : HOME_VIEWS}
              onChange={(view) =>
                router.push(group ? `${groupPath(group.groupId)}?view=${view}` : `/?view=${view}`)
              }
            />
          </div>
          {group ? (
            <Link
              href={`${groupPath(group.groupId)}?settings=group`}
              aria-label="Group settings"
              className="flex h-9 w-9 shrink-0 items-center justify-center text-white"
            >
              <Settings aria-hidden size={20} />
            </Link>
          ) : null}
        </header>
        {/* No side padding on the scroller itself: the day list's rail is
            sticky to its left edge, and padding there pushed it over the
            rows (review). The parts above and below carry their own. */}
        <nav
          aria-label="Breadcrumb"
          data-breadcrumb
          className="flex items-center gap-1 px-6 text-sm"
        >
          <Link href={group ? groupPath(group.groupId) : '/'} className="font-medium text-white">
            {group ? group.groupName : 'Home'}
          </Link>
          <ChevronRight aria-hidden size={14} className="text-white/50" />
          <span className="text-white/70">{saved.value.name}</span>
        </nav>

        <header className="flex flex-col items-center gap-2 px-6 pt-6 pb-8">
          {editing ? (
            <div data-category-edit className="flex w-full flex-col items-center gap-3">
              <EmojiInput value={icon} onChange={setIcon} label="Category icon" />
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                aria-label="Category name"
                maxLength={group ? 40 : 24}
                className="surface text-ink w-full max-w-60 rounded-full bg-white px-4 py-2 text-center text-base outline-none"
              />
              <span className="flex gap-4 text-sm">
                <button
                  type="button"
                  onClick={save}
                  disabled={!name.trim() || !icon.trim()}
                  className="text-main-900 rounded-full bg-white px-4 py-1.5 font-semibold disabled:opacity-50"
                >
                  Save
                </button>
                <button type="button" onClick={() => setEditing(false)} className="text-white/70">
                  Cancel
                </button>
              </span>
            </div>
          ) : (
            <>
              <button
                type="button"
                aria-label="Edit the category icon"
                data-category-emoji
                onClick={start}
                className="flex h-20 w-20 items-center justify-center rounded-full bg-white/15 text-5xl/none"
              >
                {saved.value.icon}
              </button>
              <button
                type="button"
                aria-label="Edit the category name"
                data-category-name
                onClick={start}
                className="text-xl font-semibold text-white"
              >
                {saved.value.name}
              </button>
            </>
          )}
          {saved.message || dropMessage ? (
            <p role="alert" className="text-sm text-white/80">
              {saved.message ?? dropMessage}
            </p>
          ) : null}
        </header>

        {days.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-white/60">
            Nothing in this category yet.
          </p>
        ) : (
          // The Date view's own day list: the rail, the rows, the month on
          // a line of its own (review).
          <div
            data-category-posts
            className="grid"
            style={{ gridTemplateColumns: DAY_LIST_TEMPLATE }}
          >
            {days.map(({ day, cards: onDay }, index) => (
              <DateDay
                key={day}
                day={day}
                monthChanges={index === 0 || monthKey(days[index - 1].day) !== monthKey(day)}
              >
                {onDay.map((card) => (
                  <div key={card.page.id} data-category-post={card.page.id}>
                    <PostRow
                      card={card}
                      category={shownCategory}
                      current={card.page.id === flip.heading}
                      ring={null}
                      showCategory={false}
                      onPick={flip.bringForward}
                    />
                  </div>
                ))}
              </DateDay>
            ))}
          </div>
        )}

        {group ? null : (
          <Link
            href="/?settings=home"
            data-manage-categories-link
            className="mt-10 block text-center text-sm text-white/70 underline-offset-4 hover:underline"
          >
            Manage categories
          </Link>
        )}
      </div>

      {/* Home's stack over this category's posts, at the foot of the page. */}
      <div
        data-category-stack
        data-board-column
        className="shrink-0 pt-2 lg:flex lg:min-h-0 lg:min-w-0 lg:flex-1 lg:flex-col lg:py-10"
        style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}
      >
        <StairBoard
          cards={shown}
          flip={flip}
          categories={categories}
          initials={initials}
          pinnedIds={new Set(pins.value)}
          onPin={(card, on) =>
            pins.run(
              (current) =>
                on ? [...current, card.page.id] : current.filter((id) => id !== card.page.id),
              () => setPagePinned(card.page.id, on),
            )
          }
          onDelete={(card) =>
            removed.run(
              (current) => [...current, card.page.id],
              async () => {
                const result =
                  group && card.branches
                    ? await deleteJointPage(group.groupId, card.page.id)
                    : card.page.orphan
                      ? await deleteNote(card.page.id)
                      : await deletePage(card.page.id);
                return result.ok
                  ? { ok: true }
                  : { ok: false, message: 'That could not be deleted.' };
              },
            )
          }
          hrefFor={(id) =>
            group ? (shown.find((card) => card.page.id === id)?.href ?? here) : pagePath(id)
          }
        />
      </div>

      {/* Wide: Home, Group and compose, the vertical rail at the far right. */}
      <GroundFoot
        slot="wide"
        here={group ? 'group' : 'home'}
        groupId={group?.groupId ?? null}
        // Below its place: the place I am in is a link back to it (H78g).
        currentLinks
        onCompose={() => openSheet(group ?? null)}
      />
    </div>
  );
}
