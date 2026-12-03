'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import type { Card, GridColumn } from '@/features/home/grid';
import type { GroupScope } from '@/features/group/compose-scope';
import type { PageSummary } from '@/features/page/summary';
import type { ComposerSnapshot } from '@/features/page-sheet/use-composer';
import type { IsoDate } from '@/lib/time';

/**
 * The one composer sheet (SPEC 6, H80): on a phone, compose from anywhere —
 * Home, a group, a category's page, the diary list — opens the page sheet with
 * the draft card's fields; on a wide screen the stack writes a draft card
 * in place, and only a screen with no stack opens the sheet. Every later
 * word is written on the post's page.
 *
 * The provider also carries the post just dropped — optimistically, before
 * the server has it (CLAUDE.md, the principle) — so the ground can seat its
 * pill at once and play the commit note there.
 */
export type OpenSheet =
  | {
      kind: 'page';
      group: GroupScope | null;
      /** The post's id, minted as the sheet opens, so the card it becomes is the same card. */
      id: string;
      /** A refused Save opened again (H80): the fields as they were, and why. */
      snapshot: ComposerSnapshot | null;
      error: string | null;
      /** Opened from a day on the calendar (H84): the date it starts on. */
      day?: IsoDate | null;
    }
  /** The same sheet in edit mode (review): a page's title, icon, dates, category, audience. */
  | { kind: 'edit'; pageId: string; group?: GroupScope | null }
  | null;

/** A page edited a moment ago, as every surface should show it until the re-read lands. */
export type PendingEdit = {
  title: string;
  icon: string | null;
  declaredCategoryId?: string | null;
  /** A group's own page moved to another of its group's categories (0020). */
  groupCategory?: { id: string; icon: string | null; name: string };
  /** Converted (0022): what it is now — my own, Just mine, or the group's. */
  kind?: 'mine' | 'own' | 'joint';
  /**
   * Filed on Home (H45): the column its mark moves to — a category of mine, or
   * back to its group's — and the category it names there (none: my category's own).
   */
  homeColumn?: { column: string; category: { icon: string | null; name: string } | null };
};

/**
 * `group`: dropped from a group (H23) — the card as that group's grid should
 * show it, so the group seats it before the server has it, as Home does.
 */
export type PendingDrop = {
  page: PageSummary;
  month: string;
  note: string | null;
  group?: { groupId: string; card: Card };
  /**
   * Dropped from a group, as Home should seat it before the server has it
   * (review): its column and the emoji it falls back to, and the group's
   * column when Home has none yet.
   */
  home?: { card: Partial<Card>; column?: GridColumn };
};

type SheetApi = {
  sheet: OpenSheet;
  /**
   * From a group, with that group as the default (H23); from Home, with none.
   * From a day on the calendar, on that day (H84).
   */
  openSheet: (group?: GroupScope | null, day?: IsoDate | null) => void;
  /**
   * A refused Save (H80): the sheet opens again with its fields and photos
   * and says why — unless another has been opened since, which is left be.
   */
  reopenSheet: (again: Extract<OpenSheet, { kind: 'page' }>) => void;
  /** The pencil on a card or a page's page: the sheet in edit mode. */
  /** From a group screen, with that group (0022): its categories and Together; from Home, none. */
  openEdit: (pageId: string, group?: GroupScope | null) => void;
  pendingEdits: Record<string, PendingEdit>;
  markEdited: (pageId: string, edit: PendingEdit) => void;
  clearEdited: (pageId: string) => void;
  closeSheet: () => void;
  /** The post just dropped, until the ground has read it back. */
  pendingDrop: PendingDrop | null;
  markDropped: (drop: PendingDrop) => void;
  clearDropped: () => void;
  /** Posts deleted a moment ago, gone from every surface before the re-read lands. */
  pendingDeletes: string[];
  markDeleted: (pageId: string) => void;
  /** What the server said when a drop was refused, for the ground to show. */
  dropMessage: string | null;
  dropFailed: (message: string) => void;
};

const Context = createContext<SheetApi | null>(null);

export function InputSheetProvider({ children }: { children: ReactNode }) {
  const [sheet, setSheet] = useState<OpenSheet>(null);
  const [pendingDrop, setPendingDrop] = useState<PendingDrop | null>(null);
  const [dropMessage, setDropMessage] = useState<string | null>(null);
  const [pendingDeletes, setPendingDeletes] = useState<string[]>([]);
  const markDeleted = useCallback(
    (pageId: string) => setPendingDeletes((current) => [...current, pageId]),
    [],
  );

  const openSheet = useCallback(
    (group: GroupScope | null = null, day: IsoDate | null = null) =>
      setSheet({
        kind: 'page',
        group,
        id: crypto.randomUUID(),
        snapshot: null,
        error: null,
        day,
      }),
    [],
  );
  const reopenSheet = useCallback(
    (again: Extract<OpenSheet, { kind: 'page' }>) => setSheet((current) => current ?? again),
    [],
  );
  const closeSheet = useCallback(() => setSheet(null), []);
  const openEdit = useCallback(
    (pageId: string, group: GroupScope | null = null) => setSheet({ kind: 'edit', pageId, group }),
    [],
  );
  const [pendingEdits, setPendingEdits] = useState<Record<string, PendingEdit>>({});
  const markEdited = useCallback(
    (pageId: string, edit: PendingEdit) =>
      setPendingEdits((current) => ({ ...current, [pageId]: edit })),
    [],
  );
  const clearEdited = useCallback(
    (pageId: string) =>
      setPendingEdits((current) => {
        const rest = { ...current };
        delete rest[pageId];
        return rest;
      }),
    [],
  );
  const markDropped = useCallback((drop: PendingDrop) => {
    setDropMessage(null);
    setPendingDrop(drop);
  }, []);
  const clearDropped = useCallback(() => setPendingDrop(null), []);
  const dropFailed = useCallback((message: string) => {
    setPendingDrop(null);
    setDropMessage(message);
  }, []);

  const value = useMemo(
    () => ({
      sheet,
      openSheet,
      reopenSheet,
      closeSheet,
      openEdit,
      pendingEdits,
      markEdited,
      clearEdited,
      pendingDrop,
      markDropped,
      clearDropped,
      dropMessage,
      dropFailed,
      pendingDeletes,
      markDeleted,
    }),
    [
      sheet,
      openSheet,
      reopenSheet,
      closeSheet,
      openEdit,
      pendingEdits,
      markEdited,
      clearEdited,
      pendingDrop,
      markDropped,
      clearDropped,
      dropMessage,
      dropFailed,
      pendingDeletes,
      markDeleted,
    ],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useInputSheet(): SheetApi {
  const api = useContext(Context);
  if (!api) throw new Error('useInputSheet must be used inside InputSheetProvider');
  return api;
}
