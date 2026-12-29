// What you pick, so your usual emoji come first among equal matches; and the ones you pinned. Only emoji and counts
// are kept: no sites, no text around a pick, no times.

export const USAGE_KEY = 'usage';
export const PINS_KEY = 'pins';
export const LEARN_KEY = 'learn';
// Each pick fades the older counts a little, so what you use now outweighs what you used months ago.
export const FADE = 0.97;
const FORGET_BELOW = 0.05;
const MAX_KEPT = 300;
export const MAX_PINS = 50;
// A key is the emoji itself, or "my:<name>" for one of yours.
const KEY = /^(?:my:[a-z0-9_+-]{2,32}|[^\s]{1,16})$/u;

export type Usage = Record<string, number>;

/** The counts after one more pick of `key`: the others fade, tiny ones are forgotten, at most 300 are kept. */
export function recordPick(usage: Usage, key: string): Usage {
  const next: Usage = {};
  for (const [k, n] of Object.entries(usage)) if (n * FADE >= FORGET_BELOW) next[k] = n * FADE;
  next[key] = (next[key] ?? 0) + 1;
  const kept = Object.entries(next).sort((a, b) => b[1] - a[1]).slice(0, MAX_KEPT);
  return Object.fromEntries(kept);
}

/** True for a key colon-emoji makes (an emoji, or my:<name>). */
export function isKey(k: unknown): k is string {
  return typeof k === 'string' && KEY.test(k);
}

/** Keeps only well-formed counts from storage. */
export function parseUsage(v: unknown): Usage {
  if (!v || typeof v !== 'object') return {};
  return Object.fromEntries(Object.entries(v).filter(([k, n]) => isKey(k) && typeof n === 'number' && n > 0 && n < 1e6));
}

/** Keeps only well-formed pins from storage. */
export function parsePins(v: unknown): string[] {
  return Array.isArray(v) ? [...new Set(v.filter(isKey))].slice(0, MAX_PINS) : [];
}
