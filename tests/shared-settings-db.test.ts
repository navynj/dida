import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { asAdmin, asUser } from './as-user';

/**
 * A group's colour is its members'; my theme is mine (0059). Ana makes a
 * group, Ben joins, Cal stays outside.
 *
 * Needs the local stack; excluded from the CI config like every DB test.
 */

let ana: string;
let ben: string;
let cal: string;
let group: string;
const people: string[] = [];

async function person(name: string): Promise<string> {
  const admin = asAdmin();
  const { data, error } = await admin.auth.admin.createUser({
    email: `settings-${name.toLowerCase()}-${Date.now()}@during.today`,
    email_confirm: true,
  });
  if (error) throw error;
  await admin
    .from('profiles')
    .insert({ id: data.user.id, display_name: name, timezone: 'America/Vancouver' });
  people.push(data.user.id);
  return data.user.id;
}

beforeAll(async () => {
  ana = await person('Ana');
  ben = await person('Ben');
  cal = await person('Cal');
  const made = await asUser(ana).rpc('create_group', {
    p_name: 'Colours',
    p_kind: 'friends',
    p_categories: [{ name: 'Days', icon: '☀️', my_category_id: null }],
    p_include_history: false,
  });
  expect(made.error).toBeNull();
  group = made.data!;
  const invite = await asUser(ana).rpc('create_invite', { p_group: group });
  const joined = await asUser(ben).rpc('join_group', {
    p_token: invite.data![0].token,
    p_links: [],
    p_include_history: false,
  });
  expect(joined.error).toBeNull();
});

afterAll(async () => {
  const admin = asAdmin();
  if (group) await admin.from('groups').delete().eq('id', group);
  for (const id of people) await admin.auth.admin.deleteUser(id);
});

describe('a group’s colour (0059)', () => {
  it('is any current member’s to set and clear; not someone outside it', async () => {
    expect(
      (await asUser(ben).rpc('set_group_theme', { p_group: group, p_theme: 'mint' })).error,
    ).toBeNull();
    expect(
      (await asUser(ana).from('groups').select('theme').eq('id', group).single()).data!.theme,
    ).toBe('mint');
    expect(
      (await asUser(cal).rpc('set_group_theme', { p_group: group, p_theme: 'red' })).error?.code,
    ).toBe('42501');
    expect(
      (await asUser(ana).rpc('set_group_theme', { p_group: group, p_theme: 'plaid' })).error,
    ).not.toBeNull();
    expect(
      (
        await asUser(ana).rpc('set_group_theme', {
          p_group: group,
          p_theme: null as unknown as string,
        })
      ).error,
    ).toBeNull();
  });
});

describe('a group’s colour with its mode (0062)', () => {
  const read = async () =>
    (await asUser(ana).from('groups').select('theme, theme_mode').eq('id', group).single()).data!;

  it('sets both as any current member; not someone outside it; no unknown mode', async () => {
    expect(
      (
        await asUser(ben).rpc('set_group_theme', {
          p_group: group,
          p_theme: 'sky',
          p_mode: 'pastel',
        })
      ).error,
    ).toBeNull();
    expect(await read()).toEqual({ theme: 'sky', theme_mode: 'pastel' });
    expect(
      (
        await asUser(cal).rpc('set_group_theme', {
          p_group: group,
          p_theme: 'red',
          p_mode: 'light',
        })
      ).error?.code,
    ).toBe('42501');
    expect(
      (await asUser(ana).rpc('set_group_theme', { p_group: group, p_theme: 'sky', p_mode: 'dim' }))
        .error?.code,
    ).toBe('22023');
    expect(await read()).toEqual({ theme: 'sky', theme_mode: 'pastel' });
  });

  it('clears the mode with the colour', async () => {
    expect(
      (
        await asUser(ana).rpc('set_group_theme', {
          p_group: group,
          p_theme: null as unknown as string,
          p_mode: 'light',
        })
      ).error,
    ).toBeNull();
    expect(await read()).toEqual({ theme: null, theme_mode: null });
  });

  it('keeps 0059’s two-argument call, as the app in production makes it, the mode untouched', async () => {
    await asUser(ana).rpc('set_group_theme', { p_group: group, p_theme: 'sky', p_mode: 'light' });
    expect(
      (await asUser(ben).rpc('set_group_theme', { p_group: group, p_theme: 'mint' })).error,
    ).toBeNull();
    expect(await read()).toEqual({ theme: 'mint', theme_mode: 'light' });
  });

  it('keeps my mode here mine alone, and refuses an unknown one', async () => {
    expect(
      (
        await asUser(ben)
          .from('member_group_settings')
          .upsert({ group_id: group, user_id: ben, theme: 'pink', theme_mode: 'light' })
      ).error,
    ).toBeNull();
    expect(
      (await asUser(ana).from('member_group_settings').select('*').eq('user_id', ben)).data,
    ).toEqual([]);
    expect(
      (
        await asUser(ben)
          .from('member_group_settings')
          .upsert({ group_id: group, user_id: ben, theme: 'pink', theme_mode: 'dim' })
      ).error?.code,
    ).toBe('23514');
  });
});

describe('my colour in a group, and my theme (0059)', () => {
  it('are mine alone: a companion reads neither', async () => {
    const mine = await asUser(ben)
      .from('member_group_settings')
      .upsert({ group_id: group, user_id: ben, theme: 'pink' });
    expect(mine.error).toBeNull();
    expect(
      (await asUser(ana).from('member_group_settings').select('*').eq('user_id', ben)).data,
    ).toEqual([]);
    const theme = await asUser(ben)
      .from('my_theme_settings')
      .upsert({ user_id: ben, home_color: 'green', mode: 'light', apply_everywhere: true });
    expect(theme.error).toBeNull();
    expect(
      (await asUser(ana).from('my_theme_settings').select('*').eq('user_id', ben)).data,
    ).toEqual([]);
    expect(
      (await asUser(ben).from('my_theme_settings').select('home_color, apply_everywhere').single())
        .data,
    ).toEqual({ home_color: 'green', apply_everywhere: true });
  });

  it('cannot be written for someone else, or for a group I am not in', async () => {
    expect(
      (await asUser(ana).from('my_theme_settings').upsert({ user_id: ben, home_color: 'red' }))
        .error,
    ).not.toBeNull();
    expect(
      (
        await asUser(cal)
          .from('member_group_settings')
          .upsert({ group_id: group, user_id: cal, theme: 'red' })
      ).error,
    ).not.toBeNull();
  });
});

describe('what stays the creator’s (0059)', () => {
  it('deleting the group and the members’ notification defaults', async () => {
    expect((await asUser(ben).rpc('delete_group', { p_group: group })).error).not.toBeNull();
    const defaults = await asUser(ben)
      .from('group_notification_defaults')
      .upsert({ group_id: group, type: 'reply', value: 'off' });
    expect(defaults.error).not.toBeNull();
  });
});
