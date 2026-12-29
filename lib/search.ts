// Pure emoji search: ranks rows of data/emoji.json against a typed ":query" the way WhatsApp does (names + keywords).
import type { Custom } from './custom';
import type { Usage } from './usage';

/** One row of data/emoji.json: emoji, CLDR label, shortcodes (GitHub's first), CLDR keywords, emojilib's extra words. */
export type Row = [emoji: string, label: string, codes: string[], tags: string[], more?: string[]];

/** What the popup shows for one match: an emoji, or one of yours (a text shortcut, or an image by its thumbnail).
 * `key` names it for usage and pins (the emoji itself, or my:<name>); no counts ever go to the page. */
export interface Hit {
  e: string;
  code: string;
  key: string;
  kind?: Custom['kind'];
  thumb?: string;
  pinned?: boolean;
}

/** How you use emoji: pick counts (only reorder equal matches) and pins (first whenever they match). */
export interface Prefs {
  usage: Usage;
  pins: Set<string>;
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
    const base = {
      code: c.name, key: `my:${c.name}`, codes: [c.name], label, words: label.split(' '), tags: c.tags, more: [], kind: c.kind,
    };
    return c.kind === 'text' ? { ...base, e: c.text ?? '' } : { ...base, e: '', thumb: c.thumb };
  });
  const builtIn = rows.map(([e, label, codes, tags, more = []]): Entry => {
    const lower = label.toLowerCase();
    const code = codes[0] ?? lower.replace(/\W+/g, '_');
    return { e, code, key: e, codes, label: lower, words: lower.split(/[\s:-]+/), tags, more };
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

const NO_PREFS: Prefs = { usage: {}, pins: new Set() };

/** Top `limit` matches for a query typed after ":" (case-insensitive); image emoji only where `images` fit. A fully
 * typed name comes first, then pinned ones that match, then by how well they match; your pick counts only reorder
 * equally good matches. */
export function search(index: Index, query: string, limit: number, images = true, prefs = NO_PREFS): Hit[] {
  const q = query.toLowerCase();
  const qs = q.replace(/_/g, ' ');
  const scored: { rank: number; pinned: boolean; s: number; n: number; i: number; x: Entry }[] = [];
  index.forEach((x, i) => {
    if (x.kind === 'image' && !images) return;
    const s = score(x, q, qs);
    if (s === NO_MATCH) return;
    const pinned = prefs.pins.has(x.key);
    scored.push({ rank: s === EXACT ? 0 : pinned ? 1 : 2, pinned, s, n: prefs.usage[x.key] ?? 0, i, x });
  });
  scored.sort((a, b) => a.rank - b.rank || a.s - b.s || b.n - a.n || a.i - b.i);
  return scored.slice(0, limit).map(({ pinned, x: { e, code, key, kind, thumb } }) => ({
    e, code, key, kind, thumb, ...(pinned && { pinned: true }),
  }));
}
