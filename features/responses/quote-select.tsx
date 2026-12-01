'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { quotable, type Quote } from './quotes';

/** Room between the selected words and the Reply chip under them. */
const GAP_PX = 8;

type Selected = { rippleId: string; quote: Quote; x: number; y: number };

/** The words selected inside one note on this page, and where they sit on screen. */
function readSelection(
  root: HTMLElement,
  canQuote: (rippleId: string) => boolean,
): Selected | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  const bodyOf = (node: Node): HTMLElement | null =>
    (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>(
      '[data-block-body]',
    ) ?? null;
  const body = bodyOf(range.startContainer);
  // One note's words only: a selection across two blocks quotes neither.
  if (!body || body !== bodyOf(range.endContainer) || !root.contains(body)) return null;
  const rippleId = body.dataset.blockBody;
  if (!rippleId || !canQuote(rippleId)) return null;
  const before = document.createRange();
  before.selectNodeContents(body);
  before.setEnd(range.startContainer, range.startOffset);
  const start = before.toString().length;
  const quote = quotable(body.textContent ?? '', start, start + range.toString().length);
  if (!quote) return null;
  const rect = range.getBoundingClientRect();
  return { rippleId, quote, x: rect.left + rect.width / 2, y: rect.bottom + GAP_PX };
}

/**
 * Words selected in a note (H83): a Reply chip just under them that opens
 * a reply to those words under the block. Only in a note that takes
 * replies, and only within one note.
 */
export function QuoteSelect({
  root,
  canQuote,
  onQuote,
}: {
  /** The page the notes are on: a selection elsewhere is not this page's. */
  root: HTMLElement | null;
  canQuote: (rippleId: string) => boolean;
  onQuote: (rippleId: string, quote: Quote) => void;
}) {
  const [selected, setSelected] = useState<Selected | null>(null);
  useEffect(() => {
    if (!root) return;
    let frame = 0;
    const read = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setSelected(readSelection(root, canQuote)));
    };
    document.addEventListener('selectionchange', read);
    // The words move with the page under them.
    window.addEventListener('scroll', read, true);
    window.addEventListener('resize', read);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('selectionchange', read);
      window.removeEventListener('scroll', read, true);
      window.removeEventListener('resize', read);
    };
  }, [root, canQuote]);

  if (!selected || typeof document === 'undefined') return null;
  const chip = (
    <button
      type="button"
      data-quote-reply
      // Pressing it must not drop the selection before the click lands.
      onPointerDown={(event) => event.preventDefault()}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        onQuote(selected.rippleId, selected.quote);
        window.getSelection()?.removeAllRanges();
        setSelected(null);
      }}
      className="bg-main-900 fixed z-50 -translate-x-1/2 rounded-full px-3 py-1.5 text-xs font-semibold text-white shadow-lg"
      style={{
        top: Math.min(selected.y, window.innerHeight - 48),
        left: Math.min(Math.max(selected.x, 48), window.innerWidth - 48),
      }}
    >
      Reply
    </button>
  );
  return createPortal(chip, document.body);
}
