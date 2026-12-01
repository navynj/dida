'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import type { CommitResult } from '@/features/input-sheet/commit';
import { useInputSheet } from '@/features/input-sheet/sheet-provider';
import { deleteRipple, setRippleLock } from '@/features/ripple-sheet/actions';
import type { MyCategory } from '@/lib/queries/profile';
import type { RippleWithSplash } from '@/lib/queries/ripples';
import { mediaMetaOf } from '@/lib/ripple-media';
import type { IsoDate } from '@/lib/time';
import { useOptimisticAction, type ActionOutcome } from '@/lib/use-optimistic-action';
import { discardingOnRefusal } from '@/features/input-sheet/media-field';

import { deleteJointSplash } from '@/features/pool/actions';
import { offerInstall } from '@/features/install/install-state';
import { usePeople } from '@/features/people/people-provider';
import { AuthorFace } from './splash-authors';
import { NoteByline } from './note-byline';
import { PageFooter } from './page-footer';
import { inThread, latestFromOthers, type RippleResponsesValue } from '@/features/responses/model';
import { RippleResponses, type ResponsesMode } from '@/features/responses/ripple-responses';
import { isUnseen, rememberSeen, useSeenBefore } from '@/features/responses/seen';
import { useOpenedAt, useRippleResponses } from '@/features/responses/use-ripple-responses';
import { PENDING_MARK, quotable, quoteMarks, type Quote } from '@/features/responses/quotes';
import { QuoteCard } from '@/features/responses/quote-replies';
import { QuoteSelect } from '@/features/responses/quote-select';
import { authorClock } from '@/features/pool/times';

import { deleteSplash, setSplashPinned, updateSplashHeader, setSplashDescription } from './actions';
import { addBlock, editBlock } from './block-actions';
import { SplashDescription } from './splash-description';
import { orderBlocks } from './block-day';
import { BlockEditor, type BlockDraft, type EditorTarget } from './block-editor';
import { AddRow } from './add-row';
import { CompactBar } from './compact-bar';
import { HeaderMenu } from './header-menu';
import { BlockView } from './block';
import { RippleThread } from './ripple-thread';
import { respondingThreads, TABS_FROM, type ThreadPlace } from './thread-tabs';
import { useCloseSplash } from './splash-modal';
import { SplashHeader, type HeaderEdit } from './splash-header';
import type { SplashSummary } from './summary';

/**
 * The page read inside a pool (review): the same page as Home's, with each
 * ripple's author, and edits by right — my own splash fully; a joint
 * splash's title and icon by any current member, ripples by their authors;
 * someone else's splash read only. Ripples I did not write are read only.
 */
export type PoolContext = {
  poolId: string;
  me: string;
  scope: 'mine' | 'joint' | 'theirs';
  /** Initials by author, for every ripple's avatar. */
  initialsOf: Record<string, string>;
  /** The pool lane's chip, in place of my lane tags. */
  laneChip: { icon: string | null; name: string } | null;
  /** A joint splash goes only while every ripple on it is mine (0011). */
  canDeleteJoint: boolean;
  /** Each author's zone (0013): a ripple's time shows in mine, theirs after it when they differ. */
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

const NO_RESPONSES: RippleResponsesValue = { reactions: [], replies: [] };

/** What the page holds and edits: the post and its blocks, as one value. */
type PageState = { splash: SplashSummary; blocks: RippleWithSplash[]; lockedIds: string[] };

/** The tab that reads every pool's thread at once (review); a pool id is never this. */
const ALL_TAB = 'all';

/**
 * A post's detail (SPEC 5, H21c), shown in the splash sheet over the screen it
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
 * A block whose post I can no longer read (a joint splash of a pool I left)
 * renders here as an untitled post of one: read, and deleted, never written
 * on — it has no post of mine to write on (H24).
 */
export function SplashPage({
  splash,
  blocks,
  photos,
  lockedIds,
  categories,
  timeZone,
  today,
  initials = '',
  audience = null,
  poolTags = [],
  pool = null,
  writing = false,
  responses = NO_RESPONSES,
  respondable = false,
  threads = [],
  initialsOf = {},
  sidePool = null,
}: {
  splash: SplashSummary;
  /** Oldest first. */
  blocks: RippleWithSplash[];
  photos: Record<string, (string | null)[]>;
  lockedIds: string[];
  categories: MyCategory[];
  timeZone: string;
  today: IsoDate;
  /** The author's initials, for each ripple's avatar in the thread (round 3). */
  initials?: string;
  /** The Audience chip for the header (H23). */
  audience?: ReactNode;
  /** Where it is or was in a pool (0015): "<Pool> · <emoji> <pool lane>". */
  poolTags?: string[];
  /** Read inside a pool (review). */
  pool?: PoolContext | null;
  /** Opened to write: the next block's editor is up from the start (Board view's "Add your side"). */
  writing?: boolean;
  /** What readers left under its blocks (H25). */
  responses?: RippleResponsesValue;
  /** Someone besides me can see it, so its blocks take reactions and replies (H25). */
  respondable?: boolean;
  /**
   * My record on Home, the diaries it is shared to or holds a thread in
   * (0035; an off placement muted): each gets a tab once anyone writes
   * there, the row from two (H33, H75 revised; respondingThreads).
   */
  threads?: ThreadPlace[];
  /** Initials by author, for others' ripples read on Home (0035). */
  initialsOf?: Record<string, string>;
  /**
   * Someone's record I am invited on in this pool (0035): I may add my side,
   * written in this pool.
   */
  sidePool?: string | null;
}) {
  const scope = pool?.scope ?? 'mine';
  const orphan = splash.orphan;
  const router = useRouter();
  const { markDeleted, pendingEdits } = useInputSheet();
  // Inside the splash sheet (review): a delete closes it over the screen beneath.
  const closeSheet = useCloseSplash();
  const { me } = usePeople();
  // Mine to edit: my own ripples only — on Home others' are read there too (0035).
  const editable = (block: RippleWithSplash): boolean =>
    pool ? block.author_id === pool.me : !me || block.author_id === me;
  const {
    value: page,
    run,
    message,
  } = useOptimisticAction<PageState>({
    splash,
    blocks,
    lockedIds,
  });
  // Tabs per pool on my record (0035): the one picked; else, opened at a
  // reply (a notification), its pool's (0053); else All (review).
  const [picked, setTab] = useState<string | null>(null);
  const openedAt = useOpenedAt();
  const openedThread = responses.replies.find((r) => `reply-${r.id}` === openedAt)?.thread_pool_id;
  const asked = picked ?? openedThread ?? ALL_TAB;
  // Responses are written into the pool shown (0053); the tab asked for
  // until the tabs below are read, then corrected (a tab that went away).
  const answered = useRippleResponses(
    responses,
    pool ? pool.poolId : asked !== ALL_TAB && threads.length > 0 ? asked : null,
  );
  // A tab only for a diary someone wrote in, newest first, and a row of
  // tabs only from two of them (H33, H75 revised): read live, so a first
  // response adds one and deleting the last takes it away.
  const responding = respondingThreads(threads, page.blocks, answered.value, me ?? '');
  const tabbed = responding.length >= TABS_FROM ? responding : [];
  const tab = tabbed.some((t) => t.poolId === asked) ? asked : ALL_TAB;
  // The open tab gone (its last response deleted): back to All, and it
  // stays there if the tab comes back. Adjusted while rendering, not in an
  // effect, so the gone tab never paints.
  if (picked && picked !== ALL_TAB && !tabbed.some((t) => t.poolId === picked)) setTab(ALL_TAB);
  // Which blocks show: in a pool, the owner's and that pool's members'; on
  // Home with a pool's tab, the owner's and that pool's; on All, or with no
  // tabs, every one I can read — and a reply written there is the owner's
  // from no pool, shown in every thread (0053).
  const shownPool = pool ? pool.poolId : tab !== ALL_TAB ? tab : null;
  // Responses, the same way (0053): this pool's thread, or the tab's, with
  // the owner's from no pool.
  const thread = inThread(answered.value, shownPool);
  // The header's title out of view: the compact bar shows (H75).
  const side = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const row = side.current?.querySelector('[data-splash-title-row]');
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
  // On All, or with no tab row, where each pool's part came from, "in
  // Pancake", as the card stack says it (H75); a pool's own tab needs none.
  const labelOf = (poolId: string | null): string | null => {
    if (responding.length === 0 || tab !== ALL_TAB || !poolId) return null;
    return `in ${threads.find((t) => t.poolId === poolId)?.label ?? 'a diary'}`;
  };
  // Opened at a reply from the board: its block, brought into view.
  const openedRipple = thread.replies.find((r) => `reply-${r.id}` === openedAt)?.ripple_id;
  // Seen as of this open, on this device; its dots stay until the next (H25),
  // or until I tap that block's reactions or replies (Yoonji, in the session).
  const seenBefore = useSeenBefore(splash.id);
  const [answeredSeen, setAnsweredSeen] = useState<string[]>([]);
  const seeAnswers = (id: string): void =>
    setAnsweredSeen((ids) => (ids.includes(id) ? ids : [...ids, id]));
  const fromOthers = latestFromOthers(thread, me ?? '', (id) =>
    blocks.some((b) => b.id === id && b.author_id === me),
  );
  useEffect(() => rememberSeen(splash.id), [splash.id]);
  // Invited to add my side, with none written yet (opened from "Add your
  // side", or a record shared to me with With): the moment install and
  // notifications are offered (H32), at most every 14 days.
  const invitedToSide = writing || (Boolean(sidePool) && !blocks.some((b) => b.author_id === me));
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
  }, [openedAt, openedRipple]);
  // A block being edited in place; a new one is written in the add row.
  const [editor, setEditor] = useState<EditorTarget | null>(null);
  // Replies to words in a note (H83), on one card at the words: the mark
  // it hangs from (found by a reply it holds, or `pending` for words just
  // selected), and the words a reply is being written to, if one is.
  const [pageRoot, setPageRoot] = useState<HTMLDivElement | null>(null);
  const [quoteCard, setQuoteCard] = useState<{
    rippleId: string;
    markId: string;
    writing: Quote | null;
  } | null>(null);
  const closeQuote = useCallback(() => setQuoteCard(null), []);
  const lockedNow = page.lockedIds;
  const canQuote = useCallback(
    (rippleId: string) => respondable && !lockedNow.includes(rippleId),
    [respondable, lockedNow],
  );
  // Words just selected: marked as pending, the field open beside them.
  const startQuote = useCallback(
    (rippleId: string, quote: Quote) =>
      setQuoteCard({ rippleId, markId: PENDING_MARK, writing: quote }),
    [],
  );
  const marksOf = (block: RippleWithSplash) =>
    quoteMarks(block.note ?? '', [
      ...thread.replies.filter((r) => r.ripple_id === block.id),
      ...(quoteCard?.rippleId === block.id && quoteCard.markId === PENDING_MARK && quoteCard.writing
        ? [{ id: PENDING_MARK, quote: quoteCard.writing.text, quote_at: quoteCard.writing.at }]
        : []),
    ]);
  const showsBlock = (block: RippleWithSplash): boolean =>
    !block.thread_pool_id || shownPool === null || block.thread_pool_id === shownPool;

  /** A header change, shown at once: the post's lane and range are what its blocks take (H24). */
  function editHeader(edit: HeaderEdit): Promise<void> {
    const range = edit.declaredStart
      ? { start: edit.declaredStart, end: edit.declaredEnd ?? edit.declaredStart }
      : null;
    run(
      (current) => ({
        ...current,
        splash: {
          ...current.splash,
          title: edit.title,
          icon: edit.icon,
          declaredLaneId: edit.declaredLaneId,
          laneIds: edit.declaredLaneId ? [edit.declaredLaneId] : [],
          ...(range ? { declaredRange: range, range } : {}),
        },
      }),
      () => updateSplashHeader(page.splash.id, edit),
      'Saved',
    );
    return Promise.resolve();
  }

  // The description's field (review): there when it has words, else only
  // once asked for from the header's menu, so it is not taken for a block.
  const describable = !orphan && (scope === 'mine' || scope === 'joint');
  const [describing, setDescribing] = useState(false);
  const descriptionShown = describing || Boolean(page.splash.description);
  function toggleDescription(): void {
    if (!descriptionShown) {
      setDescribing(true);
      return;
    }
    // Hidden again: back to no description, its words with it.
    setDescribing(false);
    if (page.splash.description) describe('');
  }

  /** The description, shown at once (0037); empty takes it off. */
  function describe(text: string): void {
    run(
      (current) => ({ ...current, splash: { ...current.splash, description: text || null } }),
      () => setSplashDescription(page.splash.id, text),
      text ? 'Description saved' : 'Description removed',
    );
  }

  function pin(pinned: boolean): Promise<void> {
    run(
      (current) => ({
        ...current,
        splash: { ...current.splash, pinnedAt: pinned ? new Date().toISOString() : null },
      }),
      () => setSplashPinned(page.splash.id, pinned),
    );
    return Promise.resolve();
  }

  /** The block as the screen should show it: its words, photos, and its day on a range (0031). */
  function shaped(base: RippleWithSplash, draft: BlockDraft): RippleWithSplash {
    return {
      ...base,
      note: draft.note.trim().length > 0 ? draft.note : null,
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
    const placeholder: RippleWithSplash = shaped(
      {
        id: draft.id,
        author_id: pool?.me ?? me ?? '',
        note: null,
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
        parent_ripple_id: null,
        thread_pool_id: sidePool,
        video_previews: true,
        is_welcome: false,
        media_meta: {},
        splash_id: target.splashId,
        splash: {
          declared_start: page.splash.declaredRange?.start ?? null,
          title: page.splash.title,
        },
      },
      draft,
    );
    run(
      (current) => ({
        ...current,
        blocks: [...current.blocks, placeholder],
        splash: { ...current.splash, count: current.splash.count + 1 },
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
                splashId: target.splashId,
                ...(sidePool ? { threadPoolId: sidePool } : {}),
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

  function removeBlock(block: RippleWithSplash): void {
    setEditor(null);
    run(
      (current) => ({
        ...current,
        blocks: current.blocks.filter((b) => b.id !== block.id),
        splash: { ...current.splash, count: Math.max(0, current.splash.count - 1) },
      }),
      async () => outcome(await deleteRipple(block.id)),
    );
  }

  function lockBlock(block: RippleWithSplash, locked: boolean): void {
    run(
      (current) => ({
        ...current,
        lockedIds: locked
          ? [...current.lockedIds, block.id]
          : current.lockedIds.filter((id) => id !== block.id),
      }),
      async () => outcome(await setRippleLock(block.id, locked)),
    );
  }

  // An edit made from the sheet a moment ago shows at once (review).
  const edited = pendingEdits[page.splash.id];
  const headerSplash = edited
    ? {
        ...page.splash,
        title: edited.title,
        icon: edited.icon,
        declaredLaneId:
          edited.declaredLaneId !== undefined ? edited.declaredLaneId : page.splash.declaredLaneId,
      }
    : page.splash;

  // Who wrote it: a record's owner — me, or whoever wrote its blocks from no
  // pool (a member's side is always written in one) — or a joint record's
  // writers in the order of their first block.
  const writers = [...new Set(blocks.flatMap((b) => (b.author_id ? [b.author_id] : [])))];
  const owner =
    scope === 'mine'
      ? (pool?.me ?? me)
      : blocks.find((b) => b.author_id && !b.thread_pool_id)?.author_id;
  // The record's own, mine on my record: whose the add slot calls theirs (H75).
  // Someone's record I am invited on is never mine, wherever it is read.
  const ownRecord = scope === 'mine' && !sidePool;

  // By day inside a range, then as written (0031).
  const shown = orderBlocks(page.blocks.filter(showsBlock), page.splash.declaredRange);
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
    ...pool?.initialsOf,
    ...initialsOf,
    ...(me && initials ? { [me]: initials } : {}),
  };
  // Every block shown is one person's, and that person the record's own:
  // read as a single post, not a thread of one (testers).
  const solo =
    shown.every((b) => b.author_id !== null && b.author_id === shown[0].author_id) &&
    (shown.length === 0 || !owner || shown[0].author_id === owner);
  // Something new from someone else on my ripple since I last opened it (H25).
  const dotOn = (block: RippleWithSplash): boolean =>
    block.author_id === me &&
    !answeredSeen.includes(block.id) &&
    isUnseen(fromOthers[block.id], seenBefore);

  // Where each Reply writes and opens (H): a pool's view writes in that
  // pool; my record's All tab writes to me alone above, and to each pool
  // at the end of its run; a record with no tabs, as it always has.
  const responsesMode: ResponsesMode =
    shownPool !== null
      ? { kind: 'pool' }
      : responding.length > 0 && owner
        ? {
            kind: 'all',
            owner,
            pools: Object.fromEntries(threads.map((t) => [t.poolId, t.label])),
          }
        : { kind: 'plain' };

  /** A block's body, the same in both layouts: read, edited, deleted alike. */
  function entryBody(block: RippleWithSplash): ReactNode {
    return (
      <div id={`block-${block.id}`} data-block-entry={block.id} className="pb-2">
        {editor?.kind === 'edit' && editor.block.id === block.id ? (
          <BlockEditor
            target={editor}
            range={page.splash.declaredRange}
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
            <p data-removed-part className="text-pool-500 py-1 text-sm">
              This part was removed
            </p>
            <RippleResponses
              rippleId={block.id}
              rippleAuthor=""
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
              range={page.splash.declaredRange}
              photos={photos[block.id] ?? []}
              clock={
                pool
                  ? authorClock(
                      block.started_at ?? block.created_at,
                      timeZone,
                      pool.zoneOf[block.author_id] ?? timeZone,
                    )
                  : null
              }
              timeZone={timeZone}
              marks={marksOf(block)}
              openMark={quoteCard?.rippleId === block.id ? quoteCard.markId : null}
              onOpenQuote={(ids) =>
                setQuoteCard((open) =>
                  open && ids.includes(open.markId)
                    ? open.writing
                      ? open
                      : null
                    : { rippleId: block.id, markId: ids[0], writing: null },
                )
              }
              onEdit={
                editable(block)
                  ? () =>
                      setEditor({
                        kind: 'edit',
                        block,
                        locked: page.lockedIds.includes(block.id),
                      })
                  : undefined
              }
            />
            <div onPointerDownCapture={() => seeAnswers(block.id)}>
              <RippleResponses
                rippleId={block.id}
                rippleAuthor={block.author_id}
                value={thread}
                canRespond={respondable && !page.lockedIds.includes(block.id)}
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
    const { rippleId, markId, writing } = quoteCard;
    const block = page.blocks.find((b) => b.id === rippleId);
    if (!block?.author_id) return null;
    const mark = marksOf(block).find((m) => m.ids.includes(markId));
    if (!mark) return null;
    const again = quotable(block.note ?? '', mark.start, mark.end);
    const on = answered.handlers(block.id);
    return (
      <QuoteCard
        markId={markId}
        replies={thread.replies.filter((r) => mark.ids.includes(r.id))}
        rippleAuthor={block.author_id}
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
          setQuoteCard(id ? { rippleId, markId: id, writing: null } : null);
        }}
        onClose={closeQuote}
      />
    );
  }

  async function remove(): Promise<void> {
    // Gone the moment it is asked for, from every surface (CLAUDE.md,
    // the principle): back where it came from, and the rows follow. A
    // block read alone is its own post, so deleting it deletes the block.
    markDeleted(page.splash.id);
    if (closeSheet) closeSheet();
    else router.push('/');
    // The rows follow in the action's own response (revalidatePath).
    await (scope === 'joint'
      ? deleteJointSplash(pool!.poolId, page.splash.id)
      : orphan
        ? deleteRipple(page.splash.id)
        : deleteSplash(page.splash.id));
  }
  const canPin = !orphan && scope !== 'theirs';
  const canDelete = scope === 'mine' || (scope === 'joint' && pool!.canDeleteJoint);
  const descriptionMenu = describable
    ? { shown: descriptionShown, onToggle: toggleDescription }
    : null;

  return (
    // At least the panel's height on a wide screen, so a short page's add
    // row sits at the foot with the room above it (H80, twelfth pass).
    <div
      ref={setPageRoot}
      data-splash-page
      className="flex flex-1 flex-col bg-white pt-1 lg:min-h-full"
    >
      <QuoteSelect root={pageRoot} canQuote={canQuote} onQuote={startQuote} />
      {quotesOpen()}
      {/* The header in one line once its title is gone (H75). */}
      <CompactBar
        shown={compact}
        icon={
          headerSplash.icon ??
          (pool
            ? (pool.laneChip?.icon ?? null)
            : (categories.find((c) => c.id === headerSplash.laneIds[0])?.icon ?? null))
        }
        title={headerSplash.title}
        untitled={headerSplash.ghostTitle ?? 'Untitled'}
        audience={audience}
        menu={
          <HeaderMenu
            pinned={headerSplash.pinnedAt !== null}
            count={headerSplash.count}
            canPin={canPin}
            canDelete={canDelete}
            description={descriptionMenu}
            onPin={pin}
            onDelete={remove}
          />
        }
        ruled={tabbed.length === 0}
      />
      <div ref={side} data-splash-side className="flex flex-col">
        <SplashHeader
          // Remounted when an edit from the sheet lands, so it reads the new words.
          key={`${headerSplash.id}:${headerSplash.title}:${headerSplash.icon ?? ''}`}
          splash={headerSplash}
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
          laneChip={pool ? pool.laneChip : undefined}
          description={descriptionMenu}
          // Who wrote it, at the top row's left (H80, eighth pass): the
          // owner, or a joint record's first writer.
          author={
            authorIds[0] ? (
              <AuthorFace
                id={authorIds[0]}
                initialsOf={faces}
                data={{ 'data-page-author': authorIds[0] }}
              />
            ) : null
          }
          place={
            // With tabs, the tabs and the Audience chip say where it is (H75);
            // with the chip, the chip alone (H80): the line would say it twice.
            // On a record that is not mine there is no chip, and the line stays.
            poolTags.length > 0 && tabbed.length === 0 && !audience ? (
              <p data-origin-tags className="text-pool-500 flex flex-wrap gap-x-3 text-xs">
                {poolTags.map((tag) => (
                  <span key={tag} data-origin-tag>
                    {tag}
                  </span>
                ))}
              </p>
            ) : null
          }
          onDelete={remove}
        />

        {/* Its description (0037): under the header, a divider from the ripples. */}
        {descriptionShown ? (
          <SplashDescription
            value={page.splash.description}
            editable={describable}
            // Just asked for: the field open and in focus, its placeholder faint.
            opened={describing && !page.splash.description}
            onSave={describe}
            onEmpty={() => setDescribing(false)}
          />
        ) : null}

        {message || answered.message ? (
          <p role="alert" className="text-pool-500 pb-4 text-sm">
            {message ?? answered.message}
          </p>
        ) : null}
      </div>

      <div data-splash-blocks className="flex flex-col">
        {tabbed.length > 0 ? (
          // All, then a tab per pool whose members wrote on my record (0035;
          // review): underlined tabs, the chosen one in ink, as the toolbar's.
          // Pinned under the compact bar while the header scrolls away (H75),
          // whole and in view over the ripples; edge to edge on white, a
          // hairline under them; wider than the panel, sideways, never wrapped.
          <div
            role="tablist"
            data-thread-tabs
            className="no-scrollbar border-pool-100 sticky top-12 z-10 -mx-6 flex overflow-x-auto border-b bg-white px-6 lg:-mx-8 lg:px-8"
          >
            {[{ poolId: ALL_TAB, label: 'All', count: 0, off: false }, ...tabbed].map((t) => {
              const on = tab === t.poolId;
              return (
                <button
                  key={t.poolId}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  data-thread-tab={t.poolId}
                  data-off={t.off ? '' : undefined}
                  onClick={() => setTab(t.poolId)}
                  className={`relative shrink-0 cursor-pointer px-3 py-2.5 text-sm/5 whitespace-nowrap ${
                    on ? 'text-ink font-medium' : 'text-(--text-inactive)'
                  } ${t.off ? 'opacity-50' : ''}`}
                >
                  {t.poolId === ALL_TAB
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
        {/* One person's splash reads as one post (testers): its words straight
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
            <RippleThread
              initials={initials}
              entries={shown.map((block) => ({
                id: block.id,
                // Each ripple keeps its author in a pool (H23), and on Home
                // someone else's on my record (0035). A removed part has none.
                initials:
                  block.author_id === null
                    ? ''
                    : pool
                      ? (pool.initialsOf[block.author_id] ?? '')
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
                      where={block.author_id !== owner ? labelOf(block.thread_pool_id) : null}
                    />
                  ),
                body: entryBody(block),
              }))}
            />
          )}
        </div>
      </div>

      {/* The add row: the seat of the next block, pinned at the foot where the
        story continues (H75, H80 twelfth pass). Someone else's splash takes
        no words of mine (review), unless I am invited on it here (0035). */}
      {(scope === 'theirs' && !sidePool) || orphan ? null : (
        <PageFooter>
          <AddRow
            label={ownRecord ? 'Add to this page' : 'Add yours too'}
            me={pool?.me ?? me}
            initials={initials}
            range={page.splash.declaredRange}
            today={today}
            autoFocus={writing}
            onSubmit={(draft) => saveBlock({ kind: 'add', splashId: page.splash.id }, draft)}
          />
        </PageFooter>
      )}
    </div>
  );
}
