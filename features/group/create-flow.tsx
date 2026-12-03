'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { welcomeGroup } from '@/features/notifications/welcome';

import { createGroup } from './actions';
import { CategoryEditor, GROUP_CATEGORY_PRESET, type DraftCategory } from './category-editor';
import { holdFailedPhoto } from './photo-retry';
import { GroupPhotoField, saveGroupPhoto, type GroupPhotoChange } from './group-photo-field';
import { PrimaryButton, StepPage } from './step-page';

/**
 * "Open a new Group" (1c): one screen — its photo and name, and its categories,
 * five to start with (`GROUP_CATEGORY_PRESET`) — and one button, which opens the group, its categories and my
 * membership as one act (`create_group`), then goes to the group. No category of
 * mine is connected: a record written there shows in the group's column on
 * my Home until I file it (H45). Every group is private (`create_group`
 * writes it), so there is no visibility to choose; the column stays for
 * open groups later.
 *
 * On a wide screen the photo and name sit left of the categories.
 *
 * The group's id comes from the database, so this one add waits on its round
 * trip: the button says so while it does.
 */
export function CreateFlow() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [categories, setCategories] = useState<DraftCategory[]>(GROUP_CATEGORY_PRESET);
  const [photo, setPhoto] = useState<GroupPhotoChange>({ kind: 'keep' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const ready = name.trim().length > 0 && categories.length > 0;

  const create = async (): Promise<void> => {
    setBusy(true);
    setMessage(null);
    const made = await createGroup({
      name: name.trim(),
      categories: categories.map((category) => ({
        name: category.name,
        icon: category.icon,
        description: category.description,
      })),
    });
    if (!made.ok) {
      setMessage(made.message);
      setBusy(false);
      return;
    }
    // The photo needs the group's id, so it follows the group (0024). A photo
    // that will not save is held for the new group's toast to try again.
    const photoFailed = await saveGroupPhoto(made.id, photo);
    if (photoFailed) {
      console.error(`[during] group photo not saved: ${photoFailed}`);
      holdFailedPhoto(made.id, photo);
    }
    // The group's first screen greets me with its notifications (review).
    router.replace(welcomeGroup(made.id));
  };

  return (
    <StepPage step={null} wide onBack={() => router.back()}>
      <div className="flex min-h-0 flex-1 flex-col">
        <section data-create-step="1" className="flex min-h-0 flex-1 flex-col">
          <h1 className="text-main-900 text-3xl/tight font-semibold">New group diary</h1>
          <p className="mt-3 text-sm text-gray-500">
            A group diary for the people you keep records with.
          </p>

          <div className="mt-10 flex flex-col gap-8 lg:grid lg:grid-cols-2 lg:gap-12">
            <div className="flex items-start gap-4">
              {/* The group's photo (0024): the tile, the letters until one is picked. */}
              <GroupPhotoField name={name} current={null} change={photo} onChange={setPhoto} />
              <label className="flex min-w-0 flex-1 flex-col gap-2">
                <span className="text-xs text-gray-500">Group name</span>
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={60}
                  data-group-name
                  className="text-ink focus:border-main-900 h-16 rounded-2xl border border-gray-200 px-5 text-lg outline-none"
                />
              </label>
            </div>

            <div>
              <span className="text-xs text-gray-500">Categories</span>
              <CategoryEditor categories={categories} onChange={setCategories} />
            </div>
          </div>

          <div className="mt-auto flex flex-col items-center gap-3 pt-10">
            {message ? (
              <p role="alert" className="text-sm text-gray-500">
                {message}
              </p>
            ) : null}
            <PrimaryButton disabled={busy || !ready} onClick={() => void create()}>
              {busy ? 'Opening the group diary…' : 'Open the group diary'}
            </PrimaryButton>
          </div>
        </section>
      </div>
    </StepPage>
  );
}
