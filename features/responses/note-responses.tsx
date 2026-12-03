'use client';

import { useState } from 'react';

import { usePeople } from '@/features/people/people-provider';

import { byThread, chipsOf, repliesShown, type NoteResponsesValue } from './model';
import { ReactionChips } from './reaction-chips';
import { ReplyAgain, ReplyField, ReplyList, type ReplyHandlers } from './reply-list';

/**
 * Where its replies are read and each Reply writes (H):
 * - `plain`: a record with no group tabs — one run, the Reply on the
 *   reactions row opening the field under them all, a second Reply under
 *   the last (H75);
 * - `all`: my record's All tab — the Reply on the reactions row writes to
 *   me alone and opens above every run; mine to me alone first, under
 *   *Only me*, then each group's run under "in Pancake", each ending in its
 *   own Reply that writes to that group and opens there;
 * - `group`: one group's view (a tab, or the group itself) — its replies only,
 *   never mine to me alone; with none yet, the Reply on the reactions row
 *   opens just below it, else that Reply is gone and the one under the
 *   last reply opens there. Both write to the group.
 */
export type ResponsesMode =
  | { kind: 'plain' }
  | { kind: 'all'; owner: string; groups: Record<string, string> }
  | { kind: 'group' };

/**
 * What readers left under one block (H25): its reaction chips — at the
 * row's right end whatever stands at its left — then its replies, every
 * one, none folded (H75). Nothing at all where nobody else can see the
 * note and nothing was left; a locked note takes none (0030).
 */
export function NoteResponses({
  noteId,
  noteAuthor,
  value,
  canRespond,
  onReact,
  on,
  mode = { kind: 'plain' },
}: {
  noteId: string;
  noteAuthor: string;
  value: NoteResponsesValue;
  canRespond: boolean;
  onReact: (emoji: string) => void;
  on: ReplyHandlers;
  mode?: ResponsesMode;
}) {
  const { me } = usePeople();
  // Which field is open: the top one, the foot of the run, or a group's run (H).
  const [open, setOpen] = useState<string | null>(null);
  const chips = chipsOf(value.reactions, noteId, me ?? '');
  const { shown } = repliesShown(value.replies, noteId, true);
  if (!canRespond && chips.length === 0 && shown.length === 0) return null;

  const field = (key: string, group?: string | null) =>
    canRespond && open === key ? (
      <ReplyField
        onSubmit={(body) => (group === undefined ? on.reply(body) : on.reply(body, group))}
        onCancel={() => setOpen(null)}
      />
    ) : null;
  const again = (key: string, group?: string | null) =>
    canRespond && open !== key ? <ReplyAgain group={group} onClick={() => setOpen(key)} /> : null;

  // A group's view with replies of its own: the Reply waits under the last one.
  const topReply = canRespond && !(mode.kind === 'group' && shown.length > 0);

  return (
    <div data-note-responses={noteId} className="flex flex-col gap-2 pt-2">
      <ReactionChips
        chips={chips}
        canReact={canRespond}
        onToggle={onReact}
        leading={
          topReply ? (
            <button
              type="button"
              data-reply-toggle={mode.kind === 'all' ? 'direct' : ''}
              aria-expanded={open === 'top'}
              onClick={() => setOpen(open === 'top' ? null : 'top')}
              className="text-xs font-medium text-gray-500"
            >
              Reply
            </button>
          ) : null
        }
      />
      {mode.kind === 'all' ? (
        <>
          {/* To me alone: written above every run, and read first. */}
          {field('top', null)}
          {byThread({ reactions: [], replies: shown }, mode).map((group) =>
            group.key === '' ? (
              group.value.replies.length === 0 ? null : (
                <div key="direct" data-reply-group="direct" className="flex flex-col gap-2">
                  <ReplyList
                    replies={group.value.replies}
                    noteAuthor={noteAuthor}
                    on={on}
                    label="Only me"
                  />
                </div>
              )
            ) : (
              <div key={group.key} data-reply-group={group.key} className="flex flex-col gap-2">
                <ReplyList
                  replies={group.value.replies}
                  noteAuthor={noteAuthor}
                  on={on}
                  label={group.label}
                />
                {/* A group's run takes its own Reply; a deleted group's, none. */}
                {group.key === 'closed' ? null : (
                  <>
                    {again(group.key, group.key)}
                    {field(group.key, group.key)}
                  </>
                )}
              </div>
            ),
          )}
        </>
      ) : mode.kind === 'group' ? (
        <>
          {field('top')}
          <ReplyList replies={shown} noteAuthor={noteAuthor} on={on} />
          {shown.length > 0 ? (
            <>
              {again('end')}
              {field('end')}
            </>
          ) : null}
        </>
      ) : (
        <>
          <ReplyList replies={shown} noteAuthor={noteAuthor} on={on} />
          {/* Opened from either Reply, at the foot of the run (H75). */}
          {field('top') ?? field('end')}
          {shown.length > 0 && open === null ? again('end') : null}
        </>
      )}
    </div>
  );
}
