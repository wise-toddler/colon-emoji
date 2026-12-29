// Pure emoji search: ranks rows of data/emoji.json against a typed ":query" the way WhatsApp does (names + keywords).
import type { Custom } from './custom';

/** One row of data/emoji.json: emoji, CLDR label, shortcodes (GitHub's first), CLDR keywords, emojilib's extra words. */
export type Row = [emoji: string, label: string, codes: string[], tags: string[], more?: string[]];

/** What the popup shows for one match: an emoji, or one of yours (a text shortcut, or an image by its thumbnail). */
export interface Hit {
  e: string;
  code: string;
  kind?: Custom['kind'];
  thumb?: string;
}

interface Entry extends Hit {
  codes: string[];
  label: string;
  words: string[];
  tags: string[];
  more: string[];
}

export type Index = Entry[];

// Lower is better; a row's score is its best field match.
const EXACT = 0;
const PREFIX = 1;
const TAG_EXACT = 2;
// emojilib's extra words rank below the codes, labels and tags of the same match type, so today's top results stay.
const MORE_EXACT = 2.5;
const WORD_PREFIX = 3;
const TAG_PREFIX = 4;
const MORE_PREFIX = 4.5;
const SUBSTRING = 5;
const NO_MATCH = Infinity;

/** Builds the search index (yours first, then rows in data order: position is the tie-break). */
export function buildIndex(rows: Row[], customs: Custom[] = []): Index {
  const mine = customs.map((c): Entry => {
    const label = c.name.replace(/[_-]+/g, ' ');
    const base = { code: c.name, codes: [c.name], label, words: label.split(' '), tags: c.tags, more: [], kind: c.kind };
    return c.kind === 'text' ? { ...base, e: c.text ?? '' } : { ...base, e: '', thumb: c.thumb };
  });
  const builtIn = rows.map(([e, label, codes, tags, more = []]): Entry => {
    const lower = label.toLowerCase();
    const code = codes[0] ?? lower.replace(/\W+/g, '_');
    return { e, code, codes, label: lower, words: lower.split(/[\s:-]+/), tags, more };
  });
  return [...mine, ...builtIn];
}

/** Best score of one entry for query q (q is lowercase; qs is q with _ as spaces). */
function score(x: Entry, q: string, qs: string): number {
  let best = NO_MATCH;
  for (const c of x.codes) {
    if (c === q) return EXACT;
    if (c.startsWith(q)) best = Math.min(best, PREFIX);
    else if (c.split('_').some((p) => p.startsWith(q))) best = Math.min(best, WORD_PREFIX);
    else if (c.includes(q)) best = Math.min(best, SUBSTRING);
  }
  if (x.label === qs) return EXACT;
  if (x.label.startsWith(qs)) best = Math.min(best, PREFIX);
  else if (x.words.some((w) => w.startsWith(qs))) best = Math.min(best, WORD_PREFIX);
  else if (x.label.includes(qs)) best = Math.min(best, SUBSTRING);
  for (const t of x.tags) {
    if (t === q) best = Math.min(best, TAG_EXACT);
    else if (t.startsWith(q)) best = Math.min(best, TAG_PREFIX);
  }
  if (best <= MORE_EXACT) return best;
  for (const m of x.more) {
    if (m === q) return MORE_EXACT;
    if (m.startsWith(q)) best = Math.min(best, MORE_PREFIX);
  }
  return best;
}

/** Top `limit` matches for a query typed after ":" (case-insensitive); image emoji only where `images` fit. */
export function search(index: Index, query: string, limit: number, images = true): Hit[] {
  const q = query.toLowerCase();
  const qs = q.replace(/_/g, ' ');
  const scored: { s: number; i: number; x: Entry }[] = [];
  index.forEach((x, i) => {
    if (x.kind === 'image' && !images) return;
    const s = score(x, q, qs);
    if (s !== NO_MATCH) scored.push({ s, i, x });
  });
  scored.sort((a, b) => a.s - b.s || a.i - b.i);
  return scored.slice(0, limit).map(({ x: { e, code, kind, thumb } }) => ({ e, code, kind, thumb }));
}
