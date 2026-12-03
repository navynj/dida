import { HomePage } from '@/features/page/home-page';
import { PageModal } from '@/features/page/page-modal';
import { idFromUrl } from '@/lib/routes';

/** A page opened from inside the app: its sheet over the current screen; back closes it (review). */
export default async function PageSheet({ params }: PageProps<'/page/[id]'>) {
  const id = idFromUrl((await params).id);
  return (
    <PageModal closeTo={null}>
      <HomePage id={id} />
    </PageModal>
  );
}
