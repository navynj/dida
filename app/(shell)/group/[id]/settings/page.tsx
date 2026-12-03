import { redirect } from 'next/navigation';
import { idFromUrl, groupPath } from '@/lib/routes';

/** Group settings are a sheet over the group now (0059): an old link opens it there. */
export default async function GroupSettingsPage({ params }: PageProps<'/group/[id]/settings'>) {
  const { id } = await params;
  redirect(`${groupPath(idFromUrl(id))}?settings=group`);
}
