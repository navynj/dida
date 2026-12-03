'use client';

import { useEffect, useRef, useState } from 'react';

import { Avatar, PersonName } from '@/features/people/avatar';
import { usePeople } from '@/features/people/people-provider';

import { relativeTime, type ReplyRow } from './model';
import type { Quote } from './quotes';
import { ReplyInput } from './reply-input';
import { QuoteFrom } from './quote-marks';
import { ThreadLabel } from './thread-label';
import { LinkedText } from '@/components/ui/linked-text';

/** A reply's face: small, beside its words. */
const FACE_PX = 16;

export type ReplyHandlers = {
  /**
   * A new reply; `group` the thread it goes to, else the one the page writes
   * in (H75, H); `quote` the words of the note it answers (H83).
   */
  reply: (body: string, group?: string | null, quote?: Quote | null) => string | null;
  edit: (id: string, body: string) => void;
  remove: (id: string) => void;
  hide: (id: string, hidden: boolean) => void;
};

/**
 * A run of a block's replies (H25), oldest first; each its author's face,
 * name, age and text — "edited" once edited, "Hidden by the author" once
 * hidden. Mine I edit and delete; on my note I hide anyone's. With a
 * `label` (the All tab's "Only me" or "in Pancake", H), it heads the run.
 * Where a reply is written is NoteResponses' to place (ReplyField).
 */
export function ReplyList({
  replies,
  noteAuthor,
  on,
  label = null,
  inQuote = false,
}: {
  replies: ReplyRow[];
  noteAuthor: string;
  on: ReplyHandlers;
  label?: string | null;
  /**
   * Read beside the marked words (H83): the words are right there, so no
   * "from" line, and no `reply-<id>` anchor the run under the block holds.
   */
  inQuote?: boolean;
}) {
  const { me } = usePeople();
  const [editing, setEditing] = useState<string | null>(null);
  if (replies.length === 0) return null;
  return (
    <ol data-replies className="flex flex-col gap-2">
      {label ? (
        <li data-reply-thread-label style={{ marginLeft: FACE_PX + 8 }} className="-mb-1.5">
          <ThreadLabel>{label}</ThreadLabel>
        </li>
      ) : null}
      {replies.map((reply) => (
        <li
          key={reply.id}
          id={inQuote ? undefined : `reply-${reply.id}`}
          data-reply={reply.id}
          data-hidden={reply.hidden ? '' : undefined}
          className="grid gap-x-2"
          style={{ gridTemplateColumns: `${FACE_PX}px minmax(0, 1fr)` }}
        >
          <Avatar
            id={reply.author_id}
            initials=""
            className="mt-0.5 flex items-center justify-center rounded-full bg-gray-100 text-[10px] text-gray-500"
            style={{ width: FACE_PX, height: FACE_PX }}
          />
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="flex flex-wrap items-baseline gap-x-1 text-[11px] text-gray-500">
              <span className="text-ink font-medium">
                <PersonName id={reply.author_id} name="Someone" />
              </span>
              <span>· {relativeTime(reply.created_at)}</span>
              {reply.edited_at ? <span data-reply-edited>· edited</span> : null}
              {reply.former ? <span data-reply-former>· Former member</span> : null}
            </p>
            {reply.quote && !inQuote ? (
              <QuoteFrom replyId={reply.id} noteId={reply.note_id} quote={reply.quote} />
            ) : null}
            {editing === reply.id ? (
              <ReplyInput
                initial={reply.body ?? ''}
                label="Edit reply"
                onSubmit={(body) => {
                  setEditing(null);
                  on.edit(reply.id, body);
                }}
                onCancel={() => setEditing(null)}
              />
            ) : reply.body === null ? (
              <p className="text-sm text-gray-500 italic">Hidden by the author</p>
            ) : (
              <p className="text-ink text-sm break-words whitespace-pre-wrap">
                <LinkedText text={reply.body} />
              </p>
            )}
            {reply.hidden && reply.body !== null ? (
              <p className="text-[11px] text-gray-500 italic">Hidden by the author</p>
            ) : null}
            <ReplyActions
              reply={reply}
              mine={reply.author_id === me}
              onMyNote={noteAuthor === me && reply.author_id !== me}
              editing={editing === reply.id}
              onEdit={() => setEditing(reply.id)}
              on={on}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}

/**
 * The field a new reply is written in (H25), opened by a Reply where that
 * Reply sits (H), with Cancel and Save; brought into view as it opens.
 */
export function ReplyField({
  onSubmit,
  onCancel,
}: {
  onSubmit: (body: string) => void;
  onCancel: () => void;
}) {
  const field = useRef<HTMLDivElement>(null);
  useEffect(() => {
    field.current?.scrollIntoView?.({ block: 'nearest' });
  }, []);
  return (
    <div ref={field} data-reply-field>
      <ReplyInput
        label="Reply"
        autoFocus
        onSubmit={(body) => {
          onSubmit(body);
          onCancel();
        }}
        onCancel={onCancel}
      />
    </div>
  );
}

/** A Reply at the foot of a run of replies (H75, H): at the replies' indent. */
export function ReplyAgain({ onClick, group }: { onClick: () => void; group?: string | null }) {
  return (
    <button
      type="button"
      data-reply-again={group ?? ''}
      onClick={onClick}
      className="self-start text-xs font-medium text-gray-500"
      style={{ marginLeft: FACE_PX + 8 }}
    >
      Reply
    </button>
  );
}

function ReplyActions({
  reply,
  mine,
  onMyNote,
  editing,
  onEdit,
  on,
}: {
  reply: ReplyRow;
  mine: boolean;
  onMyNote: boolean;
  editing: boolean;
  onEdit: () => void;
  on: ReplyHandlers;
}) {
  if (editing || (!mine && !onMyNote)) return null;
  const action = 'text-gray-500 text-[11px] font-medium';
  return (
    <span className="flex gap-3">
      {mine && !reply.hidden ? (
        <button type="button" data-reply-edit onClick={onEdit} className={action}>
          Edit
        </button>
      ) : null}
      {mine ? (
        <button
          type="button"
          data-reply-delete
          onClick={() => on.remove(reply.id)}
          className={action}
        >
          Delete
        </button>
      ) : null}
      {onMyNote ? (
        <button
          type="button"
          data-reply-hide
          onClick={() => on.hide(reply.id, !reply.hidden)}
          className={action}
        >
          {reply.hidden ? 'Show' : 'Hide'}
        </button>
      ) : null}
    </span>
  );
}
