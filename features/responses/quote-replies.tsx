'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { markOf } from './quote-marks';
import type { ReplyRow } from './model';
import { ReplyList, type ReplyHandlers } from './reply-list';

/** The card's width, and its distance from the words and the screen's edge. */
const WIDTH_PX = 288;
const GAP_PX = 12;
const EDGE_PX = 8;

type Place = { top: number; left: number; beside: boolean };

/**
 * Beside the note, to its right, where the screen has the room; else just
 * under the marked words, right-aligned to the note (H83).
 */
function placeOf(mark: HTMLElement): Place | null {
  const words = mark.getBoundingClientRect();
  if (words.bottom < 0 || words.top > window.innerHeight) return null;
  const note = (mark.closest('[data-block-entry]') ?? mark).getBoundingClientRect();
  const width = Math.min(WIDTH_PX, window.innerWidth - EDGE_PX * 2);
  if (note.right + GAP_PX + width <= window.innerWidth - EDGE_PX) {
    return { top: Math.max(words.top - 4, EDGE_PX), left: note.right + GAP_PX, beside: true };
  }
  const left = Math.min(Math.max(note.right - width, EDGE_PX), window.innerWidth - width - EDGE_PX);
  return { top: words.bottom + 6, left, beside: false };
}

/**
 * The replies on marked words (H83), opened from the mark: read where the
 * words are, without going down to the replies under the block. Escape, a
 * tap outside or the words leaving the screen closes it.
 */
export function QuoteReplies({
  markId,
  replies,
  rippleAuthor,
  on,
  onReplyAgain,
  onClose,
}: {
  /** A reply the mark holds: the mark is found by it each time it moves. */
  markId: string;
  replies: ReplyRow[];
  rippleAuthor: string;
  on: ReplyHandlers;
  /** Another reply to the same words, or null where this note takes none. */
  onReplyAgain: (() => void) | null;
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
        if (!next) onClose();
        else setPlace(next);
      });
    };
    // Placed on the next frame, once the mark it hangs from has painted.
    update();
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, [markId, onClose]);

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Its own Escape: never the page's or the sheet's.
      event.stopPropagation();
      onClose();
      markOf(markId)?.focus?.();
    };
    const outside = (event: PointerEvent) => {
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
  }, [markId, onClose]);

  // Every reply on these words gone (deleted, hidden from me): nothing to show.
  useEffect(() => {
    if (replies.length === 0) onClose();
  }, [replies.length, onClose]);

  if (!place || replies.length === 0 || typeof document === 'undefined') return null;
  return createPortal(
    <div
      ref={card}
      role="dialog"
      aria-label="Replies on these words"
      data-quote-replies={markId}
      data-placed={place.beside ? 'beside' : 'under'}
      className="picker-surface fixed z-40 flex max-h-[min(24rem,60vh)] flex-col gap-2 overflow-y-auto overscroll-contain rounded-xl bg-white px-3 py-3 text-left shadow-lg"
      style={{
        top: place.top,
        left: place.left,
        width: Math.min(WIDTH_PX, window.innerWidth - EDGE_PX * 2),
      }}
    >
      <ReplyList replies={replies} rippleAuthor={rippleAuthor} on={on} inQuote />
      {onReplyAgain ? (
        <button
          type="button"
          data-quote-reply-again
          onClick={onReplyAgain}
          className="text-pool-500 self-start pl-6 text-xs font-medium"
        >
          Reply
        </button>
      ) : null}
    </div>,
    document.body,
  );
}
