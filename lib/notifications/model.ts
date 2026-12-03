import { groupPath, groupPagePath } from '@/lib/routes';

/**
 * Notifications (H32), the parts the browser and the server share: the
 * types and their values, the effective value, the words and the URL.
 */

export type NotificationType = 'new_post' | 'reply' | 'reaction';
/** What a row can be: a setting's type, or "made you the owner" (0063), in-app only and set by no one. */
export type NotificationKind = NotificationType | 'owner';
export type NewPostValue = 'all' | 'invited' | 'off';
export type SwitchValue = 'on' | 'off';
export type NotificationValue = NewPostValue | SwitchValue;

export const NOTIFICATION_TYPES: readonly NotificationType[] = ['new_post', 'reply', 'reaction'];

export const VALUES: Record<NotificationType, readonly NotificationValue[]> = {
  new_post: ['all', 'invited', 'off'],
  reply: ['on', 'off'],
  reaction: ['on', 'off'],
};

/** What a group starts with, read whenever it has no default of its own. */
export const APP_DEFAULTS: Record<NotificationType, NotificationValue> = {
  new_post: 'invited',
  reply: 'on',
  reaction: 'off',
};

export const TYPE_LABELS: Record<NotificationType, string> = {
  new_post: 'New pages',
  reply: 'Replies',
  reaction: 'Reactions',
};

export const VALUE_LABELS: Record<NotificationValue, string> = {
  all: 'All',
  invited: 'Only when I’m invited',
  off: 'Off',
  on: 'On',
};

export function isValue(type: NotificationType, value: string): value is NotificationValue {
  return (VALUES[type] as readonly string[]).includes(value);
}

/** paused ? off : mine ?? the group's default ?? the app's (H32); `_notification_value` in SQL. */
export function effectiveValue(
  type: NotificationType,
  {
    paused,
    personal,
    groupDefault,
  }: {
    paused: boolean;
    personal: NotificationValue | null;
    groupDefault: NotificationValue | null;
  },
): NotificationValue {
  if (paused) return 'off';
  return personal ?? groupDefault ?? APP_DEFAULTS[type];
}

export type NotificationFacts = {
  type: NotificationKind;
  invited: boolean;
  count: number;
  actorName: string;
  groupName: string;
  /** The record's title, given only when the person shows titles. */
  title?: string | null;
};

/**
 * The words, for the list and the lock screen alike: who and where, never
 * what was written. The record's title only when it is given (H32: Show
 * titles in notifications).
 */
export function notificationText(facts: NotificationFacts): string {
  const { actorName, groupName } = facts;
  const title = facts.title?.trim() ? `“${facts.title.trim()}”` : null;
  switch (facts.type) {
    case 'owner':
      return `${actorName} made you the owner of ${groupName}`;
    case 'new_post':
      if (facts.invited) {
        return title
          ? `${actorName} invited you to add your side to ${title} in ${groupName}`
          : `${actorName} invited you to add your side in ${groupName}`;
      }
      return title
        ? `${actorName} posted ${title} in ${groupName}`
        : `${actorName} posted in ${groupName}`;
    case 'reply':
      return title
        ? `${actorName} replied on ${title} in ${groupName}`
        : `${actorName} replied in ${groupName}`;
    case 'reaction': {
      // The count is reactions folded within the hour, not people.
      const where = title ? `on ${title} in ${groupName}` : `in ${groupName}`;
      return facts.count > 1
        ? `${facts.count} reactions ${where}, the latest from ${actorName}`
        : `${actorName} reacted ${where}`;
    }
  }
}

/**
 * Where a notification opens: the record in the group it is about, at the
 * reply or the block (H42d). Always the group's reader: Home's reads only my
 * own records, so another member's opened there as gone, and the group picks
 * the thread the reply was written in. One about the group itself (0063)
 * opens the group.
 */
export function notificationPath(target: {
  groupId: string;
  pageId: string | null;
  noteId: string | null;
  replyId: string | null;
}): string {
  if (!target.pageId) return groupPath(target.groupId);
  const base = groupPagePath(target.groupId, target.pageId);
  if (target.replyId) return `${base}#reply-${target.replyId}`;
  if (target.noteId) return `${base}#block-${target.noteId}`;
  return base;
}
