// Your usual emoji first (among equal matches), pins first whenever they match; counts stay on this device.
import type { BrowserContext, Page } from '@playwright/test';
import { clickNodeByLabel, expect, extensionId, ORIGIN, rows, test } from './fixtures';

/** Everything colon-emoji keeps, read in one of its own pages. */
async function stored(context: BrowserContext): Promise<Record<string, unknown>> {
  const p = await context.newPage();
  await p.goto(`chrome-extension://${extensionId(context)}/options.html`);
  const all = await p.evaluate(() => (globalThis as unknown as { chrome: { storage: { local: { get(k: null): Promise<Record<string, unknown>> } } } }).chrome.storage.local.get(null));
  await p.close();
  return all;
}

/** Types ":query" in #inp (fresh), moves down to the row starting with `emoji`, and picks it with Enter. */
async function pickRow(page: Page, query: string, emoji: string): Promise<void> {
  const inp = page.locator('#inp');
  await inp.fill('');
  await inp.pressSequentially(`:${query}`);
  await expect.poll(() => rows(page)).not.toBeNull();
  const at = (await rows(page))!.findIndex((r) => r.startsWith(`${emoji} `));
  expect(at, `${emoji} in the list`).toBeGreaterThanOrEqual(0);
  for (let i = 0; i < at; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(inp).toHaveValue(emoji);
}

/** The first row for ":query" in a fresh #inp. */
async function firstFor(page: Page, query: string): Promise<string | undefined> {
  const inp = page.locator('#inp');
  await inp.fill('');
  await inp.pressSequentially(`:${query}`);
  await expect.poll(() => rows(page)).not.toBeNull();
  return (await rows(page))?.[0];
}

test.beforeEach(async ({ page }) => {
  await page.goto(`${ORIGIN}/`);
});

test('your usual one comes first among equal matches; an exact name still wins', async ({ page }) => {
  expect(await firstFor(page, 'fir')).toBe('🔥 :fire:');
  await pickRow(page, 'fir', '🚒');
  await pickRow(page, 'fir', '🚒');
  await expect.poll(() => firstFor(page, 'fir')).toBe('🚒 :fire_engine:');
  expect(await firstFor(page, 'fire')).toBe('🔥 :fire:');
});

test('pinning from the list puts it first whenever it matches, without picking it', async ({ page }) => {
  await page.locator('#inp').pressSequentially(':fir');
  await expect.poll(() => rows(page)).not.toBeNull();
  await clickNodeByLabel(page, 'Pin :fire_extinguisher:');
  await expect.poll(async () => (await rows(page))?.[0]).toBe('🧯 :fire_extinguisher:');
  await expect(page.locator('#inp')).toHaveValue(':fir');
  expect(await firstFor(page, 'ext')).toBe('🧯 :fire_extinguisher:');
  await clickNodeByLabel(page, 'Unpin :fire_extinguisher:');
  await expect.poll(() => firstFor(page, 'fir')).toBe('🔥 :fire:'); // back where it was without the pin
});

test('with learning off, picks are not counted at all', async ({ context, page }) => {
  const p = await context.newPage();
  await p.goto(`chrome-extension://${extensionId(context)}/options.html`);
  await p.locator('#learn').uncheck();
  await page.bringToFront();
  await pickRow(page, 'fir', '🚒');
  await pickRow(page, 'fir', '🚒');
  await p.locator('#learn').check(); // back on: nothing from the time it was off may count
  await expect.poll(() => firstFor(page, 'fir')).toBe('🔥 :fire:');
  expect((await stored(context)).usage ?? {}).toEqual({});
});

test('Clear history forgets the counts and keeps the pins unless ticked', async ({ context, page }) => {
  await pickRow(page, 'fir', '🚒');
  await page.locator('#inp').fill('');
  await page.locator('#inp').pressSequentially(':fir');
  await expect.poll(() => rows(page)).not.toBeNull();
  await clickNodeByLabel(page, 'Pin :fire_extinguisher:');
  await expect.poll(async () => (await stored(context)).pins).toEqual(['🧯']);
  const p = await context.newPage();
  await p.goto(`chrome-extension://${extensionId(context)}/options.html`);
  await expect(p.locator('#pins li')).toHaveCount(1);
  await p.locator('#clear').click();
  await expect(p.locator('#picks-msg')).toHaveText('History cleared (pins kept)');
  let s = await stored(context);
  expect([s.usage, s.pins]).toEqual([{}, ['🧯']]);
  await p.locator('#clear-pins').check();
  await p.locator('#clear').click();
  await expect(p.locator('#picks-msg')).toHaveText('History and pins cleared');
  s = await stored(context);
  expect(s.pins).toEqual([]);
});

test('a pick that did not go in is not counted; only emoji and counts are stored', async ({ context, page }) => {
  const chat = page.locator('#chat');
  await chat.pressSequentially('hi :fir');
  await expect.poll(() => rows(page)).not.toBeNull();
  await chat.evaluate((el: HTMLTextAreaElement) => {
    el.setSelectionRange(0, 2); // the token is gone from the caret when Enter lands
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(200);
  expect((await stored(context)).usage ?? {}).toEqual({});
  await pickRow(page, 'fir', '🔥');
  const s = await stored(context);
  expect(Object.keys(s).sort()).toEqual(['usage']);
  expect(s.usage).toEqual({ '🔥': 1 });
});

test('a fully typed name still beats a pin: ":fire" + Enter is 🔥 with 🚒 pinned', async ({ page }) => {
  await page.locator('#inp').pressSequentially(':fir');
  await expect.poll(() => rows(page)).not.toBeNull();
  await clickNodeByLabel(page, 'Pin :fire_engine:');
  await expect.poll(async () => (await rows(page))?.[0]).toBe('🚒 :fire_engine:');
  await page.keyboard.type('e');
  await expect.poll(async () => (await rows(page))?.slice(0, 2)).toEqual(['🔥 :fire:', '🚒 :fire_engine:']);
  await page.keyboard.press('Enter');
  await expect(page.locator('#inp')).toHaveValue('🔥');
});
