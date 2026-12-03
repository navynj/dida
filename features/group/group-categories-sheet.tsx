'use client';

import { CategoryRows } from '@/features/categories/category-rows';
import type { GroupCategory } from '@/lib/queries/groups';
import { useOptimisticAction } from '@/lib/use-optimistic-action';

import { reorderGroupCategories, saveGroupCategory } from './actions';

/**
 * The group's categories, in the settings sheet's Group tab: Home's category rows
 * (H42b) — add, rename, emoji, a line of description, drag to reorder —
 * each any current member's, as renaming is (H23). No Delete: deleting a
 * group category waits for roles. Each change is saved as it is made.
 */
export function GroupCategoriesSheet({
  groupId,
  categories,
}: {
  groupId: string;
  categories: GroupCategory[];
}) {
  const shown = useOptimisticAction(categories);
  return (
    <div data-group-categories-editor>
      <CategoryRows
        categories={shown.value}
        apply={shown.run}
        message={shown.message}
        save={({ id, name, icon, description }) =>
          saveGroupCategory({ id, groupId, name, icon: icon || null, description })
        }
        reorder={(ids) => reorderGroupCategories(groupId, ids)}
        draft={(category, position) => ({
          id: category.id,
          group_id: groupId,
          name: category.name,
          icon: category.icon || null,
          description: category.description,
          position,
        })}
        iconRequired={false}
        describe
        maxName={40}
      />
    </div>
  );
}
