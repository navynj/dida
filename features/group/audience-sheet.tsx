'use client';

import { useRef, useState, type ReactNode } from 'react';
import { Lock, MoreHorizontal, Users } from 'lucide-react';

import { CategoryChip, OUTLINE_CHIP_CLASS } from '@/components/ui/chips/category-chip';
import { useWide } from '@/components/ui/use-wide';
import { usePeople } from '@/features/people/people-provider';
import type { GroupFace, GroupCategoryChip } from '@/lib/queries/groups';

import { audienceLabel, NOBODY, type AudiencePick, type PickTogether } from './audience';
import { MoveToHome, type MoveHome } from './move-to-home';
import { AudiencePopover } from './audience-popover';
import { WithLine } from './with-line';
import { Switch } from './switch';
import { GroupSheet, SheetTitle } from './sheet';

/** A group I am in, with its categories and members: one row in Audience. */
export type AudienceGroup = {
  id: string;
  name: string;
  categories: GroupCategoryChip[];
  members?: GroupFace[];
};

/**
 * The Audience chip (H23, 0033): one compact chip beside the category picker in
 * the composer and in a record's header, saying where it is shared — *Only
 * me*, "<Group> · <emoji> <group category>", or *N groups*. A tap opens the sheet.
 * A joint record has no chip: it belongs to its group.
 */
export function AudienceChip({
  shared,
  groups,
  preselect,
  onChange,
  onTogether,
  locked = null,
  moveHome = null,
  invite = false,
  outline = false,
}: {
  /** Where the record is shared now: a group category per group. */
  shared: AudiencePick[];
  /** Every group I am in: a row each. */
  groups: AudienceGroup[];
  /** The category a group starts on when turned on (fallbackCategory, H75); none only for a group with no categories. */
  preselect: (groupId: string) => string | null;
  /** A group on a group category, or off (null). */
  onChange: (groupId: string, groupCategoryId: string | null) => void;
  /** With, per group that is on (0035); absent, no With line. */
  onTogether?: (groupId: string, together: PickTogether) => void;
  /** My record written in a group (0056): its group, always on, its category still picked. */
  locked?: string | null;
  /** The same record (H45): the header's `…` offers Move to Home. */
  moveHome?: MoveHome | null;
  /** A record's header (H75): shared nowhere, it reads *Only me* with a *Share* to open the sheet. */
  invite?: boolean;
  /**
   * A record's header (H80): where it is shared is membership, not a choice
   * being made, so it is an outline chip as a record's tags are — never the
   * ink fill, which says selection while it is written.
   */
  outline?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const wide = useWide();
  const trigger = useRef<HTMLButtonElement>(null);
  const on = shared.filter((pick) => groups.some((p) => p.id === pick.groupId));
  // One picker per breakpoint (H75, wide): a popover under the control on a
  // wide screen, the bottom sheet on a phone.
  const sheet = !open ? null : wide ? (
    <AudiencePopover
      trigger={trigger}
      groups={groups}
      shared={on}
      preselect={preselect}
      onChange={onChange}
      onTogether={onTogether}
      locked={locked}
      moveHome={moveHome}
      onClose={() => setOpen(false)}
    />
  ) : (
    <AudienceSheet
      groups={groups}
      shared={on}
      preselect={preselect}
      onChange={onChange}
      onTogether={onTogether}
      locked={locked}
      moveHome={moveHome}
      onClose={() => setOpen(false)}
    />
  );
  if (invite && on.length === 0 && !locked) {
    // Private said in words, and the way out of it beside them (H75).
    return (
      <>
        <span data-audience-private className="relative inline-flex shrink-0 items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 text-xs text-(--text-inactive)">
            <Lock aria-hidden size={13} className="shrink-0 text-gray-500" />
            Only me
          </span>
          <button
            ref={trigger}
            type="button"
            data-audience-chip
            aria-label="Share: Only me"
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => setOpen((was) => !was)}
            className="text-main-900 text-sm font-semibold"
          >
            Share
          </button>
          {wide ? sheet : null}
        </span>
        {wide ? null : sheet}
      </>
    );
  }
  return (
    <span className="relative inline-flex shrink-0">
      <button
        ref={trigger}
        type="button"
        data-audience-chip
        aria-label={`Audience: ${chipLabel(on, groups)}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
        // In the composer, as Share to's chip (H78m): ink when shared,
        // surface-1 when not. On a record, an outline a step lighter than
        // the hairline, surface-3 (H80): a chip, not a rule.
        data-outline={outline && on.length > 0 ? '' : undefined}
        className={
          outline && on.length > 0
            ? // The category's outline chip, exactly: one shape, one size.
              `${OUTLINE_CHIP_CLASS} hover:text-ink max-w-[12rem]`
            : `inline-flex max-w-[12rem] shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs ${
                on.length === 0
                  ? 'hover:text-ink bg-gray-100 text-(--text-inactive)'
                  : 'bg-ink text-white'
              }`
        }
      >
        <Users
          aria-hidden
          size={outline && on.length > 0 ? 10 : 12}
          className="shrink-0 opacity-70"
        />
        <span className="truncate">{chipLabel(on, groups)}</span>
      </button>
      {sheet}
    </span>
  );
}

/** "Only me", "Our Group · 🎲 Games", or "N groups". */
export function chipLabel(shared: AudiencePick[], groups: AudienceGroup[]): string {
  if (shared.length === 1) {
    const group = groups.find((p) => p.id === shared[0].groupId);
    const category = group?.categories.find((l) => l.id === shared[0].groupCategoryId);
    if (group && category)
      return `${group.name} · ${category.icon ? `${category.icon} ` : ''}${category.name}`;
  }
  return audienceLabel(
    shared.map((pick) => groups.find((p) => p.id === pick.groupId)?.name ?? 'A group'),
  );
}

/**
 * The Audience's head (H45): its title, and with Move to Home a `…` at the
 * right whose menu offers it, asking which category under the head.
 */
export function AudienceHead({ title, moveHome }: { title: ReactNode; moveHome: MoveHome | null }) {
  // Closed, open, or asking which category.
  const [menu, setMenu] = useState<'closed' | 'open' | 'moving'>('closed');
  return (
    <>
      <div className="relative flex items-start justify-between gap-4">
        {title}
        {moveHome ? (
          <button
            type="button"
            aria-label="More"
            aria-expanded={menu !== 'closed'}
            data-audience-more
            onClick={() => setMenu(menu === 'closed' ? 'open' : 'closed')}
            className="-mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-gray-500"
          >
            <MoreHorizontal aria-hidden size={18} />
          </button>
        ) : null}
        {moveHome && menu === 'open' ? (
          // In ink, the selection channel, as the card's menu.
          <ul
            role="menu"
            data-audience-menu
            className="surface bg-ink absolute top-8 right-0 z-20 flex w-64 flex-col rounded-xl py-1 text-sm text-white shadow-lg"
          >
            <li>
              <button
                type="button"
                role="menuitem"
                data-audience-move-home
                onClick={() => setMenu('moving')}
                className="flex w-full flex-col gap-0.5 px-4 py-2.5 text-left"
              >
                <span>Move to Home</span>
                <span className="text-xs text-white/70">
                  Keeps it shared here, and lets you turn this group off later.
                </span>
              </button>
            </li>
          </ul>
        ) : null}
      </div>
      {moveHome && menu === 'moving' ? (
        <div className="mb-5">
          <MoveToHome
            move={{
              ...moveHome,
              onMove: (categoryId) => {
                setMenu('closed');
                moveHome.onMove(categoryId);
              },
            }}
            onCancel={() => setMenu('closed')}
          />
        </div>
      ) : null}
    </>
  );
}

/** What every Audience picker is told: the rows, and what a change does. */
export type AudienceRowsProps = {
  groups: AudienceGroup[];
  shared: AudiencePick[];
  preselect: (groupId: string) => string | null;
  onChange: (groupId: string, groupCategoryId: string | null) => void;
  onTogether?: (groupId: string, together: PickTogether) => void;
  locked: string | null;
};

/**
 * Where a record is shared (0033): a row per group I am in, each with a
 * switch. Turned on, it is shared at once on the category it starts on, and the
 * row shows that group's category chips to change it (H75); only a group with no
 * categories waits for one, with nothing shared yet. `named`: the phone's sheet
 * says *Shared to <diary>*; the wide popover the name alone, the switch
 * saying the rest (H75, wide).
 */
export function AudienceRows({
  groups,
  shared,
  preselect,
  onChange,
  onTogether,
  locked,
  named = 'shared-to',
  face = null,
  empty = 'You are in no group yet.',
}: AudienceRowsProps & {
  /** Said when there is no row: no diary, or none matching the search. */
  empty?: string;
  named?: 'shared-to' | 'name';
  /** Each diary's monogram or photo, before its name (the popover). */
  face?: ((group: AudienceGroup) => ReactNode) | null;
}) {
  const { me } = usePeople();
  // Turned on with no chip to start on: shown on, shared only once picked.
  const [waiting, setWaiting] = useState<string[]>([]);
  const categoryOf = (groupId: string): string | null =>
    shared.find((pick) => pick.groupId === groupId)?.groupCategoryId ?? null;
  return (
    <ul className="flex flex-col">
      {groups.map((group) => {
        const category = categoryOf(group.id);
        const on = category !== null || waiting.includes(group.id);
        const name = named === 'shared-to' ? `Shared to ${group.name}` : group.name;
        return (
          <li
            key={group.id}
            data-audience-row={group.id}
            className="flex flex-col gap-3 border-b border-gray-100 py-3 last:border-b-0"
          >
            <span className="flex items-center justify-between gap-4">
              <span className="flex min-w-0 items-center gap-2">
                {face ? face(group) : null}
                <span className="flex min-w-0 flex-col">
                  <span data-audience-name className="text-ink truncate">
                    {name}
                  </span>
                  {group.id === locked ? (
                    // Written there (0056): it cannot be turned off; its category can change.
                    <span data-audience-origin className="text-xs text-gray-500">
                      Written here, always shared
                    </span>
                  ) : null}
                </span>
              </span>
              <Switch
                on={on}
                disabled={group.id === locked}
                tone="ink"
                label={`Shared to ${group.name}`}
                onChange={(next) => {
                  if (!next) {
                    setWaiting((list) => list.filter((id) => id !== group.id));
                    onChange(group.id, null);
                    return;
                  }
                  const start = preselect(group.id);
                  if (start) onChange(group.id, start);
                  else setWaiting((list) => [...list, group.id]);
                }}
              />
            </span>
            {on ? (
              <span
                data-audience-categories={group.id}
                className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1"
              >
                {/* The category row's own chips, as in Share to (H75). */}
                {group.categories.map((chip) => (
                  <CategoryChip
                    key={chip.id}
                    icon={chip.icon}
                    name={chip.name}
                    selected={chip.id === category}
                    data-audience-category={chip.id}
                    onSelect={() => {
                      setWaiting((list) => list.filter((id) => id !== group.id));
                      onChange(group.id, chip.id);
                    }}
                  />
                ))}
              </span>
            ) : null}
            {/* With, in this group (0035): once it sits on a group category. */}
            {category && onTogether ? (
              <WithLine
                groupId={group.id}
                faces={(group.members ?? []).filter((m) => m.id !== me)}
                together={shared.find((p) => p.groupId === group.id)?.together ?? NOBODY}
                onChange={(next) => onTogether(group.id, next)}
              />
            ) : null}
          </li>
        );
      })}
      {groups.length === 0 ? (
        <li data-audience-empty className="py-3 text-sm text-gray-500">
          {empty}
        </li>
      ) : null}
    </ul>
  );
}

/** The helper line, the same on both breakpoints. */
export const AUDIENCE_HELP =
  'Every note on this page follows it. With every switch off, it is yours alone.';

/**
 * Audience on a phone (0033): the bottom sheet, its title, the helper line,
 * the Diaries section (so a *Followers* row can join later without
 * reshaping it; only Diaries is built), and Done.
 */
function AudienceSheet({
  moveHome,
  onClose,
  ...rows
}: AudienceRowsProps & { moveHome: MoveHome | null; onClose: () => void }) {
  return (
    <GroupSheet label="Audience" onClose={onClose}>
      <AudienceHead title={<SheetTitle>Audience</SheetTitle>} moveHome={moveHome} />
      <p className="-mt-2 mb-5 text-sm text-gray-500">{AUDIENCE_HELP}</p>
      <section data-audience-section="Groups" className="mb-6">
        <h3 className="mb-1 text-xs text-gray-500">Groups</h3>
        <AudienceRows {...rows} />
      </section>
      {/* Each switch and chip applies as it is touched, so this only closes:
          Done, as the edit sheet's (review, 2026-10-31). */}
      <button
        type="button"
        data-audience-done
        onClick={onClose}
        className="text-ink w-full rounded-full border border-gray-200 py-2.5 text-base font-medium"
      >
        Done
      </button>
    </GroupSheet>
  );
}
