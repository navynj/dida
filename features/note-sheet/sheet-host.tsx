'use client';

// DORMANT (H21): hosts the retired detail sheet for the dormant day rows.
// No page mounts it. Do not wire it back in; do not delete it.

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import { InputSheet, type SheetContext } from '@/features/input-sheet/input-sheet';
import type { NoteWithPage } from '@/lib/queries/notes';

import { DetailSheet } from './detail-sheet';

type Api = { openNote: (id: string) => void };
const Context = createContext<Api | null>(null);

export function useNoteSheet(): Api {
  const api = useContext(Context);
  // A settled row outside the host is not a bug worth crashing for; it simply
  // does not open.
  return api ?? { openNote: () => {} };
}

/**
 * Holds the detail sheet, and hands over to the input sheet when Edit is
 * pressed. One editor: Edit is the same sheet in a different mode, not a
 * second place that knows how to describe a Note.
 */
export function NoteSheetHost({
  notes,
  lockedIds,
  sheetContext,
  children,
}: {
  notes: NoteWithPage[];
  lockedIds: string[];
  sheetContext: SheetContext;
  children: ReactNode;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  const openNote = useCallback((id: string) => {
    setOpenId(id);
    setEditing(false);
  }, []);
  const api = useMemo(() => ({ openNote }), [openNote]);

  const note = notes.find((r) => r.id === openId) ?? null;
  const locked = note ? lockedIds.includes(note.id) : false;
  const pageTitle = note?.page_id
    ? (sheetContext.pages.find((s) => s.id === note.page_id)?.title ?? null)
    : null;

  function close(): void {
    setOpenId(null);
    setEditing(false);
  }

  return (
    <Context.Provider value={api}>
      {children}

      {note && !editing ? (
        <DetailSheet
          note={note}
          locked={locked}
          pageTitle={pageTitle}
          timeZone={sheetContext.timeZone}
          today={sheetContext.today}
          onClose={close}
          onEdit={() => setEditing(true)}
        />
      ) : null}

      {note && editing ? (
        <InputSheet
          context={sheetContext}
          prefill={{}}
          editing={{ note }}
          onClose={close}
          // commitNote revalidates: the page comes back with its answer.
          onCommitted={close}
        />
      ) : null}
    </Context.Provider>
  );
}
