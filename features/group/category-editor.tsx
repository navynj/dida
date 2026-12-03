'use client';

import { useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';

import { EmojiInput } from '@/features/categories/emoji-input';

/** A group category before the group exists: keyed in the browser. */
export type DraftCategory = {
  key: string;
  name: string;
  icon: string | null;
  description: string | null;
};

/**
 * The categories a new group starts with (2026-10-28): drafts like any other, to
 * rename, re-emoji, move or remove before the group opens. Fixed keys, so the
 * server's render and the browser's agree.
 */
export const GROUP_CATEGORY_PRESET: DraftCategory[] = [
  { key: 'preset-day', icon: '☀️', name: 'Day', description: null },
  { key: 'preset-food', icon: '🍽️', name: 'Food', description: null },
  { key: 'preset-place', icon: '📍', name: 'Place', description: null },
  { key: 'preset-music', icon: '🎧', name: 'Music', description: null },
  { key: 'preset-others', icon: '👀', name: 'Others', description: null },
];

/**
 * The group's categories on the create screen (1c): each a quiet chip with its
 * emoji and name — tap to edit, move or remove — and a dashed `+ Add category`.
 * Editing opens one inline row: the emoji (one grapheme, as everywhere), the
 * name, and an optional line of description (80 characters at most) shown
 * under the category in the group. `Delete all categories` clears the list to start
 * from scratch; nothing is saved yet, so it asks nothing and offers Undo.
 */
export function CategoryEditor({
  categories,
  onChange,
}: {
  categories: DraftCategory[];
  onChange: (categories: DraftCategory[]) => void;
}) {
  const [editing, setEditing] = useState<string | 'new' | null>(
    categories.length === 0 ? 'new' : null,
  );
  // The list before `Delete all categories`, while Undo can still bring it back.
  const [cleared, setCleared] = useState<DraftCategory[] | null>(null);
  const current = categories.find((category) => category.key === editing) ?? null;
  const at = current ? categories.indexOf(current) : -1;

  const change = (next: DraftCategory[]): void => {
    setCleared(null);
    onChange(next);
  };
  const clearAll = (): void => {
    setCleared(categories);
    onChange([]);
    setEditing('new');
  };
  const undo = (): void => {
    if (!cleared) return;
    onChange(cleared);
    setCleared(null);
    setEditing(null);
  };
  const move = (by: -1 | 1): void => {
    if (!current) return;
    const next = categories.filter((l) => l !== current);
    next.splice(at + by, 0, current);
    change(next);
  };

  return (
    <div className="mt-3 flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {categories.map((category) => (
          <button
            key={category.key}
            type="button"
            data-draft-category={category.key}
            onClick={() => setEditing(category.key)}
            className={`text-main-900 flex h-12 items-center gap-1.5 rounded-2xl bg-gray-100 px-4 text-sm font-semibold ${
              editing === category.key ? 'ring-main-900 ring-2' : ''
            }`}
          >
            {category.icon ? <span aria-hidden>{category.icon}</span> : null}
            {category.name}
          </button>
        ))}
        {editing === 'new' ? null : (
          <button
            type="button"
            data-add-category
            onClick={() => setEditing('new')}
            className="h-12 rounded-2xl border border-dashed border-gray-200 px-5 text-sm text-gray-500"
          >
            + Add category
          </button>
        )}
      </div>

      {editing !== null ? (
        <CategoryForm
          key={editing}
          category={current}
          onCancel={categories.length === 0 ? null : () => setEditing(null)}
          onRemove={
            current
              ? () => (change(categories.filter((l) => l !== current)), setEditing(null))
              : null
          }
          onMove={
            current && categories.length > 1 ? { at, last: categories.length - 1, move } : null
          }
          onSave={(saved) => {
            change(
              current
                ? categories.map((l) => (l === current ? { ...saved, key: current.key } : l))
                : [...categories, { ...saved, key: crypto.randomUUID() }],
            );
            setEditing(null);
          }}
        />
      ) : null}

      {categories.length > 0 ? (
        <button
          type="button"
          data-clear-categories
          onClick={clearAll}
          className="self-start text-sm text-gray-500"
        >
          Delete all categories
        </button>
      ) : cleared ? (
        <button
          type="button"
          data-undo-clear-categories
          onClick={undo}
          className="text-main-900 self-start text-sm font-semibold"
        >
          Undo
        </button>
      ) : null}
    </div>
  );
}

function CategoryForm({
  category,
  onCancel,
  onRemove,
  onMove,
  onSave,
}: {
  category: DraftCategory | null;
  onCancel: (() => void) | null;
  onRemove: (() => void) | null;
  /** The open category's place in the list, to step it earlier or later; null when it cannot move. */
  onMove: { at: number; last: number; move: (by: -1 | 1) => void } | null;
  onSave: (category: Omit<DraftCategory, 'key'>) => void;
}) {
  const [icon, setIcon] = useState(category?.icon ?? '');
  const [name, setName] = useState(category?.name ?? '');
  const [description, setDescription] = useState(category?.description ?? '');
  const save = (): void => {
    if (!name.trim()) return;
    onSave({ icon: icon || null, name: name.trim(), description: description.trim() || null });
  };
  return (
    <div data-category-form className="flex flex-col gap-3 rounded-2xl border border-gray-200 p-4">
      <div className="flex items-center gap-3">
        <EmojiInput value={icon} onChange={setIcon} label="Category emoji" placeholder="🙂" />
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) save();
          }}
          maxLength={40}
          aria-label="Category name"
          placeholder="Category name"
          className="text-ink h-12 min-w-0 flex-1 rounded-xl border border-gray-200 px-3 outline-none"
        />
      </div>
      <input
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        maxLength={80}
        aria-label="Category description"
        placeholder="A line about this category (optional)"
        className="text-ink h-11 rounded-xl border border-gray-200 px-3 text-sm outline-none"
      />
      <div className="flex items-center justify-between text-sm">
        <span className="flex items-center gap-4">
          {onRemove ? (
            <button type="button" onClick={onRemove} className="text-gray-500">
              Remove
            </button>
          ) : null}
          {onMove ? (
            <span className="text-main-900 flex gap-1">
              <button
                type="button"
                aria-label="Move earlier"
                data-move-category="earlier"
                disabled={onMove.at <= 0}
                onClick={() => onMove.move(-1)}
                className="flex h-8 w-8 items-center justify-center disabled:opacity-20"
              >
                <ArrowLeft aria-hidden size={16} />
              </button>
              <button
                type="button"
                aria-label="Move later"
                data-move-category="later"
                disabled={onMove.at >= onMove.last}
                onClick={() => onMove.move(1)}
                className="flex h-8 w-8 items-center justify-center disabled:opacity-20"
              >
                <ArrowRight aria-hidden size={16} />
              </button>
            </span>
          ) : null}
        </span>
        <span className="flex gap-4">
          {onCancel ? (
            <button type="button" onClick={onCancel} className="text-gray-500">
              Cancel
            </button>
          ) : null}
          <button
            type="button"
            data-save-category
            disabled={!name.trim()}
            onClick={save}
            className="text-main-900 font-semibold disabled:opacity-40"
          >
            {category ? 'Save' : 'Add'}
          </button>
        </span>
      </div>
    </div>
  );
}
