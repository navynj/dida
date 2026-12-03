'use client';

import { useState } from 'react';

import { CategoryChips } from '@/features/input-sheet/category-chips';
import { saveCategory } from '@/features/categories/actions';
import { EmojiInput } from '@/features/categories/emoji-input';
import type { MyCategory } from '@/lib/queries/profile';

export type MoveHome = {
  /** My categories, to move it into. */
  categories: Pick<MyCategory, 'id' | 'name' | 'icon'>[];
  /** Where I filed it on Home, if anywhere: the chip it starts on. */
  filed?: string | null;
  /** It becomes a record of this category of mine, every group kept. */
  onMove: (categoryId: string) => void;
};

/**
 * Move to Home (H45), from the Audience sheet's `…`: "Keep it in which of
 * your categories?" — a category of mine, or a new one. Saving makes my record
 * written in a group a record of that category; every group keeps it as it is,
 * and its origin's switch unlocks. Cancel changes nothing.
 */
export function MoveToHome({ move, onCancel }: { move: MoveHome; onCancel: () => void }) {
  const [categoryId, setCategoryId] = useState<string | null>(move.filed ?? null);
  const [making, setMaking] = useState(false);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const ready = making ? name.trim() !== '' && icon.trim() !== '' : categoryId !== null;

  async function keep(): Promise<void> {
    if (!making) {
      if (categoryId) move.onMove(categoryId);
      return;
    }
    setSaving(true);
    const made = await saveCategory({ id: null, name: name.trim(), icon: icon.trim() });
    setSaving(false);
    if (!made.ok || !made.id) {
      setMessage(made.ok ? 'That category didn’t save. Try again.' : made.message);
      return;
    }
    move.onMove(made.id);
  }

  return (
    <div
      role="alertdialog"
      aria-label="Keep it in which of your categories?"
      data-move-to-home
      className="flex flex-col gap-3 rounded-2xl bg-gray-100 p-4"
    >
      <p className="text-ink text-sm font-semibold">Keep it in which of your categories?</p>
      <p className="-mt-2 text-xs text-gray-500">
        It stays shared everywhere it is now, and becomes a record of that category.
      </p>
      {making ? (
        <div className="flex items-center gap-2">
          <EmojiInput value={icon} onChange={setIcon} label="New category icon" placeholder="🙂" />
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={24}
            aria-label="New category name"
            data-move-new-category-name
            placeholder="Category name"
            className="text-ink min-w-0 flex-1 rounded-xl bg-white px-3 py-2 text-sm outline-none"
          />
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <CategoryChips
            categories={move.categories}
            selectedId={categoryId}
            onSelect={setCategoryId}
            surface="white"
          />
          <button
            type="button"
            data-move-new-category
            onClick={() => setMaking(true)}
            className="h-9 shrink-0 text-sm text-gray-500"
          >
            + New category
          </button>
        </div>
      )}
      {message ? (
        <p role="alert" className="text-xs text-gray-500">
          {message}
        </p>
      ) : null}
      <div className="flex gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="text-ink flex-1 rounded-full border border-gray-200 bg-white py-2 text-sm font-medium"
        >
          Cancel
        </button>
        <button
          type="button"
          data-move-to-home-go
          disabled={!ready || saving}
          onClick={() => void keep()}
          className="bg-main-900 flex-1 rounded-full py-2 text-sm font-semibold text-white disabled:opacity-40"
        >
          Move to Home
        </button>
      </div>
    </div>
  );
}
