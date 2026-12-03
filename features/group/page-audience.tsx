'use client';

import { useOptimistic, useState, useTransition } from 'react';

import { useToast } from '@/components/ui/toast';
import { useOptimisticAction } from '@/lib/use-optimistic-action';

import { moveToHome, setPlacement, setPlacementTogether } from './actions';
import { useShellData } from '@/features/home/shell-data';

import { fallbackCategory, withPick, withTogether, type AudiencePick } from './audience';
import { AudienceChip, type AudienceGroup } from './audience-sheet';
import type { MoveHome } from './move-to-home';

/**
 * A record's Audience chip on its own page (H23, 0033): the groups it is
 * shared to, each on a group category, switched in place. Each change shows at
 * once and the placement follows behind it; a refusal takes it back and
 * says why. A pick is remembered on this device for my category and that group.
 * My record written in a group keeps that group on (0056) until Move to Home
 * (H45), which keeps every group and unlocks it.
 */
export function PageAudience({
  pageId,
  myCategoryId,
  shared,
  groups,
  locked = null,
  moveHome = null,
  onMoved,
  invite = false,
}: {
  pageId: string;
  /** The record's category: what my last pick is kept by. */
  myCategoryId: string | null;
  shared: AudiencePick[];
  groups: AudienceGroup[];
  /** My record written in a group (0056): its group, always on. */
  locked?: string | null;
  /** The same record (H45): my categories, and where I filed it, for Move to Home. */
  moveHome?: Omit<MoveHome, 'onMove'> | null;
  /** Moved to Home: the record is a Home record now, so a sheet holding it closes. */
  onMoved?: () => void;
  /** On the record's header: shared nowhere reads *Only me · Share* (H75). */
  invite?: boolean;
}) {
  const audience = useOptimisticAction(shared);
  const { categories } = useShellData();
  const toast = useToast();
  const [message, setMessage] = useState<string | null>(null);
  // Moved to Home (H45): the origin unlocks at once; every group stays as it is.
  const [moved, setMoved] = useOptimistic(false);
  const [, startMove] = useTransition();
  return (
    <span className="flex flex-col items-end gap-1">
      <AudienceChip
        shared={audience.value}
        groups={groups}
        invite={invite}
        // A record's own chip says where it is, an outline (H80).
        outline
        locked={moved ? null : locked}
        moveHome={
          moveHome && !moved
            ? {
                ...moveHome,
                onMove: (categoryId) =>
                  startMove(async () => {
                    setMoved(true);
                    const done = await moveToHome(pageId, categoryId);
                    if (!done.ok) {
                      setMessage(done.message);
                      return;
                    }
                    toast.show('Moved to Home');
                    onMoved?.();
                  }),
              }
            : null
        }
        // Shared the moment a group is turned on, on a category it names (H75).
        preselect={(groupId) =>
          fallbackCategory(
            categories.find((c) => c.id === myCategoryId)?.name ?? null,
            groups.find((p) => p.id === groupId)?.categories ?? [],
          )
        }
        onChange={(groupId, groupCategoryId) => {
          audience.run(
            (current) => withPick(current, groupId, groupCategoryId),
            () => setPlacement(pageId, groupId, groupCategoryId !== null, groupCategoryId),
            'Audience saved',
          );
        }}
        onTogether={(groupId, together) =>
          audience.run(
            (current) => withTogether(current, groupId, together),
            () => setPlacementTogether(pageId, groupId, together.picked, together.everyone),
            'Saved',
          )
        }
      />
      {audience.message || message ? (
        <span role="alert" className="text-[10px] text-gray-500">
          {audience.message ?? message}
        </span>
      ) : null}
    </span>
  );
}
