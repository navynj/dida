'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { markOf } from './quote-marks';
import type { ReplyRow } from './model';
import { ReplyInput } from './reply-input';
import { ReplyList, type ReplyHandlers } from './reply-list';

/** The card's width, and its distance from the screen's edge. */
const WIDTH_PX = 288;
const EDGE_PX = 8;

type Place = { top: number; left: number };

/**
 * Just under the words, right-aligned to the note, on a phone and a wide
 * screen alike (H83): a popover, never a column beside the page.
 */
function placeOf(mark: HTMLElement): Place | null {
  const words = mark.getBoundingClientRect();
  if (words.bottom < 0 || words.top > window.innerHeight) return null;
  const note = (mark.closest('[data-block-entry]') ?? mark).getBoundingClientRect();
  const width = Math.min(WIDTH_PX, window.innerWidth - EDGE_PX * 2);
  const left = Math.min(Math.max(note.right - width, EDGE_PX), window.innerWidth - width - EDGE_PX);
  return { top: words.bottom + 6, left };
}

/**
 * Replies on words in a note (H83), where the words are: the replies on a
 * mark, and the field a reply to them is written in, on one popover
 * under them, so nothing is read or written down at the foot of the page.
 *
 * Read only, Escape, a tap outside or the words leaving the screen closes
 * it. While writing, only Escape, Cancel or sending does: a draft is never
 * lost to a stray tap or a scroll (the card waits off screen with the words).
 */
export function QuoteCard({
  markId,
  replies,
  rippleAuthor,
  on,
  writing,
  onWrite,
  onSend,
  onClose,
}: {
  /** The mark it hangs from, found by a reply it holds (or `pending`) each time it moves. */
  markId: string;
  replies: ReplyRow[];
  rippleAuthor: string;
  on: ReplyHandlers;
  /** The field is open. */
  writing: boolean;
  /** Open the field (Reply on the card); null where this note takes no reply. */
  onWrite: (() => void) | null;
  onSend: (body: string) => void;
  onClose: () => void;
}) {
  const card = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<Place | null>(null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const mark = markOf(markId);
        const next = mark ? placeOf(mark) : null;
        if (!next && !writing) onClose();
        else setPlace(next);
      });
    };
    // Placed on the next frame, once the mark it hangs from has painted.
    update();
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    // The note reflowing (a photo loading above) moves the words with no scroll.
    const grows = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    const entry = markOf(markId)?.closest('[data-block-entry]');
    if (grows && entry) grows.observe(entry);
    return () => {
      cancelAnimationFrame(frame);
      grows?.disconnect();
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, [markId, onClose, writing]);

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Its own Escape: never the page's or the sheet's.
      event.stopPropagation();
      onClose();
      markOf(markId)?.focus?.();
    };
    const outside = (event: PointerEvent) => {
      if (writing) return;
      const target = event.target as Node | null;
      if (card.current?.contains(target)) return;
      // Another mark: the page opens that one instead.
      if (target instanceof Element && target.closest('[data-quote-ids]')) return;
      onClose();
    };
    document.addEventListener('keydown', key, true);
    document.addEventListener('pointerdown', outside, true);
    return () => {
      document.removeEventListener('keydown', key, true);
      document.removeEventListener('pointerdown', outside, true);
    };
  }, [markId, onClose, writing]);

  // Read only and every reply on these words gone (deleted, hidden from me).
  useEffect(() => {
    if (!writing && replies.length === 0) onClose();
  }, [writing, replies.length, onClose]);

  if (!place || (!writing && replies.length === 0) || typeof document === 'undefined') return null;
  return createPortal(
    <div
      ref={card}
      role="dialog"
      aria-label={writing ? 'Reply to these words' : 'Replies on these words'}
      data-quote-replies={markId}
      data-writing={writing ? '' : undefined}
      className="picker-surface fixed z-40 flex max-h-[min(24rem,60vh)] flex-col gap-2 overflow-y-auto overscroll-contain rounded-xl bg-white px-3 py-3 text-left shadow-lg"
      style={{
        top: place.top,
        left: place.left,
        width: Math.min(WIDTH_PX, window.innerWidth - EDGE_PX * 2),
      }}
    >
      {replies.length > 0 ? (
        <ReplyList replies={replies} rippleAuthor={rippleAuthor} on={on} inQuote />
      ) : null}
      {writing ? (
        <div data-quote-field>
          <ReplyInput label="Reply to these words" autoFocus onSubmit={onSend} onCancel={onClose} />
        </div>
      ) : onWrite ? (
        <button
          type="button"
          data-quote-reply-again
          onClick={onWrite}
          className="text-pool-500 self-start pl-6 text-xs font-medium"
        >
          Reply
        </button>
      ) : null}
    </div>,
    document.body,
  );
}
