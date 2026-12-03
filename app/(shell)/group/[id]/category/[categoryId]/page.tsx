import { notFound, redirect } from 'next/navigation';

import { CategoryPage } from '@/features/categories/category-page';
import { groupScopeOf } from '@/features/group/compose-scope';
import { groupCards } from '@/features/group/group-cards';
import { getMyProfile } from '@/lib/queries/profile';
import { getGroupView } from '@/lib/queries/groups';
import { idFromUrl } from '@/lib/routes';
import { createClient } from '@/lib/supabase/server';
import { GroupEditScope } from '@/features/group/edit-scope';

/**
 * A group category's page (review): opened from its header on the group's grid,
 * as a category's is on Home. Its posts are the ones whose mark sits in its
 * column in the Category view — placed posts and joint pages alike, each with
 * its author. RLS decides whether the group exists for this viewer.
 */
export default async function GroupCategoryRoute({
  params,
  searchParams,
}: PageProps<'/group/[id]/category/[categoryId]'>) {
  const supabase = await createClient();
  const profile = await getMyProfile(supabase);
  if (!profile) redirect('/sign-in');

  const { id: groupParam, categoryId: categoryParam } = await params;
  const id = idFromUrl(groupParam);
  const categoryId = idFromUrl(categoryParam);
  const top = (await searchParams).top;
  const view = await getGroupView(supabase, id, profile.id);
  const category = view?.categories.find((l) => l.id === categoryId);
  if (!view || !category) notFound();

  const cards = groupCards(view, 'category', profile.id, profile.timezone).filter(
    (card) => card.column === categoryId,
  );

  return (
    <main className="water-ground flex h-dvh min-h-0 flex-col">
      <GroupEditScope scope={groupScopeOf(view)}>
        <CategoryPage
          category={{
            id: category.id,
            name: category.name,
            icon: category.icon,
            description: category.description,
          }}
          cards={cards}
          categories={view.categories.map((l) => ({ id: l.id, name: l.name, icon: l.icon }))}
          topParam={typeof top === 'string' ? top : null}
          group={groupScopeOf(view)}
        />
      </GroupEditScope>
    </main>
  );
}
