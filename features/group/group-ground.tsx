'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSeenOnTop } from '@/features/responses/seen';
import { useRouter } from 'next/navigation';

import { Monogram } from '@/components/ui/monogram';

import { GroundFoot } from '@/features/home/ground-foot';
import { DumpSheet } from '@/features/photo-dump/dump-sheet';
import { releaseDump, startDump, type DumpBatch } from '@/features/photo-dump/batch';
import type { DumpHandoff } from '@/features/photo-dump/handoff';
import { byNewest, placeCard, withEdits, type Card } from '@/features/home/grid';
import { DraftCard } from '@/features/home/draft-card';
import { useShellData } from '@/features/home/shell-data';
import { seatDraft } from '@/features/home/stack-draft';
import { useStackDraft } from '@/features/home/use-stack-draft';
import { CategoryGrid, type Ring } from '@/features/home/category-grid';
import { PinnedCards } from '@/features/home/pinned-cards';
import { StairBoard } from '@/features/home/stair-board';
import { useFlip } from '@/features/home/use-flip';
import { SegmentedToggle } from '@/features/home/view-toggle';
import { useInputSheet } from '@/features/input-sheet/sheet-provider';
import { deletePage, setPagePinned } from '@/features/page/actions';
import type { GroupView } from '@/lib/queries/groups';
import type { IsoDate } from '@/lib/time';
import { useOptimisticAction } from '@/lib/use-optimistic-action';
import { BoardFrame, MonthBoard } from '@/features/month-board/month-board';
import { EditModeDone } from '@/features/month-board/edit-mode-done';
import { LayoutPopover } from '@/features/month-board/layout-panel';
import { LayoutSheet } from '@/features/month-board/layout-sheet';
import { useBoardEditing, useLayoutHistory } from '@/features/month-board/use-board-editing';
import type { Recipe } from '@/features/month-board/layout';
import { useLayoutDrafts } from '@/features/month-board/use-layout-drafts';
import { useWide } from '@/components/ui/use-wide';
import { monthKey } from '@/features/page/summary';
import { PlaceHeader } from '@/features/header/place-header';
import { ProfileSheet } from '@/features/people/profile-sheet';
import { useSettings } from '@/features/settings/use-settings';

import { groupScopeOf } from './compose-scope';
import { deleteJointPage } from './actions';
import { InvitePanel } from './invite-panel';
import { MembersSheet } from './members-sheet';
import { ShareSheet } from '@/features/share-image/share-sheet';
import type { ShareView } from '@/features/share-image/range';
import {
  groupCards,
  groupColumns,
  groupPinned,
  groupPageHref,
  withGroupMoves,
  type GroupViewKind,
} from './group-cards';
import { GroupSettingsSheet } from './settings';
import { rememberVisit } from './remembered';
import { GroupSheet, SheetTitle } from './sheet';

import { GROUP_VIEWS as VIEWS } from './group-views';
import { groupPath } from '@/lib/routes';

/** How many members' initials the header shows before the `+`. */
const HEADER_AVATARS = 3;

type Sheet = 'members' | 'invite' | 'share' | null;

/**
 * A group's home (H23; `_docs/mockups/pool-home.png`, `pool-swimmers.png`):
 * the same water ground as Home, scoped to one group. The header is the
 * group's name (going to another group is the foot's strip), the members' initials and a `+`
 * that opens the invite link, and the settings gear; beneath it the category
 * glyph (the group's categories, any member edits them), the Category | Date |
 * Members toggle, and the members icon. Pinned cards and the stair stack
 * work as on Home: cards carry their author's initials, joint pages are
 * bands with their notes branching off. The foot is Home · Group · +, and
 * compose from here defaults to this group.
 */
export function GroupGround({
  view,
  me,
  today,
  timeZone,
  topParam = null,
  initialView = 'board',
}: {
  view: GroupView;
  me: string;
  today: IsoDate;
  timeZone: string;
  topParam?: string | null;
  /** The view a visit opens on: the Calendar, always, outside a test. */
  initialView?: GroupViewKind;
}) {
  const groupId = view.group.id;
  // Every visit opens on the Calendar, not Members (review); a view chosen
  // here holds while I stay.
  const [kind, setKind] = useState<GroupViewKind>(initialView);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [shareView, setShareView] = useState<ShareView | null>(null);
  const settings = useSettings();
  const [profile, setProfile] = useState(false);
  const {
    pendingDrop,
    clearDropped,
    pendingDeletes,
    markDeleted,
    dropMessage,
    pendingEdits,
    openSheet,
    markDropped,
    dropFailed,
  } = useInputSheet();

  // The photo dump from here (H88): every page my record in this group,
  // seated before the server has them.
  const [dumpBatch, setDumpBatch] = useState<DumpBatch | null>(null);
  const [dumped, setDumped] = useState<Card[]>([]);
  const myInitials = view.members.find((m) => m.userId === me)?.initials ?? '';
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
    const scope = groupScopeOf(view);
    const seated: Card[] = handoff.pages.map(({ page, note, categoryId }) => {
      const category = scope.categories.find((c) => c.id === categoryId);
      return {
        ...placeCard(page, note ?? '', timeZone),
        column: kind === 'members' ? me : (categoryId ?? undefined),
        ...(category ? { category: { icon: category.icon, name: category.name } } : {}),
        href: groupPageHref(groupId, page.id),
        author: myInitials,
        authorId: me,
      };
    });
    if (seated.length === 0) return;
    // The newest takes the ring and the top of the stack; the rest are seated with it.
    const newest = [...seated].sort(byNewest)[0];
    markDropped({
      page: newest.page,
      month: newest.day.slice(0, 7),
      note: newest.body || null,
      group: { groupId, card: newest },
    });
    setDumped(seated.filter((c) => c !== newest));
    void handoff.commit().then((result) => {
      if (!result.ok) {
        setDumped([]);
        dropFailed(result.message);
        return;
      }
      window.setTimeout(() => setDumped([]), 1800);
      if (result.skipped) {
        dropFailed(
          `Dropped, but ${result.skipped} ${result.skipped === 1 ? 'photo' : 'photos'} would not upload.`,
        );
      }
    });
  };

  // Opening a group makes it the one the Group tab opens, seen as of now.
  useEffect(() => rememberVisit(groupId), [groupId]);

  const cards = useMemo(() => groupCards(view, kind, me, timeZone), [view, kind, me, timeZone]);
  const columns = useMemo(() => groupColumns(view, kind), [view, kind]);

  // A post just dropped here is on the grid before the server has it.
  const dropHere = pendingDrop?.group?.groupId === groupId ? pendingDrop.group.card : null;
  const landed = dropHere !== null && cards.some((c) => c.page.id === dropHere.page.id);
  const shown = useMemo(() => {
    // An edit made a moment ago shows at once (review).
    const kept = withGroupMoves(
      withEdits(cards, pendingEdits, { home: false }),
      pendingEdits,
      kind,
      view.group.name,
      {
        id: me,
        initials: view.members.find((m) => m.userId === me)?.initials ?? '',
      },
    ).filter((c) => !pendingDeletes.includes(c.page.id));
    // The photo dump's other pages, each until its own row is here.
    const here = new Set(cards.map((c) => c.page.id));
    const fromDump = dumped.filter(
      (c) => !here.has(c.page.id) && !pendingDeletes.includes(c.page.id),
    );
    if (!dropHere || landed) return fromDump.length ? [...kept, ...fromDump].sort(byNewest) : kept;
    // In Members my drop sits in my column, and a joint page's first note branches into it.
    const seated: Card =
      kind === 'members'
        ? {
            ...dropHere,
            column: me,
            branches: dropHere.branches?.map((branch) => ({ ...branch, column: me })),
          }
        : dropHere;
    // Seated by its date, as the draft it was written in was (H80).
    return [seated, ...kept, ...fromDump].sort(byNewest);
  }, [
    dumped,
    cards,
    pendingEdits,
    pendingDeletes,
    dropHere,
    landed,
    kind,
    me,
    view.group.name,
    view.members,
  ]);
  useEffect(() => {
    if (!landed) return;
    const timer = window.setTimeout(clearDropped, 1800);
    return () => window.clearTimeout(timer);
  }, [landed, clearDropped]);

  const pinned = useOptimisticAction(groupPinned(cards, me, view));
  const pinnedIds = useMemo(() => new Set(pinned.value.map((c) => c.page.id)), [pinned.value]);
  const pin = (card: Card, on: boolean): void =>
    pinned.run(
      (current) =>
        on
          ? [{ ...card, page: { ...card.page, pinnedAt: new Date().toISOString() } }, ...current]
          : current.filter((c) => c.page.id !== card.page.id),
      () => setPagePinned(card.page.id, on),
    );
  const remove = (card: Card): void => {
    markDeleted(card.page.id);
    // The rows follow in the action's own response (revalidatePath): no second read.
    void (card.branches ? deleteJointPage(groupId, card.page.id) : deletePage(card.page.id));
  };

  // Compose writes on the stack (H80): a draft card, seated by its date; in
  // Members, in my column.
  const { compose } = useShellData();
  const stackDraft = useStackDraft(timeZone, today);
  const writing = stackDraft.draft !== null;
  const draftCard = useMemo(
    () =>
      stackDraft.card && kind === 'members' ? { ...stackDraft.card, column: me } : stackDraft.card,
    [stackDraft.card, kind, me],
  );
  const seatedCards = useMemo(() => seatDraft(shown, draftCard), [shown, draftCard]);
  const ids = useMemo(() => seatedCards.map((c) => c.page.id), [seatedCards]);
  const [initialTop] = useState(() =>
    topParam && ids.includes(topParam) ? topParam : (ids[0] ?? null),
  );
  const flip = useFlip(ids, initialTop, -1);
  const { heading } = flip;
  // A draft open comes to the top, and nothing else is brought up until it
  // is saved or discarded (H80).
  const draftId = stackDraft.draft?.id ?? null;
  useEffect(() => {
    if (draftId) flip.bringForward(draftId);
    // The draft opening is the event.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftId]);
  const flipTo = flip.bringForward;
  const bringForward = useCallback(
    (id: string): void => {
      if (!writing) flipTo(id);
    },
    [writing, flipTo],
  );
  // The calendar's hand-set layouts as the panel edits them (review): drawn
  // at once, saved when the sliders rest; the group's here.
  // Each save the database takes, kept to undo per piece and view until I leave (review).
  const history = useLayoutHistory();
  const drafts = useLayoutDrafts(shown, groupId, 'calendar', history.recorders.calendar);
  // The Category view's own (0045): the group's Category layouts, read as the card's and
  // saved as the Category view's. Members has none: its posts draw by the recipe.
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
    groupId,
    'category',
    history.recorders.category,
  );
  // Members' own (0047), the same way: apart from the Calendar's and the Category view's.
  const membersShown = useMemo(
    () =>
      shown.map((card) => ({
        ...card,
        layout: card.membersLayout?.layout,
        layoutSource: card.membersLayout?.layoutSource,
        groupLayout: card.membersLayout?.groupLayout,
      })),
    [shown],
  );
  const membersDrafts = useLayoutDrafts(
    membersShown,
    groupId,
    'members',
    history.recorders.members,
  );
  // The recipe the board drew each piece with: what Inline shows while it is the recipe's.
  const [recipes, setRecipes] = useState<Record<string, Recipe>>({});
  const wide = useWide();
  // The card on top, read there, is seen once left (H86).
  useSeenOnTop(heading, wide);
  const categoryKind = kind === 'category';
  const membersKind = kind === 'members';
  const viewDrafts = categoryKind ? categoryDrafts : membersKind ? membersDrafts : drafts;
  // The draft's mark on its day, where the ring sits while it is written (H80).
  const boardCards = useMemo(() => seatDraft(drafts.drawn, draftCard), [drafts.drawn, draftCard]);
  const gridCards = useMemo(
    () =>
      seatDraft(
        categoryKind ? categoryDrafts.drawn : membersKind ? membersDrafts.drawn : shown,
        draftCard,
      ),
    [categoryKind, membersKind, categoryDrafts.drawn, membersDrafts.drawn, shown, draftCard],
  );
  const topCard = viewDrafts.drawn.find((card) => card.page.id === heading) ?? null;

  const [ring, setRing] = useState<Ring | null>(() =>
    initialTop ? { id: initialTop, seq: 0 } : null,
  );
  const seq = useRef(0);
  const previous = useRef(heading);
  useEffect(() => {
    if (heading && heading !== previous.current) {
      seq.current += 1;
      setRing({ id: heading, seq: seq.current });
    }
    previous.current = heading;
  }, [heading]);
  // The draft seated again on another day: the ring follows it there (H80).
  const draftDay = draftCard?.day ?? null;
  const ringedDay = useRef(draftDay);
  useEffect(() => {
    const was = ringedDay.current;
    ringedDay.current = draftDay;
    if (draftId && draftDay && was && was !== draftDay) {
      seq.current += 1;
      setRing({ id: draftId, seq: seq.current });
    }
    // The day changing is the event.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftDay]);
  const droppedId = dropHere?.page.id ?? null;
  useEffect(() => {
    if (droppedId) bringForward(droppedId);
    // The drop is the event.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [droppedId]);

  // Re-tapping Group while in a group walks the views; the toggle follows (review).
  // Compose from here defaults to this group, its categories as I linked them (H23).
  // On a phone in the page sheet; on a wide screen on the stack (H80).
  // From a day on the calendar, on that day (H84).
  const composeHere = (day: IsoDate | null = null): void =>
    wide ? stackDraft.open(groupScopeOf(view), day) : openSheet(groupScopeOf(view), day);
  // The Board view's month: that of the post on top, else this month.
  const [boardMonth, setBoardMonth] = useState(() => {
    const top = shown.find((c) => c.page.id === initialTop);
    return monthKey(top ? top.day : today);
  });
  const boardView = kind === 'board';
  // Direct manipulation (review): a second tap on the top card's piece edits
  // it by hand — for a current member alone, as the group's layouts are theirs
  // (0025). More opens the panel on a desktop and the sheet on a phone.
  const [panelOpen, setPanelOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const member = view.members.some((m) => m.userId === me && !m.former);
  // A phone's Board (review, 2026-10-31), as Home's: a tap opens the
  // record's sheet; a member edits in a mode of its own, the stack out of sight.
  const phoneBoard = boardView && !wide;
  const [editModeOn, setEditModeOn] = useState(false);
  if (editModeOn && !boardView) setEditModeOn(false);
  const editMode = editModeOn && phoneBoard && member;
  const editing = useBoardEditing({
    drafts: viewDrafts,
    history,
    view: categoryKind ? 'category' : membersKind ? 'members' : 'calendar',
    topId: heading,
    canEdit: member && ((boardView && (wide || editMode)) || categoryKind || membersKind),
    onPick: bringForward,
    // More toggles the popover on a desktop; on a phone it opens the sheet.
    onMore: () => (wide ? setPanelOpen((was) => !was) : setSheetOpen(true)),
    direct: editMode,
  });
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
    router.push(card?.href ?? groupPageHref(groupId, id), { scroll: false });
  };
  const waterIds = useMemo(() => new Set(ids.filter((id) => id !== heading)), [ids, heading]);
  const current = view.members.filter((m) => !m.former);
  const categoryNames = view.categories.map((l) => ({ id: l.id, name: l.name, icon: l.icon }));
  const pinnedStrip = (slot: 'phone' | 'wide') => (
    <PinnedCards
      slot={slot}
      cards={pinned.value}
      categories={categoryNames}
      initials=""
      onPick={bringForward}
    />
  );

  return (
    <div data-group-ground={groupId} className="water-ground flex min-h-0 flex-1 flex-col">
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
          {/* The header (0059), Home's in shape: the group, the bell, its
              members' faces (mine opens my profile), the invite, the gear;
              the views beneath. */}
          <div data-group-header>
            <PlaceHeader
              mark={<Monogram name={view.group.name} size="row" photo={view.group.photo ?? null} />}
              name={view.group.name}
              faces={current.slice(0, HEADER_AVATARS).map((m) => ({
                userId: m.userId,
                initials: m.initials,
              }))}
              me={me}
              onMyFace={() => setProfile(true)}
              onOtherFace={() => setSheet('members')}
              onInvite={() => setSheet('invite')}
              onSettings={() => settings.open('group')}
              bell={{ groupId, name: view.group.name, isCreator: view.group.ownerId === me }}
              tabs={<SegmentedToggle view={kind} onChange={setKind} options={VIEWS} />}
            />
          </div>

          {dropMessage || pinned.message ? (
            <p role="alert" className="shrink-0 px-6 pb-2 text-sm text-white/80">
              {dropMessage ?? pinned.message}
            </p>
          ) : null}

          {pinnedStrip('phone')}

          {shown.length === 0 && !boardView && !writing ? (
            <p data-group-empty className="px-6 pt-6 text-sm/relaxed text-white/80">
              Nothing in this group yet. Pages in your connected categories land here, and so do
              joint pages anyone opens.
            </p>
          ) : null}

          {boardView ? (
            <BoardFrame>
              <MonthBoard
                onCompose={composeHere}
                spanScope={`group.${groupId}`}
                cards={boardCards}
                month={boardMonth}
                onMonth={setBoardMonth}
                today={today}
                ring={ring}
                dropped={dropHere?.page.id ?? null}
                onPick={phoneBoard && !editMode ? openRecord : bringForward}
                categories={categoryNames}
                onDrawn={setRecipes}
                editing={phoneBoard && !editMode ? null : editing}
                onShare={(view) => {
                  setShareView(view);
                  setSheet('share');
                }}
                editMode={editMode}
                // Only a current member sets the group's layouts (0025).
                onEditMode={member ? toggleEditMode : undefined}
              />
            </BoardFrame>
          ) : (
            <CategoryGrid
              view={kind === 'date' ? 'date' : 'category'}
              cards={gridCards}
              // The Calendar's pieces in the Category view and Members (review).
              pieces
              onDrawn={setRecipes}
              categories={columns}
              today={today}
              ring={ring}
              waterIds={waterIds}
              initials={null}
              scrollToMonth={null}
              onPick={bringForward}
              // A joint page spans every column only where columns are people.
              bands={kind === 'members'}
              editing={categoryKind || membersKind ? editing : null}
            />
          )}
        </div>

        <div
          data-board-column
          className="flex shrink-0 flex-col lg:min-h-0 lg:min-w-0 lg:flex-1 lg:py-10"
        >
          {pinnedStrip('wide')}
          {editMode ? (
            <EditModeDone onDone={toggleEditMode} />
          ) : (
            <StairBoard
              cards={seatedCards}
              flip={flip}
              categories={categoryNames}
              initials=""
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
              hrefFor={(id) => shown.find((c) => c.page.id === id)?.href ?? groupPath(groupId)}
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
              home={false}
              view={categoryKind ? 'category' : membersKind ? 'members' : 'calendar'}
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
              home={false}
              view={categoryKind ? 'category' : membersKind ? 'members' : 'calendar'}
              message={viewDrafts.message}
              onEdit={(patch, clear) => viewDrafts.edit(topCard.page.id, patch, clear)}
              onRevert={() => viewDrafts.revertToGroup(topCard.page.id)}
              onClose={() => setSheetOpen(false)}
            />
          ) : null}
          <GroundFoot
            here="group"
            groupId={groupId}
            onCompose={() => composeHere()}
            onDump={openDump}
          />
        </div>

        {/* Wide: Home, Group and compose stacked at the right edge. */}
        <GroundFoot
          slot="wide"
          here="group"
          groupId={groupId}
          onCompose={() => composeHere()}
          onDump={openDump}
        />
        {dumpBatch ? (
          <DumpSheet
            key={dumpBatch.id}
            batch={dumpBatch}
            categories={[]}
            group={groupScopeOf(view)}
            today={today}
            timeZone={timeZone}
            onClose={() => closeDump(false)}
            onCommit={commitDump}
          />
        ) : null}
      </div>

      {sheet === 'members' ? (
        <MembersSheet
          groupId={groupId}
          groupName={view.group.name}
          ownerId={view.group.ownerId}
          members={view.members}
          me={me}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet === 'share' && shareView ? (
        <ShareSheet
          cards={drafts.drawn}
          categories={categoryNames}
          view={shareView}
          groupName={view.group.name}
          spanScope={`group.${groupId}`}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {/* The gear's sheet (0059): Group, Theme, Advanced, over the group. */}
      <GroupSettingsSheet view={view} me={me} />
      {profile ? <ProfileSheet onClose={() => setProfile(false)} /> : null}
      {sheet === 'invite' ? (
        <GroupSheet label="Invite" onClose={() => setSheet(null)}>
          <SheetTitle>Invite to {view.group.name}</SheetTitle>
          <InvitePanel groupId={groupId} invites={view.invites} />
        </GroupSheet>
      ) : null}
    </div>
  );
}
