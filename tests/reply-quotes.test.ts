import { describe, expect, it } from 'vitest';

import {
  locateQuote,
  markPieces,
  QUOTE_MAX,
  quotable,
  quoteLine,
  quoteMarks,
} from '@/features/responses/quotes';

/** H83: a reply that quotes the words it answers, found again by its words. */
describe('reply quotes', () => {
  const note = 'The sea was calm. Then the sea turned.';

  it('finds the occurrence nearest where the words stood', () => {
    expect(locateQuote(note, { text: 'the sea', at: 23 })).toEqual({ start: 23, end: 30 });
    expect(locateQuote(note, { text: 'sea', at: 0 })).toEqual({ start: 4, end: 7 });
    expect(locateQuote(note, { text: 'sea', at: 30 })).toEqual({ start: 27, end: 30 });
  });

  it('marks nothing once the words were edited out', () => {
    expect(locateQuote(note, { text: 'the storm', at: 0 })).toBeNull();
    expect(quoteMarks(note, [{ id: 'a', quote: 'the storm', quote_at: 0 }])).toEqual([]);
  });

  it('merges overlapping quotes into one mark holding both replies', () => {
    const marks = quoteMarks(note, [
      { id: 'a', quote: 'sea was calm', quote_at: 4 },
      { id: 'b', quote: 'calm. Then', quote_at: 12 },
      { id: 'c', quote: 'turned', quote_at: 31 },
      { id: 'd', quote: null },
    ]);
    expect(marks).toEqual([
      { start: 4, end: 22, ids: ['a', 'b'] },
      { start: 31, end: 37, ids: ['c'] },
    ]);
  });

  it('cuts the note at its marks, losing no words', () => {
    const marks = quoteMarks(note, [{ id: 'a', quote: 'calm', quote_at: 12 }]);
    const pieces = markPieces(note, marks);
    expect(pieces.map((p) => p.text).join('')).toBe(note);
    expect(pieces[1]).toEqual({ text: 'calm', ids: ['a'] });
  });

  it('quotes a selection trimmed, where its words start', () => {
    expect(quotable(note, 17, 27)).toEqual({ text: 'Then the', at: 18 });
    expect(quotable(note, 16, 18)).toEqual({ text: '.', at: 16 });
    expect(quotable('a   b', 1, 4)).toBeNull();
  });

  it('keeps a long quote within the limit without halving an emoji', () => {
    const long = `${'a'.repeat(QUOTE_MAX - 1)}😀 tail`;
    const quote = quotable(long, 0, long.length)!;
    expect(quote.text).toBe('a'.repeat(QUOTE_MAX - 1));
    expect(quote.text.length).toBeLessThanOrEqual(QUOTE_MAX);
  });

  it('reads a quote on one line', () => {
    expect(quoteLine(' one\n\ntwo  three ')).toBe('one two three');
  });
});
