import type { BrowserContext, Frame, Page } from '@playwright/test';
import { expect, extensionId, ORIGIN, rows, tabIdOf, test } from './fixtures';

/** The toolbar popup for `page`'s tab, opened as a page of its own. */
async function popupFor(context: BrowserContext, page: Page): Promise<Page> {
  const id = await tabIdOf(context, page);
  const p = await context.newPage();
  await p.goto(`chrome-extension://${extensionId(context)}/popup.html?tab=${id}`);
  return p;
}

/** Runs `type` and says whether a list showed in `where` (a page, or a cross-origin iframe's frame). */
async function listShows(where: Page | Frame, type: () => Promise<void>): Promise<boolean> {
  await type();
  await new Promise((r) => setTimeout(r, 300));
  return (await rows(where)) !== null;
}

test('the switch turns the list off for this site in an open tab, and back on, without a reload', async ({ context, page }) => {
  await page.goto(`${ORIGIN}/`);
  const p = await popupFor(context, page);
  await expect(p.locator('#host')).toHaveText('colon.test');
  await expect(p.locator('#on')).toBeChecked();
  await p.locator('.switch').click();
  await expect(p.locator('#on')).not.toBeChecked();
  expect(await listShows(page, () => page.locator('#inp').pressSequentially(':fir'))).toBe(false);
  await p.locator('.switch').click();
  await expect(p.locator('#on')).toBeChecked();
  await page.locator('#inp').fill('');
  expect(await listShows(page, () => page.locator('#inp').pressSequentially(':fir'))).toBe(true);
});

for (const [path, sel] of [['/frame', '#t'], ['/xframe', '#t']] as const) {
  test(`off for the site also covers its iframes (${path === '/frame' ? 'srcdoc' : 'cross-origin'})`, async ({ context, page }) => {
    await page.goto(`${ORIGIN}${path}`);
    const field = page.frameLocator('#f').locator(sel);
    await field.waitFor();
    const where = path === '/xframe' ? page.frame({ url: /other\.test/ })! : page;
    expect(await listShows(where, () => field.pressSequentially(':fir'))).toBe(true); // on by default
    await field.fill('');
    const p = await popupFor(context, page);
    await expect(p.locator('#host')).toHaveText('colon.test');
    await p.locator('.switch').click();
    await expect(p.locator('#on')).not.toBeChecked();
    expect(await listShows(where, () => field.pressSequentially(':fir'))).toBe(false);
  });
}

test('the popup says when colon-emoji does not run on the page', async ({ context, page }) => {
  await page.goto('about:blank');
  const p = await popupFor(context, page);
  await expect(p.locator('#na')).toBeVisible();
  await expect(p.locator('#site-row')).toBeHidden();
});

test('the popup opens My emoji', async ({ context, page }) => {
  await page.goto(`${ORIGIN}/`);
  const p = await popupFor(context, page);
  const opened = context.waitForEvent('page');
  await p.locator('#mine').click();
  await expect.poll(async () => (await opened).url()).toContain('/options.html');
});
