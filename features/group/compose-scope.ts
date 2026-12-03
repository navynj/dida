/**
 * Composing from a group (H23, 0033): the group, its categories, and its current
 * members for Together. Nothing here asks for a category of mine: a record
 * written there shows in the group's column on my Home until I file it (H45).
 */
export type GroupScope = {
  groupId: string;
  groupName: string;
  categories: {
    id: string;
    name: string;
    icon: string | null;
  }[];
  /** Current members, me among them: the faces Together offers. */
  members: { id: string; name: string; initials: string }[];
  /** Group settings: Everyone starts on in this group's compose (0033). */
  inviteAllByDefault?: boolean;
};

/** A group as the composer takes it: its categories and its members. */
export function groupScopeOf(view: {
  group: { id: string; name: string; inviteAllByDefault?: boolean };
  categories: { id: string; name: string; icon: string | null }[];
  members?: { userId: string; name: string; initials: string; former: boolean }[];
}): GroupScope {
  return {
    groupId: view.group.id,
    groupName: view.group.name,
    categories: view.categories.map((category) => ({
      id: category.id,
      name: category.name,
      icon: category.icon,
    })),
    inviteAllByDefault: view.group.inviteAllByDefault ?? false,
    members: (view.members ?? [])
      .filter((m) => !m.former)
      .map((m) => ({ id: m.userId, name: m.name, initials: m.initials })),
  };
}
