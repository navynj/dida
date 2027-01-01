import { groupPath, groupPagePath } from '@/lib/routes';

/** Notification settings, wording and links, shared by the browser and the server. */

export type NotificationType = 'new_post' | 'reply' | 'reaction';
/** `owner` tells someone they now own a group. It has no setting and is never pushed. */
export type NotificationKind = NotificationType | 'owner';
export type NotificationValue = 'all' | 'invited' | 'on' | 'off';

export const NOTIFICATION_TYPES: readonly NotificationType[] = ['new_post', 'reply', 'reaction'];

export const VALUES: Record<NotificationType, readonly NotificationValue[]> = {
  new_post: ['all', 'invited', 'off'],
  reply: ['on', 'off'],
  reaction: ['on', 'off'],
};

/** Used when a group has no default of its own. Keep in step with `_notification_value` in SQL. */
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

export type NotificationFacts = {
  type: NotificationKind;
  invited: boolean;
  /** Reactions grouped into this notification, not people. */
  count: number;
  actorName: string;
  groupName: string;
  /** The page's title. Left out when the person hides titles. */
  title?: string | null;
};

/** One line for the list and the lock screen. Never includes what someone wrote. */
export function notificationText(facts: NotificationFacts): string {
  const { type, invited, count, actorName, groupName } = facts;
  const title = facts.title?.trim();
  /** The title with the word before it, or nothing when there is no title. */
  const titled = (before: string): string => (title ? `${before}“${title}”` : '');

  switch (type) {
    case 'owner':
      return `${actorName} made you the owner of ${groupName}`;
    case 'new_post':
      return invited
        ? `${actorName} invited you to add your side${titled(' to ')} in ${groupName}`
        : `${actorName} posted${titled(' ')} in ${groupName}`;
    case 'reply':
      return `${actorName} replied${titled(' on ')} in ${groupName}`;
    case 'reaction':
      return count > 1
        ? `${count} reactions${titled(' on ')} in ${groupName}, the latest from ${actorName}`
        : `${actorName} reacted${titled(' on ')} in ${groupName}`;
  }
}

type NotificationTarget = {
  groupId: string;
  pageId: string | null;
  noteId: string | null;
  replyId: string | null;
};

/**
 * Where a notification opens: the reply, the note or the page it is about, or the group.
 * Always under the group, because Home can't open another member's page.
 */
export function notificationPath({ groupId, pageId, noteId, replyId }: NotificationTarget): string {
  if (!pageId) return groupPath(groupId);
  const page = groupPagePath(groupId, pageId);
  if (replyId) return `${page}#reply-${replyId}`;
  if (noteId) return `${page}#block-${noteId}`;
  return page;
}
