'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

import { CategoryChip } from '@/components/ui/chips/category-chip';
import { Monogram } from '@/components/ui/monogram';
import type { AudiencePick } from '@/features/group/audience';
import type { AudienceGroup } from '@/features/group/audience-sheet';
import { useStripGroups } from '@/features/group/activity';

import { ShareCategoryPicker } from './share-category-picker';

/** What the Share to controls are told, wherever they are drawn (H75). */
export type ShareProps = {
  groups: AudienceGroup[];
  shared: AudiencePick[];
  /** The category a group starts on when turned on (fallbackCategory), or none. */
  startCategory: (groupId: string) => string | null;
  /** A group turned on, on its starting category, or off (null). */
  onTurn: (groupId: string, groupCategoryId: string | null) => void;
  /** A category picked by hand in the group's category picker. */
  onPick: (groupId: string, groupCategoryId: string) => void;
};

/** The category a group is shared on, or none while it is off. */
export function categoryOf(shared: AudiencePick[], groupId: string): string | null {
  return shared.find((pick) => pick.groupId === groupId)?.groupCategoryId ?? null;
}

/**
 * One group's toggle chip (H75): its photo or monogram and its name, in the
 * grey fill while off. Turned on it is ink and carries its category as the category
 * row's own chip with a chevron: the name and face toggle the group, the category
 * chip only asks for that group's categories (`onChoose`).
 */
export function ShareGroupChip({
  group,
  categoryId,
  start,
  photo,
  choosing,
  onTurn,
  onChoose,
  plus = false,
  compact = false,
}: {
  group: AudienceGroup;
  categoryId: string | null;
  start: string | null;
  photo: string | null;
  /** Its categories are open. */
  choosing: boolean;
  onTurn: (groupCategoryId: string | null) => void;
  onChoose: () => void;
  /** Off, it reads as the card's other offers: "+ name" (the draft card's line, H80). */
  plus?: boolean;
  /** On, its name and the small chevron alone, the category's name left to the picker (a full line, H80). */
  compact?: boolean;
}) {
  const category = group.categories.find((l) => l.id === categoryId);
  const face = <Monogram name={group.name} size="chip" photo={photo} />;
  if (!category) {
    return (
      <button
        type="button"
        data-share-group={group.id}
        aria-pressed={false}
        disabled={!start}
        onClick={() => onTurn(start)}
        className="hover:text-ink inline-flex max-w-[14rem] shrink-0 items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 text-xs text-(--text-inactive) disabled:opacity-40"
      >
        {plus ? <span aria-hidden>+</span> : null}
        {face}
        <span className="truncate">{group.name}</span>
      </button>
    );
  }
  return (
    <span
      data-share-group={group.id}
      data-on=""
      className={`bg-ink inline-flex max-w-[18rem] shrink-0 items-center gap-1 rounded-full text-xs text-white ${
        compact ? 'pr-1.5' : 'pr-1'
      }`}
    >
      <button
        type="button"
        aria-pressed
        aria-label={`Stop sharing to ${group.name}`}
        onClick={() => onTurn(null)}
        className="inline-flex min-w-0 items-center gap-1 py-1 pl-2.5"
      >
        {face}
        <span className="truncate">{group.name}</span>
      </button>
      {compact ? (
        <button
          type="button"
          data-share-category={category.id}
          aria-haspopup="dialog"
          aria-expanded={choosing}
          aria-label={`Category in ${group.name}: ${category.name}. Change it`}
          onClick={onChoose}
          className="-my-0.5 rounded-full p-0.5"
        >
          <ChevronDown aria-hidden size={12} className="opacity-80" />
        </button>
      ) : (
        <CategoryChip
          icon={category.icon}
          name={category.name}
          selected
          onInk
          data-share-category={category.id}
          aria-haspopup="dialog"
          aria-expanded={choosing}
          aria-label={`Category in ${group.name}: ${category.name}. Change it`}
          onSelect={onChoose}
          trailing={<ChevronDown aria-hidden size={12} className="-mr-0.5 opacity-80" />}
          className="min-w-0"
        />
      )}
    </span>
  );
}

/**
 * Where a record from Home goes, said while it is written (H75, revising
 * H45(b)): a toggle chip per group I am in, every one off, so *Only you can
 * see this* reads under the row until one is turned on. A group turned on is
 * on a category at once — sharing never waits on a category. Selection is the ink
 * fill (H20f). The post sheet's row; the draft card says it in one summary
 * row that opens a picker (`DraftShare`, H80).
 */
export function ShareToRow({ groups, shared, startCategory, onTurn, onPick }: ShareProps) {
  // The group whose categories are open, to change its category.
  const [choosing, setChoosing] = useState<string | null>(null);
  const photos = useStripGroups();
  if (groups.length === 0) return null;
  const open = groups.find((p) => p.id === choosing && categoryOf(shared, p.id));
  return (
    <div data-share-to className="relative flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-gray-500">Share to</span>
        {groups.map((group) => (
          <ShareGroupChip
            key={group.id}
            group={group}
            categoryId={categoryOf(shared, group.id)}
            start={startCategory(group.id)}
            photo={photos.find((p) => p.id === group.id)?.photo ?? null}
            choosing={choosing === group.id}
            onTurn={(groupCategoryId) => {
              if (!groupCategoryId) setChoosing(null);
              onTurn(group.id, groupCategoryId);
            }}
            onChoose={() => setChoosing(choosing === group.id ? null : group.id)}
          />
        ))}
      </div>
      {open ? (
        <ShareCategoryPicker
          group={open}
          current={categoryOf(shared, open.id)}
          onPick={(categoryId) => onPick(open.id, categoryId)}
          onClose={() => setChoosing(null)}
        />
      ) : null}
      {shared.length === 0 ? (
        <p className="text-xs">
          <span data-share-private className="text-xs text-gray-500">
            Only you can see this
          </span>
        </p>
      ) : null}
    </div>
  );
}
