import { config } from 'dotenv';
import { expect, test, type Page } from '@playwright/test';

import { asAdmin, asUser } from '../tests/as-user';
import { groupPagePath } from '@/lib/routes';

config({ path: '.env.local', quiet: true });

/**
 * Replying to words in a note (H83): select words, Reply, and the reply is
 * an ordinary reply under the block with "from" and the words above it; the
 * words are marked in the note; the "from" brings them back into view, and
 * a tap on the mark opens the replies under them. Two throwaway people in
 * one group, against the local stack; both are removed after.
 */
const admin = asAdmin();

const NOTE = 'We walked down to the water before the rain. The tide was out, the sand still warm.';
const WORDS = 'The tide was out';

let ana = { id: '', email: '' };
let ben = { id: '', email: '' };
let group = '';
let record = '';
let note = '';

async function person(name: string): Promise<{ id: string; email: string }> {
  const email = `quote-${name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@during.today`;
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

async function signIn(page: Page, baseURL: string, email: string): Promise<void> {
  const ref = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname.split('.')[0];
  const value = await sessionCookie(email);
  await page.context().addCookies([{ name: `sb-${ref}-auth-token`, value, url: baseURL }]);
}

/** Selects `words` in the note as a hand would, by the text's own nodes. */
async function selectWords(page: Page, words: string): Promise<void> {
  await page.evaluate((words) => {
    const body = document.querySelector<HTMLElement>('[data-block-body]')!;
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const at = node.textContent!.indexOf(words);
      if (at === -1) continue;
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + words.length);
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      return;
    }
    throw new Error(`"${words}" is not in the note`);
  }, words);
}

test.beforeAll(async () => {
  test.setTimeout(60_000);
  ana = await person('Ana');
  ben = await person('Ben');
  group = ok(
    await asUser(ana.id).rpc('create_group', {
      p_name: 'Quotes',
      p_kind: null as unknown as 'friends',
      p_categories: [{ name: 'Walks', icon: '🌊', my_category_id: null }],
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
  record = crypto.randomUUID();
  ok(
    await asUser(ana.id).rpc('create_own_group_page', {
      p_id: record,
      p_group: group,
      p_group_category: category,
      p_title: 'Low tide',
    }),
  );
  note = ok(
    await asUser(ana.id)
      .from('notes')
      .insert({ author_id: ana.id, body: NOTE, page_id: record })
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

test.describe.configure({ mode: 'serial' });

test('a reply to selected words carries them, marks them, and finds them again', async ({
  page,
  baseURL,
}, info) => {
  test.setTimeout(180_000);
  const body = `${info.project.name}: low tide is the best`;
  await signIn(page, baseURL!, ben.email);
  await page.goto(groupPagePath(group, record));
  const note = page.locator('[data-block-body]:visible').first();
  await expect(note).toContainText(WORDS, { timeout: 90_000 });

  // Words selected: a Reply under them, which opens the field on a card at
  // the words, not at the foot of the page: nothing scrolls.
  // Selected again until the page has hydrated and listens.
  const chip = page.locator('[data-quote-reply]');
  await expect(async () => {
    await selectWords(page, WORDS);
    await expect(chip).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  const scrolled = () =>
    page.evaluate(() => document.querySelector('[data-sheet-body]')?.scrollTop ?? window.scrollY);
  const before = await scrolled();
  await chip.click();
  const card = page.locator('[data-quote-replies][data-writing]');
  await expect(card).toBeVisible();
  const field = card.locator('[data-quote-field]');
  await expect(field.getByRole('textbox')).toBeFocused();
  // The words being replied to are marked while the reply is written.
  await expect(note.locator('mark[data-quote-ids~="pending"]')).toHaveText(WORDS);
  expect(await scrolled()).toBe(before);
  // A popover just under the words, on a phone and a wide screen alike.
  const under = await card.evaluate((el) => {
    const words = document
      .querySelector('mark[data-quote-ids~="pending"]')!
      .getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return r.top >= words.bottom - 1 && r.top <= words.bottom + 24 && r.right <= innerWidth;
  });
  expect(under).toBe(true);
  await field.getByRole('textbox').fill(body);
  await field.getByRole('textbox').press('Enter');
  // Sent: the card stays at the words, now holding the reply.
  await expect(page.locator('[data-quote-replies]:not([data-writing])')).toContainText(body);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-quote-replies]')).toHaveCount(0);

  // An ordinary reply under the block, its words above it.
  const reply = page.locator('[data-reply]', { hasText: body });
  await expect(reply).toBeVisible();
  await expect(reply.locator('[data-quote-from]')).toContainText(WORDS);
  // The words, marked in the note: there at once, and still after a reload.
  const mark = note.locator('mark[data-quote-ids]');
  await expect(mark).toHaveText(WORDS);
  await page.reload();
  await expect(page.locator('[data-block-body]:visible mark[data-quote-ids]')).toHaveText(WORDS, {
    timeout: 90_000,
  });

  // "from" brings the words back into view, lit.
  await page
    .locator('[data-block-body]:visible')
    .first()
    .evaluate((el) => {
      el.closest('[data-sheet-body]')?.scrollBy(0, 10_000);
      window.scrollBy(0, 10_000);
    });
  await page.locator('[data-reply]', { hasText: body }).locator('[data-quote-from]').click();
  const marked = page.locator('[data-block-body]:visible mark[data-quote-ids]');
  await expect(marked).toBeInViewport();
  await expect(marked).toHaveAttribute('data-flash', '');

  // A tap on the mark: its replies under the words, no trip down the page.
  await marked.click();
  const popover = page.locator('[data-quote-replies]');
  await expect(popover).toBeVisible();
  await expect(popover).toContainText(body);
  await expect(popover.locator('[data-quote-from]')).toHaveCount(0);
  const placed = await popover.evaluate((card) => {
    const words = document
      .querySelector('[data-block-body] mark[data-quote-ids]')!
      .getBoundingClientRect();
    const r = card.getBoundingClientRect();
    return r.top >= words.bottom - 1 && r.right <= innerWidth;
  });
  expect(placed).toBe(true);
  await page.keyboard.press('Escape');
  await expect(popover).toHaveCount(0);
  // The page itself is still open: the Escape was the card's.
  await expect(page.locator('[data-page-view]:visible').first()).toBeVisible();
});

test('words selected in my own note quote, without opening the editor', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(120_000);
  // Ben's reply to other words of hers, for the mark below.
  ok(
    await asUser(ben.id).rpc('add_quoted_reply', {
      p_note: note,
      p_body: 'before the rain, always',
      p_id: crypto.randomUUID(),
      p_group: group,
      p_quote: 'before the rain',
      p_quote_at: 28,
    }),
  );
  await signIn(page, baseURL!, ana.email);
  await page.goto(groupPagePath(group, record));
  const body = page.locator('[data-block-body]:visible').first();
  await expect(body).toContainText('the sand still warm', { timeout: 90_000 });

  // Selected by dragging across the words, as a hand does: again until the
  // page has hydrated and settled under the pointer.
  const drag = async () => {
    const box = await body.evaluate((el) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const at = node.textContent!.indexOf('sand still');
        if (at === -1) continue;
        const range = document.createRange();
        range.setStart(node, at);
        range.setEnd(node, at + 'sand still'.length);
        const r = range.getBoundingClientRect();
        return { x: r.left + 1, y: r.top + r.height / 2, x2: r.right - 1 };
      }
      return null;
    });
    expect(box).not.toBeNull();
    await page.mouse.move(box!.x, box!.y);
    await page.mouse.down();
    await page.mouse.move(box!.x2, box!.y, { steps: 8 });
    await page.mouse.up();
  };
  await expect(async () => {
    await drag();
    expect(await page.evaluate(() => window.getSelection()?.toString())).toBe('sand still');
    await expect(page.locator('[data-quote-reply]')).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });

  // Not the editor: the words are still read, and a Reply waits under them.
  await expect(page.locator('[data-quote-reply]')).toBeVisible();
  await expect(page.getByLabel('Edit this block')).toBeVisible();
  // A tap on Ben's marked words opens their replies, not the editor.
  await page
    .locator('[data-block-body]:visible mark[data-quote-ids]', { hasText: 'before the rain' })
    .click();
  await expect(page.locator('[data-quote-replies]')).toContainText('before the rain, always');
  await expect(page.locator('[data-block-editor]')).toHaveCount(0);
});
