import { redirect } from 'next/navigation';

import { CreateFlow } from '@/features/group/create-flow';
import { getMyProfile } from '@/lib/queries/profile';
import { createClient } from '@/lib/supabase/server';

/** "Open a new Group" (H23; 1c): a white page above the water. */
export default async function NewGroupPage() {
  const supabase = await createClient();
  const profile = await getMyProfile(supabase);
  if (!profile) redirect('/sign-in');
  return <CreateFlow />;
}
