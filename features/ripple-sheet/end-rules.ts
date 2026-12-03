// DORMANT (H20b): no surface reaches this since the Splash pivot. Kept, with
// its tests, for P3's Swim. Do not wire it back in; do not delete it.
/**
 * The rules an edited end has to pass, kept pure so they can be reasoned about
 * and tested without a request behind them.
 */

export type Before = { started_at: string | null; ended_at: string | null };
export type EndEdit = {
  occurredTime: string | null;
  startInstant: string | null;
  endInstant?: string | null;
};

/**
 * What a record's end becomes after an edit.
 *
 * H18: the end is an ordinary field, so an edit may add one (a drop becomes
 * timed), change one, or clear one (a timed becomes a drop). H17's exception
 * survives untouched: a *running* session's end is written by the act of
 * stopping, and an edit cannot invent one.
 */
export function resolveEnd(before: Before, edit: EndEdit): string | null {
  // Nothing without a time has an end to speak of.
  if (edit.occurredTime === null) return null;

  // Still running: only stopping may write this.
  if (before.started_at !== null && before.ended_at === null) return null;

  // Absent means the edit says nothing about the end, which is not the same as
  // clearing it: a span keeps what it had, and a point keeps following its start.
  if (edit.endInstant === undefined) {
    const wasPoint = before.ended_at !== null && before.ended_at === before.started_at;
    return wasPoint ? edit.startInstant : (before.ended_at ?? edit.startInstant);
  }

  // A cleared end turns a span back into a point, which is what a drop is.
  return edit.endInstant ?? edit.startInstant;
}

/**
 * Names the inner ripple an edit would have stranded.
 *
 * "That does not fit" leaves the author hunting; naming the thing in the way
 * is the difference between a refusal and an answer. A break carries no note
 * of its own (H15a2), so it is named by what it is.
 */
export function strayMessage(stray: {
  body: string | null;
  started_at: string | null;
  ended_at: string | null;
  occurred_time: string | null;
}): string {
  const isSpan = stray.ended_at !== null && stray.ended_at !== stray.started_at;
  const label = stray.body ?? (isSpan ? 'the break' : 'the record');
  const at = stray.occurred_time?.slice(0, 5);

  return `That span leaves ${label}${at ? ` at ${at}` : ''} outside this session.`;
}

/**
 * What a refused inner edit should say.
 *
 * The constraint knows the record does not fit; only the parent knows what it
 * would have to fit inside. Naming the bounds turns "outside its parent" into
 * something the author can act on without opening another sheet.
 */
export function parentBoundsMessage(parent: {
  occurred_time: string | null;
  ended_at: string | null;
  endWallClock: string | null;
}): string {
  const start = parent.occurred_time?.slice(0, 5);
  if (!start) return 'That time falls outside the session this record sits in.';

  if (parent.ended_at === null) {
    return `That time is before this session, which started at ${start}.`;
  }
  return `That time is outside this session, which ran ${start}–${parent.endWallClock}.`;
}
