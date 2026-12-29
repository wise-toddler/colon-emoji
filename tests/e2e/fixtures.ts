// Playwright fixtures: a throwaway Chromium profile with the built extension, local fixture pages, and a reader for
// the popup (it lives in a closed shadow root, which only CDP's pierce can see).
import { test as base, chromium, expect, type BrowserContext, type CDPSession, type Frame, type Page } from '@playwright/test';
import path from 'node:path';

export const STORE_BUILD = path.resolve(import.meta.dirname, '../../.output/chrome-mv3');
export const ORIGIN = 'http://colon.test';

const MAIN = `<!doctype html><meta charset="utf-8">
<input id="inp" type="text">
<textarea id="chat"></textarea><div id="sent"></div>
<div id="ce" contenteditable="true"></div>
<input id="pw" type="password">
<input id="otp" type="text" autocomplete="one-time-code">
<input id="ctl" type="text">
<div id="model" contenteditable="true" style="min-height:24px;border:1px solid #999;white-space:pre-wrap"></div>
<script>
  // A model-driven editor (CKEditor 5 style): text enters only through beforeinput; other DOM changes are rendered over.
  let modelText = '';
  const render = (caret) => {
    model.textContent = modelText;
    const t = model.firstChild;
    if (t) getSelection().collapse(t, caret);
  };
  model.addEventListener('beforeinput', (e) => {
    if (e.inputType !== 'insertText') return;
    e.preventDefault();
    const r = e.getTargetRanges()[0];
    const start = r ? r.startOffset : modelText.length;
    const end = r ? r.endOffset : modelText.length;
    modelText = modelText.slice(0, start) + e.data + modelText.slice(end);
    render(start + e.data.length);
  });
  model.addEventListener('input', () => render(modelText.length));
</script>
<div id="sloppy" contenteditable="true" style="min-height:24px;border:1px solid #999;white-space:pre-wrap"></div>
<script>
  // An editor that applies a replacing beforeinput itself but forgets to cancel it (typing is left to the browser).
  sloppy.addEventListener('beforeinput', (e) => {
    const r = e.getTargetRanges()[0];
    if (e.inputType !== 'insertText' || !r || r.collapsed) return;
    const t = r.startContainer;
    t.data = t.data.slice(0, r.startOffset) + e.data + t.data.slice(r.endOffset);
    getSelection().collapse(t, r.startOffset + e.data.length);
  });
</script>
<div id="kd" contenteditable="true" style="min-height:24px;border:1px solid #999;white-space:pre-wrap"></div>
<div id="late" contenteditable="true" style="min-height:24px;border:1px solid #999;white-space:pre-wrap"></div>
<script>
  // Removes the character before the caret by hand (no input event), the way model-driven editors do.
  const backspace = (ed) => {
    const sel = getSelection();
    const t = sel.focusNode, o = sel.focusOffset;
    if (!t || t.nodeType !== 3 || o === 0 || !ed.contains(t)) return;
    t.data = t.data.slice(0, o - 1) + t.data.slice(o);
    sel.collapse(t, o - 1);
  };
  // Lexical-style: Backspace is handled (and cancelled) in keydown.
  kd.addEventListener('keydown', (e) => { if (e.key === 'Backspace') { e.preventDefault(); backspace(kd); } });
  // Cancels the delete's beforeinput and applies it later (a slow render), after any 0 ms re-check has looked.
  late.addEventListener('beforeinput', (e) => {
    if (e.inputType !== 'deleteContentBackward') return;
    e.preventDefault();
    setTimeout(() => backspace(late), 30);
  });
</script>
<div><span id="swapbox"><input id="swap" type="text"></span><button id="send" type="button">Send</button></div>
<script>
  // Some chat apps replace the box on send.
  send.addEventListener('click', () => {
    const fresh = document.createElement('input');
    fresh.id = 'swap';
    fresh.type = 'text';
    swapbox.replaceChildren(fresh);
  });
</script>
<div id="attach" contenteditable="true" style="min-height:24px;border:1px solid #999;white-space:pre-wrap"></div>
<div id="inline" contenteditable="true" style="min-height:24px;border:1px solid #999;white-space:pre-wrap"></div>
<div id="looseimg" contenteditable="true" style="min-height:24px;border:1px solid #999;white-space:pre-wrap"></div>
<script>
  // A chat that uploads a pasted picture as an attachment: cancels the paste, keeps the text as it is.
  attach.addEventListener('paste', (e) => {
    const f = e.clipboardData.files[0];
    if (!f) return;
    e.preventDefault();
    attach.dataset.got = f.name + ' ' + f.type + ' ' + (f.size > 0);
  });
  // An editor that puts a pasted picture inline, over the selection.
  inline.addEventListener('paste', (e) => {
    const f = e.clipboardData.files[0];
    if (!f) return;
    e.preventDefault();
    document.execCommand('insertHTML', false, '<img alt="' + f.name + '">');
  });
  // One that appends the picture at the end and forgets to cancel the paste.
  looseimg.addEventListener('paste', (e) => {
    const f = e.clipboardData.files[0];
    if (f) looseimg.append(Object.assign(document.createElement('img'), { alt: f.name }));
  });
</script>
<textarea id="xta" aria-autocomplete="list" style="width:300px"></textarea>
<div id="xlist" role="listbox" aria-label="Emoji" hidden style="position:absolute;left:420px;top:0;background:#fff"></div>
<input id="sugg" type="text" aria-autocomplete="list"><div id="slist" role="listbox" hidden></div>
<script>
  // An X-like composer: its own emoji list for ":pin…", ":fir…" and ":shi…", opened 30 ms after the input.
  const X_EMOJI = { pin: ['🩷 :pink_heart:', '📌 :pushpin:'], fir: ['🔥 :fire:', '🚒 :fire_engine:'], shi: ['🚢 :ship:'] };
  const options = (list, texts) => list.replaceChildren(...texts.map((t) => {
    const o = document.createElement('div');
    o.setAttribute('role', 'option');
    o.textContent = t;
    return o;
  }));
  window.xopen = (texts) => {
    options(xlist, texts);
    xlist.hidden = false;
    xta.setAttribute('aria-controls', 'xlist');
  };
  const xclose = () => {
    xlist.hidden = true;
    xlist.replaceChildren();
    xta.removeAttribute('aria-controls');
  };
  xta.addEventListener('input', () => setTimeout(() => {
    const m = /:([a-z_]{2,})$/.exec(xta.value.slice(0, xta.selectionStart));
    const hit = m && Object.entries(X_EMOJI).find(([k]) => m[1].startsWith(k));
    hit ? window.xopen(hit[1]) : xclose();
  }, 30));
  // Its own keys while its list is open: Enter puts in its first emoji.
  xta.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || xlist.hidden) return;
    e.preventDefault();
    xta.value = xta.value.replace(/:[a-z_]+$/, xlist.firstChild.textContent.split(' ')[0]);
    xclose();
  });
  // A field whose own list holds plain suggestions, no emoji: ours works as usual there.
  sugg.addEventListener('input', () => {
    options(slist, ['fire station', 'firefox']);
    slist.hidden = false;
    sugg.setAttribute('aria-controls', 'slist');
  });
</script>
<div id="lexx" contenteditable="true" role="textbox" style="min-height:24px;border:1px solid #999;white-space:pre-wrap"></div>
<div id="lexlist" role="listbox" hidden style="position:absolute;left:420px;top:40px;background:#fff"></div>
<script>
  // A Lexical-playground-like editor: no aria-autocomplete, its own emoji typeahead opens 150 ms after ":fir…".
  lexx.addEventListener('input', () => setTimeout(() => {
    const open = /:fir[a-z]*$/.test(lexx.textContent);
    options(lexlist, open ? ['❤️‍🔥 heart_on_fire'] : []);
    lexlist.hidden = !open;
    open ? lexx.setAttribute('aria-controls', 'lexlist') : lexx.removeAttribute('aria-controls');
  }, 150));
</script>
<div class="cm-editor"><div id="code" contenteditable="true" style="min-height:24px;border:1px solid #999"></div></div>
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

// Inputs inside an open shadow root (web components).
const SHADOW = `<!doctype html><meta charset="utf-8">
<x-box></x-box>
<script>
  customElements.define('x-box', class extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' }).innerHTML =
        '<input id="si" type="text"><div id="sce" contenteditable="true" style="min-height:24px;border:1px solid #999"></div>' +
        '<input id="sbk" type="text">';
      const sbk = this.shadowRoot.getElementById('sbk');
      sbk.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace') { e.preventDefault(); sbk.value = sbk.value.slice(0, -1); }
      });
    }
  });
</script>`;

// Hidden key-catchers like Google Docs (1px offscreen iframe) and Figma (1px text box): the list must never show
// there, and Enter must reach the page. Each frame counts the Enters it sees.
const COUNT = 'window.enters=0;document.addEventListener("keydown",e=>{if(e.key==="Enter")window.enters++})';
const HIDDEN = `<!doctype html><meta charset="utf-8">
<textarea id="ht" style="position:absolute;left:10px;top:10px;width:1px;height:1px;opacity:0;border:0;padding:0"></textarea>
<script>
  ${COUNT};
  for (const [id, size, body] of [['tiny', 'width:1px;height:1px', '<body contenteditable="true"></body>'],
                                   ['off', 'width:300px;height:150px', '<textarea id="t"></textarea>']]) {
    const f = document.createElement('iframe');
    f.id = id;
    f.style.cssText = 'position:absolute;left:-10000px;top:0;border:0;' + size;
    f.srcdoc = body + '<script>${COUNT}<' + '/script>';
    document.body.append(f);
  }
</script>`;

// A page whose CSP blocks every image load: the list's thumbnails must still show (they're drawn, not loaded).
const CSP = `<!doctype html><meta charset="utf-8"><div id="ce" contenteditable="true" style="min-height:24px"></div>`;

// A page with a cross-origin iframe (other.test) holding a textarea.
const XFRAME = `<!doctype html><meta charset="utf-8"><iframe id="f" src="http://other.test/x"></iframe>`;
export const OTHER = 'http://other.test';
const OTHER_PAGE = `<!doctype html><meta charset="utf-8"><textarea id="t"></textarea>`;

// Stands in for a skipped site (its real URL is routed here): the manifest keeps the script out, and so must a copy
// injected by hand.
const SKIPPED = `<!doctype html><meta charset="utf-8"><input id="inp" type="text">`;

const PAGES: Record<string, string> = {
  '/': MAIN, '/frame': FRAME, '/shadow': SHADOW, '/hidden': HIDDEN, '/csp': CSP, '/xframe': XFRAME,
};
const HEADERS: Record<string, Record<string, string>> = { '/csp': { 'content-security-policy': "img-src 'none'" } };

export const test = base.extend<{ extDir: string; context: BrowserContext; page: Page }>({
  // The unpacked extension to load: the store build (the installed-build tests give a fresh copy of theirs).
  extDir: async ({}, use) => use(STORE_BUILD),
  context: async ({ extDir }, use) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      headless: true,
      args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`],
    });
    await context.route(`${ORIGIN}/**`, (route) => {
      const path = new URL(route.request().url()).pathname;
      return route.fulfill({ contentType: 'text/html', body: PAGES[path] ?? '', headers: HEADERS[path] ?? {} });
    });
    await context.route(`${OTHER}/**`, (route) => route.fulfill({ contentType: 'text/html', body: OTHER_PAGE }));
    await context.route('https://web.whatsapp.com/**', (route) => route.fulfill({ contentType: 'text/html', body: SKIPPED }));
    if (!context.serviceWorkers().length) await context.waitForEvent('serviceworker');
    await use(context);
    await context.close();
  },
  // Every test also proves the extension logged no errors on the page.
  page: async ({ context }, use) => {
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('console', (m) => void (m.type() === 'error' && errors.push(m.text())));
    page.on('pageerror', (e) => void errors.push(e.message));
    await use(page);
    expect(errors, 'console errors').toEqual([]);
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

const sessions = new WeakMap<Page | Frame, CDPSession>();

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

/** A CDP session for a page, or for a cross-origin iframe (its own process: the page's DOM doesn't include it). */
export async function session(target: Page | Frame): Promise<CDPSession> {
  let cdp = sessions.get(target);
  if (!cdp) {
    const context = 'context' in target ? target.context() : target.page().context();
    cdp = await context.newCDPSession(target);
    sessions.set(target, cdp);
  }
  return cdp;
}

/** The popup's box when it shows (searching iframes too), else null. */
async function openBox(cdp: CDPSession): Promise<DomNode | null> {
  const { root } = (await cdp.send('DOM.getDocument', { depth: -1, pierce: true })) as { root: DomNode };
  const box = find(root, (n) => attr(n, 'class') === 'box');
  return box && attr(box, 'hidden') === undefined ? box : null;
}

/** The list inside the open popup (its rows are the children). */
async function openList(cdp: CDPSession): Promise<DomNode | null> {
  const box = await openBox(cdp);
  return box && find(box, (n) => attr(n, 'role') === 'listbox');
}

/** The open popup's rows as "😂 :joy:", or null when no popup shows (pass the frame for a cross-origin iframe). */
export async function rows(page: Page | Frame): Promise<string[] | null> {
  const list = await openList(await session(page));
  return list ? (list.children ?? []).map((r) => text(r).trim()) : null;
}

/** The open popup's header text ("Emoji matching :fir"), or null. */
export async function header(page: Page): Promise<string | null> {
  const box = await openBox(await session(page));
  const hd = box && find(box, (n) => attr(n, 'class') === 'hd');
  return hd ? text(hd).replace(/\s+/g, ' ').trim() : null;
}

/** The centre of a node on screen. */
async function centre(cdp: CDPSession, node: DomNode): Promise<{ x: number; y: number }> {
  const { model } = (await cdp.send('DOM.getBoxModel', { nodeId: node.nodeId })) as { model: { content: number[] } };
  const [x1 = 0, y1 = 0, , , x3 = 0, y3 = 0] = model.content;
  return { x: (x1 + x3) / 2, y: (y1 + y3) / 2 };
}

/** Clicks the centre of a node with the real mouse. */
async function clickNode(page: Page, cdp: CDPSession, node: DomNode): Promise<void> {
  const { x, y } = await centre(cdp, node);
  await page.mouse.click(x, y);
}

/** Where row `i` of the open popup is on screen. */
export async function rowCentre(page: Page, i: number): Promise<{ x: number; y: number }> {
  const cdp = await session(page);
  const row = (await openList(cdp))?.children?.[i];
  if (!row) throw new Error(`no popup row ${i}`);
  return centre(cdp, row);
}

/** Clicks row `i` of the open popup. */
export async function clickRow(page: Page, i: number): Promise<void> {
  const cdp = await session(page);
  const row = (await openList(cdp))?.children?.[i];
  if (!row) throw new Error(`no popup row ${i}`);
  await clickNode(page, cdp, row);
}

/** Clicks a button in the open popup by its label ("Close (Esc)"). */
export async function clickButton(page: Page, label: string): Promise<void> {
  const cdp = await session(page);
  const box = await openBox(cdp);
  const b = box && find(box, (n) => attr(n, 'aria-label') === label);
  if (!b) throw new Error(`no popup button ${label}`);
  await clickNode(page, cdp, b);
}

/** The short message the popup shows instead of a list ("Image emoji can't go in here"), or null. */
export async function note(page: Page): Promise<string | null> {
  const box = await openBox(await session(page));
  const n = box && find(box, (x) => attr(x, 'class') === 'note');
  return n ? text(n) : null;
}

/** True when row `i`'s thumbnail canvas has painted pixels. */
export async function thumbPainted(page: Page, i: number): Promise<boolean> {
  const cdp = await session(page);
  const row = (await openList(cdp))?.children?.[i];
  const canvas = row && find(row, (n) => n.nodeName === 'CANVAS');
  if (!canvas) return false;
  const { object } = (await cdp.send('DOM.resolveNode', { nodeId: canvas.nodeId })) as { object: { objectId: string } };
  const { result } = (await cdp.send('Runtime.callFunctionOn', {
    objectId: object.objectId,
    returnByValue: true,
    functionDeclaration: `function () {
      const d = this.getContext('2d').getImageData(0, 0, this.width, this.height).data;
      for (let i = 3; i < d.length; i += 4) if (d[i]) return true;
      return false;
    }`,
  })) as { result: { value: boolean } };
  return result.value;
}

/** The extension's id (from its service worker's URL). */
export function extensionId(context: BrowserContext): string {
  return new URL(context.serviceWorkers()[0]!.url()).host;
}

/** A 64px PNG (a filled square), made by the browser itself. */
export async function makePng(page: Page, color = '#e33'): Promise<Buffer> {
  const url = await page.evaluate((c) => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const x = cv.getContext('2d')!;
    x.fillStyle = c;
    x.fillRect(0, 0, 64, 64);
    return cv.toDataURL('image/png');
  }, color);
  return Buffer.from(url.split(',')[1]!, 'base64');
}

/** The browser's id for `page`'s tab (it's brought to the front, then asked from the extension's worker). */
export async function tabIdOf(context: BrowserContext, page: Page): Promise<number> {
  await page.bringToFront();
  return context.serviceWorkers()[0]!.evaluate(async () => {
    const { chrome } = globalThis as unknown as { chrome: { tabs: { query(q: object): Promise<{ id?: number }[]> } } };
    return (await chrome.tabs.query({ active: true }))[0]!.id!;
  });
}

type Chrome = {
  scripting: { executeScript(o: object): Promise<unknown> };
  tabs: { query(q: object): Promise<{ id?: number }[]>; discard(id: number): Promise<unknown> };
};

/** Injects the content script into `page`'s tab again from the worker, the way the update re-inject does. */
export async function injectAgain(context: BrowserContext, page: Page): Promise<void> {
  const tabId = await tabIdOf(context, page);
  await context.serviceWorkers()[0]!.evaluate(async (id) => {
    const { chrome } = globalThis as unknown as { chrome: Chrome };
    await chrome.scripting.executeScript({ target: { tabId: id, allFrames: true }, files: ['/content-scripts/content.js'] });
  }, tabId);
}

/** How many suggestion lists are showing in the page (two copies of the script would show two). */
export async function listsShowing(page: Page): Promise<number> {
  const { root } = (await (await session(page)).send('DOM.getDocument', { depth: -1, pierce: true })) as { root: DomNode };
  let n = 0;
  const walk = (x: DomNode): void => {
    if (attr(x, 'class') === 'box' && attr(x, 'hidden') === undefined) n++;
    for (const k of [...(x.children ?? []), ...(x.shadowRoots ?? []), x.contentDocument ?? []].flat()) walk(k);
  };
  walk(root);
  return n;
}


export type { Chrome };

/** Clicks a button in the open popup by its exact aria-label ("Pin :fire_extinguisher:"). */
export async function clickNodeByLabel(page: Page, label: string): Promise<void> {
  await clickButton(page, label);
}
