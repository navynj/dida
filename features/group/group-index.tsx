'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { GroundFoot } from '@/features/home/ground-foot';
import { useInputSheet } from '@/features/input-sheet/sheet-provider';
import { groupPath } from '@/lib/routes';

import { lastGroup } from './remembered';

/**
 * The Group tab (H23): my most recently viewed group on this device, else the
 * group I joined last. Only with no group at all is there a page here — the
 * invitation to open one.
 */
export function GroupIndex({ groupIds }: { groupIds: string[] }) {
  const router = useRouter();
  const { openSheet } = useInputSheet();
  useEffect(() => {
    if (groupIds.length === 0) return;
    const remembered = lastGroup();
    router.replace(
      groupPath(remembered && groupIds.includes(remembered) ? remembered : groupIds[0]),
    );
  }, [groupIds, router]);

  return (
    <main className="water-ground flex h-dvh min-h-0 flex-col lg:flex-row">
      <div
        className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        {groupIds.length === 0 ? (
          <div data-no-group className="flex flex-1 flex-col justify-center gap-6 px-8 text-white">
            <h1 className="text-3xl/tight font-semibold">No group yet</h1>
            <p className="text-sm/relaxed text-white/80">
              A group is a space for the people you keep records with. Only the categories you
              connect flow into it; everything else stays yours.
            </p>
            <Link
              href="/group/new"
              data-open-new-group
              className="text-main-900 flex h-14 items-center justify-center rounded-full bg-white font-semibold"
            >
              New group diary
            </Link>
          </div>
        ) : (
          <div className="flex-1" />
        )}
        <GroundFoot here="group" onCompose={() => openSheet()} />
      </div>
      <GroundFoot slot="wide" here="group" onCompose={() => openSheet()} />
    </main>
  );
}
