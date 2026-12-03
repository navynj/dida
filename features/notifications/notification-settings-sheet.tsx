'use client';

import { useEffect, useState } from 'react';

import { UnderlineTabs } from '@/components/ui/underline-tabs';
import { usePushState } from '@/features/install/push-setup';
import { GroupSheet, SheetTitle } from '@/features/group/sheet';
import type { GroupNotificationPrefs } from '@/lib/queries/notifications';

import { loadMyGroupsNotificationPrefs, loadGroupNotificationPrefs } from './actions';
import { disablePush, pushState } from './push-client';
import { GlobalNotificationSwitches } from './notification-settings';
import { GroupNotifications } from './group-notifications';

/** Where the bell was opened (0059): a group, with whether I made it, or Home. */
export type BellPlace = { groupId: string; name: string; isCreator: boolean } | null;

type Loaded =
  | { kind: 'group'; prefs: GroupNotificationPrefs }
  | { kind: 'home'; groups: { groupId: string; name: string; prefs: GroupNotificationPrefs }[] };

/**
 * Notification settings (0059), from the gear on the bell's sheet: the two
 * that hold everywhere — Pause all, Show titles — then, in a group, mine
 * there and the defaults for its members (its creator's to set, read-only
 * for the rest); on Home, mine in each group, one group each. What is not
 * yet read shows as rows to come, never a blank sheet. On Home the groups
 * are underline tabs, one shown at a time (H42h).
 */
export function NotificationSettingsSheet({
  place,
  onClose,
}: {
  place: BellPlace;
  onClose: () => void;
}) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const groupId = place?.groupId ?? null;
  useEffect(() => {
    let live = true;
    (groupId
      ? loadGroupNotificationPrefs(groupId).then((prefs) => ({ kind: 'group' as const, prefs }))
      : loadMyGroupsNotificationPrefs().then((groups) => ({ kind: 'home' as const, groups }))
    )
      .then((next) => live && setLoaded(next))
      .catch(() => live && setFailed('Notification settings could not be loaded.'));
    return () => {
      live = false;
    };
  }, [groupId]);

  return (
    <GroupSheet label="Notification settings" onClose={onClose}>
      <SheetTitle>Notification settings</SheetTitle>
      <section data-notification-settings className="flex flex-col gap-4">
        <GlobalNotificationSwitches />
      </section>
      {failed ? (
        <p role="alert" className="mt-6 text-sm text-gray-500">
          {failed}
        </p>
      ) : loaded === null ? (
        <PendingRows />
      ) : loaded.kind === 'group' && place ? (
        <GroupNotifications
          groupId={place.groupId}
          isCreator={place.isCreator}
          prefs={loaded.prefs}
          title={`In ${place.name}`}
        />
      ) : loaded.kind === 'home' ? (
        loaded.groups.length === 0 ? (
          <p className="mt-6 text-sm text-gray-500">You are in no group yet.</p>
        ) : (
          <HomeGroups groups={loaded.groups} />
        )
      ) : null}
      <DeviceOff />
    </GroupSheet>
  );
}

/**
 * Home's groups (H42h): one underline tab per group, the first chosen, and my
 * notifications in the one chosen. Every group's group stays mounted, the
 * others hidden, so what was just set in one is still there coming back.
 */
function HomeGroups({
  groups,
}: {
  groups: { groupId: string; name: string; prefs: GroupNotificationPrefs }[];
}) {
  const [picked, setPicked] = useState(groups[0]!.groupId);
  const current = groups.some((p) => p.groupId === picked) ? picked : groups[0]!.groupId;
  return (
    <section data-notification-groups className="mt-8">
      <UnderlineTabs
        tabs={groups.map((group) => ({ key: group.groupId, label: group.name }))}
        current={current}
        onSelect={setPicked}
        label="Groups"
        data="notification-group"
      />
      {groups.map((group) => (
        <div key={group.groupId} hidden={group.groupId !== current}>
          <GroupNotifications
            groupId={group.groupId}
            isCreator={false}
            prefs={group.prefs}
            title={null}
            mineOnly
          />
        </div>
      ))}
    </section>
  );
}

/**
 * At the very bottom, after a rule (review): this device's notifications
 * turned off — its subscription gone — only while they are on. Leave
 * Group's quiet words: a step away, not an action to reach for.
 */
function DeviceOff() {
  const [state, setState] = usePushState();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  if (state !== 'on') return null;
  return (
    <section className="mt-12 flex flex-col border-t border-gray-100 pt-6">
      <button
        type="button"
        data-device-notifications-off
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            setMessage(await disablePush());
            setState(await pushState());
          } catch (error) {
            setMessage(error instanceof Error ? error.message : 'That didn’t work. Try again.');
          } finally {
            setBusy(false);
          }
        }}
        className="self-start py-2 text-sm text-gray-500 disabled:opacity-40"
      >
        Turn off notifications on this device
      </button>
      {message ? (
        <p role="alert" className="text-xs text-gray-500">
          {message}
        </p>
      ) : null}
    </section>
  );
}

/** The rows to come, in their places: still, as nothing in the water moves unless it lives. */
function PendingRows() {
  return (
    <div data-notification-settings-pending aria-busy className="mt-8 flex flex-col gap-4">
      {[0, 1, 2].map((row) => (
        <div key={row} className="flex flex-col gap-2">
          <span className="h-3 w-24 rounded-full bg-gray-100" />
          <span className="flex gap-2">
            <span className="h-7 w-16 rounded-full bg-gray-100" />
            <span className="h-7 w-16 rounded-full bg-gray-100" />
          </span>
        </div>
      ))}
    </div>
  );
}
