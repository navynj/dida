'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import type { CommitResult } from '@/features/input-sheet/commit';
import { useInputSheet } from '@/features/input-sheet/sheet-provider';
import { deleteNote, setNoteLock } from '@/features/note-sheet/actions';
import type { MyCategory } from '@/lib/queries/profile';
import type { NoteWithPage } from '@/lib/queries/notes';
import { mediaMetaOf } from '@/lib/ripple-media';
import type { IsoDate } from '@/lib/time';
import { useOptimisticAction, type ActionOutcome } from '@/lib/use-optimistic-action';
import { discardingOnRefusal } from '@/features/input-sheet/media-field';

import { deleteJointPage } from '@/features/group/actions';
import { offerInstall } from '@/features/install/install-state';
import { usePeople } from '@/features/people/people-provider';
import { AuthorFace } from './page-authors';
import { NoteByline } from './note-byline';
import { PageFooter } from './page-footer';
import { inThread, latestFromOthers, type NoteResponsesValue } from '@/features/responses/model';
import { NoteResponses, type ResponsesMode } from '@/features/responses/note-responses';
import { isUnseen, rememberSeen, useSeenBefore } from '@/features/responses/seen';
import { useOpenedAt, useNoteResponses } from '@/features/responses/use-note-responses';
import { PENDING_MARK, quotable, quoteMarks, type Quote } from '@/features/responses/quotes';
import { QuoteCard } from '@/features/responses/quote-replies';
import { QuoteSelect } from '@/features/responses/quote-select';
import { authorClock } from '@/features/group/times';

import { deletePage, setPagePinned, updatePageHeader, setPageDescription } from './actions';
import { addBlock, editBlock } from './block-actions';
import { PageDescription } from './page-description';
import { orderBlocks } from './block-day';
import { BlockEditor, type BlockDraft, type EditorTarget } from './block-editor';
import { AddRow } from './add-row';
import { CompactBar } from './compact-bar';
import { HeaderMenu } from './header-menu';
import { BlockView } from './block';
import { NoteThread } from './note-thread';
import { respondingThreads, TABS_FROM, type ThreadPlace } from './thread-tabs';
import { useClosePage } from './page-modal';
import { PageHeader, type HeaderEdit } from './page-header';
import type { PageSummary } from './summary';

/**
 * The page read inside a group (review): the same page as Home's, with each
 * note's author, and edits by right — my own page fully; a joint
 * page's title and icon by any current member, notes by their authors;
 * someone else's page read only. Notes I did not write are read only.
 */
export type GroupContext = {
  groupId: string;
  me: string;
  scope: 'mine' | 'joint' | 'theirs';
  /** Initials by author, for every note's avatar. */
  initialsOf: Record<string, string>;
  /** The group category's chip, in place of my category tags. */
  categoryChip: { icon: string | null; name: string } | null;
  /** A joint page goes only while every note on it is mine (0011). */
  canDeleteJoint: boolean;
  /** Each author's zone (0013): a note's time shows in mine, theirs after it when they differ. */
  zoneOf: Record<string, string>;
};

/** A block action's result, read as a plain outcome: the dormant refusals have no surface here. */
function outcome(result: CommitResult): ActionOutcome {
  if (result.ok) return { ok: true };
  return {
    ok: false,
    message: result.reason === 'error' ? result.message : 'That could not be saved.',
  };
}

const NO_RESPONSES: NoteResponsesValue = { reactions: [], replies: [] };

/** What the page holds and edits: the post and its blocks, as one value. */
type PageState = { page: PageSummary; blocks: NoteWithPage[]; lockedIds: string[] };

/** The tab that reads every group's thread at once (review); a group id is never this. */
const ALL_TAB = 'all';

/**
 * A post's detail (SPEC 5, H21c), shown in the page sheet over the screen it
 * was opened from (review): the header stack; the blocks oldest first, each
 * edited in place; an add slot at the bottom that starts a new block on the
 * page. No sheet here.
 *
 * Every change shows the moment it is made and the action runs behind it
 * (CLAUDE.md, the principle): a saved block reads saved, a deleted one is
 * gone, a pin is pinned, and the page re-reads inside the same transition.
 *
 * On a wide screen the page is two halves (review): the header stays on the
 * left, the blocks and the add slot read down the right.
 *
 * A block whose post I can no longer read (a joint page of a group I left)
 * renders here as an untitled post of one: read, and deleted, never written
 * on — it has no post of mine to write on (H24).
 */
export function PageView({
  page,
  blocks,
  photos,
  lockedIds,
  categories,
  timeZone,
  today,
  initials = '',
  audience = null,
  groupTags = [],
  group = null,
  writing = false,
  responses = NO_RESPONSES,
  respondable = false,
  threads = [],
  initialsOf = {},
  sideGroup = null,
}: {
  page: PageSummary;
  /** Oldest first. */
  blocks: NoteWithPage[];
  photos: Record<string, (string | null)[]>;
  lockedIds: string[];
  categories: MyCategory[];
  timeZone: string;
  today: IsoDate;
  /** The author's initials, for each note's avatar in the thread (round 3). */
  initials?: string;
  /** The Audience chip for the header (H23). */
  audience?: ReactNode;
  /** Where it is or was in a group (0015): "<Group> · <emoji> <group category>". */
  groupTags?: string[];
  /** Read inside a group (review). */
  group?: GroupContext | null;
  /** Opened to write: the next block's editor is up from the start (Board view's "Add your side"). */
  writing?: boolean;
  /** What readers left under its blocks (H25). */
  responses?: NoteResponsesValue;
  /** Someone besides me can see it, so its blocks take reactions and replies (H25). */
  respondable?: boolean;
  /**
   * My record on Home, the diaries it is shared to or holds a thread in
   * (0035; an off placement muted): each gets a tab once anyone writes
   * there, the row from two (H33, H75 revised; respondingThreads).
   */
  threads?: ThreadPlace[];
  /** Initials by author, for others' notes read on Home (0035). */
  initialsOf?: Record<string, string>;
  /**
   * Someone's record I am invited on in this group (0035): I may add my side,
   * written in this group.
   */
  sideGroup?: string | null;
}) {
  const scope = group?.scope ?? 'mine';
  const orphan = page.orphan;
  const router = useRouter();
  const { markDeleted, pendingEdits } = useInputSheet();
  // Inside the page sheet (review): a delete closes it over the screen beneath.
  const closeSheet = useClosePage();
  const { me } = usePeople();
  // Mine to edit: my own notes only — on Home others' are read there too (0035).
  const editable = (block: NoteWithPage): boolean =>
    group ? block.author_id === group.me : !me || block.author_id === me;
  const {
    value: held,
    run,
    message,
  } = useOptimisticAction<PageState>({
    page,
    blocks,
    lockedIds,
  });
  // Tabs per group on my record (0035): the one picked; else, opened at a
  // reply (a notification), its group's (0053); else All (review).
  const [picked, setTab] = useState<string | null>(null);
  const openedAt = useOpenedAt();
  const openedThread = responses.replies.find((r) => `reply-${r.id}` === openedAt)?.thread_group_id;
  const asked = picked ?? openedThread ?? ALL_TAB;
  // Responses are written into the group shown (0053); the tab asked for
  // until the tabs below are read, then corrected (a tab that went away).
  const answered = useNoteResponses(
    responses,
    group ? group.groupId : asked !== ALL_TAB && threads.length > 0 ? asked : null,
  );
  // A tab only for a diary someone wrote in, newest first, and a row of
  // tabs only from two of them (H33, H75 revised): read live, so a first
  // response adds one and deleting the last takes it away.
  const responding = respondingThreads(threads, held.blocks, answered.value, me ?? '');
  const tabbed = responding.length >= TABS_FROM ? responding : [];
  const tab = tabbed.some((t) => t.groupId === asked) ? asked : ALL_TAB;
  // The open tab gone (its last response deleted): back to All, and it
  // stays there if the tab comes back. Adjusted while rendering, not in an
  // effect, so the gone tab never paints.
  if (picked && picked !== ALL_TAB && !tabbed.some((t) => t.groupId === picked)) setTab(ALL_TAB);
  // Which blocks show: in a group, the owner's and that group's members'; on
  // Home with a group's tab, the owner's and that group's; on All, or with no
  // tabs, every one I can read — and a reply written there is the owner's
  // from no group, shown in every thread (0053).
  const shownGroup = group ? group.groupId : tab !== ALL_TAB ? tab : null;
  // Responses, the same way (0053): this group's thread, or the tab's, with
  // the owner's from no group.
  const thread = inThread(answered.value, shownGroup);
  // The header's title out of view: the compact bar shows (H75).
  const side = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const row = side.current?.querySelector('[data-page-title-row]');
    if (!row || typeof IntersectionObserver === 'undefined') return;
    const watch = new IntersectionObserver(
      ([entry]) =>
        setCompact(
          !entry.isIntersecting &&
            entry.boundingClientRect.bottom <= (entry.rootBounds?.top ?? 0) + 1,
        ),
      { root: side.current?.closest('[data-sheet-body]') ?? null },
    );
    watch.observe(row);
    return () => watch.disconnect();
  }, []);
  // On All, or with no tab row, where each group's part came from, "in
  // Pancake", as the card stack says it (H75); a group's own tab needs none.
  const labelOf = (groupId: string | null): string | null => {
    if (responding.length === 0 || tab !== ALL_TAB || !groupId) return null;
    return `in ${threads.find((t) => t.groupId === groupId)?.label ?? 'a group'}`;
  };
  // Opened at a reply from the board: its block, brought into view.
  const openedNote = thread.replies.find((r) => `reply-${r.id}` === openedAt)?.note_id;
  // Seen as of this open, on this device; its dots stay until the next (H25),
  // or until I tap that block's reactions or replies (Yoonji, in the session).
  const seenBefore = useSeenBefore(page.id);
  const [answeredSeen, setAnsweredSeen] = useState<string[]>([]);
  const seeAnswers = (id: string): void =>
    setAnsweredSeen((ids) => (ids.includes(id) ? ids : [...ids, id]));
  const fromOthers = latestFromOthers(thread, me ?? '', (id) =>
    blocks.some((b) => b.id === id && b.author_id === me),
  );
  useEffect(() => rememberSeen(page.id), [page.id]);
  // Invited to add my side, with none written yet (opened from "Add your
  // side", or a record shared to me with With): the moment install and
  // notifications are offered (H32), at most every 14 days.
  const invitedToSide = writing || (Boolean(sideGroup) && !blocks.some((b) => b.author_id === me));
  useEffect(() => {
    if (invitedToSide) offerInstall();
  }, [invitedToSide]);
  useEffect(() => {
    if (!openedAt) return;
    // The badge opens at the first block anyone reacted or replied to (H25).
    const target =
      openedAt === 'responded'
        ? document.querySelector('[data-reaction], [data-reply]')?.closest('[data-block-entry]')
        : document.getElementById(openedAt);
    target?.scrollIntoView({ block: 'center' });
  }, [openedAt, openedNote]);
  // A block being edited in place; a new one is written in the add row.
  const [editor, setEditor] = useState<EditorTarget | null>(null);
  // Replies to words in a note (H83), on one card at the words: the mark
  // it hangs from (found by a reply it holds, or `pending` for words just
  // selected), and the words a reply is being written to, if one is.
  const [pageRoot, setPageRoot] = useState<HTMLDivElement | null>(null);
  const [quoteCard, setQuoteCard] = useState<{
    noteId: string;
    markId: string;
    writing: Quote | null;
  } | null>(null);
  const closeQuote = useCallback(() => setQuoteCard(null), []);
  const lockedNow = held.lockedIds;
  const canQuote = useCallback(
    (noteId: string) => respondable && !lockedNow.includes(noteId),
    [respondable, lockedNow],
  );
  // Words just selected: marked as pending, the field open beside them.
  const startQuote = useCallback(
    (noteId: string, quote: Quote) =>
      setQuoteCard({ noteId, markId: PENDING_MARK, writing: quote }),
    [],
  );
  const marksOf = (block: NoteWithPage) =>
    quoteMarks(block.body ?? '', [
      ...thread.replies.filter((r) => r.note_id === block.id),
      ...(quoteCard?.noteId === block.id && quoteCard.markId === PENDING_MARK && quoteCard.writing
        ? [{ id: PENDING_MARK, quote: quoteCard.writing.text, quote_at: quoteCard.writing.at }]
        : []),
    ]);
  const showsBlock = (block: NoteWithPage): boolean =>
    !block.thread_group_id || shownGroup === null || block.thread_group_id === shownGroup;

  /** A header change, shown at once: the post's category and range are what its blocks take (H24). */
  function editHeader(edit: HeaderEdit): Promise<void> {
    const range = edit.declaredStart
      ? { start: edit.declaredStart, end: edit.declaredEnd ?? edit.declaredStart }
      : null;
    run(
      (current) => ({
        ...current,
        page: {
          ...current.page,
          title: edit.title,
          icon: edit.icon,
          declaredCategoryId: edit.declaredCategoryId,
          categoryIds: edit.declaredCategoryId ? [edit.declaredCategoryId] : [],
          ...(range ? { declaredRange: range, range } : {}),
        },
      }),
      () => updatePageHeader(held.page.id, edit),
      'Saved',
    );
    return Promise.resolve();
  }

  // The description's field (review): there when it has words, else only
  // once asked for from the header's menu, so it is not taken for a block.
  const describable = !orphan && (scope === 'mine' || scope === 'joint');
  const [describing, setDescribing] = useState(false);
  const descriptionShown = describing || Boolean(held.page.description);
  function toggleDescription(): void {
    if (!descriptionShown) {
      setDescribing(true);
      return;
    }
    // Hidden again: back to no description, its words with it.
    setDescribing(false);
    if (held.page.description) describe('');
  }

  /** The description, shown at once (0037); empty takes it off. */
  function describe(text: string): void {
    run(
      (current) => ({ ...current, page: { ...current.page, description: text || null } }),
      () => setPageDescription(held.page.id, text),
      text ? 'Description saved' : 'Description removed',
    );
  }

  function pin(pinned: boolean): Promise<void> {
    run(
      (current) => ({
        ...current,
        page: { ...current.page, pinnedAt: pinned ? new Date().toISOString() : null },
      }),
      () => setPagePinned(held.page.id, pinned),
    );
    return Promise.resolve();
  }

  /** The block as the screen should show it: its words, photos, and its day on a range (0031). */
  function shaped(base: NoteWithPage, draft: BlockDraft): NoteWithPage {
    return {
      ...base,
      body: draft.note.trim().length > 0 ? draft.note : null,
      media: draft.media,
      media_meta: { ...mediaMetaOf(base.media_meta), ...draft.mediaMeta },
      ...(draft.occurredOn ? { occurred_on: draft.occurredOn } : {}),
      ...(draft.videoPreviews !== undefined ? { video_previews: draft.videoPreviews } : {}),
    };
  }

  function saveBlock(target: EditorTarget, draft: BlockDraft): void {
    setEditor(null);
    if (target.kind === 'edit') {
      const block = target.block;
      run(
        (current) => ({
          ...current,
          blocks: current.blocks.map((b) => (b.id === block.id ? shaped(b, draft) : b)),
        }),
        async () =>
          outcome(
            await discardingOnRefusal(
              () =>
                editBlock({
                  id: block.id,
                  note: draft.note,
                  media: draft.media,
                  mediaMeta: draft.mediaMeta,
                  ...(draft.occurredOn ? { occurredOn: draft.occurredOn } : {}),
                  ...(draft.videoPreviews !== undefined
                    ? { videoPreviews: draft.videoPreviews }
                    : {}),
                }),
              draft.uploaded,
            )(),
          ),
      );
      return;
    }
    const placeholder: NoteWithPage = shaped(
      {
        id: draft.id,
        author_id: group?.me ?? me ?? '',
        body: null,
        media: [],
        occurred_on: null,
        occurred_time: null,
        started_at: null,
        ended_at: null,
        planned: false,
        participants: [],
        created_at: new Date().toISOString(),
        // Mine, written now: today in my zone, as the trigger will store it.
        written_on: today,
        parent_note_id: null,
        thread_group_id: sideGroup,
        video_previews: true,
        is_welcome: false,
        media_meta: {},
        page_id: target.pageId,
        page: {
          declared_start: held.page.declaredRange?.start ?? null,
          title: held.page.title,
        },
      },
      draft,
    );
    run(
      (current) => ({
        ...current,
        blocks: [...current.blocks, placeholder],
        page: { ...current.page, count: current.page.count + 1 },
      }),
      async () =>
        outcome(
          await discardingOnRefusal(
            () =>
              addBlock({
                id: draft.id,
                note: draft.note,
                media: draft.media,
                mediaMeta: draft.mediaMeta,
                pageId: target.pageId,
                ...(sideGroup ? { threadGroupId: sideGroup } : {}),
                ...(draft.occurredOn ? { occurredOn: draft.occurredOn } : {}),
                ...(draft.videoPreviews !== undefined
                  ? { videoPreviews: draft.videoPreviews }
                  : {}),
              }),
            draft.uploaded,
          )(),
        ),
    );
  }

  function removeBlock(block: NoteWithPage): void {
    setEditor(null);
    run(
      (current) => ({
        ...current,
        blocks: current.blocks.filter((b) => b.id !== block.id),
        page: { ...current.page, count: Math.max(0, current.page.count - 1) },
      }),
      async () => outcome(await deleteNote(block.id)),
    );
  }

  function lockBlock(block: NoteWithPage, locked: boolean): void {
    run(
      (current) => ({
        ...current,
        lockedIds: locked
          ? [...current.lockedIds, block.id]
          : current.lockedIds.filter((id) => id !== block.id),
      }),
      async () => outcome(await setNoteLock(block.id, locked)),
    );
  }

  // An edit made from the sheet a moment ago shows at once (review).
  const edited = pendingEdits[held.page.id];
  const headerPage = edited
    ? {
        ...held.page,
        title: edited.title,
        icon: edited.icon,
        declaredCategoryId:
          edited.declaredCategoryId !== undefined
            ? edited.declaredCategoryId
            : held.page.declaredCategoryId,
      }
    : held.page;

  // Who wrote it: a record's owner — me, or whoever wrote its blocks from no
  // group (a member's side is always written in one) — or a joint record's
  // writers in the order of their first block.
  const writers = [...new Set(blocks.flatMap((b) => (b.author_id ? [b.author_id] : [])))];
  const owner =
    scope === 'mine'
      ? (group?.me ?? me)
      : blocks.find((b) => b.author_id && !b.thread_group_id)?.author_id;
  // The record's own, mine on my record: whose the add slot calls theirs (H75).
  // Someone's record I am invited on is never mine, wherever it is read.
  const ownRecord = scope === 'mine' && !sideGroup;

  // By day inside a range, then as written (0031).
  const shown = orderBlocks(held.blocks.filter(showsBlock), held.page.declaredRange);
  // Who is in it (H75): the owner, then everyone who added a block shown,
  // in the order of their first; a joint record's writers. Removed parts
  // have no one.
  const authorIds = [
    ...new Set([
      ...(scope === 'joint' ? writers : owner ? [owner] : []),
      ...shown.flatMap((b) => (b.author_id ? [b.author_id] : [])),
    ]),
  ];
  const faces: Record<string, string> = {
    ...group?.initialsOf,
    ...initialsOf,
    ...(me && initials ? { [me]: initials } : {}),
  };
  // Every block shown is one person's, and that person the record's own:
  // read as a single post, not a thread of one (testers).
  const solo =
    shown.every((b) => b.author_id !== null && b.author_id === shown[0].author_id) &&
    (shown.length === 0 || !owner || shown[0].author_id === owner);
  // Something new from someone else on my note since I last opened it (H25).
  const dotOn = (block: NoteWithPage): boolean =>
    block.author_id === me &&
    !answeredSeen.includes(block.id) &&
    isUnseen(fromOthers[block.id], seenBefore);

  // Where each Reply writes and opens (H): a group's view writes in that
  // group; my record's All tab writes to me alone above, and to each group
  // at the end of its run; a record with no tabs, as it always has.
  const responsesMode: ResponsesMode =
    shownGroup !== null
      ? { kind: 'group' }
      : responding.length > 0 && owner
        ? {
            kind: 'all',
            owner,
            groups: Object.fromEntries(threads.map((t) => [t.groupId, t.label])),
          }
        : { kind: 'plain' };

  /** A block's body, the same in both layouts: read, edited, deleted alike. */
  function entryBody(block: NoteWithPage): ReactNode {
    return (
      <div id={`block-${block.id}`} data-block-entry={block.id} className="pb-2">
        {editor?.kind === 'edit' && editor.block.id === block.id ? (
          <BlockEditor
            target={editor}
            range={held.page.declaredRange}
            today={today}
            onSubmit={(draft) => saveBlock(editor, draft)}
            onDelete={() => removeBlock(block)}
            onLock={(locked) => lockBlock(block, locked)}
            onCancel={() => setEditor(null)}
          />
        ) : block.author_id === null ? (
          // Its author's part, gone with them; what others said
          // to it stays (0061, H46).
          <>
            <p data-removed-part className="py-1 text-sm text-gray-500">
              This part was removed
            </p>
            <NoteResponses
              noteId={block.id}
              noteAuthor=""
              value={thread}
              canRespond={false}
              onReact={(emoji) => answered.react(block.id, emoji)}
              on={answered.handlers(block.id)}
              mode={responsesMode}
            />
          </>
        ) : (
          <>
            <BlockView
              block={block}
              range={held.page.declaredRange}
              photos={photos[block.id] ?? []}
              clock={
                group
                  ? authorClock(
                      block.started_at ?? block.created_at,
                      timeZone,
                      group.zoneOf[block.author_id] ?? timeZone,
                    )
                  : null
              }
              timeZone={timeZone}
              marks={marksOf(block)}
              openMark={quoteCard?.noteId === block.id ? quoteCard.markId : null}
              onOpenQuote={(ids) =>
                setQuoteCard((open) =>
                  open && ids.includes(open.markId)
                    ? open.writing
                      ? open
                      : null
                    : { noteId: block.id, markId: ids[0], writing: null },
                )
              }
              onEdit={
                editable(block)
                  ? () =>
                      setEditor({
                        kind: 'edit',
                        block,
                        locked: held.lockedIds.includes(block.id),
                      })
                  : undefined
              }
            />
            <div onPointerDownCapture={() => seeAnswers(block.id)}>
              <NoteResponses
                noteId={block.id}
                noteAuthor={block.author_id}
                value={thread}
                canRespond={respondable && !held.lockedIds.includes(block.id)}
                onReact={(emoji) => answered.react(block.id, emoji)}
                on={answered.handlers(block.id)}
                mode={responsesMode}
              />
            </div>
          </>
        )}
      </div>
    );
  }

  /** The card at the words (H83): the mark's replies, and the field when writing. */
  function quotesOpen(): ReactNode {
    if (!quoteCard) return null;
    const { noteId, markId, writing } = quoteCard;
    const block = held.blocks.find((b) => b.id === noteId);
    if (!block?.author_id) return null;
    const mark = marksOf(block).find((m) => m.ids.includes(markId));
    if (!mark) return null;
    const again = quotable(block.body ?? '', mark.start, mark.end);
    const on = answered.handlers(block.id);
    return (
      <QuoteCard
        markId={markId}
        replies={thread.replies.filter((r) => mark.ids.includes(r.id))}
        noteAuthor={block.author_id}
        on={on}
        writing={writing !== null}
        onWrite={
          canQuote(block.id) && again ? () => setQuoteCard({ ...quoteCard, writing: again }) : null
        }
        onSend={(body) => {
          if (!writing) return;
          // Written where the Reply under the block writes: to me alone on
          // my record's All (H77), else the page's thread.
          const id = on.reply(body, responsesMode.kind === 'all' ? null : undefined, writing);
          // The card stays at the words, now on the reply just written.
          setQuoteCard(id ? { noteId, markId: id, writing: null } : null);
        }}
        onClose={closeQuote}
      />
    );
  }

  async function remove(): Promise<void> {
    // Gone the moment it is asked for, from every surface (CLAUDE.md,
    // the principle): back where it came from, and the rows follow. A
    // block read alone is its own post, so deleting it deletes the block.
    markDeleted(held.page.id);
    if (closeSheet) closeSheet();
    else router.push('/');
    // The rows follow in the action's own response (revalidatePath).
    await (scope === 'joint'
      ? deleteJointPage(group!.groupId, held.page.id)
      : orphan
        ? deleteNote(held.page.id)
        : deletePage(held.page.id));
  }
  const canPin = !orphan && scope !== 'theirs';
  const canDelete = scope === 'mine' || (scope === 'joint' && group!.canDeleteJoint);
  const descriptionMenu = describable
    ? { shown: descriptionShown, onToggle: toggleDescription }
    : null;

  return (
    // At least the panel's height on a wide screen, so a short page's add
    // row sits at the foot with the room above it (H80, twelfth pass).
    <div
      ref={setPageRoot}
      data-page-view
      className="flex flex-1 flex-col bg-white pt-1 lg:min-h-full"
    >
      <QuoteSelect root={pageRoot} canQuote={canQuote} onQuote={startQuote} />
      {quotesOpen()}
      {/* The header in one line once its title is gone (H75). */}
      <CompactBar
        shown={compact}
        icon={
          headerPage.icon ??
          (group
            ? (group.categoryChip?.icon ?? null)
            : (categories.find((c) => c.id === headerPage.categoryIds[0])?.icon ?? null))
        }
        title={headerPage.title}
        untitled={headerPage.ghostTitle ?? 'Untitled'}
        audience={audience}
        menu={
          <HeaderMenu
            pinned={headerPage.pinnedAt !== null}
            count={headerPage.count}
            canPin={canPin}
            canDelete={canDelete}
            description={descriptionMenu}
            onPin={pin}
            onDelete={remove}
          />
        }
        ruled={tabbed.length === 0}
      />
      <div ref={side} data-page-side className="flex flex-col">
        <PageHeader
          // Remounted when an edit from the sheet lands, so it reads the new words.
          key={`${headerPage.id}:${headerPage.title}:${headerPage.icon ?? ''}`}
          page={headerPage}
          categories={categories}
          today={today}
          onEdit={editHeader}
          onPin={pin}
          audience={audience}
          editLevel={
            orphan ? 'none' : scope === 'mine' ? 'all' : scope === 'joint' ? 'title' : 'none'
          }
          canPin={canPin}
          canDelete={canDelete}
          categoryChip={group ? group.categoryChip : undefined}
          description={descriptionMenu}
          // Who wrote it, at the top row's left (H80, eighth pass): the
          // owner, or a joint record's first writer.
          author={
            authorIds[0] ? (
              <AuthorFace
                id={authorIds[0]}
                initialsOf={faces}
                data={{ 'data-byline-author': authorIds[0] }}
              />
            ) : null
          }
          place={
            // With tabs, the tabs and the Audience chip say where it is (H75);
            // with the chip, the chip alone (H80): the line would say it twice.
            // On a record that is not mine there is no chip, and the line stays.
            groupTags.length > 0 && tabbed.length === 0 && !audience ? (
              <p data-origin-tags className="flex flex-wrap gap-x-3 text-xs text-gray-500">
                {groupTags.map((tag) => (
                  <span key={tag} data-origin-tag>
                    {tag}
                  </span>
                ))}
              </p>
            ) : null
          }
          onDelete={remove}
        />

        {/* Its description (0037): under the header, a divider from the notes. */}
        {descriptionShown ? (
          <PageDescription
            value={held.page.description}
            editable={describable}
            // Just asked for: the field open and in focus, its placeholder faint.
            opened={describing && !held.page.description}
            onSave={describe}
            onEmpty={() => setDescribing(false)}
          />
        ) : null}

        {message || answered.message ? (
          <p role="alert" className="pb-4 text-sm text-gray-500">
            {message ?? answered.message}
          </p>
        ) : null}
      </div>

      <div data-page-blocks className="flex flex-col">
        {tabbed.length > 0 ? (
          // All, then a tab per group whose members wrote on my record (0035;
          // review): underlined tabs, the chosen one in ink, as the toolbar's.
          // Pinned under the compact bar while the header scrolls away (H75),
          // whole and in view over the notes; edge to edge on white, a
          // hairline under them; wider than the panel, sideways, never wrapped.
          <div
            role="tablist"
            data-thread-tabs
            className="no-scrollbar sticky top-12 z-10 -mx-6 flex overflow-x-auto border-b border-gray-100 bg-white px-6 lg:-mx-8 lg:px-8"
          >
            {[{ groupId: ALL_TAB, label: 'All', count: 0, off: false }, ...tabbed].map((t) => {
              const on = tab === t.groupId;
              return (
                <button
                  key={t.groupId}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  data-thread-tab={t.groupId}
                  data-off={t.off ? '' : undefined}
                  onClick={() => setTab(t.groupId)}
                  className={`relative shrink-0 cursor-pointer px-3 py-2.5 text-sm/5 whitespace-nowrap ${
                    on ? 'text-ink font-medium' : 'text-(--text-inactive)'
                  } ${t.off ? 'opacity-50' : ''}`}
                >
                  {t.groupId === ALL_TAB
                    ? 'All'
                    : t.off
                      ? `${t.label} (off)`
                      : // A zero reads as broken (testers): the name alone (H75).
                        t.count > 0
                        ? `${t.label} · ${t.count}`
                        : t.label}
                  {on ? (
                    <span
                      aria-hidden
                      className="bg-ink absolute inset-x-2 bottom-0 h-0.5 rounded-full"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}
        {/* One person's page reads as one post (testers): its words straight
          under the header, the face once, in the byline. Once someone else
          adds theirs, each block an entry of its own, threaded avatar to
          avatar (round 3), the author's first. */}
        <div data-blocks className="py-2">
          {solo ? (
            <div data-solo-blocks className="flex flex-col gap-4">
              {shown.map((block) => (
                <div key={block.id} data-solo-entry={block.id} className="relative">
                  {dotOn(block) ? (
                    <span
                      aria-label="New reactions or replies"
                      data-responses-unseen
                      className="bg-main-900 absolute top-1 -left-3 h-2 w-2 rounded-full"
                    />
                  ) : null}
                  {entryBody(block)}
                </div>
              ))}
            </div>
          ) : (
            <NoteThread
              initials={initials}
              entries={shown.map((block) => ({
                id: block.id,
                // Each note keeps its author in a group (H23), and on Home
                // someone else's on my record (0035). A removed part has none.
                initials:
                  block.author_id === null
                    ? ''
                    : group
                      ? (group.initialsOf[block.author_id] ?? '')
                      : block.author_id !== me && initialsOf[block.author_id]
                        ? initialsOf[block.author_id]
                        : undefined,
                authorId: block.author_id ?? undefined,
                removed: block.author_id === null,
                dot: dotOn(block),
                // Whose, when, and on All where it was written, on the note's
                // first line as a reply says it (H80, twelfth pass).
                meta:
                  block.author_id === null ? undefined : (
                    <NoteByline
                      authorId={block.author_id}
                      at={block.created_at}
                      where={block.author_id !== owner ? labelOf(block.thread_group_id) : null}
                    />
                  ),
                body: entryBody(block),
              }))}
            />
          )}
        </div>
      </div>

      {/* The add row: the seat of the next block, pinned at the foot where the
        story continues (H75, H80 twelfth pass). Someone else's page takes
        no words of mine (review), unless I am invited on it here (0035). */}
      {(scope === 'theirs' && !sideGroup) || orphan ? null : (
        <PageFooter>
          <AddRow
            label={ownRecord ? 'Add to this page' : 'Add yours too'}
            me={group?.me ?? me}
            initials={initials}
            range={held.page.declaredRange}
            today={today}
            autoFocus={writing}
            onSubmit={(draft) => saveBlock({ kind: 'add', pageId: held.page.id }, draft)}
          />
        </PageFooter>
      )}
    </div>
  );
}
