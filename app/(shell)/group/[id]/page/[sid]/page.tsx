import { GroupScreen } from '@/features/group/group-screen';
import { GroupPage } from '@/features/group/group-page';
import { PageModal } from '@/features/page/page-modal';
import { idFromUrl, groupPath } from '@/lib/routes';

/**
 * A group's page, visited directly: its sheet over that group, with the post
 * on top of the stack; closing it leaves the group. From inside the app the
 * same URL opens as a sheet over the current screen (@modal/(.)group).
 */
export default async function GroupPageRoute({
  params,
  searchParams,
}: PageProps<'/group/[id]/page/[sid]'>) {
  const { id: groupParam, sid: pageParam } = await params;
  const id = idFromUrl(groupParam);
  const sid = idFromUrl(pageParam);
  // `?write=1`: opened to add my side, the next block's editor already up (Board view).
  const { write } = await searchParams;
  return (
    <>
      <GroupScreen id={id} top={sid} />
      <PageModal closeTo={`${groupPath(id)}?top=${sid}`}>
        <GroupPage id={id} sid={sid} writing={write === '1'} />
      </PageModal>
    </>
  );
}
