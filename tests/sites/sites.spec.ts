// Real-site smoke (network, opt-in: npm run sites): public editor demos, logged out, typing only, never submitting.
// Each site: ":fire" shows the list, Enter picks 🔥, and the next Enter does the editor's own thing (a new line).
import type { ConsoleMessage, Frame, Page } from '@playwright/test';
import { expect, rows, test } from '../e2e/fixtures';

const SHOTS = process.env.SHOTS_DIR;

interface Site {
  name: string;
  url: string;
  editor: string;
  /** The editor lives in this iframe (selector in the page). */
  frame?: string;
  /** A single-line input: skip the "next Enter makes a new line" step (Enter would submit). */
  input?: boolean;
  /** A code editor: no list expected, and Enter must still reach the editor (checked on `lines`). */
  code?: { lines: string };
}

const SITES: Site[] = [
  { name: 'Wikipedia search (input)', url: 'https://en.wikipedia.org/wiki/Main_Page', editor: 'input[name="search"]:visible', input: true },
  { name: 'ProseMirror', url: 'https://prosemirror.net/examples/basic/', editor: '.ProseMirror' },
  { name: 'Lexical playground', url: 'https://playground.lexical.dev/', editor: '.ContentEditable__root' },
  { name: 'Draft.js', url: 'https://draftjs.org/', editor: '.public-DraftEditor-content' },
  { name: 'Slate', url: 'https://www.slatejs.org/examples/richtext', editor: '[data-slate-editor="true"]' },
  { name: 'Quill', url: 'https://quilljs.com/', editor: '.ql-editor' },
  { name: 'CKEditor 5', url: 'https://ckeditor.com/ckeditor-5/demo/feature-rich/', editor: '.ck-editor__editable' },
  {
    name: 'TinyMCE (iframe)',
    url: 'https://www.tiny.cloud/docs/tinymce/latest/basic-example/',
    frame: 'iframe.tox-edit-area__iframe',
    editor: 'body#tinymce',
  },
  {
    name: 'Monaco',
    url: 'https://microsoft.github.io/monaco-editor/playground.html',
    editor: '.monaco-editor textarea',
    code: { lines: '.monaco-editor .view-lines' },
  },
  { name: 'CodeMirror 6', url: 'https://codemirror.net/try/', editor: '.cm-content', code: { lines: '.cm-content' } },
];

/** The frame that holds the editor. */
async function editorFrame(page: Page, site: Site): Promise<Frame> {
  if (!site.frame) return page.mainFrame();
  const el = await page.locator(site.frame).first().elementHandle({ timeout: 30_000 });
  const frame = await el?.contentFrame();
  if (!frame) throw new Error(`no frame ${site.frame}`);
  return frame;
}

const textOf = (frame: Frame, sel: string) =>
  frame.locator(sel).first().evaluate((el) => (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el.value : (el as HTMLElement).innerText));

for (const site of SITES) {
  test(site.name, async ({ context }) => {
    test.setTimeout(90_000);
    const page = await context.newPage();
    const extErrors: string[] = [];
    page.on('console', (m: ConsoleMessage) => {
      if (m.type() === 'error' && m.location().url.startsWith('chrome-extension://')) extErrors.push(m.text());
    });
    await page.goto(site.url, { waitUntil: 'domcontentloaded' });
    const frame = await editorFrame(page, site);
    const editor = frame.locator(site.editor).first();
    await editor.waitFor({ state: 'attached', timeout: 30_000 });
    // Code editors take focus only from a click on their text; others get focus() (demos lay overlays on them).
    if (site.code) await frame.locator(site.code.lines).first().click();
    else await editor.focus();
    await page.keyboard.press('End');
    await page.keyboard.type(' :fire', { delay: 40 });

    if (site.code) {
      await page.waitForTimeout(800);
      expect(await rows(page), 'no list in code editors').toBeNull();
      // Enter must reach the editor: a new line, or its own autocomplete accepting (Monaco takes ":fi" → FileReader).
      const lines = frame.locator(site.code.lines).first();
      const before = await lines.innerText();
      await page.keyboard.press('Enter');
      await expect.poll(() => lines.innerText()).not.toBe(before);
      const after = await lines.innerText();
      const what = after.split('\n').length > before.split('\n').length ? 'new line' : 'editor autocomplete accepted';
      expect(extErrors).toEqual([]);
      console.log(`${site.name}: no list, Enter went to the editor (${what})`);
      return;
    }

    await expect.poll(async () => (await rows(page))?.[0], { timeout: 5_000 }).toBe('🔥 :fire:');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${site.name.split(' ')[0]}.png` });
    await page.keyboard.press('Enter');
    await expect.poll(() => textOf(frame, site.editor)).toContain('🔥');
    const after = await textOf(frame, site.editor);
    expect(after).not.toContain(':fire');
    expect(after.split('🔥').length - 1, 'exactly one 🔥 (no double insert)').toBe(1);
    let newline = 'n/a';
    if (!site.input) {
      const lines = after.split('\n').length;
      await page.keyboard.press('Enter');
      await page.keyboard.type('x');
      newline = String((await textOf(frame, site.editor)).split('\n').length > lines);
      expect(newline).toBe('true');
    }
    expect(extErrors).toEqual([]);
    console.log(`${site.name}: list ok, 🔥 inserted, next Enter new line: ${newline}`);
  });
}

// The bug he hit on Instagram (Lexical): backspacing the whole token must close the list, and Enter is the editor's again.
test('Lexical playground: backspacing the token closes the list', async ({ context }) => {
  test.setTimeout(90_000);
  const page = await context.newPage();
  await page.goto('https://playground.lexical.dev/', { waitUntil: 'domcontentloaded' });
  const editor = page.locator('.ContentEditable__root').first();
  await editor.waitFor({ timeout: 30_000 });
  await editor.focus();
  await page.keyboard.press('End');
  await page.keyboard.type(' :fire', { delay: 40 });
  await expect.poll(async () => (await rows(page))?.[0], { timeout: 5_000 }).toBe('🔥 :fire:');
  for (let i = 0; i < 4; i++) await page.keyboard.press('Backspace');
  await expect.poll(() => rows(page), { timeout: 3_000 }).toBeNull();
  const before = (await editor.innerText()).split('\n').length;
  await page.keyboard.press('Enter');
  await page.keyboard.type('x');
  await expect.poll(async () => (await editor.innerText()).split('\n').length).toBeGreaterThan(before);
  console.log('Lexical playground: backspace closed the list, Enter made a new line');
});
