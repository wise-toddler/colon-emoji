// Where colon-emoji stays out of the way: sites with their own ":" emoji list, and fields that must never get one.

/** Sites with their own ":" emoji autocomplete (manifest exclude_matches); add a pattern to skip another. */
export const SKIP_SITES = [
  '*://web.whatsapp.com/*',
  '*://app.slack.com/*',
  '*://discord.com/*',
  '*://github.com/*',
  '*://gist.github.com/*',
  // Canvas editors that read keys from a hidden text box: a list there would be invisible but still eat Enter.
  '*://docs.google.com/*',
  '*://*.figma.com/*',
];

/** True for a URL on a skipped site. A copy injected after an update checks itself: executeScript has no excludes. */
export function isSkipped(url: string): boolean {
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    return false;
  }
  return SKIP_SITES.some((pattern) => {
    const h = /^\*:\/\/([^/]+)\//.exec(pattern)?.[1] ?? '';
    return h.startsWith('*.') ? host === h.slice(2) || host.endsWith(h.slice(1)) : host === h;
  });
}

const TEXT_INPUT_TYPES = new Set(['text', 'search']);

// Code editors (CodeMirror 5/6, Monaco, Ace): ":word" there is code, and Enter/Tab belong to the editor.
const CODE_EDITORS = '.cm-editor, .CodeMirror, .monaco-editor, .ace_editor';

/** True inside a code editor, where colon-emoji never opens. */
export function inCodeEditor(el: Element): boolean {
  return el.closest(CODE_EDITORS) !== null;
}

/** True for a text box colon-emoji may complete in: plain text inputs, textareas and contenteditable hosts. */
export function isEligible(el: Element): el is HTMLInputElement | HTMLTextAreaElement | HTMLElement {
  if (el instanceof HTMLInputElement) {
    return TEXT_INPUT_TYPES.has(el.type) && !el.readOnly && !el.disabled && !/one-time-code/i.test(el.autocomplete);
  }
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  return el instanceof HTMLElement && el.isContentEditable;
}
