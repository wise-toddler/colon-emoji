import type { BrowserContext, Page } from '@playwright/test';
import {
  clickButton, expect, extensionId, makePng, note, ORIGIN, rows, test, thumbPainted,
} from './fixtures';

interface New {
  name: string;
  text?: string;
  png?: Buffer;
  file?: { name: string; mimeType: string; buffer: Buffer };
  tags?: string;
}

/** Opens the My emoji page in its own tab. */
async function myEmoji(context: BrowserContext): Promise<Page> {
  const p = await context.newPage();
  await p.goto(`chrome-extension://${extensionId(context)}/options.html`);
  return p;
}

/** Fills and submits the My emoji form; returns the status line it shows. */
async function add(p: Page, e: New): Promise<string> {
  await p.locator(`input[name=kind][value=${e.text === undefined ? 'image' : 'text'}]`).check();
  await p.locator('#name').fill(e.name);
  if (e.text !== undefined) await p.locator('#text').fill(e.text);
  const file = e.file ?? (e.png && { name: 'pic.png', mimeType: 'image/png', buffer: e.png });
  if (file) await p.locator('#file').setInputFiles(file);
  if (e.tags) await p.locator('#tags').fill(e.tags);
  await p.locator('#msg').evaluate((m) => (m.textContent = '')); // so the wait below sees this add's answer
  await p.locator('button[type=submit]').click();
  await expect(p.locator('#msg')).not.toBeEmpty();
  return p.locator('#msg').innerText();
}

/** Adds the usual pair: a :shrug text shortcut and a :partyparrot picture. */
async function addBoth(context: BrowserContext, page: Page): Promise<void> {
  const p = await myEmoji(context);
  expect(await add(p, { name: 'shrug', text: '¯\\_(ツ)_/¯' })).toBe('Added :shrug:');
  expect(await add(p, { name: ':PartyParrot:', png: await makePng(page), tags: 'dance' })).toBe('Added :partyparrot:');
  await expect(p.locator('#list li')).toHaveCount(2);
  await p.close();
}

test.beforeEach(async ({ page }) => {
  await page.goto(`${ORIGIN}/`);
});

test('a text shortcut works in a plain input', async ({ context, page }) => {
  await addBoth(context, page);
  await page.locator('#inp').pressSequentially('meh :shr');
  await expect.poll(async () => (await rows(page))?.[0]).toBe('¯\\_(ツ)_/¯ :shrug:');
  await page.keyboard.press('Enter');
  await expect(page.locator('#inp')).toHaveValue('meh ¯\\_(ツ)_/¯');
});

test('pictures are not offered in plain inputs', async ({ context, page }) => {
  await addBoth(context, page);
  await page.locator('#inp').pressSequentially('look :partyp');
  await page.waitForTimeout(300);
  expect(await rows(page)).toBeNull();
});

test('a chat that attaches the picture gets the file, and the :name text goes', async ({ context, page }) => {
  await addBoth(context, page);
  await page.locator('#attach').click();
  await page.keyboard.type('look :partyp');
  await expect.poll(async () => (await rows(page))?.[0]).toBe(':partyparrot:');
  expect(await thumbPainted(page, 0)).toBe(true);
  await page.keyboard.press('Enter');
  await expect(page.locator('#attach')).toHaveAttribute('data-got', 'partyparrot.png image/png true');
  await expect(page.locator('#attach')).toHaveText('look ');
});

test('an editor that inlines pasted pictures gets one over the token', async ({ context, page }) => {
  await addBoth(context, page);
  await page.locator('#inline').click();
  await page.keyboard.type('look :partyp');
  await expect.poll(() => rows(page)).not.toBeNull();
  await page.keyboard.press('Tab');
  await expect(page.locator('#inline img')).toHaveAttribute('alt', 'partyparrot.png');
  await expect(page.locator('#inline')).toHaveText('look ');
});

test('an editor that takes the paste without cancelling it still loses the token, once', async ({ context, page }) => {
  await addBoth(context, page);
  await page.locator('#looseimg').click();
  await page.keyboard.type('look :partyp');
  await expect.poll(() => rows(page)).not.toBeNull();
  await page.keyboard.press('Enter');
  await expect(page.locator('#looseimg img')).toHaveCount(1);
  await expect(page.locator('#looseimg')).toHaveText('look ');
});

test("where nothing takes a pasted picture, the token stays and a note says so", async ({ context, page }) => {
  await addBoth(context, page);
  await page.locator('#ce').click();
  await page.keyboard.type('look :partyp');
  await expect.poll(() => rows(page)).not.toBeNull();
  await page.keyboard.press('Enter');
  await expect.poll(() => note(page)).toBe("Image emoji can't go in here");
  await expect(page.locator('#ce')).toHaveText('look :partyp');
  await page.keyboard.type('x'); // the caret is after the token
  await expect(page.locator('#ce')).toHaveText('look :partypx');
});

test('thumbnails show even where the page CSP blocks images', async ({ context, page }) => {
  await addBoth(context, page);
  await page.goto(`${ORIGIN}/csp`);
  await page.locator('#ce').click();
  await page.keyboard.type(':partyp');
  await expect.poll(() => rows(page)).not.toBeNull();
  await expect.poll(() => thumbPainted(page, 0)).toBe(true);
});

test('the ⚙ in the list opens My emoji', async ({ context, page }) => {
  await page.locator('#inp').pressSequentially(':fir');
  await expect.poll(() => rows(page)).not.toBeNull();
  const opened = context.waitForEvent('page');
  await clickButton(page, 'My emoji');
  await expect.poll(async () => (await opened).url()).toContain('/options.html');
  await expect(page.locator('#inp')).toBeFocused();
});

test('My emoji refuses bad names, duplicates, SVG and big GIFs', async ({ context, page }) => {
  const p = await myEmoji(context);
  expect(await add(p, { name: 'a', text: 'x' })).toContain('2–32 characters');
  expect(await add(p, { name: 'shrug', text: 'meh' })).toBe('Added :shrug:');
  expect(await add(p, { name: 'shrug', text: 'again' })).toContain('already exists');
  const svg = { name: 'x.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>') };
  expect(await add(p, { name: 'vector', file: svg })).toBe('Use a PNG, GIF, WebP or JPG picture');
  const gif = { name: 'big.gif', mimeType: 'image/gif', buffer: Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(300 * 1024)]) };
  expect(await add(p, { name: 'huge', file: gif })).toContain('256 KB');
  const junk = { name: 'fake.png', mimeType: 'image/png', buffer: Buffer.from('not a png') };
  expect(await add(p, { name: 'fake', file: junk })).toContain("isn't a picture");
  await expect(p.locator('#list li')).toHaveCount(1);
  void page;
});

test('export, delete everything, import: all back, pictures working', async ({ context, page }) => {
  await addBoth(context, page);
  const p = await myEmoji(context);
  const download = p.waitForEvent('download');
  await p.locator('#export').click();
  const file = await (await download).path();
  for (const name of ['shrug', 'partyparrot']) {
    const del = p.locator(`#list li[data-name=${name}] button`);
    await del.click();
    await expect(del).toHaveText('Sure?');
    await del.click();
  }
  await expect(p.locator('#list li')).toHaveCount(0);
  await p.locator('#import').setInputFiles(file);
  await expect(p.locator('#backup-msg')).toHaveText('Imported 2');
  await expect(p.locator('#list li')).toHaveCount(2);
  await page.locator('#attach').click();
  await page.keyboard.type(':partyp');
  await expect.poll(async () => (await rows(page))?.[0]).toBe(':partyparrot:');
  await page.keyboard.press('Enter');
  await expect(page.locator('#attach')).toHaveAttribute('data-got', 'partyparrot.png image/png true');
});

test('the form shows the picture field or the text field, never both', async ({ context }) => {
  const p = await myEmoji(context);
  await expect(p.locator('#image-row')).toBeVisible();
  await expect(p.locator('#text-row')).toBeHidden();
  await p.locator('input[name=kind][value=text]').check();
  await expect(p.locator('#text-row')).toBeVisible();
  await expect(p.locator('#image-row')).toBeHidden();
});

test('a picture that lost its image says so (the token stays)', async ({ context, page }) => {
  await addBoth(context, page);
  const p = await myEmoji(context);
  await p.evaluate(() => {
    const { chrome } = globalThis as unknown as { chrome: { storage: { local: { remove(k: string): Promise<void> } } } };
    return chrome.storage.local.remove('img:partyparrot');
  });
  await page.locator('#attach').click();
  await page.keyboard.type('look :partyp');
  await expect.poll(() => rows(page)).not.toBeNull();
  await page.keyboard.press('Enter');
  await expect.poll(() => note(page)).toBe(':partyparrot: is missing its picture: add it again in My emoji');
  await expect(page.locator('#attach')).toHaveText('look :partyp');
});

test('an emoji added a moment ago is in the list at once (no stale index)', async ({ context, page }) => {
  const p = await myEmoji(context);
  for (let i = 0; i < 5; i++) {
    expect(await add(p, { name: `fresh_${i}x`, text: `fresh ${i}` })).toBe(`Added :fresh_${i}x:`);
    await page.locator('#inp').fill('');
    await page.locator('#inp').pressSequentially(`:fresh_${i}`);
    await expect.poll(async () => (await rows(page))?.[0], { timeout: 2000 }).toBe(`fresh ${i} :fresh_${i}x:`);
  }
});
