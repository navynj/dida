'use client';

import { useState, type ReactNode } from 'react';

import { FilingChips } from '@/features/home/filing-chips';
import { CategoryChips } from '@/features/input-sheet/category-chips';
import { usePeople } from '@/features/people/people-provider';
import {
  fallbackCategory,
  withPick,
  withTogether,
  type AudiencePick,
} from '@/features/group/audience';
import { AudienceChip } from '@/features/group/audience-sheet';
import type { GroupScope } from '@/features/group/compose-scope';
import { GroupCategoryPicker } from '@/features/group/group-category-picker';
import type { Together } from '@/features/group/group-pick';
import { PageAudience } from '@/features/group/page-audience';

import { planFromHome, planFromGroup, type Conversion, type Current } from './conversion';
import type { PageEditState } from './edit-actions';
import type { SheetContext } from './page-sheet';

type Loaded = Extract<PageEditState, { ok: true }>;

export type EditCategories = {
  /** My group record: With in its group, when it changed (0035). */
  ownTogether?: Together | null;
  /** A joint record I made: its whole With, when it changed (0043). */
  jointTogether?: Together | null;
  conversion: Conversion;
  /** Mine from Home: the category chosen (its declaration). */
  categoryId: string | null;
  /** Mine from Home: the Audience as set, a group category per group. */
  shared: AudiencePick[];
  /** A joint record: the members added in Together (0033), and Everyone turned on. */
  invite: string[];
  inviteEveryone: boolean;
  changed: boolean;
  node: ReactNode;
};

/**
 * The edit sheet's categories (0022, 0033, H45). Opened from a group the record
 * is in: that group's category chips, With on a joint record or my group record,
 * and the Audience for my Home record or my group record, as on its page. Opened from Home: my categories and the Audience for my Home record;
 * for a group record, a joint record or someone's record I wrote on, where it
 * shows on my Home — its group's chip, then my categories — filed at once, and for
 * my group record its Audience too. Nothing changes kind here.
 */
export function useEditCategories(
  initial: Loaded,
  context: SheetContext,
  group: GroupScope | null,
  onMoved: () => void,
): EditCategories {
  const { categories, groups } = context;
  const { me, people } = usePeople();
  const current: Current = {
    kind: initial.kind === 'theirs' ? 'mine' : initial.kind,
    groupCategoryId: initial.groupCategoryId,
    declaredCategoryId: initial.declaredCategoryId,
    sharedIn: initial.sharedIn,
  };
  const inGroup =
    group !== null &&
    (initial.groupId === group.groupId ||
      initial.sharedIn.some((s) => s.groupId === group.groupId));
  const hereCategory = group
    ? initial.kind === 'mine'
      ? (initial.sharedIn.find((s) => s.groupId === group.groupId)?.groupCategoryId ?? null)
      : initial.groupCategoryId
    : null;

  // From a group: the chosen group category and With.
  const [chosenCategory, setChosenCategory] = useState<string | null>(null);
  // A joint record its maker edits: its whole With, Everyone included (0043).
  const makerWith: Together | null =
    initial.kind === 'joint' && initial.isMaker
      ? { everyone: initial.inviteAll, picked: initial.invitees.filter((id) => id !== me) }
      : null;
  // A joint record: people added. My group record: With in its group (0035).
  const [together, setTogether] = useState<Together>(
    initial.kind === 'own' && initial.ownTogether
      ? initial.ownTogether
      : (makerWith ?? { everyone: false, picked: [] }),
  );
  const groupCategory = chosenCategory ?? hereCategory;
  // From Home: my category and the Audience, for my Home record.
  const [categoryId, setCategoryId] = useState<string | null>(
    initial.kind === 'mine' ? initial.declaredCategoryId : null,
  );
  const [shared, setShared] = useState<AudiencePick[]>(initial.sharedIn);

  if (group && inGroup && initial.kind !== 'theirs') {
    const joint = initial.kind === 'joint';
    // A joint record's With only adds people, unless I made it: then it is
    // mine to change, Everyone and all (0043, Yoonji, in the session).
    const fixed = joint && !makerWith ? initial.invitees.filter((id) => id !== me) : [];
    const conversion = groupCategory
      ? planFromGroup(current, group, groupCategory)
      : ({ op: 'none' } as const);
    const adding = joint && !makerWith && !initial.inviteAll;
    const sorted = (t: Together): string =>
      JSON.stringify({ everyone: t.everyone, picked: [...t.picked].sort() });
    const jointChanged = makerWith !== null && sorted(together) !== sorted(makerWith);
    // Taken off: their slot goes; what they wrote stays, and their face (0043).
    const dropped = makerWith
      ? (makerWith.everyone ? [...initial.writerIds] : makerWith.picked).filter(
          (id) =>
            id !== me &&
            initial.writerIds.includes(id) &&
            !together.everyone &&
            !together.picked.includes(id),
        )
      : [];
    const inviteEveryone = adding && together.everyone;
    const invite =
      adding && !together.everyone ? together.picked.filter((id) => !fixed.includes(id)) : [];
    // My group record: With in its group sets who may add their side (0035).
    const own = initial.kind === 'own';
    const ownChanged =
      own && sorted(together) !== sorted(initial.ownTogether ?? { everyone: false, picked: [] });
    return {
      conversion,
      categoryId: null,
      shared: initial.sharedIn,
      invite,
      inviteEveryone,
      ownTogether: ownChanged ? together : null,
      jointTogether: jointChanged ? together : null,
      changed:
        conversion.op !== 'none' ||
        invite.length > 0 ||
        inviteEveryone ||
        ownChanged ||
        jointChanged,
      node: (
        <div data-edit-group-categories className="flex flex-col gap-2">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <GroupCategoryPicker
                scope={group}
                pick={
                  groupCategory
                    ? { kind: joint ? 'joint' : 'own', groupCategoryId: groupCategory }
                    : null
                }
                onPick={(next) => next && setChosenCategory(next.groupCategoryId)}
                together={together}
                onTogether={setTogether}
                fixed={fixed}
                fixedEveryone={joint && !makerWith && initial.inviteAll}
                withTogether={joint || own}
              />
            </div>
            {!joint && groups.length > 0 ? (
              // Switched in place, as on its page (H23, 0056): my group
              // record's own group always on until Move to Home.
              <PageAudience
                pageId={initial.id}
                myCategoryId={own ? (initial.home?.filed ?? null) : initial.declaredCategoryId}
                shared={own ? initial.ownShared : initial.sharedIn}
                groups={groups}
                locked={own ? initial.groupId : null}
                moveHome={
                  own ? { categories: categories, filed: initial.home?.filed ?? null } : null
                }
                onMoved={onMoved}
              />
            ) : null}
          </div>
          <Notes
            lines={
              dropped.length > 0
                ? [
                    `${dropped
                      .map(
                        (id) =>
                          group.members.find((m) => m.id === id)?.name ??
                          people[id]?.name ??
                          'Someone',
                      )
                      .join(', ')} ${
                      dropped.length === 1 ? 'has' : 'have'
                    } written here. What they wrote stays.`,
                  ]
                : []
            }
          />
        </div>
      ),
    };
  }

  if (initial.kind !== 'mine') {
    // Not a record of my categories (H45): where it shows on my Home, filed at
    // once; and my group record's Audience, its own group locked on (0056)
    // until Move to Home.
    const own = initial.kind === 'own';
    return {
      conversion: { op: 'none' },
      categoryId: null,
      shared: initial.sharedIn,
      invite: [],
      inviteEveryone: false,
      changed: false,
      node: (
        <div data-edit-home-filing className="flex flex-col gap-2">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              {initial.home ? (
                <FilingChips
                  pageId={initial.id}
                  title={initial.title}
                  icon={initial.icon}
                  filing={initial.home}
                  categories={categories}
                />
              ) : null}
            </div>
            {own && groups.length > 0 ? (
              <PageAudience
                pageId={initial.id}
                myCategoryId={initial.home?.filed ?? null}
                shared={initial.ownShared}
                groups={groups}
                locked={initial.groupId}
                moveHome={{ categories: categories, filed: initial.home?.filed ?? null }}
                onMoved={onMoved}
              />
            ) : null}
          </div>
          <p className="text-xs text-gray-500">Only you see where it shows on your Home.</p>
        </div>
      ),
    };
  }

  const conversion = planFromHome(current, categoryId);
  const key = (list: AudiencePick[]): string =>
    list
      .map(
        (p) =>
          `${p.groupId}:${p.groupCategoryId}:${p.together?.everyone ? 'all' : [...(p.together?.picked ?? [])].sort().join('+')}`,
      )
      .sort()
      .join();
  return {
    conversion,
    categoryId,
    shared,
    invite: [],
    inviteEveryone: false,
    changed: conversion.op !== 'none' || key(shared) !== key(initial.sharedIn),
    node: (
      <div data-edit-my-categories className="flex flex-col gap-2">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <CategoryChips
              categories={categories}
              selectedId={categoryId}
              onSelect={setCategoryId}
              surface="white"
            />
          </div>
          {groups.length > 0 ? (
            <AudienceChip
              shared={shared}
              groups={groups}
              preselect={(groupId) =>
                fallbackCategory(
                  categories.find((c) => c.id === categoryId)?.name ?? null,
                  groups.find((p) => p.id === groupId)?.categories ?? [],
                )
              }
              onChange={(groupId, chip) => {
                setShared((list) => withPick(list, groupId, chip));
              }}
              onTogether={(groupId, next) => setShared((list) => withTogether(list, groupId, next))}
            />
          ) : null}
        </div>
      </div>
    ),
  };
}

function Notes({ lines }: { lines: string[] }) {
  if (lines.length === 0) return null;
  return (
    <ul data-edit-warnings className="flex flex-col gap-1">
      {lines.map((line) => (
        <li key={line} data-edit-warning className="text-ink text-xs">
          {line}
        </li>
      ))}
    </ul>
  );
}
