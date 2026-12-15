// Playwright fixtures: a throwaway Chromium profile with the built extension, local fixture pages, and a reader for
// the popup (it lives in a closed shadow root, which only CDP's pierce can see).
import { test as base, chromium, type BrowserContext, type CDPSession, type Page } from '@playwright/test';
import path from 'node:path';

const EXT = path.resolve(import.meta.dirname, '../../.output/chrome-mv3');
export const ORIGIN = 'http://colon.test';

const MAIN = `<!doctype html><meta charset="utf-8">
<input id="inp" type="text">
<textarea id="chat"></textarea><div id="sent"></div>
<div id="ce" contenteditable="true"></div>
<input id="pw" type="password">
<input id="otp" type="text" autocomplete="one-time-code">
<input id="ctl" type="text">
<script>
  // A chat box that sends on Enter (keydown on the field, like most chat apps).
  chat.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sent.textContent += chat.value + '|'; chat.value = ''; }
  });
  // A React-style controlled input: its "state" only changes through input events.
  window.ctlState = '';
  ctl.addEventListener('input', (e) => { window.ctlState = e.target.value; });
  window.escapes = 0;
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.escapes++; });
  // Keystroke-to-first-popup time: from the last keydown to the extension adding its UI host.
  document.addEventListener('keydown', () => { window.lastKeyAt = performance.now(); }, true);
  new MutationObserver(() => {
    if (window.firstPopupMs === undefined && document.querySelector('colon-emoji-ui')) {
      window.firstPopupMs = performance.now() - window.lastKeyAt;
    }
  }).observe(document.documentElement, { childList: true });
</script>`;

const FRAME = `<!doctype html><meta charset="utf-8">
<iframe id="f" srcdoc="<textarea id='t'></textarea>"></iframe>`;

const PAGES: Record<string, string> = { '/': MAIN, '/frame': FRAME };

export const test = base.extend<{ context: BrowserContext }>({
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      headless: true,
      args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
    });
    await context.route(`${ORIGIN}/**`, (route) =>
      route.fulfill({ contentType: 'text/html', body: PAGES[new URL(route.request().url()).pathname] ?? '' }),
    );
    if (!context.serviceWorkers().length) await context.waitForEvent('serviceworker');
    await use(context);
    await context.close();
  },
});
export { expect } from '@playwright/test';

interface DomNode {
  nodeId: number;
  nodeName: string;
  nodeValue?: string;
  attributes?: string[];
  children?: DomNode[];
  shadowRoots?: DomNode[];
  contentDocument?: DomNode;
}

const sessions = new WeakMap<Page, CDPSession>();

function find(node: DomNode, hit: (n: DomNode) => boolean): DomNode | null {
  if (hit(node)) return node;
  for (const kid of [...(node.children ?? []), ...(node.shadowRoots ?? []), node.contentDocument ?? []].flat()) {
    const found = find(kid, hit);
    if (found) return found;
  }
  return null;
}

const text = (n: DomNode): string =>
  n.nodeName === '#text' ? (n.nodeValue ?? '') : (n.children ?? []).map(text).join(' ');
const attr = (n: DomNode, name: string) => {
  const a = n.attributes ?? [];
  const i = a.indexOf(name);
  return i % 2 === 0 ? a[i + 1] : undefined;
};

async function session(page: Page): Promise<CDPSession> {
  let cdp = sessions.get(page);
  if (!cdp) {
    cdp = await page.context().newCDPSession(page);
    sessions.set(page, cdp);
  }
  return cdp;
}

/** The popup's list element when it shows (searching iframes too), else null. */
async function openBox(cdp: CDPSession): Promise<DomNode | null> {
  const { root } = (await cdp.send('DOM.getDocument', { depth: -1, pierce: true })) as { root: DomNode };
  const box = find(root, (n) => attr(n, 'class') === 'box' && attr(n, 'role') === 'listbox');
  return box && attr(box, 'hidden') === undefined ? box : null;
}

/** The open popup's rows as "😂 :joy:", or null when no popup shows. */
export async function rows(page: Page): Promise<string[] | null> {
  const box = await openBox(await session(page));
  return box ? (box.children ?? []).map(text) : null;
}

/** Clicks row `i` of the open popup with the real mouse. */
export async function clickRow(page: Page, i: number): Promise<void> {
  const cdp = await session(page);
  const row = (await openBox(cdp))?.children?.[i];
  if (!row) throw new Error(`no popup row ${i}`);
  const { model } = (await cdp.send('DOM.getBoxModel', { nodeId: row.nodeId })) as { model: { content: number[] } };
  const [x1 = 0, y1 = 0, , , x3 = 0, y3 = 0] = model.content;
  await page.mouse.click((x1 + x3) / 2, (y1 + y3) / 2);
}
