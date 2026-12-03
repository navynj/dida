import { config } from 'dotenv';
import { expect, test, type Browser, type Page } from '@playwright/test';

import { asAdmin, asUser } from '../tests/as-user';
import { groupPagePath } from '@/lib/routes';

config({ path: '.env.local', quiet: true });

/**
 * What I have seen is seen on every device (H86). Ben replies on Ana's
 * record in their diary. Ana opens the record on one device: on another
 * device the bell has nothing unread and the diary has no dot. Ben replies
 * again; Ana only opens the bell's list on one device: the diary's dot is
 * gone on the other, the notification still unread. Two throwaway people
 * against the local stack, removed after.
 */
const admin = asAdmin();
let ana = { id: '', email: '' };
let ben = { id: '', email: '' };
let group = '';
let record = '';
let note = '';

async function person(name: string): Promise<{ id: string; email: string }> {
  const email = `seen-sync-${name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@during.today`;
  const made = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (made.error) throw made.error;
  const id = made.data.user.id;
  await admin.from('profiles').insert({ id, display_name: name, timezone: 'America/Vancouver' });
  await admin.from('my_categories').insert({ user_id: id, name: 'Day', icon: '🌊' });
  return { id, email };
}

async function sessionCookie(email: string): Promise<string> {
  const link = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  if (link.error) throw link.error;
  const verified = await fetch(link.data.properties.action_link, { redirect: 'manual' });
  const hash = new URLSearchParams(verified.headers.get('location')!.split('#')[1]);
  const session = {
    access_token: hash.get('access_token'),
    refresh_token: hash.get('refresh_token'),
    token_type: 'bearer',
    expires_in: Number(hash.get('expires_in')),
    expires_at: Number(hash.get('expires_at')),
    user: link.data.user,
  };
  return 'base64-' + Buffer.from(JSON.stringify(session)).toString('base64url');
}

function ok<T>(result: { data: T; error: unknown }): NonNullable<T> {
  if (result.error) throw result.error;
  return result.data as NonNullable<T>;
}

/** A device of Ana's: a browser of its own, its own storage, signed in. */
async function device(browser: Browser, baseURL: string): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const ref = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname.split('.')[0];
  const value = await sessionCookie(ana.email);
  await context.addCookies([{ name: `sb-${ref}-auth-token`, value, url: baseURL }]);
  return context.newPage();
}

async function reply(body: string): Promise<void> {
  ok(
    await asUser(ben.id).rpc('add_reply', {
      p_note: note,
      p_body: body,
      p_id: crypto.randomUUID(),
      p_group: group,
    }),
  );
}

const unread = async () =>
  ok(
    await admin
      .from('notifications')
      .select('id')
      .eq('recipient_id', ana.id)
      .eq('page_id', record)
      .is('read_at', null),
  ).length;

test.beforeAll(async () => {
  test.setTimeout(60_000);
  ana = await person('Ana');
  ben = await person('Ben');
  group = ok(
    await asUser(ana.id).rpc('create_group', {
      p_name: 'Seen',
      p_kind: null as unknown as 'friends',
      p_categories: [{ name: 'Days', icon: '☀️', my_category_id: null }],
      p_include_history: false,
    }),
  )!;
  const category = ok(
    await asUser(ana.id).from('group_categories').select('id').eq('group_id', group).single(),
  ).id;
  const token = ok(await asUser(ana.id).rpc('create_invite', { p_group: group }))![0].token;
  ok(
    await asUser(ben.id).rpc('join_group', {
      p_token: token,
      p_links: [],
      p_include_history: false,
    }),
  );
  ok(
    await asUser(ana.id)
      .from('member_notification_prefs')
      .upsert({ group_id: group, user_id: ana.id, type: 'reply', value: 'on' }),
  );
  record = crypto.randomUUID();
  ok(
    await asUser(ana.id).rpc('create_own_group_page', {
      p_id: record,
      p_group: group,
      p_group_category: category,
      p_title: 'Seen twice',
    }),
  );
  note = ok(
    await asUser(ana.id)
      .from('notes')
      .insert({ author_id: ana.id, body: 'Ana wrote', page_id: record })
      .select('id')
      .single(),
  ).id;
});

test.afterAll(async () => {
  if (group) await admin.from('groups').delete().eq('id', group);
  for (const id of [ana.id, ben.id].filter(Boolean)) {
    await admin.from('notes').delete().eq('author_id', id);
    await admin.from('pages').delete().eq('owner_id', id);
    await admin.auth.admin.deleteUser(id);
  }
});

/** When Ana last saw the record, as the server has it (ms; 0 never). */
const seenAt = async () => {
  const rows = ok(
    await admin.from('page_seen').select('seen_at').eq('user_id', ana.id).eq('page_id', record),
  );
  return rows.length ? Date.parse(rows[0].seen_at) : 0;
};

const diaryDot = (page: Page) =>
  page.locator(`[data-strip-group="${group}"] [data-unseen-dot]`).first();

test('seen on one device is seen on the other', async ({ browser, baseURL }, info) => {
  test.skip(info.project.name !== 'phone', 'two devices in one run');
  test.setTimeout(240_000);
  await reply('looks good');
  expect(await unread()).toBe(1);

  // The phone, before: the bell and the diary both say there is something new.
  const phone = await device(browser, baseURL!);
  await phone.goto('/');
  await expect(phone.locator('[data-notifications-bell]').first()).toHaveAttribute(
    'aria-label',
    /1 unread/,
    { timeout: 90_000 },
  );
  await expect(diaryDot(phone)).toBeAttached();

  // The PC opens the record: its notification is read, the record seen.
  const pc = await device(browser, baseURL!);
  await pc.goto(groupPagePath(group, record));
  await expect(pc.locator('[data-page-view]').first()).toContainText('Ana wrote', {
    timeout: 90_000,
  });
  await expect.poll(unread, { timeout: 15_000 }).toBe(0);

  // The phone, after: nothing unread, no dot on the diary.
  await phone.goto('/');
  await expect(phone.locator('[data-notifications-bell]').first()).toHaveAttribute(
    'aria-label',
    'Notifications',
    { timeout: 90_000 },
  );
  await expect(diaryDot(phone)).toHaveCount(0);

  // Ben again; this time Ana only opens the bell's list, on the PC.
  await reply('and again');
  await phone.goto('/');
  await expect(diaryDot(phone)).toBeAttached({ timeout: 90_000 });
  const before = await seenAt();
  await pc.goto('/');
  await pc.locator('[data-notifications-bell]').first().click({ timeout: 90_000 });
  await expect(pc.locator('[data-notification]').first()).toBeVisible();
  // Seen in the list: the phone's diary has no dot, the notification still unread.
  await expect.poll(seenAt, { timeout: 15_000 }).toBeGreaterThan(before);
  await phone.goto('/');
  await expect(phone.locator('[data-notifications-bell]').first()).toHaveAttribute(
    'aria-label',
    /1 unread/,
    { timeout: 90_000 },
  );
  await expect(diaryDot(phone)).toHaveCount(0);
});
