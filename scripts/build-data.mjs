// Writes data/emoji.json, the slim emoji index the background worker loads: [emoji, label, shortcodes, tags] rows.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const DATA_DIR = new URL('../node_modules/emojibase-data/en/', import.meta.url);
const OUT = new URL('../data/emoji.json', import.meta.url);
const COMPONENT_GROUP = 2; // skin tones and hair parts, not emoji on their own

const read = (path) => JSON.parse(readFileSync(new URL(path, DATA_DIR), 'utf8'));
const compact = read('compact.json');
const github = read('shortcodes/github.json');
const emojibase = read('shortcodes/emojibase.json');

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

const rows = compact
  .filter((e) => e.group !== undefined && e.group !== COMPONENT_GROUP)
  .sort((a, b) => rank(a.unicode) - rank(b.unicode) || a.order - b.order)
  .map((e) => [e.unicode, e.label, ...names(e)]);

mkdirSync(new URL('.', OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(rows));
console.log(`data/emoji.json: ${rows.length} emoji, ${(JSON.stringify(rows).length / 1024).toFixed(0)} KB`);
