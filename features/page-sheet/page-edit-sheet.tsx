'use client';

import { useEffect, useState } from 'react';

import { AnnotationControl } from '@/features/input-sheet/annotation-control';
import { annotationVerdict, type Annotation } from '@/features/input-sheet/draft';
import { useInputSheet, type PendingEdit } from '@/features/input-sheet/sheet-provider';
import { EmojiInput } from '@/features/categories/emoji-input';
import type { GroupScope } from '@/features/group/compose-scope';

import type { Conversion } from './conversion';
import { loadPageEdit, savePageEdit, type PageEditState } from './edit-actions';
import { useEditCategories } from './edit-categories';
import { SheetFooter, SheetFrame } from './sheet-frame';
import type { SheetContext } from './page-sheet';

type Loaded = Extract<PageEditState, { ok: true }>;

/** How long an edit stays applied over the server's rows before the re-read has surely landed. */
const SETTLE_MS = 2500;

/**
 * The compose sheet in edit mode (review), from the pencil on the top card
 * or a page's page: title, icon, dates, category and Audience for my own
 * record; title, icon and dates for my group record (its group fixed) and for a
 * joint page (H74). Notes are edited on the page's page, not
 * here. Opened from a group, its categories are that group's with Together; from
 * Home, mine (0022, edit-categories.tsx). Save shows the change at once
 * everywhere the page is drawn — a conversion included — and the save runs
 * behind it; a refusal takes it back and says why.
 */
export function PageEditSheet({
  pageId,
  context,
  group = null,
  onClose,
}: {
  pageId: string;
  context: SheetContext;
  /** The group screen it was opened from, or null from Home. */
  group?: GroupScope | null;
  onClose: () => void;
}) {
  const { markEdited, clearEdited, dropFailed } = useInputSheet();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    loadPageEdit(pageId)
      .then((state) => {
        if (!live) return;
        if (state.ok) setLoaded(state);
        else setMessage(state.message);
      })
      .catch(() => {
        if (live) setMessage('This page did not open. Try again.');
      });
    return () => {
      live = false;
    };
  }, [pageId]);

  return (
    <SheetFrame
      label="Edit page"
      onClose={onClose}
      data={{ 'data-edit-sheet': '' }}
      // The form ends in its pinned Cancel and Save; the loading line does not.
      footer={Boolean(loaded)}
    >
      {loaded ? (
        <EditForm
          initial={loaded}
          context={context}
          group={group}
          onCancel={onClose}
          onSave={(edit) => {
            // Shown at once everywhere the page is drawn (CLAUDE.md, the
            // principle) — a move or a change of kind too (0020, 0022).
            markEdited(pageId, {
              title: edit.title,
              icon: edit.icon,
              declaredCategoryId: edit.kind === 'mine' ? edit.declaredCategoryId : undefined,
              ...pendingFor(edit.conversion, loaded),
            });
            onClose();
            void savePageEdit({ id: pageId, ...edit }).then((done) => {
              if (!done.ok) {
                clearEdited(pageId);
                dropFailed(done.message);
                return;
              }
              // savePageEdit revalidates: the page came back with its answer.
              window.setTimeout(() => clearEdited(pageId), SETTLE_MS);
            });
          }}
        />
      ) : (
        <p className="py-6 text-sm text-gray-500">{message ?? 'Opening…'}</p>
      )}
    </SheetFrame>
  );
}

type Edit = {
  kind: Exclude<Loaded['kind'], 'theirs'>;
  title: string;
  icon: string | null;
  declaredStart: string | null;
  declaredEnd: string | null;
  declaredCategoryId: string | null;
  share: {
    groupId: string;
    on: boolean;
    groupCategoryId: string | null;
    together?: { everyone: boolean; picked: string[] };
  }[];
  /** My group record: With in its group, when it changed (0035). */
  ownTogether: { everyone: boolean; picked: string[] } | null;
  /** A joint record I made: its whole With, when it changed (0043). */
  jointTogether: { everyone: boolean; picked: string[] } | null;
  /** A joint record: members added in Together (0033), and Everyone turned on. */
  invite: string[];
  inviteEveryone: boolean;
  groupId: string | null;
  /** Only when it moved: a group's own page's new group category (0020). */
  groupCategoryId: string | null;
  /** A change of kind or category (0022). */
  conversion: Conversion;
};

/** What a conversion looks like before the server has it: kind, category, group category. */
function pendingFor(conversion: Conversion, loaded: Loaded): Partial<PendingEdit> {
  const groupCategory = (id: string | null) => {
    const category = id ? loaded.categoryNames[id] : undefined;
    return id && category ? { id, icon: category.icon, name: category.name } : undefined;
  };
  switch (conversion.op) {
    case 'move_group':
      return { groupCategory: groupCategory(conversion.groupCategoryId) };
    case 'set_category':
      return {
        declaredCategoryId: conversion.myCategoryId,
        groupCategory: groupCategory(conversion.placeOn),
      };
    default:
      return {};
  }
}

/** The same With, picks in any order (0035). */
function sameTogether(
  a: { everyone: boolean; picked: string[] } | undefined,
  b: { everyone: boolean; picked: string[] } | undefined,
): boolean {
  const norm = (t?: { everyone: boolean; picked: string[] }) =>
    t ? `${t.everyone}:${[...t.picked].sort().join()}` : 'false:';
  return norm(a) === norm(b);
}

/** The same annotation, compared on what it says. */
function sameAnnotation(a: Annotation | null, b: Annotation | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function EditForm({
  initial,
  context,
  group,
  onCancel,
  onSave,
}: {
  initial: Loaded;
  context: SheetContext;
  group: GroupScope | null;
  onCancel: () => void;
  onSave: (edit: Edit) => void;
}) {
  const { groups, today } = context;
  const categories = useEditCategories(initial, context, group, onCancel);
  const [title, setTitle] = useState(initial.title);
  const [icon, setIcon] = useState(initial.icon ?? '');
  // The composer's own date control (review), prefilled with the page's
  // days: its notes take them (H24).
  const [annotation, setAnnotation] = useState<Annotation | null>(initial.annotation);
  const mine = initial.kind === 'mine';
  const joint = initial.kind === 'joint';
  const groupName = groups.find((p) => p.id === initial.groupId)?.name ?? 'its group';
  const categoryId =
    mine && categories.categoryId !== null ? categories.categoryId : initial.declaredCategoryId;
  const shared = categories.shared;

  const changed =
    title.trim() !== initial.title ||
    (icon || null) !== initial.icon ||
    !sameAnnotation(annotation, initial.annotation) ||
    categories.changed;
  const rangeOk = !annotation || annotationVerdict(annotation) === 'ok';

  /** The page's days as edited; unchanged, or removed, they stay as they were. */
  function dates(): Pick<Edit, 'declaredStart' | 'declaredEnd'> {
    const a = annotation;
    if (!a || sameAnnotation(a, initial.annotation)) {
      return { declaredStart: initial.declaredStart, declaredEnd: initial.declaredEnd };
    }
    return {
      declaredStart: a.date,
      declaredEnd: a.endDate && a.endDate !== a.date ? a.endDate : null,
    };
  }

  if (initial.kind === 'theirs') {
    // Someone's record I wrote on (H45): only where it shows on my Home.
    return (
      <div data-edit-form="theirs" className="flex flex-col gap-5">
        <p className="text-main-900 text-3xl/snug font-semibold">
          {initial.icon ? `${initial.icon} ` : ''}
          {initial.title || 'Untitled'}
        </p>
        {categories.node}
        <SheetFooter>
          <button
            type="button"
            onClick={onCancel}
            className="text-ink w-full rounded-full border border-gray-200 py-2.5 text-base font-medium"
          >
            Done
          </button>
        </SheetFooter>
      </div>
    );
  }

  return (
    <div data-edit-form={initial.kind} className="flex flex-col gap-5">
      <div className="flex items-start gap-3">
        <EmojiInput value={icon} onChange={setIcon} label="Icon" placeholder="🙂" />
        <textarea
          value={title}
          onChange={(event) => setTitle(event.target.value.replace(/\n/g, ''))}
          rows={1}
          aria-label="Title"
          data-edit-title
          placeholder="Untitled"
          className="writing-field text-main-900 placeholder:text-main-900 min-w-0 flex-1 resize-none text-3xl/snug font-semibold outline-none placeholder:opacity-20"
        />
      </div>

      {/* No description here (H48): it is written on the page's page, from its `…`. */}

      <div data-edit-date>
        <AnnotationControl
          annotation={annotation}
          today={today}
          onChange={setAnnotation}
          // A page's own days have no clock (H24).
          clock={false}
          label="+ Add Date"
        />
      </div>

      {joint ? (
        <p className="text-xs text-gray-500">
          A joint page belongs to {groupName}: its title, icon and dates are everyone&apos;s to
          edit.
        </p>
      ) : null}

      {categories.node}

      <SheetFooter>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="text-ink flex-1 rounded-full border border-gray-200 py-2.5 text-base font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            data-edit-save
            disabled={!changed || !rangeOk}
            onClick={save}
            className="bg-main-900 flex-1 rounded-full py-2.5 text-base font-semibold text-white disabled:opacity-40"
          >
            Save
          </button>
        </div>
      </SheetFooter>
    </div>
  );

  function save(): void {
    if (initial.kind === 'theirs') return;
    onSave({
      kind: initial.kind,
      title: title.trim(),
      icon: icon || null,
      ...dates(),
      declaredCategoryId: mine ? categoryId : null,
      // Only the groups that changed: on, moved to another group category, or off.
      share: mine
        ? [
            ...shared
              .filter(
                (pick) =>
                  !initial.sharedIn.some(
                    (was) =>
                      was.groupId === pick.groupId &&
                      was.groupCategoryId === pick.groupCategoryId &&
                      sameTogether(was.together, pick.together),
                  ),
              )
              .map((pick) => ({
                groupId: pick.groupId,
                on: true,
                groupCategoryId: pick.groupCategoryId,
                ...(pick.together ? { together: pick.together } : {}),
              })),
            ...initial.sharedIn
              .filter((was) => !shared.some((pick) => pick.groupId === was.groupId))
              .map((was) => ({ groupId: was.groupId, on: false, groupCategoryId: null })),
          ]
        : [],
      invite: categories.invite,
      ownTogether: categories.ownTogether ?? null,
      jointTogether: categories.jointTogether ?? null,
      inviteEveryone: categories.inviteEveryone,
      groupId: initial.groupId,
      groupCategoryId: null,
      conversion: categories.conversion,
    });
  }
}
