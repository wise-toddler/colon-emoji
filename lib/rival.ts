// A site's own emoji list (X's composer has one): while it shows, ours stays out of the way.

// How long to wait, on fields that announce their own autocomplete, for the site's list before showing ours
// (X opened its list 14–43 ms after the input event).
export const RIVAL_WAIT_MS = 80;
const MAX_OPTIONS = 20;
// An emoji, or a ":name:" with a letter in it (so times like 12:30:45 don't count).
const EMOJI = /\p{Extended_Pictographic}|:[a-z0-9_+-]*[a-z][a-z0-9_+-]*:/u;

/** True for text that shows an emoji or a :name: (what a site's emoji list carries). */
export function looksLikeEmoji(text: string): boolean {
  return EMOJI.test(text);
}

/** True for a field that says it has its own suggestion list (so ours waits a moment before showing). */
export function hasOwnAutocomplete(el: HTMLElement): boolean {
  const owner = el.closest('[role="combobox"]');
  return el.hasAttribute('aria-autocomplete') || (owner?.hasAttribute('aria-autocomplete') ?? false);
}

/** True when an element is laid out and visible. */
function shown(n: Element): boolean {
  const r = n.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(n).visibility !== 'hidden';
}

/** True when a list's options carry emoji (in text, aria-label or an image's alt), unlike mention or search lists. */
function holdsEmoji(list: Element): boolean {
  return [...list.querySelectorAll('[role="option"]')].slice(0, MAX_OPTIONS).some((o) => {
    const alts = [...o.querySelectorAll('img[alt]')].map((i) => i.getAttribute('alt'));
    return looksLikeEmoji([o.textContent, o.getAttribute('aria-label'), ...alts].join(' '));
  });
}

/** True while the field shows the site's own list with emoji in it (found through aria-controls / aria-owns). */
export function siteListShowing(el: HTMLElement): boolean {
  const holders = [el, el.closest('[role="combobox"]')].filter((n): n is Element => n !== null);
  const ids = holders.flatMap((n) => `${n.getAttribute('aria-controls') ?? ''} ${n.getAttribute('aria-owns') ?? ''}`.split(/\s+/));
  const root = el.getRootNode() as Document | ShadowRoot;
  return [...new Set(ids.filter(Boolean))].some((id) => {
    const list = root.getElementById(id);
    return list !== null && shown(list) && holdsEmoji(list);
  });
}
