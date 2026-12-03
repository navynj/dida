'use client';

import { useSyncExternalStore } from 'react';

import { usePeople } from '@/features/people/people-provider';
import { useOptimisticAction, type ActionOutcome } from '@/lib/use-optimistic-action';

import { addReply, deleteReply, editReply, hideReply, setReaction } from './actions';
import { toggled, type ReplyRow, type NoteResponsesValue } from './model';
import type { ReplyHandlers } from './reply-list';

/**
 * A page's reactions and replies (H25), on its page or its top card, every
 * change optimistic (CLAUDE.md, the principle): shown the moment it is made,
 * the action behind it, a refusal taking it back.
 */
export function useNoteResponses(
  initial: NoteResponsesValue,
  /** The group these are written in (0053): the group shown, or null for the owner from no group. */
  group: string | null = null,
): {
  value: NoteResponsesValue;
  react: (noteId: string, emoji: string) => void;
  handlers: (noteId: string) => ReplyHandlers;
  message: string | null;
} {
  const { me } = usePeople();
  const { value, run, message } = useOptimisticAction(initial);

  function change(
    update: (current: NoteResponsesValue) => NoteResponsesValue,
    work: () => Promise<ActionOutcome>,
  ): void {
    run(update, work);
  }

  const replies = (
    current: NoteResponsesValue,
    map: (rows: ReplyRow[]) => ReplyRow[],
  ): NoteResponsesValue => ({ ...current, replies: map(current.replies) });

  function react(noteId: string, emoji: string): void {
    if (!me) return;
    const { on } = toggled(value.reactions, noteId, me, emoji);
    change(
      (current) => ({
        ...current,
        reactions: toggled(current.reactions, noteId, me, emoji, undefined, group).rows,
      }),
      () => setReaction({ noteId, emoji, on, groupId: group }),
    );
  }

  function handlers(noteId: string): ReplyHandlers {
    return {
      reply: (body, to = group, quote = null) => {
        if (!me) return null;
        // Minted here, so the reply on screen is the row that lands.
        const id = crypto.randomUUID();
        const row: ReplyRow = {
          id,
          note_id: noteId,
          author_id: me,
          body,
          created_at: new Date().toISOString(),
          edited_at: null,
          hidden: false,
          former: false,
          thread_group_id: to,
          quote: quote?.text ?? null,
          quote_at: quote?.at ?? null,
        };
        change(
          (current) => replies(current, (rows) => [...rows, row]),
          () => addReply({ id, noteId, body, groupId: to, quote }),
        );
        return id;
      },
      edit: (id, body) =>
        change(
          (current) =>
            replies(current, (rows) =>
              rows.map((r) =>
                r.id === id ? { ...r, body, edited_at: new Date().toISOString() } : r,
              ),
            ),
          () => editReply({ id, body }),
        ),
      remove: (id) =>
        change(
          (current) => replies(current, (rows) => rows.filter((r) => r.id !== id)),
          () => deleteReply(id),
        ),
      hide: (id, hidden) =>
        change(
          (current) =>
            replies(current, (rows) => rows.map((r) => (r.id === id ? { ...r, hidden } : r))),
          () => hideReply(id, hidden),
        ),
    };
  }

  return { value, react, handlers, message };
}

function subscribeHash(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

/**
 * The reply or block the page was opened at (`#reply-<id>`, `#block-<id>`),
 * from a tap on the board (H25); empty on the server.
 */
export function useOpenedAt(): string {
  return useSyncExternalStore(
    subscribeHash,
    () => window.location.hash.slice(1),
    () => '',
  );
}
