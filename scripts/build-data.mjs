// Writes data/emoji.json, the slim emoji index the background worker loads: [emoji, label, shortcodes, tags, more]
// rows, where "more" are extra search words from emojilib (ranked below the others).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const DATA_DIR = new URL('../node_modules/emojibase-data/en/', import.meta.url);
const OUT = new URL('../data/emoji.json', import.meta.url);
const COMPONENT_GROUP = 2; // skin tones and hair parts, not emoji on their own

const read = (path) => JSON.parse(readFileSync(new URL(path, DATA_DIR), 'utf8'));
const compact = read('compact.json');
const github = read('shortcodes/github.json');
const emojibase = read('shortcodes/emojibase.json');
const emojilib = JSON.parse(readFileSync(new URL('../node_modules/emojilib/dist/emoji-en-US.json', import.meta.url), 'utf8'));
const WORD = /^[a-z0-9_+-]{2,32}$/;

// emojilib keys and emojibase rows differ in U+FE0F (❤️ vs ❤): match with it stripped on both sides.
const bare = (s) => s.replace(/\uFE0F/g, '');
const libWords = new Map(Object.entries(emojilib).map(([e, words]) => [bare(e), words]));

// Most-used emoji first (roughly Unicode's published emoji frequency): equal matches show these before the rest.
const POPULAR = '😂❤️🤣👍😭🙏😘🥰😍😊🎉😁💕🥺😅🔥☺️🤦♥️🤷🙄😆🤗😉🎂🤔👏🙂😳🥳😎👌💜😔💪✨💖👀😋😏😢👉💗😩💯🌹💞🎈💙😃😡💐😜🙈🤞😄🤤🙌🤪😀💋💀👇💔'.match(/\p{Extended_Pictographic}\uFE0F?/gu);
const rank = (unicode) => {
  const i = POPULAR.indexOf(unicode);
  return i === -1 ? POPULAR.length : i;
};

const list = (v) => [v ?? []].flat();

/** Shortcodes (GitHub's, the ones known from Slack/GitHub; else emojibase's) and keywords (CLDR + other shortcodes). */
function names(e) {
  const gh = list(github[e.hexcode]);
  const eb = list(emojibase[e.hexcode]);
  const codes = gh.length ? gh : eb;
  return [codes, [...new Set([...(e.tags ?? []), ...eb.filter((c) => !codes.includes(c))])]];
}

/** emojilib's words for an emoji that the row doesn't have yet ("pink heart" → pink_heart, pink, heart). */
function more(e, codes, tags) {
  const have = new Set([...codes, ...tags, ...e.label.toLowerCase().split(/[\s:-]+/)]);
  const words = (libWords.get(bare(e.unicode)) ?? []).flatMap((w) => {
    const parts = w.toLowerCase().trim().split(/[\s_]+/);
    return parts.length > 1 ? [parts.join('_'), ...parts] : parts;
  });
  return [...new Set(words)].filter((w) => WORD.test(w) && !have.has(w));
}

const rows = compact
  .filter((e) => e.group !== undefined && e.group !== COMPONENT_GROUP)
  .sort((a, b) => rank(a.unicode) - rank(b.unicode) || a.order - b.order)
  .map((e) => {
    const [codes, tags] = names(e);
    return [e.unicode, e.label, codes, tags, more(e, codes, tags)];
  });

mkdirSync(new URL('.', OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(rows));
console.log(`data/emoji.json: ${rows.length} emoji, ${(JSON.stringify(rows).length / 1024).toFixed(0)} KB`);
