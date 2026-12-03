'use client';

import { useState } from 'react';

import { CategoryChip } from '@/components/ui/chips/category-chip';
import { Monogram } from '@/components/ui/monogram';
import { useInputSheet } from '@/features/input-sheet/sheet-provider';
import type { MyCategory } from '@/lib/queries/profile';

import { fileOnHome } from './filing-actions';
import { ownGroupColumn } from './grid';

/** How long a filing stays laid over Home before the re-read has surely landed. */
const SETTLE_MS = 2500;

/** Where a record not in my categories sits on Home, as the filing row reads it (H45). */
export type HomeFiling = {
  group: { id: string; name: string; photo: string | null };
  /** Its group category, whose emoji its mark borrows in the group's column. */
  groupCategory: { icon: string | null; name: string } | null;
  /** The category of mine I filed it in, or null: the group's column. */
  filed: string | null;
};

/**
 * Home filing (H45): the group's chip, then my categories. A category of mine files
 * the record there on my Home; the group's chip takes it back to the group's
 * column. No confirm and nothing to save: it moves at once, and the other
 * chip moves it back. Nothing about the record changes, and no one else
 * sees it.
 */
export function FilingChips({
  pageId,
  title,
  icon,
  filing,
  categories,
}: {
  pageId: string;
  /** The record's title and icon, as Home draws it while the filing lands. */
  title: string;
  icon: string | null;
  filing: HomeFiling;
  categories: Pick<MyCategory, 'id' | 'name' | 'icon'>[];
}) {
  const { markEdited, clearEdited, dropFailed } = useInputSheet();
  const [filed, setFiled] = useState(filing.filed);

  function file(categoryId: string | null): void {
    if (categoryId === filed) return;
    const was = filed;
    setFiled(categoryId);
    const category = categoryId ? categories.find((c) => c.id === categoryId) : null;
    // Shown at once (CLAUDE.md, the principle); a refusal takes it back.
    markEdited(pageId, {
      title,
      icon,
      homeColumn: categoryId
        ? {
            column: categoryId,
            category: category ? { icon: category.icon, name: category.name } : null,
          }
        : {
            column: ownGroupColumn(filing.group.id),
            category: filing.groupCategory
              ? { icon: filing.groupCategory.icon, name: filing.group.name }
              : null,
          },
    });
    fileOnHome(pageId, categoryId)
      .then((done) => {
        if (!done.ok) {
          setFiled(was);
          clearEdited(pageId);
          dropFailed(done.message);
          return;
        }
        // fileOnHome revalidates: the page came back with its answer.
        window.setTimeout(() => clearEdited(pageId), SETTLE_MS);
      })
      .catch(() => {
        setFiled(was);
        clearEdited(pageId);
        dropFailed('That did not go through. Try again.');
      });
  }

  return (
    <div
      role="group"
      aria-label="Where it shows on Home"
      data-filing-chips
      className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1"
    >
      <button
        type="button"
        aria-pressed={filed === null}
        data-filing-group={filing.group.id}
        onClick={() => file(null)}
        // Selection is ink (H20f), as a category chip's.
        className={`flex shrink-0 items-center gap-1 rounded-full py-1 pr-2.5 pl-1.5 text-xs transition-colors ${
          filed === null
            ? 'bg-(--accent-fill) text-(--accent-contrast)'
            : 'hover:text-ink bg-gray-100 text-(--text-inactive)'
        }`}
      >
        <Monogram name={filing.group.name} size="chip" photo={filing.group.photo} />
        {filing.group.name}
      </button>
      {categories.map((category) => (
        <span key={category.id} data-filing-category={category.id} className="contents">
          <CategoryChip
            icon={category.icon}
            name={category.name}
            selected={category.id === filed}
            onSelect={() => file(category.id)}
          />
        </span>
      ))}
    </div>
  );
}
