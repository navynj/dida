'use client';

import type { ReactNode } from 'react';
import { Heart } from 'lucide-react';

import { CommitRing } from '@/components/ui/waves';
import { Monogram } from '@/components/ui/monogram';
import { Avatar, PersonName } from '@/features/people/avatar';

import { postIcon, shownGroups, type Card, type CardCategory } from './grid';

/** The icon's room, and the ring's bound around it. */
const DISC_PX = 28;
const RING_PX = 96;

/**
 * A post as a row (review): in a day list — the List view and a category's page
 * alike — a plain line with no background of any kind: its icon, its title,
 * its category chip (its group's monogram instead, on Home, where it is shared),
 * a joint record's faces, and how many reactions it has, if any. The date
 * dividers above join the rows. The post the stack is reading is the one row
 * in full white; the others at 85%. The ring plays around the icon when Home
 * says so. A tap brings the post to the top of the stack.
 */
export function PostRow({
  card,
  category,
  current,
  ring,
  showCategory = true,
  after,
  onPick,
}: {
  card: Card;
  category: CardCategory | null;
  /** The post the stack is reading: the one row at full white. */
  current: boolean;
  /** The ring's sequence number while it plays here, else null. */
  ring: number | null;
  /** The category as a chip at the end; off on a category's own page, where every row shares it. */
  showCategory?: boolean;
  /** At the row's end, after the category chip: a joint page's faces and count (review). */
  after?: ReactNode;
  onPick: (id: string) => void;
}) {
  const title = card.page.title.trim() || card.page.ghostTitle || 'Untitled';
  const glyph = postIcon(card.page, category);
  // What readers left on it (H25), counted; nothing when nobody has.
  const reactions = card.responded?.value.reactions.length ?? 0;
  return (
    <button
      type="button"
      data-pill={card.page.id}
      data-dived={current ? undefined : ''}
      data-ring={ring !== null ? '' : undefined}
      onClick={() => onPick(card.page.id)}
      data-joint-pill={card.together ? '' : undefined}
      className={`flex w-full min-w-0 items-center gap-3 py-2 text-left ${
        current ? 'text-white' : 'text-white/85'
      }`}
    >
      <span className="relative flex shrink-0 items-center justify-center">
        {ring !== null ? (
          <span
            key={ring}
            aria-hidden
            data-commit-ripple
            className="pointer-events-none absolute inset-0 flex items-center justify-center text-white"
          >
            <span className="flex shrink-0">
              <CommitRing size={RING_PX} contentSize={DISC_PX} gap={6} once />
            </span>
          </span>
        ) : null}
        <span
          aria-hidden
          className="relative flex items-center justify-center text-base/none"
          style={{ width: DISC_PX, height: DISC_PX }}
        >
          {glyph ?? ''}
        </span>
      </span>
      <span
        className={`min-w-0 flex-1 truncate text-sm font-semibold ${
          card.page.title.trim() ? '' : 'opacity-60'
        }`}
      >
        {title}
      </span>
      {shownGroups(card).map((group) => (
        // Where it is shared (H23, H78): a group's record its group, my record every
        // group it is shared to. No chip is Only me, the default.
        <span key={group.name} data-row-group className="flex shrink-0">
          <Monogram name={group.name} size="chip" photo={group.photo} />
        </span>
      ))}
      {card.authorFace && card.authorId && !(card.joint || card.together) ? (
        // Whose it is, as a face after the title (review), its name beside it.
        <span data-row-author-face className="flex shrink-0">
          <Avatar
            id={card.authorId}
            initials={card.author ?? ''}
            className="text-main-900/60 bg-joint-face flex items-center justify-center overflow-hidden rounded-full leading-none"
            style={{ width: 14, height: 14, fontSize: 6 }} // allow-small-text: initials sized with the face
          />
        </span>
      ) : null}
      {card.author ? (
        // In a group's Date view each row says whose it is (H23).
        <span
          data-row-author
          className="max-w-20 shrink-0 truncate text-[10px] font-medium text-white/70"
        >
          <PersonName id={card.authorId} name={card.authorName ?? card.author} />
        </span>
      ) : null}
      {showCategory && category && !card.groups?.length ? (
        <span className="inline-flex h-5 shrink-0 items-center gap-1 rounded-full border border-white/25 px-2 text-[10px] text-white/80">
          {category.icon ? <span aria-hidden>{category.icon}</span> : null}
          {category.name}
        </span>
      ) : null}
      {after}
      {reactions > 0 ? (
        <span
          data-row-reactions
          aria-label={`${reactions} reaction${reactions === 1 ? '' : 's'}`}
          className="inline-flex shrink-0 items-center gap-0.5 text-[10px] font-medium text-white/70"
        >
          <Heart aria-hidden size={10} />
          {reactions}
        </span>
      ) : null}
    </button>
  );
}
