import type { Card, CardNote } from '@/features/home/grid';
import type { BoardLayoutJson } from '@/features/month-board/board-layout';
import type { PageSummary } from '@/features/page/summary';

/**
 * What a shared image may say (H63). My own records are drawn as they are;
 * anyone else's is a shape in its label's colour, with no words, photos,
 * faces or names. The rule for a record with others on it: the title follows
 * who made the record, each photo who posted it — so someone's record I
 * wrote on is my photos there with no label, or nothing when I posted none. The group's name and its
 * members' faces show only with the switch on.
 */
export type ExportOptions = {
  /** "Show group name and faces": off by default. */
  faces: boolean;
};

export type Redacted = {
  cards: Card[];
  /** The records drawn as shapes, by page id. */
  shapes: ReadonlySet<string>;
};

/**
 * Sizes a shape's label as one short line. Never drawn: a shape renders its
 * box alone, so nothing of the record's own length or words is in it.
 */
export const SHAPE_WORDS = 'xxxxxxxx';

/**
 * The cards a shared image is drawn from. Built field by field rather than
 * by removing fields, so a field added to Card later stays out of the image
 * until it is let in here.
 */
export function redactForExport(cards: Card[], { faces }: ExportOptions): Redacted {
  const shapes = new Set<string>();
  const out = cards.flatMap((card) => {
    if (card.madeByMe === true) return [mineCard(card, faces)];
    if (card.notes.some((r) => r.byMe === true)) {
      const side = mySideCard(card);
      return side ? [side] : [];
    }
    shapes.add(card.page.id);
    return [shapeCard(card)];
  });
  return { cards: out, shapes };
}

/** Where a card sits and how its label is filled, around the page given: nothing it says. */
function placement(card: Card, page: PageSummary): Card {
  return {
    page,
    day: card.day,
    instant: card.instant,
    body: '',
    notes: [],
    ...(card.column !== undefined ? { column: card.column } : {}),
    ...(card.joint ? { joint: true } : {}),
    ...(card.together ? { together: true } : {}),
    ...(card.everyone ? { everyone: true } : {}),
    ...(card.side ? { side: true } : {}),
    ...(card.layout ? { layout: card.layout } : {}),
    ...(card.layoutSource ? { layoutSource: card.layoutSource } : {}),
  };
}

function mineCard(card: Card, faces: boolean): Card {
  const notes: CardNote[] = card.notes
    .filter((r) => r.byMe === true)
    .map((r) => ({ id: r.id, note: r.note, createdAt: r.createdAt, byMe: true }));
  const own = new Set(notes.map((r) => r.id));
  // My photos and videos only: the server checks again, and fetches a video's thumbnail itself.
  const photos = (card.photos ?? []).filter((p) => own.has(p.noteId));
  // An untitled record reads its first words: mine only when the first words are.
  const firstWords = card.notes.find((r) => r.note.trim() !== '');
  const page: PageSummary = {
    ...card.page,
    ghostTitle: firstWords?.byMe === true ? card.page.ghostTitle : null,
    description: null,
  };
  return {
    ...placement(card, page),
    body: notes.flatMap((r) => (r.note ? [r.note] : [])).join('\n\n'),
    notes,
    madeByMe: true,
    ...(card.category !== undefined ? { category: card.category } : {}),
    ...(photos.length > 0 ? { photos } : {}),
    // My own face after my title in a group: mine to show.
    ...(card.authorFace && card.authorId ? { authorFace: true, authorId: card.authorId } : {}),
    ...(faces
      ? {
          ...(card.writers ? { writers: card.writers } : {}),
          ...(card.branches ? { branches: card.branches } : {}),
          ...(card.groups ? { groups: card.groups } : {}),
          ...(card.groupPhoto !== undefined ? { groupPhoto: card.groupPhoto } : {}),
          ...(card.sharedGroups ? { sharedGroups: card.sharedGroups } : {}),
        }
      : {}),
  };
}

/**
 * Someone's record I wrote on (Yoonji, in the session): my photos and
 * videos on it, no label, no icon; with none of mine, not drawn. On its last
 * day, a ranged one too, since a band has no photos to carry.
 */
function mySideCard(card: Card): Card | null {
  const own = new Set(card.notes.filter((r) => r.byMe === true).map((r) => r.id));
  const photos = (card.photos ?? []).filter((p) => own.has(p.noteId));
  if (photos.length === 0) return null;
  const day = { start: card.day, end: card.day };
  const shape = shapeCard(card);
  // My photos' and videos' own settings, hidden ones included; nobody else's.
  const paths = new Set(photos.map((p) => p.path));
  const mine = <T>(set: Record<string, T> | undefined, key: (k: string) => string) =>
    set ? Object.fromEntries(Object.entries(set).filter(([k]) => paths.has(key(k)))) : undefined;
  const layout: BoardLayoutJson = {
    ...shape.layout,
    label: { hidden: true },
    icon: { hidden: true },
  };
  const ownPhotos = mine(card.layout?.photos, (k) => k);
  const ownVideos = mine(card.layout?.videos, (k) => `yt:${k}`);
  if (ownPhotos) layout.photos = ownPhotos;
  if (ownVideos) layout.videos = ownVideos;
  return {
    ...shape,
    page: { ...shape.page, declaredRange: day, range: day },
    photos,
    layout,
  };
}

function shapeCard(card: Card): Card {
  const s = card.page;
  // Only what places it: its days and when it was made. No title, icon or category.
  const page: PageSummary = {
    id: s.id,
    title: SHAPE_WORDS,
    ghostTitle: null,
    description: null,
    declaredCategoryId: null,
    icon: null,
    categoryIds: [],
    declaredRange: s.declaredRange,
    range: s.range,
    count: 0,
    blocks: s.blocks,
    latestCreatedAt: s.latestCreatedAt,
    writtenOn: s.writtenOn,
    ownGroupId: null,
    open: false,
    createdAt: s.createdAt,
    pinnedAt: null,
    sessionId: null,
    orphan: false,
  };
  // Its hand-set place and fill, but not its photos' settings, keyed by their paths.
  const layout = card.layout
    ? (Object.fromEntries(
        Object.entries(card.layout).filter(([key]) => key !== 'photos' && key !== 'videos'),
      ) as BoardLayoutJson)
    : undefined;
  return {
    ...placement(card, page),
    category: null,
    ...(layout ? { layout } : {}),
  };
}
