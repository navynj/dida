import { asAdmin, asUser } from './as-user';

/**
 * Everyone but the owner leaves, keeping their records there, so the owner
 * may delete the group as its one current member (0064). Keeping is the
 * leave that changes least: the teardown still returns their words.
 */
export async function othersLeave(group: string, owner: string): Promise<void> {
  const { data, error } = await asAdmin()
    .from('group_members')
    .select('user_id')
    .eq('group_id', group)
    .is('left_at', null)
    .neq('user_id', owner);
  if (error) throw error;
  for (const { user_id } of data ?? []) {
    const left = await asUser(user_id).rpc('leave_group', { p_group: group, p_keep: true });
    if (left.error) throw left.error;
  }
}

/** The owner hands the group to `to` (0063), so the owner may leave as a member. */
export async function handOn(group: string, owner: string, to: string): Promise<void> {
  const done = await asUser(owner).rpc('transfer_group_owner', { p_group: group, p_to: to });
  if (done.error) throw done.error;
}
