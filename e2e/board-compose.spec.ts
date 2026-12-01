import { config } from 'dotenv';
import { expect, test, type Page } from '@playwright/test';

import { asAdmin } from '../tests/as-user';

config({ path: '.env.local', quiet: true });

/**
 * A day's empty water on the calendar starts a page on that day (H84): the
 * phone's compose sheet, or the wide screen's draft card on the stack, its
 * date the day tapped. And on a touch screen the composer's date is the
 * native field itself, since iOS opens no date picker from script. One
 * throwaway person against the local stack, removed after.
 */
const admin = asAdmin();
let person = { id: '', email: '' };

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

async function signIn(page: Page, baseURL: string): Promise<void> {
  const ref = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname.split('.')[0];
  const value = await sessionCookie(person.email);
  await page.context().addCookies([{ name: `sb-${ref}-auth-token`, value, url: baseURL }]);
}

test.beforeAll(async () => {
  const email = `board-compose-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@during.today`;
  const made = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (made.error) throw made.error;
  person = { id: made.data.user.id, email };
  await admin
    .from('profiles')
    .insert({ id: person.id, display_name: 'Cal', timezone: 'America/Vancouver' });
  await admin.from('my_categories').insert({ user_id: person.id, name: 'Day', icon: '🌊' });
});

test.afterAll(async () => {
  if (!person.id) return;
  await admin.from('ripples').delete().eq('author_id', person.id);
  await admin.from('splashes').delete().eq('owner_id', person.id);
  await admin.auth.admin.deleteUser(person.id);
});

/** A day in view, and a point in its column's empty water under the header. */
async function emptyDay(page: Page): Promise<{ day: string; x: number; y: number }> {
  const found = await page.evaluate(() => {
    for (const head of document.querySelectorAll<HTMLElement>('[data-board-header]')) {
      const r = head.getBoundingClientRect();
      if (r.width === 0 || r.right > innerWidth || r.left < 0) continue;
      const x = r.left + r.width / 2;
      const y = r.bottom + 60;
      const hit = document.elementFromPoint(x, y);
      if (!hit?.closest('[data-board-bleed]')) continue;
      if (hit.closest('[data-board-piece], [data-board-tape], button, a')) continue;
      return { day: head.dataset.boardHeader!, x, y };
    }
    return null;
  });
  expect(found, 'an empty day in view').not.toBeNull();
  return found!;
}

test('a tap on a day’s empty water starts a page on that day', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  await signIn(page, baseURL!);
  await page.goto('/');
  await expect(page.locator('[data-board-cell]').first()).toBeAttached({ timeout: 90_000 });

  // Again until the page has hydrated, laid the board out and listens.
  const date = page.locator('input[type="date"][aria-label="Date"]').first();
  let day = '';
  await expect(async () => {
    const at = await emptyDay(page);
    day = at.day;
    // With a mouse, the water says it can be tapped.
    const cursor = await page.evaluate(
      ({ x, y }) => getComputedStyle(document.elementFromPoint(x, y)!).cursor,
      at,
    );
    expect(cursor).toBe('pointer');
    await page.mouse.click(at.x, at.y);
    await expect(date).toBeAttached({ timeout: 1_000 });
  }).toPass({ timeout: 60_000 });
  await expect(date).toHaveValue(day);
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('the composer’s date takes the tap itself, and changes', async ({ page, baseURL }, info) => {
    test.skip(info.project.name !== 'phone', 'one run is enough');
    test.setTimeout(120_000);
    await signIn(page, baseURL!);
    await page.goto('/');
    await expect(page.locator('[data-board-cell]').first()).toBeAttached({ timeout: 90_000 });
    const sheet = page.locator('[data-compose-sheet]');
    let day = '';
    await expect(async () => {
      const at = await emptyDay(page);
      day = at.day;
      await page.touchscreen.tap(at.x, at.y);
      await expect(sheet).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 60_000 });

    // Under the date's words is the native field, so the tap opens its own picker.
    const words = sheet.locator('[data-draft-date]');
    const under = await words.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return hit instanceof HTMLInputElement ? hit.type : hit?.tagName;
    });
    expect(under).toBe('date');
    const addEnd = sheet.locator('[data-draft-add-end]');
    const underEnd = await addEnd.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return hit instanceof HTMLInputElement ? hit.getAttribute('aria-label') : hit?.tagName;
    });
    expect(underEnd).toBe('End date');

    // A day picked there is the post's date.
    const field = sheet.locator('input[type="date"][aria-label="Date"]');
    await expect(field).toHaveValue(day);
    const next = new Date(`${day}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    const picked = next.toISOString().slice(0, 10);
    await field.fill(picked);
    await expect(field).toHaveValue(picked);
    await expect(words).toContainText(String(Number(picked.slice(8))));
  });
});
