// A site's own emoji list (X's composer): ours stays out while it shows, and comes back where it finds nothing.
import { expect, listsShowing, ORIGIN, rows, test } from './fixtures';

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
  await page.evaluate(() => (window as unknown as { xopen(t: string[]): void }).xopen(['🩷 :pink_heart:']));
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
