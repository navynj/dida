'use client';

import { useEffect, useRef } from 'react';

import { CategoryChip } from '@/components/ui/chips/category-chip';
import { GroupSheet, SheetTitle } from '@/features/group/sheet';
import type { AudienceGroup } from '@/features/group/audience-sheet';
import { useWide } from '@/components/ui/use-wide';

/**
 * One group's categories, to move a record shared there to another (H75): the
 * category row's own chips, the current one selected. A small popover under
 * Share to on a wide screen; a bottom sheet on a phone. Picking one closes it.
 */
export function ShareCategoryPicker({
  group,
  current,
  onPick,
  onClose,
}: {
  group: AudienceGroup;
  current: string | null;
  onPick: (categoryId: string) => void;
  onClose: () => void;
}) {
  const wide = useWide();
  const chips = (
    <div
      data-share-categories={group.id}
      role="group"
      aria-label={`Category in ${group.name}`}
      className="flex flex-wrap gap-1.5"
    >
      {group.categories.map((category) => (
        <CategoryChip
          key={category.id}
          icon={category.icon}
          name={category.name}
          selected={category.id === current}
          onSelect={() => {
            onPick(category.id);
            onClose();
          }}
        />
      ))}
    </div>
  );
  if (!wide) {
    return (
      <GroupSheet label={`Category in ${group.name}`} onClose={onClose}>
        <SheetTitle>Category in {group.name}</SheetTitle>
        <div className="pb-8">{chips}</div>
      </GroupSheet>
    );
  }
  return <Popover onClose={onClose}>{chips}</Popover>;
}

function Popover({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  // Closed by a press outside it, or Escape; the press on its own chip
  // toggles it in the row.
  useEffect(() => {
    const onDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (box.current?.contains(target) || target?.closest('[data-share-category]')) return;
      onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Only the popover: the sheet under it stays open.
      event.stopPropagation();
      onClose();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [onClose]);
  return (
    <div
      ref={box}
      data-share-category-popover
      className="surface absolute top-full left-0 z-30 mt-2 max-w-sm rounded-2xl bg-white p-3 shadow-lg"
    >
      {children}
    </div>
  );
}
