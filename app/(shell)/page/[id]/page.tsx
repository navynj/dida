import { HomeScreen } from '@/features/home/home-screen';
import { HomePage } from '@/features/page/home-page';
import { PageModal } from '@/features/page/page-modal';
import { idFromUrl } from '@/lib/routes';

/**
 * A page's own URL, visited directly (a shared link, a reload): its sheet
 * over Home, with the post on top of the stack; closing it leaves Home. From
 * inside the app the same URL opens as a sheet over the current screen
 * instead (@modal/(.)page).
 */
export default async function PageRoute({ params }: PageProps<'/page/[id]'>) {
  const id = idFromUrl((await params).id);
  return (
    <>
      <HomeScreen top={id} />
      <PageModal closeTo={`/?top=${id}`}>
        <HomePage id={id} />
      </PageModal>
    </>
  );
}
