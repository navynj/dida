import { monthKey, representativeCategory, type PageSummary } from '@/features/page/summary';
import type { BoardLayoutJson, LayoutSource } from '@/features/month-board/board-layout';
import type { NoteResponsesValue, ThreadLabels } from '@/features/responses/model';
import type { NoteMediaItem } from '@/lib/ripple-media';
import type { MyCategory } from '@/lib/queries/profile';
import type { IsoDate } from '@/lib/time';

/**
 * At most this many categories show at once (round 3): with this many or fewer
 * the columns share the width evenly; with more, each column keeps this
 * share of the width and the columns scroll sideways under the fixed date
 * rail. Every mark carries its short title beneath it either way.
 */
export const EVEN_COLUMNS_MAX = 6;

/**
 * On a phone (review), categories or members alike: up to four share the width;
 * past four each keeps a 4.5th of it, so the half column at the edge says
 * the rest are a scroll away.
 */
export const PHONE_EVEN_COLUMNS_MAX = 4;
export const PHONE_COLUMNS_SHOWN = 4.5;
/** Narrower than this, the grid is a phone's. */
export const PHONE_GRID_MAX_PX = 640;
export const FIXED_COLUMN_PX = 56;

/** The grid's one unit: a post as a card on the diving board and a mark on the grid. */
export type Card = {
  page: PageSummary;
  /** The day row the mark sits on: the last day of the post's range, else the day it was made (H22). */
  day: IsoDate;
  /** Order within the day: its latest block that day, else the day's end. */
  instant: number;
  /** Every block's words, oldest first, as one text: the pinned card's excerpt. */
  body: string;
  /** Every block with words, oldest first: the card's thread, one entry per note. */
  notes: CardNote[];
  /** A page being written on the stack, not yet a post (H80): seated by its date, never stored. */
  draft?: true;
  /**
   * In a group (H23), where the mark sits — the group category in the Category view,
   * the author in Members — and what the card names as its category. Absent on
   * Home, where both come from the post's own category.
   */
  column?: string;
  category?: CardCategory | null;
  /** In a group: the author's initials, under the mark's title and on the card. */
  author?: string;
  /** In a group: whose it is, for their face (0018). */
  authorId?: string;
  /** In a group: their name, written out under the mark and on the row (review). */
  authorName?: string;
  /**
   * Made by me (H63): my own record, or a joint one I started. A shared image
   * draws only these with their title; anything else, absent included, is a
   * shape with no words.
   */
  madeByMe?: boolean;
  /** A joint page (H23), wherever it is drawn: its mark and its row are a pill, not a disc (review). */
  joint?: boolean;
  /**
   * Invited (0033): Everyone on, or anyone besides its maker picked — the
   * filled background, on the Calendar's label and the List's row. A joint
   * record with nobody picked and Everyone off stays unfilled, as any record.
   */
  together?: boolean;
  /** My record on Home: its members' notes, a count per group (0035): "JY · 3 · SY · 2". */
  sides?: { label: string; count: number }[];
  /**
   * On Home, my side on someone else's record (0035): drawn with the pale fill
   * a period band has and its group's face, never a fill of my choosing (review).
   */
  side?: boolean;
  /**
   * In a group's Calendar, Category and List (review): its author's face after the
   * title — on every record that is not joint, mine included. Never on Home;
   * never in Members, whose column says who.
   */
  authorFace?: boolean;
  /**
   * In a group, with Everyone (review): a joint record with Everyone on, or a
   * member's own record shared here with Everyone on. In Members, drawn with
   * pieces, it spans every column as a band.
   */
  everyone?: boolean;
  /** A joint page (H23): drawn as a band across the columns, each note a branch. */
  branches?: Branch[];
  /** On Home: the groups this post is shared to, as monogram chips. */
  groups?: string[];
  /** On Home: the photo of the group a joint page belongs to (0024), drawn in its monogram's place. */
  groupPhoto?: string | null;
  /** On Home, my record: every group it is shared to now, each its monogram or photo (review). */
  sharedGroups?: { name: string; photo: string | null }[];
  /**
   * Its calendar layout, set by hand (0025): only the fields someone set,
   * drawn over the automatic recipe; where it comes from ('group' or 'home');
   * and on Home, its group's layout, which "Use group layout" goes back to.
   */
  layout?: BoardLayoutJson;
  layoutSource?: LayoutSource;
  groupLayout?: BoardLayoutJson | null;
  /**
   * Its Category view layout (0045), kept apart from the Calendar's above: the
   * same three, for the Category view's drafts to read as theirs.
   */
  categoryLayout?: {
    layout?: BoardLayoutJson;
    layoutSource?: LayoutSource;
    groupLayout?: BoardLayoutJson | null;
  };
  /** In a group, its Members layout (0047): the same three, apart from both above. */
  membersLayout?: {
    layout?: BoardLayoutJson;
    layoutSource?: LayoutSource;
    groupLayout?: BoardLayoutJson | null;
  };
  /** Where it is or was in a group (0015): "<Group> · <emoji> <group category>", one per group. */
  origins?: string[];
  /** Where the top card opens, when not the post's own page from Home. */
  href?: string;
  /** What the top card's menu offers; both when absent. In a group, only what is mine to do. */
  menu?: { pin: boolean; delete: boolean };
  /**
   * The pencil beside the menu (review): my own page, or a joint page in
   * a group I am in. Absent: no pencil.
   */
  editable?: boolean;
  /**
   * On Home, someone's record I wrote on (H45): the pencil opens only where
   * it shows on my Home — its group's column or a category of mine.
   */
  fileable?: boolean;
  /** Every image across its notes, oldest first, for the Board view: each with the note it is on. */
  photos?: CardPhoto[];
  /** On the board: every photo and video, hidden ones too, for the toolbar's tabs (their names stay). */
  allPhotos?: CardPhoto[];
  /** A joint page (Board view): who has written on it, once each, in the order they first wrote. */
  writers?: CardFace[];
  /**
   * A together record waits for my side (H42e): I am invited and have not
   * written on it yet. Only mine, never anyone else's pending side: the
   * slot is the one asked, and nobody sees who else is yet to write.
   */
  waitsForMe?: boolean;
  /**
   * What readers left on its notes, for the top card (H25): present only
   * where someone besides me can see the post, with my notes that are
   * locked and so take nothing. The calendar board shows none of it.
   */
  /** `group`: the group the card is shown in, whose thread these are and new ones go to (0053). */
  responded?: {
    value: NoteResponsesValue;
    locked: string[];
    group?: string | null;
    /** On my own record's Home card: where each thread came from (0053). */
    labels?: ThreadLabels;
  };
  /** The newest reaction or reply someone else left on each note of mine on it: the unseen dot (H25). */
  respondedAt?: Record<string, string>;
};

/** A person as a face on the board: their id finds their photo; the initials stand in. */
export type CardFace = { authorId: string; initials: string };

/** One image of a post's, and the note it hangs on (whose visibility signs it). */
/** A photo, or a YouTube video its note links to (part 5: path `yt:<id>`). */
export type CardPhoto = NoteMediaItem;

/** A note as a card reads it: its words, when it was written, and in a group whose it is. */
export type CardNote = {
  id: string;
  note: string;
  createdAt: string;
  initials?: string;
  /** In a group: whose it is, for their face (0018). */
  authorId?: string;
  /** In a group: their name, written out in labels (review). */
  authorName?: string;
  /** Written by me (H63): only these notes' words and photos reach a shared image. Absent is someone else's. */
  byMe?: boolean;
};

/** What a card names as its category: an emoji and a name. */
export type CardCategory = { icon: string | null; name: string };

/**
 * A joint page's surface — its band and its Date-view pill: white at 20%
 * over the water, as one solid colour (review). Solid, so the faces stacked
 * on it can wear a ring of the same colour that separates them unseen; over
 * a translucent fill that ring showed as a line.
 */
export const JOINT_SURFACE = 'var(--color-joint)';

/** A joint page's note, as a branch off its band: the column it drops into, and whose it is. */
export type Branch = { id: string; column: string; initials: string; authorId?: string };

/** A column of the grid: a category of mine on Home, a group category or a member in a group. */
export type GridColumn = {
  id: string;
  name: string;
  icon: string | null;
  /** A member's column shows their initials on a disc instead of an emoji. */
  avatar?: string;
  /**
   * A group's column on Home (0014): its monogram tile instead of an emoji —
   * the group's name, or '' for a neutral tile (a group I left).
   */
  monogram?: string;
  /** That group's photo (0024), in the monogram's place; none for a group I left. */
  photo?: string | null;
  /** Where the header goes: a category's page on Home; null for no link. */
  href?: string | null;
};

/**
 * Where a post sits (H22): on the last day of its range, else the day it
 * was made — one row, one month, no longer every month its range touches.
 * Within the day it orders by its latest block (H24: by when it was
 * written; a block's own date places nothing), else by when it last
 * received something, so the grid and the stack read the same key.
 */
export function placeCard(
  page: PageSummary,
  body: string,
  timeZone: string,
  notes: CardNote[] = body ? [{ id: page.id, note: body, createdAt: page.latestCreatedAt }] : [],
): Card {
  // The author's own day, stored (0013): no reader's zone moves the row.
  const day = page.range?.end ?? page.writtenOn;
  const onDay = page.blocks.filter((block) => block.day === day);
  const instant =
    onDay.length > 0 ? onDay[onDay.length - 1].instant : Date.parse(page.latestCreatedAt);
  return { page, day, instant, body, notes };
}

/**
 * The groups a card names on Home (H78): a group's own record its group, else
 * every group my record is shared to. Empty is Only me, which carries no
 * marker: private is the default, so only sharing is drawn.
 */
export function shownGroups(card: Card): { name: string; photo: string | null }[] {
  if (card.groups?.[0] !== undefined)
    return [{ name: card.groups[0], photo: card.groupPhoto ?? null }];
  return card.sharedGroups ?? [];
}

/** Newest first: the later day, then the later moment, then the later-made post. */
export function byNewest(a: Card, b: Card): number {
  return (
    b.day.localeCompare(a.day) ||
    b.instant - a.instant ||
    b.page.createdAt.localeCompare(a.page.createdAt)
  );
}

/** The glyph a post shows as (0008): its own icon when set, else its category's emoji. */
export function postIcon(
  page: Pick<PageSummary, 'icon'>,
  category: Pick<CardCategory, 'icon'> | null,
): string | null {
  return page.icon ?? category?.icon ?? null;
}

/** The category a post's mark sits under: its own (H24), else a lone block's. */
export function cardCategory(page: PageSummary): string | null {
  return page.declaredCategoryId ?? representativeCategory(page);
}

/** Home's column for my group records and joint records in one group (0014, 0033). */
export function ownGroupColumn(groupId: string): string {
  return `group:${groupId}`;
}

/**
 * My note on a joint page of a group I left (0041): shown alone, in that
 * group's column, never uncategorized (H24 release 2 leaves it no category of its own).
 */
export function inLeftGroup(card: Card, groupId: string): Card {
  return {
    ...card,
    column: ownGroupColumn(groupId),
    category: { icon: null, name: 'A group you left' },
  };
}

/** True when the card sits in a group's column on Home: no category of mine names it. */
export function inGroupColumn(card: Card): boolean {
  return cardColumn(card)?.startsWith('group:') ?? false;
}

/** The column a mark sits in: the group's choice where there is one (H23), else its category. */
export function cardColumn(card: Card): string | null {
  if (card.column) return card.column;
  // My group record: no category of mine, so its group's column on Home (0014).
  if (card.page.ownGroupId) return ownGroupColumn(card.page.ownGroupId);
  return cardCategory(card.page);
}

/** What a card names as its category: its own (a group category), else one of mine. */
export function categoryOfCard(
  card: Card,
  categories: Pick<MyCategory, 'id' | 'icon' | 'name'>[],
): CardCategory | null {
  if (card.category !== undefined) return card.category;
  const id = cardCategory(card.page);
  return categories.find((c) => c.id === id) ?? null;
}

/** True when the post's column is none of the grid's: it takes the unlabelled column. */
export function isOrphanCard(card: Card, columns: Pick<GridColumn, 'id'>[]): boolean {
  const column = cardColumn(card);
  return column === null || !columns.some((c) => c.id === column);
}

/** `2026-10-21`, the day before. */
export function dayBefore(day: IsoDate): IsoDate {
  const at = new Date(`${day}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() - 1);
  return at.toISOString().slice(0, 10);
}

/** Every day from `from` down to `to` inclusive, newest first. */
export function daysDown(from: IsoDate, to: IsoDate): IsoDate[] {
  const days: IsoDate[] = [];
  for (let day = from; day >= to; day = dayBefore(day)) days.push(day);
  return days;
}

/** The first day of the month a day falls in. */
export function monthStart(day: IsoDate): IsoDate {
  return `${monthKey(day)}-01`;
}

/**
 * The grid's top row: today, or a later day a post reaches into. Its floor:
 * the first day of the oldest post's month, or of today's month with nothing
 * written — the grid never asks for a day before anything was written.
 */
export function gridBounds(cards: Card[], today: IsoDate): { top: IsoDate; floor: IsoDate } {
  let top = today;
  let oldest = today;
  for (const card of cards) {
    if (card.day > top) top = card.day;
    if (card.day < oldest) oldest = card.day;
  }
  return { top, floor: monthStart(oldest) };
}

/** `WED`, for a day row. */
export function weekdayOf(day: IsoDate): string {
  return new Date(`${day}T00:00:00Z`)
    .toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })
    .toUpperCase();
}

/** `OCT`, for the rail's month label. */
export function monthAbbrev(day: IsoDate): string {
  return new Date(`${day}T00:00:00Z`)
    .toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })
    .toUpperCase();
}

/** `Oct 22 (THU)`, as the card heads itself. */
export function cardDate(day: IsoDate): string {
  const at = new Date(`${day}T00:00:00Z`);
  return `${at.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })} (${weekdayOf(day)})`;
}

/**
 * `YL` from `Yoonji Lee`: the first letter of the first two words, or the
 * first two letters of a lone word. Grapheme-aware, so a Korean name keeps
 * its syllables whole.
 */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const graphemes = (word: string): string[] =>
    typeof Intl !== 'undefined' && 'Segmenter' in Intl
      ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(word)].map(
          (s) => s.segment,
        )
      : [...word];
  if (words.length === 0) return '';
  if (words.length === 1) return graphemes(words[0]).slice(0, 2).join('').toUpperCase();
  return words
    .slice(0, 2)
    .map((word) => graphemes(word)[0] ?? '')
    .join('')
    .toUpperCase();
}

/** The newest card of a month, for `?m=`: the ground opens with it on top. */
export function newestIn(cards: Card[], month: string): Card | null {
  return cards.find((card) => monthKey(card.day) === month) ?? null;
}

/**
 * Cards with the edits made a moment ago laid over them (review): the title,
 * icon and declared category show at once, before the re-read lands.
 */
export function withEdits(
  cards: Card[],
  edits: Record<
    string,
    {
      title: string;
      icon: string | null;
      declaredCategoryId?: string | null;
      groupCategory?: { id: string; icon: string | null; name: string };
      kind?: 'mine' | 'own' | 'joint';
      homeColumn?: { column: string; category: { icon: string | null; name: string } | null };
    }
  >,
  /** Home's own (H45): a filing moves a mark there, never in a group. */
  { home = true }: { home?: boolean } = {},
): Card[] {
  if (Object.keys(edits).length === 0) return cards;
  return cards.map((card) => {
    const edit = edits[card.page.id];
    if (!edit) return card;
    return {
      ...card,
      page: {
        ...card.page,
        title: edit.title,
        icon: edit.icon,
        ...(edit.declaredCategoryId !== undefined
          ? { declaredCategoryId: edit.declaredCategoryId }
          : {}),
        ...(edit.kind === 'mine' ? { ownGroupId: null } : {}),
      },
      // Moved to another group category (0020): where a mark in its group's column
      // on Home borrows the group category's emoji, it borrows the new one at once.
      ...(edit.groupCategory && card.category && cardColumn(card)?.startsWith('group:')
        ? { category: { ...card.category, icon: edit.groupCategory.icon } }
        : {}),
      // Filed on Home (H45): its mark moves at once, the record unchanged.
      ...(edit.homeColumn && home
        ? { column: edit.homeColumn.column, category: edit.homeColumn.category ?? undefined }
        : {}),
      // Kept in my category (H45): on Home it leaves its group's column and badge
      // for the category it now declares.
      ...(edit.kind === 'mine' && !card.branches
        ? {
            column: undefined,
            category: undefined,
            groups: undefined,
            joint: false,
            href: undefined,
            menu: undefined,
            editable: true,
          }
        : {}),
    };
  });
}
