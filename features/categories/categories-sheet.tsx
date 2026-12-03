'use client';

import type { MyCategory } from '@/lib/queries/profile';
import type { useOptimisticAction } from '@/lib/use-optimistic-action';

import { deleteCategory, reorderCategories, saveCategory } from './actions';
import { CategoryRows } from './category-rows';

/**
 * My categories, in the settings sheet's Home tab (0059): the category rows (H42b)
 * over Home's optimistic category state, each change saved as it is made. A
 * category with records refuses deletion and says so (H19).
 */
export function CategoriesSheet({
  categories,
  apply,
  message,
}: {
  categories: MyCategory[];
  apply: ReturnType<typeof useOptimisticAction<MyCategory[]>>['run'];
  /** The last refusal, from Home's optimistic category state. */
  message?: string | null;
}) {
  return (
    <CategoryRows
      categories={categories}
      apply={apply}
      message={message}
      save={({ id, name, icon }) => saveCategory({ id, name, icon })}
      reorder={reorderCategories}
      remove={deleteCategory}
      draft={(category, position) => ({
        id: category.id,
        user_id: '',
        name: category.name,
        icon: category.icon,
        default_mode: 'drop' as const,
        position,
        created_at: new Date().toISOString(),
      })}
      iconRequired
      maxName={24}
    />
  );
}
