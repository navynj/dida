'use client';

import { useNoteSheet } from '@/features/note-sheet/sheet-host';
import type { NoteWithPage } from '@/lib/queries/notes';

/**
 * One record that belongs to a date without a time (SPEC 5.3).
 *
 * Its own component because two surfaces show them: Home's Daily Note area,
 * where they sit above the axis, and the Trail, where they head their day's
 * section. The grammar has to be the same in both, and the only way to
 * guarantee that is for there to be one of it.
 */
export function DailyNoteRow({ note }: { note: NoteWithPage }) {
  const { openNote } = useNoteSheet();

  return (
    <button
      type="button"
      onClick={() => openNote(note.id)}
      className="text-ink flex items-baseline gap-2 text-left text-sm"
    >
      <span>{note.body}</span>
    </button>
  );
}
