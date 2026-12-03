import { ownGroupColumn, type Card } from '@/features/home/grid';

import { originTag } from './origin-tag';
import { groupPageHref } from './group-cards';

/** What Home knows about a joint page I have written in. */
export type JointOnHome = {
  groupId: string;
  /** Null once I cannot read the group (I left it). */
  groupName: string | null;
  /** Its photo (0024), while I am in it. */
  groupPhoto?: string | null;
  /** The category of mine I filed it in (H45); null: the group's column. */
  linkedCategory: string | null;
  /** Its group category, while I can read it. */
  groupCategory: { name: string; icon: string | null } | null;
};

/**
 * A card on Home, as groups touch it (H23, H24): a joint page — my
 * notes on a page a group owns — carries the group's monogram, opens the
 * group's page, and is neither pinned nor deleted from here. It sits in the
 * category of mine I filed it in, else in its group's column — my filing (H45),
 * never a note; and it carries its tag,
 * "<Group> · <emoji> <group category>". My own page merely shared to a group
 * carries no badge on Home: its audience shows on its page's Audience chip.
 */
export function withGroupBadge(card: Card, joint: JointOnHome | undefined): Card {
  if (!joint) return card;
  const name = joint.groupName;
  return {
    ...card,
    groups: name ? [name] : [],
    groupPhoto: name ? (joint.groupPhoto ?? null) : null,
    joint: true,
    href: groupPageHref(joint.groupId, card.page.id),
    menu: { pin: false, delete: false },
    // Its title and icon are any current member's to edit; once I left, not mine.
    editable: name !== null,
    column: joint.linkedCategory ?? ownGroupColumn(joint.groupId),
    // In its group's column there is no category of mine to lend an emoji: the
    // mark falls back to the group category's (review), named by the group.
    ...(joint.linkedCategory === null && joint.groupCategory
      ? { category: { icon: joint.groupCategory.icon, name: name ?? 'A group you left' } }
      : {}),
    ...(joint.groupCategory
      ? {
          origins: [
            originTag(
              name ?? 'A group you left',
              joint.groupCategory.icon,
              joint.groupCategory.name,
            ),
          ],
        }
      : {}),
  };
}
