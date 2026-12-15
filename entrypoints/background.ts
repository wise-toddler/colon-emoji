// Holds the one emoji index in the browser and answers the content scripts' {type: 'search', q} messages.
import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import rows from '../data/emoji.json';
import { buildIndex, search, type Index, type Row } from '../lib/search';

const LIMIT = 8;
const MAX_QUERY = 64;
let index: Index | null = null;

export default defineBackground(() => {
  browser.runtime.onMessage.addListener((msg: unknown, sender, sendResponse) => {
    const m = msg as { type?: unknown; q?: unknown } | null;
    if (sender.id !== browser.runtime.id || m?.type !== 'search' || typeof m.q !== 'string') return;
    index ??= buildIndex(rows as Row[]); // built on the first query after each worker wake
    sendResponse(search(index, m.q.slice(0, MAX_QUERY), LIMIT));
  });
});
