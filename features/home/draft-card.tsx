'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { EmojiInput } from '@/features/categories/emoji-input';
import { fallbackCategory } from '@/features/group/audience';
import { shareCategory, shareOff, shareOn } from '@/features/group/share-draft';
import { ComposeTop } from '@/features/page-sheet/compose-top';
import type { DropHandoff, SheetContext } from '@/features/page-sheet/page-composer';
import { useComposer, type ComposerSnapshot } from '@/features/page-sheet/use-composer';
import type { IsoDate } from '@/lib/time';

import { DETAIL_TITLE_CLASS } from '@/features/page/page-header';

import { DraftImages } from './draft-images';
import { DraftCategoryRow } from './draft-category-row';
import { DraftDate } from './draft-pickers';
import { DraftShare } from './draft-share';
import type { StackDraft } from './stack-draft';

/** What the draft card is told of the page being written: wherever it is drawn, the stack or the sheet. */
export type ComposeDraft = Pick<StackDraft, 'id' | 'group' | 'snapshot' | 'error' | 'day'>;

/**
 * How long the date chip rests before the draft is seated again (H80): a
 * date typed into the field changes with each part, and the stack moves
 * once, when the date is the one meant.
 */
export const RESEAT_MS = 600;

/** The bottom inset the footer keeps above the home indicator, as the sheet's does. */
const BOTTOM_PAD = 'calc(0.75rem + env(safe-area-inset-bottom, 0px))';

/** An IME is mid-composition: Chrome flags it, Safari reports keyCode 229. */
function isComposing(event: React.KeyboardEvent): boolean {
  return event.nativeEvent.isComposing || event.keyCode === 229;
}

/**
 * The draft card (H80): a new page written where it will live, as the top
 * card of the stack, already in edit mode — and already looking like the
 * card it becomes (`CardFace`). Top to bottom, the page's own skeleton (H80,
 * ninth pass): the date in the card's style with `…` at the end of its row;
 * the icon inline before the title, at the title's size; the category row,
 * every category on one sideways line with a search in place; the body, filling the card and scrolling inside it; and pinned to the
 * bottom, above the keyboard, the image row and Share to's one summary row
 * (it opens the diaries' picker), then Cancel and a Save that takes the rest
 * of the row.
 *
 * The date is where the page is seated: once it rests (`RESEAT_MS`), the
 * stack moves the draft to its date's slot. Esc or Cancel discards it;
 * with anything written, Cancel asks first, inside the card.
 *
 * On a phone the same fields, in the same order, are the page sheet's
 * (`ComposeSheet`, H80): there is no seat to move, and the sheet's own ways
 * out — a drag down, the dimmed screen — ask through `dismissRef` as
 * Cancel does.
 */
export function DraftCard({
  draft,
  context,
  onReseat,
  onDiscard,
  onSave,
  dismissRef,
}: {
  draft: ComposeDraft;
  context: SheetContext;
  /** On the stack: the date rested, the draft is seated again. */
  onReseat?: (start: IsoDate, end: IsoDate | null) => void;
  onDiscard: () => void;
  onSave: (handoff: DropHandoff, snapshot: ComposerSnapshot) => void;
  /** Set to Cancel, for the frame around it to ask the same way. */
  dismissRef?: React.RefObject<(() => void) | null>;
}) {
  const composer = useComposer({
    context,
    group: draft.group,
    initial: draft.snapshot,
    day: draft.day ?? null,
  });
  const c = composer;
  const [confirming, setConfirming] = useState(false);
  const titleField = useRef<HTMLTextAreaElement>(null);
  const bodyField = useRef<HTMLTextAreaElement>(null);
  const { categories, group } = c;
  const groups = context.groups;

  // Seated again once the date rests: the chip's day, its end, else today.
  const start = composer.annotation?.date ?? context.today;
  const end = composer.annotation?.endDate ?? null;
  useEffect(() => {
    if (!onReseat) return;
    const timer = window.setTimeout(() => onReseat(start, end), RESEAT_MS);
    return () => window.clearTimeout(timer);
  }, [start, end, onReseat]);

  const cancel = (): void => {
    if (composer.touched) setConfirming(true);
    else onDiscard();
  };
  // Esc discards, or asks, from anywhere while the draft is open; not
  // while an IME is composing, whose Esc is its own.
  // Asked already, Esc is Keep writing, as a dialog's Esc is.
  const escape = (): void => (confirming ? setConfirming(false) : cancel());
  const cancelRef = useRef(escape);
  useEffect(() => {
    cancelRef.current = escape;
    if (dismissRef) dismissRef.current = cancel;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.isComposing) return;
      event.preventDefault();
      cancelRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // The title grows with what is written, a line at a time; it never
  // scrolls inside itself or shows a bar.
  useLayoutEffect(() => {
    const el = titleField.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [c.titleText]);

  const save = (): void => {
    // Under the draft's own id, so the post keeps its seat; the photos stay
    // up on a refusal, for the draft opened again with them.
    const snapshot = composer.snapshot();
    onSave(composer.handoff(draft.id, { keepOnRefusal: true }), snapshot);
  };

  return (
    <div
      data-draft-card={draft.id}
      role="form"
      aria-label="New page"
      className="text-ink relative flex h-full flex-col"
    >
      {/* The page's skeleton (H80, ninth pass): the date first, `…` at the
          end of its row (the description, 0037); then the icon and the
          title; then the category row; then the content. */}
      <div
        data-draft-header
        className="flex shrink-0 items-start justify-between gap-3 pt-3 pr-3 pl-5"
      >
        <div className="pt-1.5">
          <DraftDate composer={c} today={context.today} />
        </div>
        <ComposeTop describing={c.describing} onDescribing={c.setDescribing} />
      </div>
      <div data-draft-title-row className="flex shrink-0 items-center gap-1.5 pr-3 pl-5">
        <EmojiInput
          value={c.icon}
          onChange={c.setIcon}
          label="Icon"
          placeholder={
            (group
              ? group.categories.find((l) => l.id === c.pick?.groupCategoryId)?.icon
              : categories.find((cat) => cat.id === c.categoryId)?.icon) ?? '🙂'
          }
          className="w-10 shrink-0 bg-transparent text-center text-3xl/none"
        />
        <textarea
          ref={titleField}
          value={c.titleText}
          onChange={(event) => c.setTitleText(event.target.value.replace(/\n/g, ''))}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            if (isComposing(event)) return;
            bodyField.current?.focus();
          }}
          placeholder="Title"
          rows={1}
          aria-label="Title"
          data-sheet-title
          className={`writing-field ${DETAIL_TITLE_CLASS} text-main-900 placeholder:text-main-900 min-w-0 flex-1 resize-none overflow-hidden leading-tight outline-none placeholder:opacity-30`}
        />
      </div>
      <DraftCategoryRow composer={c} groups={groups} />
      {draft.error ? (
        <p role="alert" data-draft-error className="shrink-0 px-5 pt-1 text-sm text-gray-500">
          {draft.error}
        </p>
      ) : null}
      {c.describing ? (
        <textarea
          value={c.description}
          onChange={(event) => c.setDescription(event.target.value)}
          autoFocus
          rows={1}
          maxLength={2000}
          placeholder="Describe this page"
          aria-label="Description"
          data-compose-description-field
          className="writing-field text-ink placeholder:text-ink mx-5 mt-2 shrink-0 resize-none border-b border-gray-200 pb-3 text-sm/relaxed outline-none placeholder:opacity-30"
        />
      ) : null}
      {/* The body fills what is left and scrolls inside it. Backspace at its
          very start walks back up to the title, as a notes app does. */}
      <textarea
        ref={bodyField}
        value={c.bodyText}
        onChange={(event) => c.setBodyText(event.target.value)}
        onKeyDown={(event) => {
          const el = event.currentTarget;
          if (event.key !== 'Backspace' || el.selectionStart !== 0 || el.selectionEnd !== 0) return;
          if (isComposing(event)) return;
          event.preventDefault();
          const title = titleField.current;
          if (!title) return;
          title.focus();
          title.setSelectionRange(title.value.length, title.value.length);
        }}
        placeholder="Enter the content"
        // The content is what is written first (H75): the cursor starts here.
        autoFocus
        aria-label="Content"
        data-sheet-body
        className="writing-field text-ink placeholder:text-ink min-h-16 w-full flex-1 resize-none overflow-y-auto overscroll-contain px-5 pt-3 text-[15px]/relaxed outline-none placeholder:opacity-30"
      />

      {/* Pinned to the card's bottom, above the keyboard: the image row,
          where it is shared, one group on one left edge; then Cancel and
          Save, Save taking the rest of the row. */}
      <div
        data-draft-footer
        className="flex shrink-0 flex-col gap-3 px-5 pt-2"
        style={{ paddingBottom: BOTTOM_PAD }}
      >
        <DraftImages paths={c.mediaPaths} media={c.media} />
        {/* Where it is shared, said while it is written (H75): only from Home. */}
        {group ? null : (
          <DraftShare
            groups={groups}
            shared={c.audience}
            startCategory={(groupId) =>
              fallbackCategory(
                categories.find((cat) => cat.id === c.categoryId)?.name ?? null,
                groups.find((p) => p.id === groupId)?.categories ?? [],
              )
            }
            onTurn={(groupId, groupCategoryId) =>
              c.setShare((was) =>
                groupCategoryId ? shareOn(was, groupId, groupCategoryId) : shareOff(was, groupId),
              )
            }
            // Picked by hand: manual for this draft only, never remembered (H75).
            onPick={(groupId, groupCategoryId) =>
              c.setShare((was) => shareCategory(was, groupId, groupCategoryId))
            }
          />
        )}
        <div className="flex items-center gap-3 pt-1">
          <button
            type="button"
            data-draft-cancel
            onClick={cancel}
            className="-ml-2 rounded-full px-2 py-1.5 text-sm font-medium text-gray-500"
          >
            Cancel
          </button>
          {/* The one filled thing on the card: action (H20f). */}
          <button
            type="button"
            data-draft-save
            disabled={!c.canCommit}
            onClick={save}
            className="bg-main-900 flex-1 rounded-full px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-30"
          >
            Save
          </button>
        </div>
      </div>
      {confirming ? (
        // Asked inside the card, never a browser dialog (H80).
        <div
          role="alertdialog"
          aria-label="Discard this page?"
          data-draft-confirm
          className="surface absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 rounded-[24px] bg-white px-6"
        >
          <p className="text-ink text-base font-semibold">Discard this page?</p>
          <div className="flex gap-2">
            <button
              type="button"
              data-draft-keep
              autoFocus
              onClick={() => setConfirming(false)}
              className="text-ink rounded-full border border-gray-200 px-4 py-2 text-sm font-medium"
            >
              Keep writing
            </button>
            <button
              type="button"
              data-draft-discard
              onClick={onDiscard}
              className="text-ink rounded-full px-4 py-2 text-sm font-medium underline-offset-2 hover:underline"
            >
              Discard
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
