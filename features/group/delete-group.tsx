'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { deleteGroup } from './actions';
import { GroupSheet, SheetTitle } from './sheet';

/**
 * Delete Group (0015), on the settings page and for the creator only. The
 * confirm says what happens to everyone's records, and stays shut until the
 * group's name is typed exactly: this is the one action here that cannot be
 * taken back.
 */
export function DeleteGroup({ groupId, groupName }: { groupId: string; groupName: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        data-delete-group
        onClick={() => setOpen(true)}
        className="self-start py-2 text-sm text-gray-500"
      >
        Delete group
      </button>
      {open ? (
        <GroupSheet label="Delete group" onClose={() => setOpen(false)}>
          <SheetTitle>Delete {groupName} for everyone?</SheetTitle>
          <p className="-mt-2 mb-5 text-sm/relaxed text-gray-500">
            Joint pages go back to each writer as their own records. Pages shared from your
            categories stay on their authors&apos; Home.
          </p>
          <label className="flex flex-col gap-2">
            <span className="text-xs text-gray-500">Type the group’s name to confirm</span>
            <input
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              data-delete-group-name
              autoComplete="off"
              className="text-ink h-12 rounded-xl border border-gray-200 px-3 outline-none"
            />
          </label>
          {message ? (
            <p role="alert" className="mt-3 text-sm text-gray-500">
              {message}
            </p>
          ) : null}
          <button
            type="button"
            data-delete-group-confirm
            disabled={typed !== groupName || busy}
            onClick={async () => {
              setBusy(true);
              setMessage(null);
              const done = await deleteGroup(groupId);
              if (!done.ok) {
                setMessage(done.message);
                setBusy(false);
                return;
              }
              router.replace('/group');
            }}
            className="bg-ink mt-5 h-14 w-full rounded-full font-semibold text-white disabled:opacity-30"
          >
            {busy ? 'Deleting…' : 'Delete group'}
          </button>
        </GroupSheet>
      ) : null}
    </>
  );
}
