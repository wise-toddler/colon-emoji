// Sites you turned colon-emoji off for (toolbar popup), kept in chrome.storage.local as hostnames.

export const OFF_KEY = 'off';
// What URL.hostname can give: a name (underscores happen) or a bracketed IPv6 address.
const HOST = /^(?:[a-z0-9_.-]+|\[[0-9a-f:.]+\])$/;

/** The hostname of a URL ('' for none or a non-web URL). */
export function hostOf(url: string | undefined): string {
  if (!url) return '';
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.hostname : '';
  } catch {
    return '';
  }
}

/** True when `host` (or a parent domain of it) is in the off list. */
export function isOff(off: string[], host: string): boolean {
  return host !== '' && off.some((o) => host === o || host.endsWith(`.${o}`));
}

/** Keeps only hostnames from storage (which may hold anything). */
export function parseOff(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((h): h is string => typeof h === 'string' && HOST.test(h)) : [];
}
