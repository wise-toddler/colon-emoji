// Holds the one emoji index in the browser (built-ins + your own) and answers the content scripts' messages.
import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import rows from '../data/emoji.json';
import { CUSTOM_KEY, imageKey, isImageData, parseCustoms, type Custom } from '../lib/custom';
import { hostOf, isOff, OFF_KEY, parseOff } from '../lib/sites';
import { reinject } from '../lib/reinject';
import { makeUpdateCheck } from '../lib/self-update';
import { loadStored } from '../lib/stored';
import { buildIndex, search, type Index, type Row } from '../lib/search';

const LIMIT = 8;
const MAX_QUERY = 64;

/** After an update, the tabs that were open still hold the old (cut-off) script: give them the new one. */
async function reinjectOpenTabs(): Promise<void> {
  const tabs = await browser.tabs.query({ url: ['http://*/*', 'https://*/*'] });
  await reinject(tabs, (tabId) =>
    browser.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['/content-scripts/content.js'] }),
  );
}

// installed/ only: reload when that folder gets another version (for an unpacked extension manifest.json is the live
// file; it is copied last, so a half-copied folder never counts).
const checkForUpdate = makeUpdateCheck({
  onDisk: async () => ((await (await fetch(`${self.location.origin}/manifest.json`, { cache: 'no-store' })).json()) as {
    version?: unknown;
  }).version,
  running: () => browser.runtime.getManifest().version,
  pageOpen: async () => (await browser.runtime.getContexts({ contextTypes: ['TAB', 'POPUP'] })).length > 0,
  reload: () => browser.runtime.reload(),
  now: () => Date.now(),
});

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener((d) => void (d.reason === 'update' && reinjectOpenTabs()));
  if (__SELF_UPDATE__) void checkForUpdate();

  let customs: Custom[] = [];
  let off: string[] = [];
  let index: Index | null = null;

  const loaded = loadStored((keys) => browser.storage.local.get(keys)).then((v) => {
    customs = v.customs;
    off = v.off;
  });
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes[CUSTOM_KEY]) {
      customs = parseCustoms(changes[CUSTOM_KEY].newValue);
      index = null;
    }
    if (changes[OFF_KEY]) off = parseOff(changes[OFF_KEY].newValue); // open tabs follow at their next keystroke
  });

  browser.runtime.onMessage.addListener((msg: unknown, sender, sendResponse) => {
    if (sender.id !== browser.runtime.id) return undefined;
    const m = (msg ?? {}) as { type?: unknown; q?: unknown; images?: unknown; name?: unknown; top?: unknown };
    if (m.type === 'search' && typeof m.q === 'string') {
      if (__SELF_UPDATE__) void checkForUpdate();
      const q = m.q.slice(0, MAX_QUERY);
      void loaded.then(() => {
        // Off for this site: the top page's (iframes send it: their own URL may be a widget or about:srcdoc), or the
        // frame's own.
        const top = typeof m.top === 'string' ? m.top : undefined;
        if ([hostOf(top), hostOf(sender.url)].some((h) => isOff(off, h))) return sendResponse([]);
        index ??= buildIndex(rows as Row[], customs); // rebuilt on the first query after a wake or an edit
        sendResponse(search(index, q, LIMIT, m.images === true));
      });
      return true;
    }
    // The full picture of one of yours, fetched only when it's picked (the list carries thumbnails).
    if (m.type === 'image' && typeof m.name === 'string') {
      const key = imageKey(m.name);
      void browser.storage.local.get(key).then((v) => sendResponse(isImageData(v[key]) ? v[key] : null));
      return true;
    }
    if (m.type === 'options') void browser.runtime.openOptionsPage();
    return undefined;
  });
});
