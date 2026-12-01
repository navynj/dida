/**
 * A reply that quotes the words it answers (H83, 0077). Pure: where a
 * quote stands in its note, the marks a note carries, and the words a
 * selection may quote. The note is the source of truth: a quote is found
 * by its words, the stored place only choosing between repeats, so a note
 * edited after the reply keeps the mark wherever the words still are.
 */

/** The mark of words just selected, a reply to them not yet sent (H83). */
export const PENDING_MARK = 'pending';

/** A quote's longest text (0077). */
export const QUOTE_MAX = 280;

/** What a reply quotes: the words, and where they stood in the note. */
export type Quote = { text: string; at: number };

/** Where a quote stands now, in UTF-16 units; null once its words are gone. */
export function locateQuote(note: string, quote: Quote): { start: number; end: number } | null {
  if (!quote.text) return null;
  let best: number | null = null;
  for (let at = note.indexOf(quote.text); at !== -1; at = note.indexOf(quote.text, at + 1)) {
    if (best === null || Math.abs(at - quote.at) < Math.abs(best - quote.at)) best = at;
  }
  return best === null ? null : { start: best, end: best + quote.text.length };
}

/** A marked run of a note, and every reply that quotes into it. */
export type QuoteMark = { start: number; end: number; ids: string[] };

/**
 * A note's marks: each quoting reply's words found again, overlapping or
 * touching ones merged into one run, so a word is marked once however many
 * replies quote it.
 */
export function quoteMarks(
  note: string,
  replies: { id: string; quote?: string | null; quote_at?: number | null }[],
): QuoteMark[] {
  const found = replies.flatMap((reply) => {
    if (!reply.quote) return [];
    const at = locateQuote(note, { text: reply.quote, at: reply.quote_at ?? 0 });
    return at ? [{ ...at, ids: [reply.id] }] : [];
  });
  found.sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: QuoteMark[] = [];
  for (const mark of found) {
    const last = merged[merged.length - 1];
    if (last && mark.start <= last.end) {
      last.end = Math.max(last.end, mark.end);
      last.ids.push(...mark.ids);
    } else merged.push({ ...mark, ids: [...mark.ids] });
  }
  return merged;
}

/** A note cut at its marks: plain runs, and marked runs with their replies. */
export function markPieces(
  note: string,
  marks: QuoteMark[],
): ({ text: string } | { text: string; ids: string[] })[] {
  const pieces: ({ text: string } | { text: string; ids: string[] })[] = [];
  let at = 0;
  for (const mark of marks) {
    if (mark.start > at) pieces.push({ text: note.slice(at, mark.start) });
    pieces.push({ text: note.slice(mark.start, mark.end), ids: mark.ids });
    at = mark.end;
  }
  if (at < note.length) pieces.push({ text: note.slice(at) });
  return pieces;
}

/**
 * The words a selection may quote: trimmed of the space around them, at
 * most QUOTE_MAX long (never cutting a character in two), and where they
 * start. Null when nothing but space was selected.
 */
export function quotable(note: string, start: number, end: number): Quote | null {
  const raw = note.slice(start, end);
  const lead = raw.length - raw.trimStart().length;
  let text = raw.trim();
  if (!text) return null;
  if (text.length > QUOTE_MAX) {
    text = text.slice(0, QUOTE_MAX);
    // A lone high surrogate at the cut: drop it rather than half an emoji.
    if (/[\uD800-\uDBFF]$/.test(text)) text = text.slice(0, -1);
    text = text.trimEnd();
  }
  return { text, at: start + lead };
}

/** A quote on one line, for the "from" above a reply. */
export function quoteLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}
