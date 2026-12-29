// Holds the one emoji index in the browser (built-ins + your own) and answers the content scripts' messages.
import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import rows from '../data/emoji.json';
import { CUSTOM_KEY, imageKey, isImageData, parseCustoms, type Custom } from '../lib/custom';
import { buildIndex, search, type Index, type Row } from '../lib/search';

const LIMIT = 8;
const MAX_QUERY = 64;

export default defineBackground(() => {
  let customs: Custom[] = [];
  let index: Index | null = null;

  const loaded = browser.storage.local.get(CUSTOM_KEY).then((v) => {
    customs = parseCustoms(v[CUSTOM_KEY]);
  });
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes[CUSTOM_KEY]) return;
    customs = parseCustoms(changes[CUSTOM_KEY].newValue);
    index = null;
  });

  browser.runtime.onMessage.addListener((msg: unknown, sender, sendResponse) => {
    if (sender.id !== browser.runtime.id) return undefined;
    const m = (msg ?? {}) as { type?: unknown; q?: unknown; images?: unknown; name?: unknown };
    if (m.type === 'search' && typeof m.q === 'string') {
      const q = m.q.slice(0, MAX_QUERY);
      void loaded.then(() => {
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
