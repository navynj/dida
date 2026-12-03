'use client';

import { useState, useTransition } from 'react';

import type { MyCategory } from '@/lib/queries/profile';
import type { useOptimisticAction } from '@/lib/use-optimistic-action';

import { deleteCategory, saveCategory } from './actions';
import { EmojiInput } from './emoji-input';

/**
 * What a category gets when its author never picks a glyph. Shown as a
 * placeholder rather than typed in: a prefilled field is a choice the author
 * has to undo, and an emoji they did not pick reads as one they did.
 */
const DEFAULT_ICON = '🌊';

/**
 * A category's own controls, opened from its column header: name, icon, and
 * delete while it is still empty.
 *
 * The header's other half is a mapping dashboard — where this category flows, and
 * into which group's category. That needs groups to flow into, so it arrives with
 * P2; nothing here anticipates it.
 */
export function CategorySheet({
  category,
  apply,
  onClose,
}: {
  /** Null opens the same sheet on a category that does not exist yet. */
  category: MyCategory | null;
  /** Home's optimistic category state: with it, a new category shows at once (CLAUDE.md, the principle). */
  apply?: ReturnType<typeof useOptimisticAction<MyCategory[]>>['run'];
  onClose: () => void;
}) {
  const [name, setName] = useState(category?.name ?? '');
  const [icon, setIcon] = useState(category?.icon ?? '');
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // The category actions revalidate: the page comes back with their answer.
  function done(): void {
    onClose();
  }

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="scrim scrim-in absolute inset-0"
      />

      <section
        role="dialog"
        aria-label={category ? 'Edit this category' : 'New category'}
        className="surface sheet-rise relative flex flex-col gap-4 rounded-t-3xl bg-white px-5 pt-5"
        style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))' }}
      >
        <div className="flex items-center gap-3">
          <EmojiInput value={icon} onChange={setIcon} label="Icon" placeholder={DEFAULT_ICON} />
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-label="Category name"
            placeholder="Enter the category name"
            maxLength={24}
            className="text-ink min-w-0 flex-1 text-base outline-none placeholder:text-gray-500"
          />
        </div>

        {message ? (
          <p role="alert" className="text-sm text-gray-500">
            {message}
          </p>
        ) : null}

        <div className="flex items-center gap-3 border-t border-gray-200 pt-3">
          {category ? (
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await deleteCategory(category.id);
                  if (result.ok) done();
                  else setMessage(result.message);
                })
              }
              className="text-sm text-gray-500 disabled:opacity-50"
            >
              Delete
            </button>
          ) : null}

          <span className="flex-1" />

          <button
            type="button"
            disabled={pending || name.trim().length === 0}
            onClick={() => {
              const saved = {
                id: category?.id ?? null,
                name: name.trim(),
                icon: icon.trim() || DEFAULT_ICON,
              };
              if (apply && !category) {
                onClose();
                apply(
                  (current) => [
                    ...current,
                    {
                      id: `optimistic-${Date.now()}`,
                      user_id: '',
                      name: saved.name,
                      icon: saved.icon,
                      default_mode: 'drop',
                      position: current.length,
                      created_at: new Date().toISOString(),
                    },
                  ],
                  () => saveCategory(saved),
                );
                return;
              }
              startTransition(async () => {
                const result = await saveCategory(saved);
                if (result.ok) done();
                else setMessage(result.message);
              });
            }}
            className="bg-main-900 rounded-full px-6 py-3 text-base font-medium text-white disabled:opacity-50"
          >
            {category ? 'Save' : 'Add category'}
          </button>
        </div>
      </section>
    </div>
  );
}
