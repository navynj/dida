import type { ComposerSnapshot } from '@/features/page-sheet/use-composer';
import type { GroupScope } from '@/features/group/compose-scope';
import { summarizePage } from '@/features/page/summary';
import type { IsoDate } from '@/lib/time';

import { byNewest, placeCard, type Card } from './grid';

/**
 * A page being written on the stack (H80): not a post yet, but seated among
 * the posts by its date as one will be. Its id is the post's, minted when
 * the draft opens, so on Save the card it becomes is the same card in the
 * same seat.
 */
export type StackDraft = {
  id: string;
  /** The post's date as last committed in the chip: where it is seated. */
  start: IsoDate;
  end: IsoDate | null;
  /** When it was opened: the moment it is seated by among a day's posts. */
  openedAt: string;
  /** Composing from a group (H23): its categories and Together. */
  group: GroupScope | null;
  /** A refused Save opened again (H80): the fields as they were, and why. */
  snapshot: ComposerSnapshot | null;
  error: string | null;
  /** Opened from a day on the calendar (H84): the date it starts on. */
  day?: IsoDate | null;
};

/**
 * The draft as a card on the stack and a mark on the grid: an untitled post
 * on its date, written now, summarised the way a dropped post is — so it
 * sorts where the post it becomes will.
 */
export function draftCard(draft: StackDraft, timeZone: string, today: IsoDate): Card {
  const page = summarizePage(
    {
      id: draft.id,
      owner_id: '',
      title: '',
      declared_start: draft.start,
      declared_end: draft.end && draft.end !== draft.start ? draft.end : null,
      declared_category_id: null,
      icon: null,
      session_id: null,
      pinned_at: null,
      group_id: null,
      group_category_id: null,
      own_group_id: null,
      created_by: null,
      joint_invite_all: false,
      is_welcome: false,
      description: null,
      type: 'free',
      prompt: null,
      ends_at: null,
      created_at: draft.openedAt,
      written_on: today,
    },
    [],
    timeZone,
    new Date(draft.openedAt),
  );
  return { ...placeCard(page, '', timeZone), draft: true };
}

/**
 * The stack with the draft seated by its date (H80): newest first, as
 * every stack is (`byNewest`). Written now, it comes before the posts
 * already on its day.
 */
export function seatDraft(cards: Card[], draft: Card | null): Card[] {
  if (!draft) return cards;
  return [...cards.filter((card) => card.page.id !== draft.page.id), draft].sort(byNewest);
}
