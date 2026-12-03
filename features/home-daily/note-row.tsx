'use client';

import { DurationChip } from '@/components/ui/chips/duration-chip';
import { WaveBundle, WaveLine } from '@/components/ui/waves';
import { useNoteSheet } from '@/features/note-sheet/sheet-host';
import type { NoteWithPage } from '@/lib/queries/notes';
import { elapsedMinutes, noteDurationMinutes, noteKind, noteState } from '@/lib/note-kind';

import { ROW_SURFACE } from './depth';
import { ROPE, ROW_GRID } from './row-grid';

const PLANNED_OPACITY = 0.35;

/** `08:00`, from the stored author-local wall clock. */
function clock(time: string): string {
  return time.slice(0, 5);
}

/**
 * One Note on the axis: its time in the gutter, its wave on the rope, its
 * note beside it. SPEC 7's display format is `category · note`, with the
 * category carried by the badge so the text is 100% note.
 *
 * Locked Notes render exactly like any other. This view is mine alone, and
 * SPEC's Categories/Locker principle applies: lock state surfaces in the mini sheet
 * (S5), never as a marker on my own timeline.
 */
export function NoteRow({
  note,
  timeZone,
  now,
}: {
  note: NoteWithPage;
  timeZone: string;
  now: Date;
}) {
  const kind = noteKind(note, timeZone);
  const state = noteState(note);
  const fade = state === 'planned' ? PLANNED_OPACITY : undefined;
  const { openNote } = useNoteSheet();

  // A running timer has no end yet, so its line count comes from how long it
  // has been going. Without this a live record would draw one line until the
  // moment it is stopped, and then jump.
  const duration =
    note.ended_at === null
      ? elapsedMinutes(note, timeZone, now)
      : noteDurationMinutes(note, timeZone);

  // The gutter carries start times only, so the column reads as one ascending
  // sequence. A record's length is told by its bundle and its duration tag,
  // not by a second number that breaks the ordering.

  return (
    // The whole row opens the record: a settled Note is read before it is
    // changed, and Edit and Delete live in that sheet (SPEC 10).
    <li className={ROW_GRID} onClick={() => openNote(note.id)}>
      <time
        className="text-main-900 pt-2 text-xs font-light tabular-nums"
        style={{ opacity: fade }}
      >
        {clock(note.occurred_time!)}
      </time>

      {/* The rope runs the full height of this cell, so consecutive rows join
          into one continuous line without anyone computing an offset. */}
      <div className="relative flex flex-col items-center pb-4">
        <span aria-hidden className={`${ROPE} inset-y-0`} />
        {/* The stack carries the page's ground so the rope passes behind it
            rather than showing through the gaps between lines. */}
        <span className={`relative ${ROW_SURFACE}`}>
          {kind === 'timed' ? (
            // The bundle fades itself, badge included, so the fade is not
            // applied here as well — twice would land it at 0.12.
            <WaveBundle durationMinutes={duration} state={state} />
          ) : (
            <span className="flex flex-col items-center" style={{ opacity: fade }}>
              <WaveLine />
            </span>
          )}
        </span>
      </div>

      {/* Baseline, not stretch: the grid stretches this cell to the row
          height, and a flex child with a background would grow with it —
          the chip is a label sitting on the note's baseline, not a panel. */}
      <div
        className="flex flex-wrap items-baseline gap-2 pt-[calc(var(--spacing)*1.125)]"
        style={{ opacity: fade }}
      >
        <p className="text-ink text-sm">{note.body}</p>
        {kind === 'timed' ? <DurationChip minutes={duration} /> : null}
      </div>
    </li>
  );
}
