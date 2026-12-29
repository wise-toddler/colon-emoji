// Holds the one emoji index in the browser (built-ins + your own) and answers the content scripts' messages.
import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import rows from '../data/emoji.json';
import { imageKey, isImageData } from '../lib/custom';
import { reinject } from '../lib/reinject';
import { buildIndex, search, type Index, type Row } from '../lib/search';
import { makeUpdateCheck } from '../lib/self-update';
import { hostOf, isOff } from '../lib/sites';
import { parseStored, readStored, serialWriter, STORED_KEYS, type Stored } from '../lib/stored';
import { isKey, MAX_PINS, parsePins, parseUsage, PINS_KEY, recordPick, USAGE_KEY } from '../lib/usage';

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

  // The raw stored values and what they mean; kept current from change events, at once (no async re-read, so a
  // search can never rebuild the index from an old copy).
  let raw: Record<string, unknown> = {};
  let st: Stored = parseStored(raw);
  let index: Index | null = null;
  const take = (changed: Record<string, unknown>) => {
    raw = { ...raw, ...changed };
    st = parseStored(raw);
    if ('custom' in changed) index = null;
  };
  const loaded = readStored((keys) => browser.storage.local.get(keys)).then(take);
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    const changed = Object.fromEntries(STORED_KEYS.filter((k) => changes[k]).map((k) => [k, changes[k]!.newValue]));
    if (Object.keys(changed).length) take(changed);
  });

  // Pins and counts are changed from a fresh read of their own key, one write at a time; a failed read writes nothing.
  const write = serialWriter((k) => browser.storage.local.get(k), (v) => browser.storage.local.set(v));

  /** Counts one pick of `key` (only while learning from picks is on). */
  async function used(key: string): Promise<void> {
    await loaded;
    if (!st.learn) return;
    const usage = await write(USAGE_KEY, (old) => recordPick(parseUsage(old), key));
    if (usage !== undefined) take({ [USAGE_KEY]: usage });
  }

  /** Pins or unpins `key` (the answer goes back once the list may be shown again, re-ranked). */
  async function pin(key: string, on: boolean): Promise<void> {
    const pins = await write(PINS_KEY, (old) => {
      const rest = parsePins(old).filter((p) => p !== key);
      return on ? [key, ...rest].slice(0, MAX_PINS) : rest;
    });
    if (pins !== undefined) take({ [PINS_KEY]: pins });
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
