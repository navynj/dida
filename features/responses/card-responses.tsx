'use client';

import Link from 'next/link';

import { Avatar } from '@/features/people/avatar';
import { usePeople } from '@/features/people/people-provider';

import {
  byThread,
  chipsOf,
  repliesShown,
  type NoteResponsesValue,
  type ThreadLabels,
} from './model';
import { ThreadLabel } from './thread-label';
import { ReactionChips } from './reaction-chips';

/** A reply's face on the card: small, beside its words. */
const FACE_PX = 16;

/**
 * What readers left under one note, on the top card (H25, review): its
 * reaction chips — reacting works here, in place — then every reply, each
 * its author's face and words, none folded behind "+n": the wide card has
 * the room (H42i), and what its height cannot hold runs under its fade. A
 * reply opens the post's sheet scrolled to it; the card reads, the sheet
 * writes. Nothing where nothing was left and nothing can be.
 *
 * On my own record's Home card (`labels`), every group's thread, each under
 * where it came from ("in Church"); I react in my own, from no group.
 */
export function CardResponses({
  noteId,
  value,
  canReact,
  href,
  onReact,
  labels,
}: {
  noteId: string;
  value: NoteResponsesValue;
  canReact: boolean;
  /** The post's sheet: a reply opens it at `#reply-<id>`. */
  href: string;
  onReact: (emoji: string) => void;
  labels?: ThreadLabels;
}) {
  if (!labels) {
    return (
      <Thread noteId={noteId} value={value} canReact={canReact} href={href} onReact={onReact} />
    );
  }
  const groups = byThread(value, labels).filter(
    (g, at) =>
      at === 0 ||
      g.value.reactions.some((r) => r.note_id === noteId) ||
      g.value.replies.some((r) => r.note_id === noteId),
  );
  return (
    <div data-card-threads={noteId} className="flex flex-col gap-1.5">
      {groups.map((g) => (
        <Thread
          key={g.key}
          noteId={noteId}
          value={g.value}
          canReact={canReact && g.label === null}
          href={href}
          onReact={onReact}
          label={g.label}
          thread={g.key}
        />
      ))}
    </div>
  );
}

/** One thread's chips and replies, under its label when it has one. */
function Thread({
  noteId,
  value,
  canReact,
  href,
  onReact,
  label = null,
  thread,
}: {
  noteId: string;
  value: NoteResponsesValue;
  canReact: boolean;
  href: string;
  onReact: (emoji: string) => void;
  label?: string | null;
  thread?: string;
}) {
  const { me } = usePeople();
  const chips = chipsOf(value.reactions, noteId, me ?? '');
  const { shown } = repliesShown(value.replies, noteId, true);
  if (chips.length === 0 && shown.length === 0 && !canReact) return null;
  return (
    <div
      data-card-responses={noteId}
      data-card-thread={thread}
      className="pointer-events-auto flex flex-col gap-1.5 pt-1.5"
      // Taps here are the card's own: they neither open the post nor start a flip.
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
    >
      {label ? (
        // A group's reactions ride its label's line: "in Church 🙏 2".
        <div className="flex flex-wrap items-center gap-1.5">
          <ThreadLabel>{label}</ThreadLabel>
          <ReactionChips chips={chips} canReact={canReact} onToggle={onReact} floating />
        </div>
      ) : (
        <ReactionChips chips={chips} canReact={canReact} onToggle={onReact} floating />
      )}
      {shown.length > 0 ? (
        <ol data-card-replies className="flex flex-col gap-1">
          {shown.map((reply) => (
            <li key={reply.id}>
              <Link
                href={`${href}#reply-${reply.id}`}
                data-card-reply={reply.id}
                className="flex min-w-0 items-center gap-1.5 text-xs"
              >
                <Avatar
                  id={reply.author_id}
                  initials=""
                  className="flex shrink-0 items-center justify-center rounded-full bg-gray-100 text-[10px] text-gray-500"
                  style={{ width: FACE_PX, height: FACE_PX }}
                />
                <span className={`truncate ${reply.body === null ? 'text-gray-500' : 'text-ink'}`}>
                  {reply.body ?? 'Hidden by the author'}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
