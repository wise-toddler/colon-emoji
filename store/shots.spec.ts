// Store images, made from our own demo page with the real (store) build: npm run store:shots → store/images/.
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { BrowserContext, Page } from '@playwright/test';
import { expect, extensionId, rowCentre, rows, test } from '../tests/e2e/fixtures';

const OUT = path.resolve(import.meta.dirname, 'images');
const DEMO = readFileSync(path.resolve(import.meta.dirname, 'demo.html'), 'utf8');
const ICON = `data:image/png;base64,${readFileSync(path.resolve(import.meta.dirname, '../public/icon/128.png')).toString('base64')}`;
const SIZE = { width: 1280, height: 800 };
mkdirSync(OUT, { recursive: true });

test.beforeEach(async ({ context, page }) => {
  await context.route('http://shots.test/**', (r) => r.fulfill({ contentType: 'text/html', body: DEMO }));
  await page.setViewportSize(SIZE);
});

/** Opens the demo with a caption (`*word*` is shown in the accent colour). */
async function scene(page: Page, title: string, sub: string, dark = false): Promise<void> {
  await page.emulateMedia({ colorScheme: dark ? 'dark' : 'light' });
  await page.goto('http://shots.test/');
  await page.evaluate(
    ([t, s, icon, d]) => {
      document.getElementById('title')!.innerHTML = t.replace(/\*(.+?)\*/g, '<em>$1</em>');
      document.getElementById('sub')!.textContent = s;
      (document.getElementById('icon') as HTMLImageElement).src = icon;
      document.body.classList.toggle('dark', d);
    },
    [title, sub, ICON, dark] as const,
  );
}

/** Types into the demo composer and waits for the list. */
async function typeInBox(page: Page, text: string): Promise<void> {
  await page.locator('#box').click();
  await page.keyboard.type(text, { delay: 20 });
  await expect.poll(() => rows(page)).not.toBeNull();
  await page.waitForTimeout(150);
}

/** A small original picture for a custom emoji (drawn shapes, no emoji glyphs). */
async function picture(page: Page, kind: 'party' | 'rocket'): Promise<Buffer> {
  const url = await page.evaluate((k) => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!;
    const g = x.createLinearGradient(0, 0, 128, 128);
    g.addColorStop(0, k === 'party' ? '#ff8a3d' : '#3dd6c4');
    g.addColorStop(1, k === 'party' ? '#e2479b' : '#4a6cf7');
    x.fillStyle = g;
    x.beginPath();
    x.roundRect(8, 8, 112, 112, 30);
    x.fill();
    x.fillStyle = '#fff';
    if (k === 'party') {
      const stars: [number, number, number][] = [[44, 50, 13], [84, 42, 9], [70, 84, 15]];
      for (const [cx, cy, r] of stars) {
        x.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = (Math.PI / 5) * i - Math.PI / 2;
          const rr = i % 2 ? r / 2.2 : r;
          x.lineTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a));
        }
        x.fill();
      }
    } else {
      x.beginPath();
      x.moveTo(64, 26);
      x.lineTo(92, 70);
      x.lineTo(74, 70);
      x.lineTo(74, 100);
      x.lineTo(54, 100);
      x.lineTo(54, 70);
      x.lineTo(36, 70);
      x.fill();
    }
    return c.toDataURL('image/png');
  }, kind);
  return Buffer.from(url.split(',')[1]!, 'base64');
}

/** Adds the demo's own emoji through the My emoji page. */
async function addOwn(context: BrowserContext, page: Page): Promise<Page> {
  const p = await context.newPage();
  await p.goto(`chrome-extension://${extensionId(context)}/options.html`);
  const add = async (name: string, what: { text?: string; png?: Buffer }, tags = '') => {
    await p.locator(`input[name=kind][value=${what.text ? 'text' : 'image'}]`).check();
    await p.locator('#name').fill(name);
    if (what.text) await p.locator('#text').fill(what.text);
    if (what.png) await p.locator('#file').setInputFiles({ name: `${name}.png`, mimeType: 'image/png', buffer: what.png });
    await p.locator('#tags').fill(tags);
    await p.locator('#msg').evaluate((m) => (m.textContent = ''));
    await p.locator('button[type=submit]').click();
    await expect(p.locator('#msg')).toContainText('Added');
  };
  await add('team_party', { png: await picture(page, 'party') }, 'celebrate');
  await add('team_ship_it', { png: await picture(page, 'rocket') }, 'launch');
  await add('team_lgtm', { text: '✅ LGTM, ship it' });
  await add('team_sign_off', { text: '— The Launch Crew' });
  return p;
}

test('1 suggest', async ({ page }) => {
  await scene(page, 'Type <em>:</em> and a word. Pick an emoji.', 'In any text box, on any site. ↑ ↓ to move, Enter to pick.');
  await typeInBox(page, 'Love this, team :heart');
  await page.screenshot({ path: `${OUT}/1-suggest.png` });
});

test('2 your own', async ({ context, page }) => {
  await (await addOwn(context, page)).close();
  await scene(page, 'Add *your own* emoji', 'Pictures and text shortcuts, ready with a :name.');
  await typeInBox(page, 'Great work everyone :team');
  await page.screenshot({ path: `${OUT}/2-your-own.png` });
});

test('3 pins', async ({ context, page }) => {
  // 😂 was pinned earlier (from its ☆ on another day): it leads whenever it matches.
  const p = await context.newPage();
  await p.goto(`chrome-extension://${extensionId(context)}/options.html`);
  await p.evaluate(() => (globalThis as unknown as { chrome: { storage: { local: { set(v: object): Promise<void> } } } }).chrome.storage.local.set({ pins: ['😂'] }));
  await p.close();
  await scene(page, 'Pin favorites. Your usual ones come *first*.', 'Tap ☆ on a row to keep it at the top. Counts stay on your device.');
  await typeInBox(page, 'That demo though :lau');
  await expect.poll(async () => (await rows(page))?.[0]).toBe('😂 :joy:');
  const { x, y } = await rowCentre(page, 2);
  await page.mouse.move(x - 4, y);
  await page.mouse.move(x, y);
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${OUT}/3-pins.png` });
});

test('4 my emoji', async ({ context, page }) => {
  const p = await addOwn(context, page);
  await p.setViewportSize({ width: 760, height: 900 });
  await p.reload();
  await expect(p.locator('#list li')).toHaveCount(4);
  const shot = `data:image/png;base64,${(await p.screenshot({ clip: { x: 0, y: 0, width: 760, height: 720 } })).toString('base64')}`;
  await p.close();
  await scene(page, 'Everything stays *on your device*', 'Your emoji live in this browser. Export a backup, import it anywhere.');
  await page.evaluate((src) => {
    document.getElementById('stage')!.innerHTML = `<img class="shot" src="${src}" alt="">`;
  }, shot);
  await page.screenshot({ path: `${OUT}/4-my-emoji.png` });
});

test('5 dark', async ({ page }) => {
  await scene(page, 'Light or dark, *keyboard first*', 'Esc or × closes it for that word. Sites with their own emoji list keep theirs.', true);
  await typeInBox(page, 'Morning team :sun');
  await page.screenshot({ path: `${OUT}/5-dark.png` });
});

test('tiles and logo', async ({ page }) => {
  const tile = (w: number, h: number, big: boolean) => `<!doctype html><meta charset="utf-8"><body style="margin:0;width:${w}px;height:${h}px;
    display:flex;align-items:center;gap:${big ? 48 : 22}px;padding:0 ${big ? 110 : 34}px;box-sizing:border-box;
    background:linear-gradient(160deg,#1c1f26,#2b303b);font-family:system-ui,-apple-system,'Segoe UI',sans-serif;color:#fff">
    <img src="${ICON}" style="width:${big ? 220 : 110}px;height:${big ? 220 : 110}px">
    <div><div style="font-size:${big ? 76 : 38}px;font-weight:700;letter-spacing:-0.5px">Colon Emoji</div>
    <div style="font-size:${big ? 34 : 18}px;color:#b9c0cc;margin-top:${big ? 14 : 6}px">Type <b style="color:#e8a10c">:</b> and a word.<br>
    Pick an emoji.</div></div></body>`;
  await page.setViewportSize({ width: 440, height: 280 });
  await page.setContent(tile(440, 280, false));
  await page.screenshot({ path: `${OUT}/tile-440x280.png` });
  await page.setViewportSize({ width: 1400, height: 560 });
  await page.setContent(tile(1400, 560, true));
  await page.screenshot({ path: `${OUT}/marquee-1400x560.png` });
});
