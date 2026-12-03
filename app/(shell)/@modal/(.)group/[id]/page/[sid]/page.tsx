import { GroupPage } from '@/features/group/group-page';
import { PageModal } from '@/features/page/page-modal';
import { idFromUrl } from '@/lib/routes';

/** A group's page opened from inside the app: its sheet over the current screen (review). */
export default async function GroupPageSheet({
  params,
  searchParams,
}: PageProps<'/group/[id]/page/[sid]'>) {
  const { id: groupParam, sid: pageParam } = await params;
  const id = idFromUrl(groupParam);
  const sid = idFromUrl(pageParam);
  // `?write=1`: opened to add my side, the next block's editor already up (Board view).
  const { write } = await searchParams;
  return (
    <PageModal closeTo={null}>
      <GroupPage id={id} sid={sid} writing={write === '1'} />
    </PageModal>
  );
}
