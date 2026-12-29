// Your own emoji (Slack-style): images and text shortcuts, kept only in this browser's chrome.storage.local.

/** One custom emoji as stored under CUSTOM_KEY; an image's full picture lives apart, under imageKey(name). */
export interface Custom {
  name: string;
  kind: 'image' | 'text';
  /** What a text shortcut types. */
  text?: string;
  /** A small PNG data URL the suggestion list shows for an image. */
  thumb?: string;
  tags: string[];
}

export const CUSTOM_KEY = 'custom';
export const imageKey = (name: string): string => `img:${name}`;
export const MAX_IMAGE_BYTES = 256 * 1024;
export const MAX_TEXT = 500;
// Same characters the ":query" trigger accepts, so every name can be typed.
const NAME = /^[a-z0-9_+-]{2,32}$/;
const DATA_IMAGE = /^data:image\/(png|gif|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

/** Lowercases a typed name and drops colons around it (":Party_Parrot:" → "party_parrot"). */
export function normalizeName(raw: string): string {
  return raw.trim().toLowerCase().replace(/^:+|:+$/g, '');
}

/** Why `name` can't be used ('' when it can), given the names already taken. */
export function nameProblem(name: string, taken: string[]): string {
  if (!NAME.test(name)) return 'Names use 2–32 characters: a–z, 0–9, _ + -';
  if (taken.includes(name)) return `:${name}: already exists`;
  return '';
}

/** True for an image data URL colon-emoji made (safe to put into a page). */
export function isImageData(v: unknown): v is string {
  return typeof v === 'string' && DATA_IMAGE.test(v);
}

/** Splits "party, dance" into clean keywords. */
export function parseTags(raw: string): string[] {
  return [...new Set(raw.toLowerCase().split(/[\s,]+/).filter((t) => /^[a-z0-9_+-]{1,32}$/.test(t)))];
}

/** Keeps only well-formed customs from storage (which may hold anything). */
export function parseCustoms(v: unknown): Custom[] {
  if (!Array.isArray(v)) return [];
  return v.filter((c): c is Custom => {
    if (!c || typeof c !== 'object' || nameProblem(c.name, []) !== '' || !Array.isArray(c.tags)) return false;
    if (c.kind === 'text') return typeof c.text === 'string' && c.text.length > 0 && c.text.length <= MAX_TEXT;
    return c.kind === 'image' && isImageData(c.thumb);
  });
}

export const MAX_TOTAL_BYTES = 8 * 1024 * 1024;
const FORMAT = 'colon-emoji';
const FORMAT_VERSION = 1;

/** One emoji in a backup file: like Custom, but an image carries its full picture and no thumbnail. */
export interface Backup {
  name: string;
  kind: Custom['kind'];
  text?: string;
  image?: string;
  tags: string[];
}

/** A backup file's text, for export. */
export function backupJson(items: Backup[]): string {
  return JSON.stringify({ format: FORMAT, version: FORMAT_VERSION, emoji: items }, null, 1);
}

/** The well-formed emoji in a backup file's text, or an error saying why it isn't one. */
export function parseBackup(json: string): { items: Backup[] } | { error: string } {
  let v: unknown;
  try {
    v = JSON.parse(json);
  } catch {
    return { error: "That file isn't a Colon Emoji backup (not JSON)" };
  }
  const o = v as { format?: unknown; emoji?: unknown } | null;
  if (o?.format !== FORMAT || !Array.isArray(o.emoji)) return { error: "That file isn't a Colon Emoji backup" };
  const items = o.emoji.filter((b): b is Backup => {
    if (!b || typeof b !== 'object' || nameProblem(b.name, []) !== '' || !Array.isArray(b.tags)) return false;
    if (b.kind === 'text') return typeof b.text === 'string' && b.text.length > 0 && b.text.length <= MAX_TEXT;
    return b.kind === 'image' && isImageData(b.image);
  });
  return { items: items.map((b) => ({ ...b, tags: b.tags.filter((t) => typeof t === 'string').slice(0, 20) })) };
}
