import { GroupScreen } from '@/features/group/group-screen';
import { idFromUrl } from '@/lib/routes';

/** A group's home (H23); the screen itself is GroupScreen, which a group page's URL also draws under its sheet. */
export default async function GroupPage({ params, searchParams }: PageProps<'/group/[id]'>) {
  const id = idFromUrl((await params).id);
  const { top, view, welcome } = await searchParams;
  return (
    <GroupScreen
      id={id}
      top={typeof top === 'string' ? top : undefined}
      view={typeof view === 'string' ? view : undefined}
      welcome={welcome !== undefined}
    />
  );
}
