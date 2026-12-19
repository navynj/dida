'use client';

import Link from 'next/link';
import { Users } from 'lucide-react';

import { OutlineChip } from '@/components/ui/chips/category-chip';
import { pageHref } from '@/features/home/scope';
import { NoteThread } from '@/features/page/note-thread';
import { cardRange, DETAIL_TITLE_CLASS } from '@/features/page/page-header';
import { AuthorFace } from '@/features/page/page-authors';
import { Monogram } from '@/components/ui/monogram';
import { useSignedPhotos } from '@/features/month-board/use-board-photos';
import { usePeople } from '@/features/people/people-provider';
import { CardResponses } from '@/features/responses/card-responses';
import type { NoteResponsesValue } from '@/features/responses/model';
import { isUnseen, useSeen } from '@/features/responses/seen';
import { useNoteResponses } from '@/features/responses/use-note-responses';

import { CardPhotos } from './card-photos';
import { CardPreview, CardResponseLine } from './card-preview';
import {
  cardDate,
  inGroupColumn,
  postIcon,
  shownGroups,
  type Card,
  type CardCategory,
  type CardPhoto,
} from './grid';
import { LinkedText } from '@/components/ui/linked-text';
import { DEFAULT_THEME, themeHex } from '@/lib/theme';

/** The top card's height, fixed so the grid above never moves when the stack changes. */
export const CARD_PX = 200;
/** A card's padding, the same on top, at the sides and at the bottom (review). */
export const CARD_PAD_PX = 20;
/** A peeking card's edge: one line — this much padding, the emoji, the title, nothing else. */
export const EDGE_PAD_PX = { top: 8, bottom: 12 } as const;
/** A spine on the sideways stair: this wide. */
export const SPINE_PX = 44;
/** Each step back tints the white face this much toward the water. */
export const TINT_STEP = 0.08;
/** What does not fit the top card fades out over this much, into the face (review). */
export const CARD_FADE_PX = 32;

/**
 * The read card's words (H82): an opaque colour the stack computes from its
 * glass (`--up-title`), measured to 4.5:1, rather than white at 60%; the
 * icon keeps the fade. Without the stack's colour, the fade as before.
 */
const UP_WORDS = { color: 'var(--up-title, currentColor)' } as const;
const INK_FADE = { opacity: 'var(--ink-opacity, 0.6)' } as const;

const NO_RESPONSES: NoteResponsesValue = { reactions: [], replies: [] };
const NO_PHOTOS: CardPhoto[] = [];

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * White stepped toward the theme colour (0032) by `tint`: the depth cue of a
 * card behind another. Numbers, not a colour-mix, so the stack's spring can
 * carry it.
 */
export function face(tint: number, base = themeHex(DEFAULT_THEME.color)): string {
  const t = clamp01(tint);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(base.slice(i, i + 2), 16));
  return `rgb(${Math.round(lerp(255, r, t))}, ${Math.round(lerp(255, g, t))}, ${Math.round(lerp(255, b, t))})`;
}

/**
 * What a card reads (H22, review): on the top card, the emoji with the
 * title in blue at the detail title's size, then the date with its weekday
 * and the category as an outline chip, the author's initials, and the body —
 * every block's words oldest first, each with its photos under it and, on
 * a post others can read, its reactions and first replies (H25, review).
 * The card keeps its height: what does not fit fades into the face's own
 * colour, never scrolls; all of it lives in the post's sheet. A card on a
 * stair shows only its title line, small, on the edge that peeks out: its
 * top edge above the top card, its bottom edge below. Tap = the post's page;
 * a reply = the sheet at that reply; a reaction chip reacts in place.
 */
export function CardFace({
  card,
  category,
  initials,
  edge,
  ink = 'blue',
  href,
  onClickCapture,
  compact = false,
}: {
  card: Card;
  category: CardCategory | null;
  initials: string;
  /** Everything, or the title line on the edge that shows: a top or bottom band, or a left or right spine. */
  edge: 'full' | 'top' | 'bottom' | 'left' | 'right';
  /** The title's colour: blue on a pale face, white on a card in the water. */
  ink?: 'blue' | 'white';
  /** Where the full card opens: the post's page, coming back to Home by default. */
  href?: string;
  onClickCapture?: (event: React.MouseEvent) => void;
  /** The phone's top card (H42f): the title, the first lines of the post, one line of responses. */
  compact?: boolean;
}) {
  const { me } = usePeople();
  const seen = useSeen();
  // Reacting on the top card is optimistic, as on the page (CLAUDE.md, the principle).
  // Written into the group the card is shown in (0053), none on Home.
  const answered = useNoteResponses(
    card.responded?.value ?? NO_RESPONSES,
    card.responded?.group ?? null,
  );
  // Only the full card shows photos: a peeking edge signs none.
  const signed = useSignedPhotos(edge === 'full' ? (card.photos ?? NO_PHOTOS) : NO_PHOTOS);
  const title = card.page.title.trim() || card.page.ghostTitle || 'Untitled';
  // Photos with no title and no words (a photo dump's page, H88): the full
  // card shows the photos alone, no icon over "Untitled".
  const photosOnly =
    !card.page.title.trim() && !card.page.ghostTitle && (card.photos?.length ?? 0) > 0;
  const label = photosOnly ? 'Photos' : title;
  // The post's own icon, else its category's emoji (0008).
  const glyph = postIcon(card.page, category);
  const inkClass = ink === 'white' ? 'text-white' : 'text-main-900';
  if (edge === 'left' || edge === 'right') {
    // A book spine: the emoji at the top, the title written downward and
    // ellipsised to the card's height.
    return (
      <span
        aria-hidden
        data-card-spine=""
        data-card-edge=""
        className={`absolute inset-y-0 flex flex-col items-center ${inkClass} ${edge === 'left' ? 'left-0' : 'right-0'}`}
        style={{
          width: SPINE_PX,
          paddingTop: EDGE_PAD_PX.bottom,
          paddingBottom: EDGE_PAD_PX.bottom,
        }}
      >
        {glyph ? (
          <span className="text-base/none" style={ink === 'white' ? INK_FADE : undefined}>
            {glyph}
          </span>
        ) : null}
        <span
          data-card-title
          className={`mt-2 min-h-0 flex-1 overflow-hidden text-sm/none font-semibold text-ellipsis whitespace-nowrap ${
            card.page.title.trim() ? '' : 'opacity-40'
          }`}
          style={{
            writingMode: 'vertical-rl',
            textOrientation: 'mixed',
            ...(ink === 'white' ? UP_WORDS : {}),
          }}
        >
          {title}
        </span>
      </span>
    );
  }
  const titleLine = (
    <span
      data-card-title
      className={`flex min-w-0 shrink-0 items-center gap-1.5 ${
        ink === 'white' ? 'text-white' : 'text-main-900'
      } ${
        edge !== 'full'
          ? 'text-sm/none font-semibold'
          : compact
            ? // The phone's card (H80, eleventh pass): a step under the page's title, one line.
              'text-2xl/tight font-semibold'
            : `${DETAIL_TITLE_CLASS} leading-tight`
      }`}
      style={ink === 'white' ? UP_WORDS : undefined}
    >
      {glyph ? (
        <span aria-hidden style={ink === 'white' ? INK_FADE : undefined}>
          {glyph}
        </span>
      ) : null}
      <span className={`truncate ${card.page.title.trim() ? '' : 'opacity-40'}`}>{title}</span>
    </span>
  );
  if (edge !== 'full') {
    return (
      <span
        aria-hidden
        data-card-edge=""
        className={`flex h-full flex-col px-5 ${edge === 'top' ? 'justify-start' : 'justify-end'}`}
        style={{ paddingTop: EDGE_PAD_PX.top, paddingBottom: EDGE_PAD_PX.bottom }}
      >
        {titleLine}
      </span>
    );
  }
  const target = href ?? card.href ?? pageHref(card.page.id);
  const respond = card.responded;
  // The page's skeleton (H80, tenth pass): date row, title row, meta row,
  // then the notes; the sheet a card opens reads as the card opened.
  const range = card.page.range;
  const diaries = shownGroups(card);
  const dateRow = (
    // Clear of the menu's `…`, which sits over this row's right end.
    <span data-card-date-row className="flex min-w-0 shrink-0 items-center gap-2 pr-8">
      <span
        data-card-date
        className="text-main-900 min-w-0 flex-1 truncate text-sm font-medium tabular-nums"
      >
        {range && range.end > range.start ? cardRange(range) : cardDate(card.day)}
      </span>
      {/* Where it is shared, the page's outline chip; private carries no marker (H78d). */}
      {diaries.length > 0 ? <CardDiaryChip groups={diaries} /> : null}
    </span>
  );
  const author = card.authorId ?? me;
  // The category's chip only where the card has room for it: on a phone the
  // icon before the title already says it (H80, eleventh pass).
  const metaRow = (chip: boolean) => (
    <span data-card-meta-row className="flex min-w-0 shrink-0 items-center justify-between gap-3">
      <span className="min-w-0 flex-1">
        {author ? (
          <AuthorFace
            id={author}
            initialsOf={{ [author]: card.author ?? initials }}
            size="card"
            fallback={card.authorName ?? 'Someone'}
            data={{ 'data-card-author': author }}
          />
        ) : null}
      </span>
      {/* A record written in a group and not filed in a category of mine has no
        category here: its group's column stands in, and no chip names it. */}
      {chip && category && !inGroupColumn(card) ? (
        <OutlineChip icon={category.icon} name={category.name} />
      ) : null}
    </span>
  );
  // Gone from its group: said where the old place line said it.
  const gone = (card.origins ?? []).includes('No longer shared');
  // Every note the author's: no avatar beside them, the face once on the meta row.
  const solo = card.notes.every((r) => !r.authorId || r.authorId === author);
  const fade = (
    <span
      aria-hidden
      data-card-fade
      className="pointer-events-none absolute inset-x-0 bottom-0"
      style={{
        height: CARD_FADE_PX,
        background: 'linear-gradient(to bottom, transparent, var(--face, #fff))',
      }}
    />
  );
  if (compact) {
    // The phone's top card (H42f): its title, then as much of the post as
    // its height holds, down to the fade; the rest lives in the sheet.
    return (
      <span className="relative flex h-full flex-col">
        <Link
          href={target}
          data-card-link={card.page.id}
          aria-label={label}
          onClickCapture={onClickCapture}
          draggable={false}
          className="absolute inset-0"
        />
        <span
          data-card-compact
          className="pointer-events-none relative flex h-full flex-col gap-1.5 px-5"
          style={{ paddingTop: CARD_PAD_PX, paddingBottom: CARD_PAD_PX }}
        >
          {dateRow}
          {photosOnly ? null : titleLine}
          {/* Only when it says something (H80, eleventh pass): someone else's
            page, or one others wrote on. My own page of mine alone has none,
            and its notes take the room. */}
          {author !== me || !solo ? metaRow(false) : null}
          <span data-card-body className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
            <CardPreview card={card} signed={signed} />
            {fade}
          </span>
          {/* Pinned under the fade, never faded: the responses in one line. */}
          {respond && card.notes.length > 0 ? (
            <CardResponseLine value={answered.value} href={target} />
          ) : null}
        </span>
      </span>
    );
  }
  return (
    <span className="relative flex h-full flex-col">
      {/* The whole card opens the post. Beneath the content, so the chips and
          the replies over it stay taps of their own, not links in a link. */}
      <Link
        href={target}
        data-card-link={card.page.id}
        aria-label={label}
        onClickCapture={onClickCapture}
        draggable={false}
        className="absolute inset-0"
      />
      <span
        className="pointer-events-none relative flex h-full flex-col gap-1.5 px-5"
        style={{ paddingTop: CARD_PAD_PX, paddingBottom: CARD_PAD_PX }}
      >
        {dateRow}
        {photosOnly ? null : titleLine}
        {metaRow(true)}
        {gone ? (
          <span data-card-gone className="text-[10px]/tight text-gray-500">
            No longer shared
          </span>
        ) : null}
        {card.sides && card.sides.length > 0 ? (
          // Each group's side on my record, in one line (0035).
          <span
            data-card-sides
            className="flex flex-wrap items-center gap-x-2 text-[10px]/tight text-gray-500"
          >
            {card.sides.map((side, at) => (
              <span
                key={side.label}
                data-card-side={side.label}
                className="flex items-center gap-1"
              >
                {at > 0 ? <span aria-hidden>·</span> : null}
                <Monogram name={side.label} size="chip" />
                <span className="tabular-nums">{side.count}</span>
              </span>
            ))}
          </span>
        ) : null}
        {/* Fixed height, no inner scroll: what does not fit fades out (review). */}
        <span data-card-body className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          {/* Each note an entry of its own, threaded avatar to avatar (round 3);
            the author's alone, plain under the meta row's face. */}
          <NoteThread
            initials={card.author ?? initials}
            authorId={card.authorId ?? me}
            plain={solo}
            entries={(card.notes.length > 0
              ? card.notes
              : [
                  {
                    id: card.page.id,
                    note: card.body,
                    createdAt: '',
                    initials: card.author,
                    authorId: card.authorId,
                  },
                ]
            ).map((note) => ({
              id: note.id,
              initials: note.initials,
              authorId: note.authorId,
              // New reactions or replies on my note since I last opened it, on this device (H25).
              dot:
                seen !== null && isUnseen(card.respondedAt?.[note.id], seen[card.page.id] ?? null),
              body: (
                <span data-card-note={note.id} className="flex flex-col">
                  {note.note ? (
                    <span className="text-ink/80 text-[13px]/relaxed whitespace-pre-wrap">
                      <LinkedText text={note.note} />
                    </span>
                  ) : null}
                  <CardPhotos
                    photos={(card.photos ?? NO_PHOTOS).filter((p) => p.noteId === note.id)}
                    signed={signed}
                  />
                  {/* The stand-in for a post with no notes is the post itself:
                      nothing there to react to (review). */}
                  {respond && card.notes.length > 0 ? (
                    <CardResponses
                      noteId={note.id}
                      value={answered.value}
                      canReact={!respond.locked.includes(note.id)}
                      href={target}
                      onReact={(emoji) => answered.react(note.id, emoji)}
                      labels={respond.labels}
                    />
                  ) : null}
                </span>
              ),
            }))}
          />
          {fade}
        </span>
      </span>
    </span>
  );
}

/**
 * Where a card is shared (H80, tenth pass): the page's outline chip at the
 * card's size — one diary by its monogram and name, *N diaries* from two.
 * Private draws nothing (H78d).
 */
function CardDiaryChip({ groups }: { groups: { name: string; photo: string | null }[] }) {
  const one = groups.length === 1 ? groups[0] : null;
  return (
    <span
      data-card-diary-chip
      // Plain words on the card, not a chip: the category's chip stays one.
      className="inline-flex h-5 max-w-[11rem] shrink-0 items-center gap-1 text-[10px] text-gray-500"
    >
      {one ? (
        <>
          <Monogram name={one.name} size="chip" photo={one.photo} />
          <span className="truncate">{one.name}</span>
        </>
      ) : (
        <>
          <Users aria-hidden size={10} className="shrink-0 opacity-70" />
          <span className="truncate">{groups.length} groups</span>
        </>
      )}
    </span>
  );
}
