/** "<Group name> · <emoji> <group category name>": where a page is or was in a group. */
export function originTag(
  groupName: string,
  categoryIcon: string | null,
  categoryName: string,
): string {
  return `${groupName} · ${categoryIcon ? `${categoryIcon} ` : ''}${categoryName}`;
}
