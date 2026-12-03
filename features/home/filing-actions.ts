'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { createClient } from '@/lib/supabase/server';
import { getAuthUser } from '@/lib/queries/profile';

/**
 * Home filing (H45, 0060): where a record that is not in one of my categories
 * shows on my Home — one of my categories, or back to its group's column (null).
 * Display only and mine alone: nothing about the record, its groups or its
 * audience changes, and no one else reads it.
 */
export async function fileOnHome(
  pageId: string,
  categoryId: string | null,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const parsed = z
    .object({ pageId: z.uuid(), categoryId: z.uuid().nullable() })
    .safeParse({ pageId, categoryId });
  if (!parsed.success) return { ok: false, message: 'That didn’t save. Try again.' };
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) return { ok: false, message: 'Sign in again to change this.' };

  // Moved among my categories, else filed anew: an upsert would write every
  // column, and only the category is mine to update (0060).
  let error: { message: string } | null = null;
  if (categoryId) {
    const moved = await supabase
      .from('home_filing')
      .update({ my_category_id: categoryId })
      .eq('user_id', user.id)
      .eq('page_id', pageId)
      .select('page_id');
    error = moved.error;
    if (!error && (moved.data ?? []).length === 0) {
      ({ error } = await supabase
        .from('home_filing')
        .insert({ user_id: user.id, page_id: pageId, my_category_id: categoryId }));
    }
  } else {
    ({ error } = await supabase
      .from('home_filing')
      .delete()
      .eq('user_id', user.id)
      .eq('page_id', pageId));
  }
  if (error) return { ok: false, message: 'That didn’t save. Try again.' };
  revalidatePath('/');
  revalidatePath('/category/[id]', 'page');
  return { ok: true };
}
