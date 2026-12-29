// Holds the one emoji index in the browser (built-ins + your own) and answers the content scripts' messages.
import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import rows from '../data/emoji.json';
import { imageKey, isImageData } from '../lib/custom';
import { reinject } from '../lib/reinject';
import { buildIndex, search, type Index, type Row } from '../lib/search';
import { makeUpdateCheck } from '../lib/self-update';
import { hostOf, isOff } from '../lib/sites';
import { loadStored, parseStored, STORED_KEYS, type Stored } from '../lib/stored';
import { isKey, MAX_PINS, PINS_KEY, recordPick, USAGE_KEY } from '../lib/usage';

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

  let st: Stored = parseStored({});
  let index: Index | null = null;
  const loaded = loadStored((keys) => browser.storage.local.get(keys)).then((v) => void (st = v));
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !STORED_KEYS.some((k) => changes[k])) return;
    if (changes.custom) index = null;
    void browser.storage.local.get(STORED_KEYS).then((v) => void (st = parseStored(v)));
  });

  /** Counts one pick of `key` (only while learning from picks is on). */
  async function used(key: string): Promise<void> {
    await loaded;
    if (!st.learn) return;
    st = { ...st, usage: recordPick(st.usage, key) };
    await browser.storage.local.set({ [USAGE_KEY]: st.usage });
  }

  /** Pins or unpins `key`. */
  async function pin(key: string, on: boolean): Promise<void> {
    await loaded;
    const pins = on ? [key, ...st.pins.filter((p) => p !== key)].slice(0, MAX_PINS) : st.pins.filter((p) => p !== key);
    st = { ...st, pins };
    await browser.storage.local.set({ [PINS_KEY]: pins });
  }

  browser.runtime.onMessage.addListener((msg: unknown, sender, sendResponse) => {
    if (sender.id !== browser.runtime.id) return undefined;
    const m = (msg ?? {}) as { type?: unknown; q?: unknown; images?: unknown; name?: unknown; top?: unknown; key?: unknown; on?: unknown };
    if (m.type === 'search' && typeof m.q === 'string') {
      if (__SELF_UPDATE__) void checkForUpdate();
      const q = m.q.slice(0, MAX_QUERY);
      void loaded.then(() => {
        // Off for this site: the top page's (iframes send it: their own URL may be a widget or about:srcdoc), or the
        // frame's own.
        const top = typeof m.top === 'string' ? m.top : undefined;
        if ([hostOf(top), hostOf(sender.url)].some((h) => isOff(st.off, h))) return sendResponse([]);
        index ??= buildIndex(rows as Row[], st.customs); // rebuilt on the first query after a wake or an edit
        const prefs = { usage: st.learn ? st.usage : {}, pins: new Set(st.pins) };
        sendResponse(search(index, q, LIMIT, m.images === true, prefs));
      });
      return true;
    }
    // The full picture of one of yours, fetched only when it's picked (the list carries thumbnails).
    if (m.type === 'image' && typeof m.name === 'string') {
      const key = imageKey(m.name);
      void browser.storage.local.get(key).then((v) => sendResponse(isImageData(v[key]) ? v[key] : null));
      return true;
    }
    if (m.type === 'used' && isKey(m.key)) void used(m.key);
    if (m.type === 'pin' && isKey(m.key)) {
      void pin(m.key, m.on === true).then(() => sendResponse(true));
      return true;
    }
    if (m.type === 'options') void browser.runtime.openOptionsPage();
    return undefined;
  });
});
