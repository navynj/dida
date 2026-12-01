import { config } from 'dotenv';
import { expect, test, type Browser, type Page } from '@playwright/test';

import { asAdmin, asUser } from '../tests/as-user';
import { poolSplashPath } from '@/lib/routes';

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
let pool = '';
let record = '';
let ripple = '';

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
      p_ripple: ripple,
      p_body: body,
      p_id: crypto.randomUUID(),
      p_pool: pool,
    }),
  );
}

const unread = async () =>
  ok(
    await admin
      .from('notifications')
      .select('id')
      .eq('recipient_id', ana.id)
      .eq('splash_id', record)
      .is('read_at', null),
  ).length;

test.beforeAll(async () => {
  test.setTimeout(60_000);
  ana = await person('Ana');
  ben = await person('Ben');
  pool = ok(
    await asUser(ana.id).rpc('create_pool', {
      p_name: 'Seen',
      p_kind: null as unknown as 'friends',
      p_lanes: [{ name: 'Days', icon: '☀️', my_category_id: null }],
      p_include_history: false,
    }),
  )!;
  const lane = ok(
    await asUser(ana.id).from('pool_lanes').select('id').eq('pool_id', pool).single(),
  ).id;
  const token = ok(await asUser(ana.id).rpc('create_invite', { p_pool: pool }))![0].token;
  ok(
    await asUser(ben.id).rpc('join_pool', {
      p_token: token,
      p_links: [],
      p_include_history: false,
    }),
  );
  ok(
    await asUser(ana.id)
      .from('member_notification_prefs')
      .upsert({ pool_id: pool, user_id: ana.id, type: 'reply', value: 'on' }),
  );
  record = crypto.randomUUID();
  ok(
    await asUser(ana.id).rpc('create_own_pool_splash', {
      p_id: record,
      p_pool: pool,
      p_pool_lane: lane,
      p_title: 'Seen twice',
    }),
  );
  ripple = ok(
    await asUser(ana.id)
      .from('ripples')
      .insert({ author_id: ana.id, note: 'Ana wrote', splash_id: record })
      .select('id')
      .single(),
  ).id;
});

test.afterAll(async () => {
  if (pool) await admin.from('pools').delete().eq('id', pool);
  for (const id of [ana.id, ben.id].filter(Boolean)) {
    await admin.from('ripples').delete().eq('author_id', id);
    await admin.from('splashes').delete().eq('owner_id', id);
    await admin.auth.admin.deleteUser(id);
  }
});

/** When Ana last saw the record, as the server has it (ms; 0 never). */
const seenAt = async () => {
  const rows = ok(
    await admin.from('splash_seen').select('seen_at').eq('user_id', ana.id).eq('splash_id', record),
  );
  return rows.length ? Date.parse(rows[0].seen_at) : 0;
};

const diaryDot = (page: Page) =>
  page.locator(`[data-strip-pool="${pool}"] [data-unseen-dot]`).first();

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
  await pc.goto(poolSplashPath(pool, record));
  await expect(pc.locator('[data-splash-page]').first()).toContainText('Ana wrote', {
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
