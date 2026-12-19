'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSeenOnTop } from '@/features/responses/seen';
import { useRouter } from 'next/navigation';

import { useInputSheet } from '@/features/input-sheet/sheet-provider';
import { CategorySheet } from '@/features/categories/category-sheet';
import { CategoriesSheet } from '@/features/categories/categories-sheet';
import { deleteNote } from '@/features/note-sheet/actions';
import { deletePage, setPagePinned } from '@/features/page/actions';
import type { PageSummary } from '@/features/page/summary';
import type { MyCategory } from '@/lib/queries/profile';
import type { IsoDate } from '@/lib/time';
import { useOptimisticAction } from '@/lib/use-optimistic-action';

import { FlipBoard } from './diving-board-flip';
import { DraftCard } from './draft-card';
import { useShellData } from './shell-data';
import { seatDraft } from './stack-draft';
import { useStackDraft } from './use-stack-draft';
import { GroundFoot } from './ground-foot';
import { byNewest, newestIn, placeCard, withEdits, type Card, type GridColumn } from './grid';
import { CategoryGrid, type GridHandle, type Ring } from './category-grid';
import { PinnedCards } from './pinned-cards';
import { StairBoard } from './stair-board';
import { useFlip } from './use-flip';
import { ViewToggle, type HomeView } from './view-toggle';
import { BoardFrame, MonthBoard } from '@/features/month-board/month-board';
import { EditModeDone } from '@/features/month-board/edit-mode-done';
import { LayoutPopover } from '@/features/month-board/layout-panel';
import { LayoutSheet } from '@/features/month-board/layout-sheet';
import { useBoardEditing, useLayoutHistory } from '@/features/month-board/use-board-editing';
import type { Recipe } from '@/features/month-board/layout';
import { useLayoutDrafts } from '@/features/month-board/use-layout-drafts';
import { useWide } from '@/components/ui/use-wide';
import { monthKey } from '@/features/page/summary';
import { pageHref } from './scope';
import { DidaMark } from '@/components/ui/dida-mark';
import { PlaceHeader } from '@/features/header/place-header';
import { usePeople } from '@/features/people/people-provider';
import { ProfileSheet } from '@/features/people/profile-sheet';
import { ThemePicker } from '@/features/people/theme-picker';
import { DeleteAccount } from '@/features/account/delete-account';
import { SettingsSheet } from '@/features/settings/settings-sheet';
import { ShareSheet } from '@/features/share-image/share-sheet';
import type { ShareView } from '@/features/share-image/range';
import { useSettings } from '@/features/settings/use-settings';
import { DumpSheet } from '@/features/photo-dump/dump-sheet';
import { releaseDump, startDump, type DumpBatch } from '@/features/photo-dump/batch';
import type { DumpHandoff } from '@/features/photo-dump/handoff';

/**
 * Which board Home shows (review, 2026-10-22): the **stair** — read cards
 * stepping up above the top card, unread stepping down below — or the
 * **page turn** onto a pile of strips. Both stay in the tree; this one word
 * decides.
 */
export type Board = 'stair' | 'flip';
export const BOARD: Board = 'stair';

/** How long the commit note is given at a new post's mark once the real one has landed. */
const RING_MS = 1800;
/** The post on top, remembered for this tab, so coming back finds it again (round 3). */
const TOP_KEY = 'weming.home-top';

/**
 * Home, the water ground (SPEC 5, H22; round 3): one solid #0507C9 surface
 * in two linked halves. Above, the **Category view** — the grid, categories across
 * and days down — or the **Date view** — the days as a list, each day's
 * posts as pills — chosen by the header's toggle and remembered per device.
 * Below, the diving board — the posts as a staircase around the top card.
 * The ring plays at the mark or pill of whichever card the stack is
 * heading to; tapping a mark, a pill or a pinned card brings its card up.
 *
 * The header: the category glyph at the left opens category management; the
 * toggle at the centre. Pinned posts are cards under the header on a
 * phone, above the stack on a wide screen. Compose is the white disc at
 * the bottom right. Coming back from a post's page finds the same card on
 * top.
 *
 * A post just dropped is on the grid and on top of the stack before the
 * server has it (CLAUDE.md, the principle); categories edited read edited at
 * once; a post deleted a moment ago is gone.
 */
export function HomeGround({
  cards,
  pinned,
  categories,
  today,
  timeZone,
  initials,
  scrollToMonth,
  topParam = null,
  groupColumns = [],
  board = BOARD,
  initialView = 'board',
}: {
  /** Newest first. */
  cards: Card[];
  pinned: PageSummary[];
  categories: MyCategory[];
  today: IsoDate;
  timeZone: string;
  initials: string;
  /** `?m=`: the month the ground opens on, its newest post on top. */
  scrollToMonth: string | null;
  /** `?top=`: the post to open with on top, where a post's page sends Home back to. */
  topParam?: string | null;
  /**
   * After my categories, one column per group holding my group records and joint
   * records I have not filed (0014, H45), headed by the group's monogram and name.
   */
  groupColumns?: GridColumn[];
  board?: Board;
  /** The view a visit opens on: the Calendar, always, outside a test (review). */
  initialView?: HomeView;
}) {
  const [newCategory, setNewCategory] = useState(false);
  // The gear's sheet (0059), and my profile from my face.
  const settings = useSettings();
  const [profile, setProfile] = useState(false);
  const [sharing, setSharing] = useState<ShareView | null>(null);
  const { me } = usePeople();
  // Every visit opens on the Calendar, not the view used last (review); a
  // view chosen here holds while I stay.
  const [view, setView] = useState<HomeView>(initialView);
  const {
    pendingDrop,
    clearDropped,
    dropMessage,
    pendingDeletes,
    markDeleted,
    pendingEdits,
    openSheet,
    markDropped,
    dropFailed,
  } = useInputSheet();
  // The photo dump (H88): the photos picked, going up, and the pages it
  // dropped a moment ago, seated before the server has them.
  const [dumpBatch, setDumpBatch] = useState<DumpBatch | null>(null);
  const [dumped, setDumped] = useState<DumpHandoff['pages']>([]);
  const openDump = (files: FileList): void => {
    const batch = startDump(files);
    if (batch) setDumpBatch(batch);
  };
  const closeDump = (dropped: boolean): void => {
    if (!dumpBatch) return;
    if (!dropped) dumpBatch.uploader.discard();
    releaseDump(dumpBatch);
    setDumpBatch(null);
  };
  const commitDump = (handoff: DumpHandoff): void => {
    closeDump(true);
    if (handoff.pages.length === 0) return;
    // The newest page takes the ring and the top of the stack; the rest are seated with it.
    const dayOf = (p: DumpHandoff['pages'][number]): string =>
      p.page.range?.end ?? p.page.writtenOn;
    const newest = [...handoff.pages].sort((a, b) => dayOf(b).localeCompare(dayOf(a)))[0];
    markDropped({ page: newest.page, month: dayOf(newest).slice(0, 7), note: newest.note });
    setDumped(handoff.pages.filter((p) => p !== newest));
    void handoff.commit().then((result) => {
      if (!result.ok) {
        // Past the pages (not shared), they stand: only the message does.
        if (!result.landed) setDumped([]);
        else window.setTimeout(() => setDumped([]), RING_MS);
        dropFailed(result.message);
        return;
      }
      // The rows have come back with the action's own render; the seats step aside.
      window.setTimeout(() => setDumped([]), RING_MS);
      if (result.skipped) {
        dropFailed(
          `Dropped, but ${result.skipped} ${result.skipped === 1 ? 'photo' : 'photos'} would not upload.`,
        );
      }
    });
  };
  // Compose writes on the stack on a wide screen (H80): a draft card, seated
  // by its date. On a phone it opens the page sheet (`ComposeSheet`).
  const { compose } = useShellData();
  const stackDraft = useStackDraft(timeZone, today);
  const writing = stackDraft.draft !== null;
  const categoryState = useOptimisticAction(categories);
  // Pinned from the card's menu shows at once (CLAUDE.md, the principle).
  const pins = useOptimisticAction(pinned);
  const pinnedIds = useMemo(() => new Set(pins.value.map((p) => p.id)), [pins.value]);
  const pin = (card: Card, on: boolean): void =>
    pins.run(
      (current) =>
        on
          ? [{ ...card.page, pinnedAt: new Date().toISOString() }, ...current]
          : current.filter((p) => p.id !== card.page.id),
      () => setPagePinned(card.page.id, on),
    );
  // Gone the moment it is asked for, from every surface; a lone block is its own post.
  const remove = (card: Card): void => {
    markDeleted(card.page.id);
    // The rows follow in the action's own response (revalidatePath): no second read.
    void (card.page.orphan ? deleteNote(card.page.id) : deletePage(card.page.id));
  };
  const grid = useRef<GridHandle>(null);

  // The post just dropped takes its place before the server has it; once the
  // real row is on the ground the optimistic one steps aside. A post deleted
  // a moment ago is gone before the re-read.
  const landed = pendingDrop !== null && cards.some(({ page }) => page.id === pendingDrop.page.id);
  const shown = useMemo(() => {
    // An edit made a moment ago shows at once (review).
    const kept = withEdits(cards, pendingEdits).filter(
      ({ page }) => !pendingDeletes.includes(page.id),
    );
    // The photo dump's other pages, each until its own row is on the ground.
    const seen = new Set(cards.map(({ page }) => page.id));
    const fromDump = dumped
      .filter(({ page }) => !seen.has(page.id) && !pendingDeletes.includes(page.id))
      .map(({ page, note }) => placeCard(page, note ?? '', timeZone));
    if (!pendingDrop || landed)
      return fromDump.length ? [...kept, ...fromDump].sort(byNewest) : kept;
    return [
      ...kept,
      ...fromDump,
      {
        ...placeCard(pendingDrop.page, pendingDrop.note ?? '', timeZone),
        ...pendingDrop.home?.card,
      },
    ].sort(byNewest);
  }, [cards, pendingEdits, pendingDeletes, pendingDrop, landed, timeZone, dumped]);

  useEffect(() => {
    if (!landed) return;
    const timer = window.setTimeout(clearDropped, RING_MS);
    return () => window.clearTimeout(timer);
  }, [landed, clearDropped]);

  // A group's column for a post just dropped there, until the server's has it.
  const pendingColumn = landed ? undefined : pendingDrop?.home?.column;
  const columns = useMemo(
    () => [
      ...categoryState.value,
      ...groupColumns,
      ...(pendingColumn && !groupColumns.some((c) => c.id === pendingColumn.id)
        ? [pendingColumn]
        : []),
    ],
    [categoryState.value, groupColumns, pendingColumn],
  );
  // The stack, the grid and the board hold the draft too, on its date (H80).
  const seated = useMemo(() => seatDraft(shown, stackDraft.card), [shown, stackDraft.card]);
  const ids = useMemo(() => seated.map((card) => card.page.id), [seated]);
  // What opens on top: the post a page sent Home back to, else the month's
  // newest under `?m=`, else the newest.
  const [initialTop] = useState(
    () =>
      (topParam && ids.includes(topParam) ? topParam : null) ??
      (scrollToMonth ? newestIn(shown, scrollToMonth)?.page.id : null) ??
      ids[0] ??
      null,
  );
  const flip = useFlip(ids, initialTop, board === 'stair' ? -1 : 1);
  const { heading, bringForward, jumpTo } = flip;
  // A draft open: it comes to the top on the flip's spring, and nothing else
  // is brought up until it is saved or discarded (H80).
  const draftId = stackDraft.draft?.id ?? null;
  useEffect(() => {
    if (draftId) bringForward(draftId);
    // The draft opening is the event.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftId]);
  const pickWhenFree = useCallback(
    (id: string): void => {
      if (!writing) bringForward(id);
    },
    [writing, bringForward],
  );
  // The calendar's hand-set layouts as the panel edits them (review): drawn
  // at once, saved when the sliders rest; mine on Home.
  // Each save the database takes, kept to undo per piece and view until I leave (review).
  const history = useLayoutHistory();
  const drafts = useLayoutDrafts(shown, null, 'calendar', history.recorders.calendar);
  // The Category view's own (0045): its layout read as the card's, saved as the Category view's.
  const categoryShown = useMemo(
    () =>
      shown.map((card) => ({
        ...card,
        layout: card.categoryLayout?.layout,
        layoutSource: card.categoryLayout?.layoutSource,
        groupLayout: card.categoryLayout?.groupLayout,
      })),
    [shown],
  );
  const categoryDrafts = useLayoutDrafts(
    categoryShown,
    null,
    'category',
    history.recorders.category,
  );
  // The recipe the board drew each piece with: what Inline shows while it is the recipe's.
  const [recipes, setRecipes] = useState<Record<string, Recipe>>({});
  const wide = useWide();
  // The card on top, read there, is seen once left (H86).
  useSeenOnTop(heading, wide);
  // A phone writes in the page sheet; a wide screen on the stack (H80).
  // From a day on the calendar, on that day (H84).
  const startCompose = (day: IsoDate | null = null): void =>
    wide ? stackDraft.open(null, day) : openSheet(null, day);
  const categoryView = view === 'category';
  // The panel edits the view on screen: the Calendar's layouts, or the Category view's.
  const viewDrafts = categoryView ? categoryDrafts : drafts;
  // The draft's mark on its day, where the ring sits while it is written (H80).
  const boardCards = useMemo(
    () => seatDraft(drafts.drawn, stackDraft.card),
    [drafts.drawn, stackDraft.card],
  );
  const gridCards = useMemo(
    () => seatDraft(categoryView ? categoryDrafts.drawn : shown, stackDraft.card),
    [categoryView, categoryDrafts.drawn, shown, stackDraft.card],
  );
  const topCard = viewDrafts.drawn.find((card) => card.page.id === heading) ?? null;
  const goTo = pickWhenFree;
  // Direct manipulation (review): a second tap on the top card's piece edits
  // it by hand. Every Home layout is mine to set. More opens the panel on a
  // desktop and the sheet on a phone.
  const [panelOpen, setPanelOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  // A phone's Board (review, 2026-10-31): a tap opens the record's sheet;
  // its layouts are edited in a mode of its own, the glyph beside Share,
  // the stack out of sight while it is on.
  const phoneBoard = view === 'board' && !wide;
  const [editModeOn, setEditModeOn] = useState(false);
  if (editModeOn && view !== 'board') setEditModeOn(false);
  const editMode = editModeOn && phoneBoard;
  const editing = useBoardEditing({
    drafts: viewDrafts,
    history,
    view: categoryView ? 'category' : 'calendar',
    topId: heading,
    canEdit: (view === 'board' && (wide || editMode)) || categoryView,
    onPick: goTo,
    // More toggles the popover on a desktop; on a phone it opens the sheet.
    onMore: () => (wide ? setPanelOpen((was) => !was) : setSheetOpen(true)),
    direct: editMode,
  });
  // The sheet goes with the piece it edits.
  if (sheetOpen && editing.activeId === null) setSheetOpen(false);
  // The popover goes with the piece too: Done, a tap on empty board, Escape.
  if (panelOpen && editing.activeId === null) setPanelOpen(false);
  const toggleEditMode = (): void => {
    editing.deactivate();
    setEditModeOn(!editMode);
  };
  const router = useRouter();
  const openRecord = (id: string): void => {
    const card = shown.find((c) => c.page.id === id);
    router.push(card?.href ?? pageHref(id), { scroll: false });
  };

  // A bare `/` reached by the browser's back button finds the card that was
  // on top in this tab, put back at once rather than flipped to (review).
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    if (topParam || scrollToMonth) return;
    let remembered: string | null = null;
    try {
      remembered = window.sessionStorage.getItem(TOP_KEY);
    } catch {
      remembered = null;
    }
    if (remembered && remembered !== initialTop && ids.includes(remembered)) jumpTo(remembered);
  }, [topParam, scrollToMonth, initialTop, ids, jumpTo]);
  useEffect(() => {
    if (!heading) return;
    try {
      window.sessionStorage.setItem(TOP_KEY, heading);
    } catch {
      // Not remembered, then.
    }
  }, [heading]);

  // The ring: at the mark of whichever card the stack is heading to — from
  // the moment a flip is committed to, not once it lands (review) — at a
  // drop, and on open at the post on top, which also scrolls to it.
  const [ring, setRing] = useState<Ring | null>(() =>
    initialTop ? { id: initialTop, seq: 0 } : null,
  );
  const seq = useRef(0);
  const ringAt = (id: string): void => {
    seq.current += 1;
    setRing({ id, seq: seq.current });
  };
  const previousHeading = useRef(heading);
  useEffect(() => {
    if (heading && heading !== previousHeading.current) ringAt(heading);
    previousHeading.current = heading;
    // The heading changing is the event; the rest is read when it fires.
  }, [heading]);

  // The draft seated again on another day: the ring follows it there, and
  // the board turns to that day's page (H80).
  const draftDay = stackDraft.card?.day ?? null;
  const ringedDay = useRef(draftDay);
  useEffect(() => {
    const was = ringedDay.current;
    ringedDay.current = draftDay;
    if (draftId && draftDay && was && was !== draftDay) ringAt(draftId);
    // The day changing is the event.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftDay]);

  // A post just dropped lands on top of the stack, on the spring, ringed.
  const droppedId = pendingDrop?.page.id ?? null;
  useEffect(() => {
    if (!droppedId) return;
    goTo(droppedId);
    ringAt(droppedId);
    // The drop is the event; the flip's identity changing is not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [droppedId]);

  // `?m=` while the ground is already open: the month's newest post comes up.
  const monthTop = scrollToMonth ? (newestIn(shown, scrollToMonth)?.page.id ?? null) : null;
  useEffect(() => {
    if (monthTop) goTo(monthTop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollToMonth]);

  // The Board view's month: `?m=` when given, else the month of the post on
  // top, else this month; its arrows move it from there.
  const [boardMonth, setBoardMonth] = useState(() => {
    const top = topParam ? shown.find((card) => card.page.id === initialTop) : undefined;
    return scrollToMonth ?? (top ? monthKey(top.day) : monthKey(today));
  });
  // A new `?m=` while open moves the board there, set as it renders.
  const [boardParam, setBoardParam] = useState(scrollToMonth);
  if (scrollToMonth !== boardParam) {
    setBoardParam(scrollToMonth);
    if (scrollToMonth) setBoardMonth(scrollToMonth);
  }
  const boardView = view === 'board';

  // Every mark but the one the stack is heading to reads translucent: the
  // one solid mark is the post being read.
  const waterIds = useMemo(() => new Set(ids.filter((id) => id !== heading)), [ids, heading]);

  const pinnedCards = useMemo(() => {
    const byId = new Map(shown.map((card) => [card.page.id, card]));
    return pins.value
      .filter((p) => !pendingDeletes.includes(p.id))
      .map((p) => byId.get(p.id) ?? placeCard(p, '', timeZone));
  }, [pins.value, pendingDeletes, shown, timeZone]);
  // Both slots render from the server and CSS shows one per breakpoint, so
  // on a wide screen the cards are in the stack's column from the first
  // frame — never moved there by script after load (review).
  const pinnedStrip = (slot: 'phone' | 'wide') => (
    <PinnedCards
      slot={slot}
      cards={pinnedCards}
      categories={categoryState.value}
      initials={initials}
      onPick={goTo}
    />
  );

  return (
    <div data-home-ground className="water-ground flex min-h-0 flex-1 flex-col">
      {/* A phone stacks the halves; a wide screen sets them side by side, the
          grid left and the board right, the board's column as tall as the
          screen (review). */}
      <div
        data-ground-row
        className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col lg:max-w-7xl lg:flex-row lg:gap-8"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div
          data-grid-column
          // Wide, every view on the left takes two thirds and the stack one (review).
          className="flex min-h-0 flex-1 flex-col lg:min-w-0 lg:flex-[2]"
        >
          {/* The header (0059), a group's in shape: Home alone, the bell, my
              face, the gear; the views beneath. */}
          <div data-home-header>
            <PlaceHeader
              // Dida's mark beside Home (H78): the light mark, white on the dark ground.
              mark={<DidaMark height={28} />}
              name="Home"
              faces={me ? [{ userId: me, initials }] : []}
              me={me}
              onMyFace={() => setProfile(true)}
              onSettings={() => settings.open('home')}
              tabs={<ViewToggle view={view} onChange={setView} />}
            />
          </div>

          {dropMessage || categoryState.message ? (
            <p role="alert" className="shrink-0 px-6 pb-2 text-sm text-white/80">
              {dropMessage ?? categoryState.message}
            </p>
          ) : null}

          {pinnedStrip('phone')}
          {boardView ? (
            // In the grid's place, the stack beside or beneath it as in the
            // Category view: a tap brings the post's card to the top.
            <BoardFrame>
              <MonthBoard
                onCompose={startCompose}
                cards={boardCards}
                month={boardMonth}
                onMonth={setBoardMonth}
                today={today}
                ring={ring}
                dropped={pendingDrop?.page.id ?? null}
                onPick={phoneBoard && !editMode ? openRecord : goTo}
                categories={columns}
                onDrawn={setRecipes}
                editing={phoneBoard && !editMode ? null : editing}
                onShare={setSharing}
                editMode={editMode}
                onEditMode={toggleEditMode}
              />
            </BoardFrame>
          ) : (
            <>
              <CategoryGrid
                ref={grid}
                view={view}
                cards={gridCards}
                pieces
                onDrawn={setRecipes}
                categories={columns}
                today={today}
                ring={ring}
                waterIds={waterIds}
                // No face above the categories on Home (review): my profile is the gear's.
                initials={null}
                scrollToMonth={scrollToMonth}
                onPick={goTo}
                onCreateCategory={() => setNewCategory(true)}
                editing={categoryView ? editing : null}
              />
            </>
          )}
        </div>

        <div
          data-board-column
          className="flex shrink-0 flex-col lg:min-h-0 lg:min-w-0 lg:flex-1 lg:py-10"
        >
          {pinnedStrip('wide')}
          {editMode ? (
            <EditModeDone onDone={toggleEditMode} />
          ) : board === 'stair' ? (
            <StairBoard
              cards={seated}
              flip={flip}
              categories={categoryState.value}
              initials={initials}
              pinnedIds={pinnedIds}
              onPin={pin}
              onDelete={remove}
              low={boardView}
              collapsed={editing.activeId !== null}
              draft={
                stackDraft.draft && compose
                  ? {
                      id: stackDraft.draft.id,
                      face: (
                        <DraftCard
                          draft={stackDraft.draft}
                          context={compose}
                          onReseat={stackDraft.reseat}
                          onDiscard={stackDraft.discard}
                          onSave={stackDraft.save}
                        />
                      ),
                    }
                  : null
              }
            />
          ) : (
            <FlipBoard
              cards={shown}
              flip={flip}
              categories={categoryState.value}
              initials={initials}
            />
          )}
          {/* Desktop (review): the toolbar's More opens the layout as a popover
              anchored to it, following its tab; nothing under the stack. */}
          {panelOpen && wide && topCard && editing.activeId === topCard.page.id ? (
            <LayoutPopover
              card={topCard}
              recipe={recipes[topCard.page.id] ?? null}
              layout={viewDrafts.shown(topCard.page.id).layout}
              source={viewDrafts.shown(topCard.page.id).source}
              home
              view={categoryView ? 'category' : 'calendar'}
              only={editing.part.kind === 'piece' ? 'all' : editing.part.kind}
              message={viewDrafts.message}
              onEdit={(patch, clear) => viewDrafts.edit(topCard.page.id, patch, clear)}
              onRevert={() => viewDrafts.revertToGroup(topCard.page.id)}
              onClose={() => setPanelOpen(false)}
            />
          ) : null}
          {sheetOpen && !wide && topCard ? (
            <LayoutSheet
              editing={editing}
              card={topCard}
              recipe={recipes[topCard.page.id] ?? null}
              layout={viewDrafts.shown(topCard.page.id).layout}
              source={viewDrafts.shown(topCard.page.id).source}
              home
              view={categoryView ? 'category' : 'calendar'}
              message={viewDrafts.message}
              onEdit={(patch, clear) => viewDrafts.edit(topCard.page.id, patch, clear)}
              onRevert={() => viewDrafts.revertToGroup(topCard.page.id)}
              onClose={() => setSheetOpen(false)}
            />
          ) : null}

          {/* The foot (H23): Home — each tap switches the view, Category to
              Date and back (review) — then Group, and compose at the right. */}
          <GroundFoot here="home" onCompose={() => startCompose()} onDump={openDump} />
        </div>

        {/* Wide: the same three, stacked at the right edge (review). */}
        <GroundFoot slot="wide" here="home" onCompose={() => startCompose()} onDump={openDump} />
      </div>

      {dumpBatch ? (
        <DumpSheet
          key={dumpBatch.id}
          batch={dumpBatch}
          categories={categoryState.value}
          groups={compose?.groups ?? []}
          today={today}
          timeZone={timeZone}
          onClose={() => closeDump(false)}
          onCommit={commitDump}
        />
      ) : null}

      {newCategory ? (
        <CategorySheet
          category={null}
          apply={categoryState.run}
          onClose={() => setNewCategory(false)}
        />
      ) : null}
      <SettingsSheet
        title="Settings"
        tabs={[
          {
            key: 'home',
            label: 'Home',
            render: () => (
              <section data-settings-categories className="flex flex-col gap-3">
                <h2 className="text-ink font-semibold">My categories</h2>
                <CategoriesSheet
                  categories={categoryState.value}
                  apply={categoryState.run}
                  message={categoryState.message}
                />
              </section>
            ),
          },
          { key: 'theme', label: 'Theme', render: () => <ThemePicker /> },
          // Leave Group's place on Home (H53): the account's own door, small.
          { key: 'advanced', label: 'Advanced', render: () => <DeleteAccount /> },
        ]}
      />
      {profile ? <ProfileSheet onClose={() => setProfile(false)} /> : null}
      {sharing ? (
        <ShareSheet
          cards={drafts.drawn}
          categories={columns}
          view={sharing}
          groupName={null}
          onClose={() => setSharing(null)}
        />
      ) : null}
    </div>
  );
}
