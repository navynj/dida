'use client';

import { useState } from 'react';

import { ThemePicker } from '@/features/people/theme-picker';
import { SettingsSheet } from '@/features/settings/settings-sheet';
import type { GroupView } from '@/lib/queries/groups';
import { useOptimisticAction } from '@/lib/use-optimistic-action';

import {
  GroupPhotoField,
  previewOf,
  saveGroupPhoto,
  type GroupPhotoChange,
} from './group-photo-field';
import { renameGroup, setGroupInviteAll, setGroupOnHome } from './actions';
import { LeaveSheet } from './members-sheet';
import { OwnerSection } from './owner-settings';
import { Switch } from './switch';
import { GroupCategoriesSheet } from './group-categories-sheet';

/**
 * A group's settings (0059): a sheet over the group from the header's gear,
 * its tabs drawn at once from the group the screen already holds. Group: its
 * photo and name, and its categories — each any current member's. Theme: the
 * group's colour and mine there. Advanced: Show on my Home, Invite everyone,
 * then Leave, or the owner's acts (0063: transfer, Allow back, Delete only
 * as the one member left; the owner cannot leave). Category links retired, H45. The
 * invite link is the header's "+"; notifications are the bell's.
 */
export function GroupSettingsSheet({ view, me }: { view: GroupView; me: string }) {
  return (
    <SettingsSheet
      title="Group settings"
      tabs={[
        { key: 'group', label: 'Group', render: () => <GroupTab view={view} /> },
        { key: 'theme', label: 'Theme', render: () => <ThemePicker /> },
        { key: 'advanced', label: 'Advanced', render: () => <AdvancedTab view={view} me={me} /> },
      ]}
    />
  );
}

function GroupTab({ view }: { view: GroupView }) {
  const groupId = view.group.id;
  // The name shows at once; a refusal takes it back and says why.
  const name = useOptimisticAction(view.group.name);
  const photo = useOptimisticAction<string | null>(view.group.photo ?? null);
  // On a desktop two columns (review): the photo and name narrow at the
  // left, the categories wide at the right; a phone's one column.
  return (
    <div
      data-settings-group
      className="flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-12"
    >
      <GroupName
        name={name.value}
        photo={photo.value}
        message={name.message ?? photo.message}
        onSave={(next, change) => {
          if (next !== name.value) {
            name.run(
              () => next,
              () => renameGroup(groupId, next),
            );
          }
          if (change.kind !== 'keep') {
            // Shown at once; the upload and the row run behind it (0024).
            photo.run(
              () => previewOf(change, photo.value),
              async () => {
                const failed = await saveGroupPhoto(groupId, change);
                if (failed) return { ok: false, message: failed };
                return { ok: true };
              },
            );
          }
        }}
      />

      <section data-settings-categories className="mt-10 lg:mt-0 lg:min-w-0">
        <h2 className="text-ink mb-3 font-semibold">Categories</h2>
        <GroupCategoriesSheet groupId={groupId} categories={view.categories} />
      </section>
    </div>
  );
}

function AdvancedTab({ view, me }: { view: GroupView; me: string }) {
  const groupId = view.group.id;
  const [leaving, setLeaving] = useState(false);
  const inviteAll = useOptimisticAction(view.group.inviteAllByDefault ?? false);
  const onHome = useOptimisticAction(view.group.myOnHome ?? true);

  return (
    <>
      {/* Mine alone (0039): what I wrote here, on my Home or not. Nothing moves. */}
      <section data-settings-on-home>
        <label className="flex items-center justify-between gap-4">
          <span className="flex flex-col gap-0.5">
            <span className="text-ink text-sm font-medium">Show on my Home</span>
            <span className="text-xs text-gray-500">
              What you write in this group also shows on your Home. Only you see this choice.
            </span>
          </span>
          <Switch
            on={onHome.value}
            label="Show on my Home"
            onChange={(on) =>
              onHome.run(
                () => on,
                () => setGroupOnHome(groupId, on),
                'Saved',
              )
            }
          />
        </label>
        {onHome.message ? (
          <p role="alert" className="mt-2 text-xs text-gray-500">
            {onHome.message}
          </p>
        ) : null}
      </section>

      <section data-settings-invite-all className="mt-6">
        <label className="flex items-center justify-between gap-4">
          <span className="flex flex-col gap-0.5">
            <span className="text-ink text-sm font-medium">
              Invite everyone to new pages by default
            </span>
            <span className="text-xs text-gray-500">
              New pages here start with everyone in the group invited. This is the group’s setting:
              changing it changes it for every member.
            </span>
          </span>
          <Switch
            on={inviteAll.value}
            label="Invite everyone to new pages by default"
            onChange={(on) =>
              inviteAll.run(
                () => on,
                () => setGroupInviteAll(groupId, on),
                'Saved',
              )
            }
          />
        </label>
        {inviteAll.message ? (
          <p role="alert" className="mt-2 text-xs text-gray-500">
            {inviteAll.message}
          </p>
        ) : null}
      </section>
      {/* The owner hands on, lets back and deletes (0063); a member leaves here instead. */}
      <section className="mt-12 border-t border-gray-100 pt-6">
        {view.group.ownerId === me ? (
          <OwnerSection view={view} me={me} />
        ) : (
          <button
            type="button"
            data-settings-leave-group
            onClick={() => setLeaving(true)}
            className="self-start py-2 text-sm text-gray-500"
          >
            Leave group
          </button>
        )}
      </section>
      {leaving ? <LeaveSheet groupId={groupId} onClose={() => setLeaving(false)} /> : null}
    </>
  );
}

/** The group's photo and name (0021, 0024), any current member's to change (0059): a field and its own Save. */
function GroupName({
  name,
  photo,
  message,
  onSave,
}: {
  name: string;
  /** The group's photo now (a signed URL, or a preview of one just saved). */
  photo: string | null;
  message: string | null;
  onSave: (name: string, photo: GroupPhotoChange) => void;
}) {
  const [draft, setDraft] = useState(name);
  const [change, setChange] = useState<GroupPhotoChange>({ kind: 'keep' });
  const next = draft.trim();
  const changed = (next !== '' && next !== name) || change.kind !== 'keep';
  return (
    <section data-settings-name>
      <h2 className="text-ink mb-3 font-semibold">Photo and name</h2>
      <div className="mb-4">
        <GroupPhotoField
          name={draft || name}
          current={photo}
          change={change}
          onChange={setChange}
        />
      </div>
      <div className="flex gap-2">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={60}
          aria-label="Group name"
          className="text-ink h-12 min-w-0 flex-1 rounded-xl border border-gray-200 px-3 outline-none"
        />
        <button
          type="button"
          data-save-name
          disabled={!next || !changed}
          onClick={() => {
            onSave(next, change);
            setChange({ kind: 'keep' });
          }}
          className="bg-main-900 rounded-full px-5 text-sm font-semibold text-white disabled:opacity-40"
        >
          Save
        </button>
      </div>
      {message ? (
        <p role="alert" className="mt-2 text-xs text-gray-500">
          {message}
        </p>
      ) : null}
    </section>
  );
}
