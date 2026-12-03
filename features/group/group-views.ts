import type { GroupViewKind } from './group-cards';

// Calendar | Members | Category | List (review): the calendar first, then its
// people; re-tapping Group walks them in this order. The values are the
// remembered keys and the tests' names, the labels what the hand reads.
export const GROUP_VIEWS = [
  { value: 'board', label: 'Calendar' },
  { value: 'members', label: 'Members' },
  { value: 'category', label: 'Category' },
  { value: 'date', label: 'List' },
] as const satisfies readonly { value: GroupViewKind; label: string }[];

/** `?view=`: a group category page's tabs send the group back on that view (review); anything else, the Calendar. */
export function groupViewParam(value: string | undefined): GroupViewKind {
  return value === 'members' || value === 'category' || value === 'date' ? value : 'board';
}
