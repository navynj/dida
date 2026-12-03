'use client';

import { useState } from 'react';

import { Avatar, PersonName } from '@/features/people/avatar';
import type { GroupView } from '@/lib/queries/groups';
import { useOptimisticAction } from '@/lib/use-optimistic-action';

import { allowBackGroupMember, transferGroupOwner } from './actions';
import { DeleteGroup } from './delete-group';
import { GroupSheet, SheetTitle } from './sheet';

/**
 * The owner's foot of Advanced (0063, H50): hand the group on, let a removed
 * person back, and Delete only as the one member left. The owner cannot
 * leave; in Leave's place, the way to.
 */
export function OwnerSection({ view, me }: { view: GroupView; me: string }) {
  const groupId = view.group.id;
  const [choosing, setChoosing] = useState(false);
  const owner = useOptimisticAction(view.group.ownerId);
  const removed = useOptimisticAction(view.removed ?? []);
  const others = view.members.filter((m) => !m.former && m.userId !== me);

  // Handed on: this sheet is a member's now, as soon as the hand commits it.
  if (owner.value !== me) {
    return (
      <p className="py-2 text-sm text-gray-500" data-owner-handed>
        {others.find((m) => m.userId === owner.value)?.name ?? 'Someone'} is the owner now.
      </p>
    );
  }

  return (
    <div className="flex flex-col items-start gap-2">
      {others.length > 0 ? (
        <>
          <button
            type="button"
            data-transfer-owner
            onClick={() => setChoosing(true)}
            className="text-ink py-2 text-sm font-medium"
          >
            Make someone else the owner
          </button>
          <button
            type="button"
            data-transfer-to-leave
            onClick={() => setChoosing(true)}
            className="py-2 text-sm text-gray-500"
          >
            Transfer ownership to leave
          </button>
          <p data-delete-group-blocked className="py-2 text-sm text-gray-500">
            Remove everyone else or transfer ownership first to delete this group.
          </p>
        </>
      ) : (
        <DeleteGroup groupId={groupId} groupName={view.group.name} />
      )}
      {owner.message ? (
        <p role="alert" className="text-xs text-gray-500">
          {owner.message}
        </p>
      ) : null}

      {removed.value.length > 0 ? (
        <section data-removed-members className="mt-6 w-full">
          <h3 className="text-ink mb-1 text-sm font-medium">Removed</h3>
          <p className="mb-2 text-xs text-gray-500">
            They can’t join this group with any link until you allow them back.
          </p>
          <ul className="flex flex-col">
            {removed.value.map((person) => (
              <li
                key={person.userId}
                data-removed={person.userId}
                className="flex items-center gap-3 border-b border-gray-100 py-2 last:border-b-0"
              >
                <span className="text-ink min-w-0 flex-1 truncate text-sm">{person.name}</span>
                <button
                  type="button"
                  data-allow-back
                  onClick={() =>
                    removed.run(
                      (list) => list.filter((p) => p.userId !== person.userId),
                      () => allowBackGroupMember(groupId, person.userId),
                      'Allowed back',
                    )
                  }
                  className="text-main-900 py-1 text-sm font-medium"
                >
                  Allow back
                </button>
              </li>
            ))}
          </ul>
          {removed.message ? (
            <p role="alert" className="mt-2 text-xs text-gray-500">
              {removed.message}
            </p>
          ) : null}
        </section>
      ) : null}

      {choosing ? (
        <TransferSheet
          groupName={view.group.name}
          candidates={others}
          onClose={() => setChoosing(false)}
          onPick={(userId) => {
            setChoosing(false);
            owner.run(
              () => userId,
              () => transferGroupOwner(groupId, userId),
              'Owner changed',
            );
          }}
        />
      ) : null}
    </div>
  );
}

/** Pick a current member, then confirm: it takes effect at once. */
function TransferSheet({
  groupName,
  candidates,
  onClose,
  onPick,
}: {
  groupName: string;
  candidates: GroupView['members'];
  onClose: () => void;
  onPick: (userId: string) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const name = candidates.find((m) => m.userId === picked)?.name;
  return (
    <GroupSheet label="Make someone else the owner" onClose={onClose}>
      <SheetTitle>Who owns {groupName} next?</SheetTitle>
      <p className="-mt-2 mb-4 text-sm/relaxed text-gray-500">
        The owner can remove members and delete the group, and sets the members’ notification
        defaults. You stay in the group as a member.
      </p>
      <ul className="flex flex-col" data-transfer-candidates>
        {candidates.map((member) => (
          <li key={member.userId}>
            <button
              type="button"
              data-transfer-candidate={member.userId}
              aria-pressed={picked === member.userId}
              onClick={() => setPicked(member.userId)}
              className="flex w-full items-center gap-3 border-b border-gray-100 py-3 text-left"
            >
              <Avatar
                id={member.userId}
                initials={member.initials}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 text-xs font-medium text-gray-500"
              />
              <span className="text-ink min-w-0 flex-1 truncate">
                <PersonName id={member.userId} name={member.name} />
              </span>
              {picked === member.userId ? (
                <span className="bg-ink h-2.5 w-2.5 rounded-full" aria-hidden />
              ) : null}
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        data-transfer-confirm
        disabled={!picked}
        onClick={() => picked && onPick(picked)}
        className="bg-ink mt-5 h-14 w-full rounded-full font-semibold text-white disabled:opacity-30"
      >
        {name ? `Make ${name} the owner` : 'Make them the owner'}
      </button>
    </GroupSheet>
  );
}
