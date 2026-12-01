'use client';

import type { MouseEvent, ReactNode } from 'react';

import { LinkedText } from '@/components/ui/linked-text';

import { markPieces, PENDING_MARK, quoteLine, type QuoteMark } from './quotes';

/** How long a mark stays lit once a "from" brings it into view. */
const FLASH_MS = 1600;

/** The mark that holds a reply's words, if they are still in the note. */
export function markOf(replyId: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-quote-ids~="${CSS.escape(replyId)}"]`);
}

/**
 * A "from" tapped (H83): the words it answers brought into view and lit a
 * moment. Words edited out of the note since: the block itself, instead.
 */
export function goToQuote(replyId: string, rippleId: string): void {
  const mark = markOf(replyId);
  const target = mark ?? document.getElementById(`block-${rippleId}`);
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  target?.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
  if (!mark) return;
  mark.setAttribute('data-flash', '');
  window.setTimeout(() => mark.removeAttribute('data-flash'), FLASH_MS);
}

/**
 * Above a reply that quotes its note (H83): "from" and the words, on one
 * line, a tap away from where they stand in the note.
 */
export function QuoteFrom({
  replyId,
  rippleId,
  quote,
}: {
  replyId: string;
  rippleId: string;
  quote: string;
}) {
  return (
    <button
      type="button"
      data-quote-from={replyId}
      onClick={() => goToQuote(replyId, rippleId)}
      className="quote-from flex max-w-full min-w-0 items-baseline gap-1 self-start py-0.5 pl-2 text-left text-xs"
    >
      <span className="text-pool-500 shrink-0">from</span>
      <span className="text-ink min-w-0 truncate">“{quoteLine(quote)}”</span>
    </button>
  );
}

/**
 * A note's words with the passages replies quote marked (H83). A mark is
 * not a button of its own: inside my block it sits in the block's edit
 * button, so a tap on it is read where the tap lands (`quoteMarkAt`).
 * Outside one it takes the keyboard itself.
 */
export function QuotedNote({
  text,
  marks,
  open = null,
  onOpen,
  focusable = false,
}: {
  text: string;
  marks: QuoteMark[];
  /** The mark whose replies are open beside it. */
  open?: string | null;
  onOpen?: (ids: string[], mark: HTMLElement) => void;
  /** The mark takes Tab and Enter (a read-only block, not inside a button). */
  focusable?: boolean;
}): ReactNode {
  if (marks.length === 0) return <LinkedText text={text} />;
  return markPieces(text, marks).map((piece, at) =>
    'ids' in piece ? (
      <mark
        key={at}
        data-quote-ids={piece.ids.join(' ')}
        aria-label={replyCount(piece.ids)}
        aria-expanded={open !== null && piece.ids.includes(open)}
        role={focusable ? 'button' : undefined}
        tabIndex={focusable ? 0 : undefined}
        className="quote-mark text-ink"
        onClick={
          focusable && onOpen
            ? (event: MouseEvent<HTMLElement>) => onOpen(piece.ids, event.currentTarget)
            : undefined
        }
        onKeyDown={
          focusable && onOpen
            ? (event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                onOpen(piece.ids, event.currentTarget);
              }
            : undefined
        }
      >
        <LinkedText text={piece.text} />
      </mark>
    ) : (
      <LinkedText key={at} text={piece.text} />
    ),
  );
}

/** What a mark says to a screen reader: its replies, not the words being replied to. */
function replyCount(ids: string[]): string {
  const sent = ids.filter((id) => id !== PENDING_MARK).length;
  if (sent === 0) return 'Words you are replying to';
  return `${sent === 1 ? '1 reply' : `${sent} replies`} on these words`;
}

/** The mark a tap landed on inside a block, if any. */
export function quoteMarkAt(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element ? target.closest<HTMLElement>('[data-quote-ids]') : null;
}
