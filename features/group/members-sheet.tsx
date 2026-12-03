'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import type { GroupMember } from '@/lib/queries/groups';
import { Avatar, PersonName } from '@/features/people/avatar';

import { useOptimisticAction } from '@/lib/use-optimistic-action';

import { leaveGroup, removeGroupMember } from './actions';
import { GroupSheet, SheetTitle } from './sheet';

/**
 * The member list (H23): current members, me first then join order (D7),
 * then former members who kept their records, marked so. At the foot,
 * *Leave Group*, which asks one question before it does anything — for a
 * member: the owner cannot leave (0063), and removes others from here.
 */
export function MembersSheet({
  groupId,
  groupName,
  ownerId,
  members,
  me,
  onClose,
}: {
  groupId: string;
  groupName: string;
  ownerId: string | null;
  members: GroupMember[];
  me: string;
  onClose: () => void;
}) {
  const [leaving, setLeaving] = useState(false);
  const [removing, setRemoving] = useState<GroupMember | null>(null);
  // Gone from the list the moment the owner confirms (CLAUDE.md, optimistic).
  const list = useOptimisticAction(members);
  const owner = ownerId === me;
  if (leaving) return <LeaveSheet groupId={groupId} onClose={() => setLeaving(false)} />;
  if (removing) {
    return (
      <RemoveSheet
        name={removing.name}
        groupName={groupName}
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          const who = removing.userId;
          setRemoving(null);
          list.run(
            (current) => current.filter((m) => m.userId !== who),
            () => removeGroupMember(groupId, who),
          );
        }}
      />
    );
  }
  return (
    <GroupSheet label="Members" onClose={onClose}>
      <SheetTitle>Members</SheetTitle>
      {list.message ? (
        <p role="alert" className="mb-3 text-sm text-gray-500">
          {list.message}
        </p>
      ) : null}
      <ul className="flex flex-col">
        {list.value.map((member) => (
          <li
            key={member.userId}
            data-member={member.userId}
            className="flex items-center gap-3 border-b border-gray-100 py-3"
          >
            <Avatar
              id={member.userId}
              initials={member.initials}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 text-xs font-medium text-gray-500"
            />
            <span className="text-ink min-w-0 flex-1 truncate">
              <PersonName id={member.userId} name={member.name} />
              {member.userId === me ? <span className="text-gray-500"> (you)</span> : null}
            </span>
            {member.former ? (
              <span data-former-member className="text-xs text-gray-500">
                Former member
              </span>
            ) : member.userId === ownerId ? (
              <span data-group-owner className="text-xs text-gray-500">
                Owner
              </span>
            ) : owner ? (
              <button
                type="button"
                data-remove-member={member.userId}
                onClick={() => setRemoving(member)}
                className="py-1 text-xs text-gray-500"
              >
                Remove from group
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {owner ? null : (
        <button
          type="button"
          data-leave-group
          onClick={() => setLeaving(true)}
          className="mt-6 self-start py-2 text-sm text-gray-500"
        >
          Leave group
        </button>
      )}
    </GroupSheet>
  );
}

/**
 * Removing (0063): exactly leaving with Remove, for them — what they wrote
 * here is hidden, never deleted, and comes back if they are let back in and
 * join again. They are not told.
 */
function RemoveSheet({
  name,
  groupName,
  onClose,
  onConfirm,
}: {
  name: string;
  groupName: string;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <GroupSheet label="Remove from group" onClose={onClose}>
      <SheetTitle>
        Remove {name} from {groupName}?
      </SheetTitle>
      <p className="-mt-2 mb-6 text-sm/relaxed text-gray-500">
        They lose access at once. What they wrote here is hidden from the group, never deleted, and
        comes back if they join again. They can’t join with any link until you allow them back in
        Advanced.
      </p>
      <div className="flex flex-col gap-3">
        <button
          type="button"
          data-remove-confirm
          onClick={onConfirm}
          className="bg-ink h-14 rounded-full font-semibold text-white"
        >
          Remove from group
        </button>
        <button type="button" onClick={onClose} className="py-2 text-sm text-gray-500">
          Cancel
        </button>
      </div>
    </GroupSheet>
  );
}

/**
 * Leaving (H23): keep my records here, marked *Former member*, or remove
 * them — hidden from the group, never deleted. My posts stay on my Home
 * either way, which the sheet says, so neither answer reads as a loss.
 */
export function LeaveSheet({ groupId, onClose }: { groupId: string; onClose: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const leave = async (keep: boolean): Promise<void> => {
    setBusy(true);
    const done = await leaveGroup(groupId, keep);
    if (!done.ok) {
      setMessage(done.message);
      setBusy(false);
      return;
    }
    router.replace('/group');
  };
  return (
    <GroupSheet label="Leave group" onClose={onClose}>
      <SheetTitle>Keep your records in this group?</SheetTitle>
      <p className="-mt-2 mb-6 text-sm/relaxed text-gray-500">
        Your pages always stay on your own Home. Members of this group keep seeing them only if you
        keep them here.
      </p>
      {message ? (
        <p role="alert" className="mb-3 text-sm text-gray-500">
          {message}
        </p>
      ) : null}
      <div className="flex flex-col gap-3">
        <button
          type="button"
          data-leave-keep
          disabled={busy}
          onClick={() => void leave(true)}
          className="bg-main-900 h-14 rounded-full font-semibold text-white disabled:opacity-40"
        >
          Keep them
        </button>
        <button
          type="button"
          data-leave-remove
          disabled={busy}
          onClick={() => void leave(false)}
          className="text-ink h-14 rounded-full border border-gray-200 font-semibold disabled:opacity-40"
        >
          Remove them
        </button>
        <button type="button" onClick={onClose} className="py-2 text-sm text-gray-500">
          Stay in the group
        </button>
      </div>
    </GroupSheet>
  );
}
