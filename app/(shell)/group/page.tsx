import { redirect } from 'next/navigation';

import { GroupIndex } from '@/features/group/group-index';
import { getMyProfile } from '@/lib/queries/profile';
import { createClient } from '@/lib/supabase/server';

/** The Group tab (H23): which group opens is the device's to say, so the page asks it. */
export default async function GroupTab() {
  const supabase = await createClient();
  const profile = await getMyProfile(supabase);
  if (!profile) redirect('/sign-in');
  const { data, error } = await supabase
    .from('group_members')
    .select('group_id')
    .eq('user_id', profile.id)
    .is('left_at', null)
    .order('joined_at', { ascending: false });
  if (error) throw error;
  return <GroupIndex groupIds={data.map((row) => row.group_id)} />;
}
