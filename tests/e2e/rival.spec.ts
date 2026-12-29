// A site's own emoji list (X's composer): ours stays out while it shows, and comes back where it finds nothing.
import type { Page } from '@playwright/test';
import { expect, listsShowing, ORIGIN, rows, test } from './fixtures';

/** Adds `text` to a text box and presses Enter in the same task, before any answer for the new word can come. */
async function typeThenEnter(page: Page, sel: string, text: string): Promise<void> {
  await page.locator(sel).evaluate((el: HTMLInputElement | HTMLTextAreaElement, t) => {
    el.value += t;
    el.setSelectionRange(el.value.length, el.value.length);
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: t }));
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  }, text);
}

test.beforeEach(async ({ page }) => {
  await page.goto(`${ORIGIN}/`);
});

test("no flash of ours while the site's own emoji list opens", async ({ page }) => {
  await page.locator('#xta').pressSequentially(':fir');
  const seen: number[] = [];
  for (let i = 0; i < 15; i++) {
    seen.push(await listsShowing(page));
    await page.waitForTimeout(20);
  }
  expect(seen.every((n) => n === 0)).toBe(true);
  await expect(page.locator('#xlist')).toBeVisible();
});

test('where the site finds nothing, ours shows', async ({ page }) => {
  await page.locator('#xta').pressSequentially(':joy');
  await expect.poll(async () => (await rows(page))?.[0]).toBe('😂 :joy:');
});

test("ours closes when the site's list opens later in the word", async ({ page }) => {
  await page.locator('#xta').pressSequentially(':pi');
  await expect.poll(() => rows(page)).not.toBeNull();
  await page.keyboard.type('n');
  await expect.poll(() => rows(page)).toBeNull();
  await expect(page.locator('#xlist')).toBeVisible();
});

test("if the site's list comes up without a keystroke, the next Enter is the site's", async ({ page }) => {
  await page.locator('#xta').pressSequentially(':pi');
  await expect.poll(() => rows(page)).not.toBeNull();
  // The field already points at the list (aria-controls set while it's hidden); then the site just un-hides it:
  // no attribute changes on the field, so only the check at keydown can see it.
  await page.locator('#xta').evaluate((el) => el.setAttribute('aria-controls', 'xlist'));
  await page.waitForTimeout(50);
  await page.evaluate(() => {
    const list = document.getElementById('xlist')!;
    list.innerHTML = '<div role="option">🩷 :pink_heart:</div>';
    list.hidden = false;
  });
  await page.keyboard.press('Enter');
  await expect(page.locator('#xta')).toHaveValue('🩷');
  expect(await rows(page)).toBeNull();
});

test("stepping aside is not a dismiss: when the site's list goes, ours comes back", async ({ page }) => {
  await page.locator('#xta').pressSequentially(':fir');
  await expect(page.locator('#xlist')).toBeVisible();
  await page.keyboard.press('Backspace'); // ":fi": the site has nothing for it
  await expect.poll(() => rows(page)).not.toBeNull();
});

test('a site list without emoji (search suggestions) changes nothing', async ({ page }) => {
  await page.locator('#sugg').pressSequentially(':fir');
  await expect.poll(async () => (await rows(page))?.[0]).toBe('🔥 :fire:');
});

test("a site list that comes up late, with ours showing and no keystroke, closes ours", async ({ page }) => {
  await page.locator('#xta').pressSequentially(':pi');
  await expect.poll(() => rows(page)).not.toBeNull();
  await page.evaluate(() => (window as unknown as { xopen(t: string[]): void }).xopen(['🩷 :pink_heart:']));
  await expect.poll(() => rows(page), { timeout: 500 }).toBeNull();
  await expect(page.locator('#xlist')).toBeVisible();
});

test('an editor with no aria-autocomplete whose own list opens late: ours steps aside then', async ({ page }) => {
  await page.locator('#lexx').click();
  await page.keyboard.type(':fir');
  await expect(page.locator('#lexlist')).toBeVisible();
  await expect.poll(() => rows(page), { timeout: 500 }).toBeNull();
});

for (const [sel, first, rest, want] of [
  ['#inp', ':jo', 'y', '😂'], ['#sugg', ':jo', 'y', '😂'], ['#xta', ':jo', 'y', '😂'], ['#chat', 'hi :fi', 're', 'hi 🔥'],
] as const) {
  test(`Enter right after the last letters picks the newer word's first hit, whole (${sel})`, async ({ page }) => {
    await page.locator(sel).pressSequentially(first);
    await expect.poll(() => rows(page)).not.toBeNull();
    await typeThenEnter(page, sel, rest);
    await expect(page.locator(sel)).toHaveValue(want);
    if (sel === '#chat') await expect(page.locator('#sent')).toHaveText('');
  });
}

test("a held Enter takes the newer word's own top hit (:smi then rk → 😏)", async ({ page }) => {
  await page.locator('#inp').pressSequentially(':smi');
  await expect.poll(() => rows(page)).not.toBeNull();
  expect((await rows(page))?.[0]).not.toContain('😏'); // ":smi" has another top hit
  await typeThenEnter(page, '#inp', 'rk');
  await expect(page.locator('#inp')).toHaveValue('😏');
});

test('a held Enter with no hit for the newer word leaves the text as typed', async ({ page }) => {
  await page.locator('#inp').pressSequentially(':jo');
  await expect.poll(() => rows(page)).not.toBeNull();
  await typeThenEnter(page, '#inp', 'zzz');
  await page.waitForTimeout(300);
  await expect(page.locator('#inp')).toHaveValue(':jozzz');
  expect(await rows(page)).toBeNull();
});

test("a held Enter is dropped when the site's own list is up by then", async ({ page }) => {
  await page.locator('#xta').pressSequentially(':fi');
  await expect.poll(() => rows(page)).not.toBeNull();
  await typeThenEnter(page, '#xta', 'r'); // X opens its list for ":fir" 30 ms later
  await expect(page.locator('#xlist')).toBeVisible();
  await page.waitForTimeout(200);
  await expect(page.locator('#xta')).toHaveValue(':fir');
  expect(await rows(page)).toBeNull();
});
