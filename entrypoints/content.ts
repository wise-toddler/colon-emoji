// Watches typing for ":query", asks the background worker for matches and swaps the token for the picked emoji
// (or one of yours: a text shortcut, or an image pasted into the editor).
import { browser } from 'wxt/browser';
import { defineContentScript } from 'wxt/utils/define-content-script';
import { fieldFrom, onScreen, type Field } from '../lib/field';
import { isOwnEvent, removeHost } from '../lib/host';
import { Popup } from '../lib/popup';
import { hasOwnAutocomplete, RIVAL_WAIT_MS, siteListShowing } from '../lib/rival';
import type { Hit } from '../lib/search';
import { inCodeEditor, isSkipped, SKIP_SITES } from '../lib/skip';
import { findTrigger } from '../lib/trigger';

// A newer copy of this script (injected after an update, or a second injection) asks older ones to step aside.
const TAKEOVER = 'colon-emoji:takeover';

// Keys that move the caret away from the token: the list closes and the key does its usual job.
const CLOSERS = new Set(['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown']);

/** The top page's origin, which "off for this site" goes by (an iframe's own URL may be a widget or about:srcdoc). */
function topOrigin(): string {
  const a = location.ancestorOrigins;
  return a?.length ? (a.item(a.length - 1) ?? location.origin) : location.origin;
}

export default defineContentScript({
  matches: ['http://*/*', 'https://*/*'],
  excludeMatches: SKIP_SITES,
  allFrames: true,
  matchAboutBlank: true,
  matchOriginAsFallback: true,
  // document_start so our capture keydown listener runs before the page's own (Enter must pick, not send).
  runAt: 'document_start',
  main() {
    const top = topOrigin();
    if (isSkipped(location.protocol.startsWith('http') ? location.href : top)) return;
    window.dispatchEvent(new Event(TAKEOVER));
    let field: Field | null = null;
    let tokenLen = 0;
    let seq = 0;
    let swallowed: string | null = null;
    // The token whose list is shown or on its way, re-checked when the selection moves without an input event.
    let watching: { f: Field; token: string } | null = null;
    let recheckQueued = false;
    // A token the list was closed on (× or Esc): no list while that word is still being typed.
    let hushed: { el: HTMLElement; token: string } | null = null;
    const popup = new Popup({
      pick: (hit) => void pick(hit),
      dismiss,
      settings: () => void browser.runtime.sendMessage({ type: 'options' }).catch(() => undefined),
    });

    function close(): void {
      seq++;
      field = null;
      watching = null;
      popup.hide();
    }

    /** Closes the list and keeps it closed for the rest of this word. */
    function dismiss(): void {
      if (watching) hushed = { el: watching.f.el, token: watching.token };
      close();
    }

    /** True while the user keeps typing (or backspacing) a word they closed the list on. */
    function isHushed(f: Field, token: string): boolean {
      if (!hushed || hushed.el !== f.el) return false;
      if (token.startsWith(hushed.token) || hushed.token.startsWith(token)) return true;
      hushed = null; // another word: the hush is over
      return false;
    }

    /** While a list is shown or on its way: if the token changed with no input event (an editor that handles
     * Backspace itself, a late render, cut, undo, the page clearing the box), look again, at most once a frame. */
    function onSelectionChange(): void {
      if (!watching || recheckQueued) return;
      recheckQueued = true;
      requestAnimationFrame(() => {
        recheckQueued = false;
        const w = watching;
        if (w && !w.f.textBefore()?.endsWith(w.token)) void update(w.f);
      });
    }

    /** Swaps the token for the emoji; false (nothing changed) when the token is no longer at the caret. */
    function pick(hit: Hit): boolean {
      const f = field;
      const len = tokenLen;
      const token = watching?.token ?? '';
      close();
      if (!f || !token || !f.textBefore()?.endsWith(token)) return false;
      if (hit.kind === 'image') {
        void pickImage(f, token, hit.code);
        return true;
      }
      return f.replace(len, hit.e);
    }

    /** Fetches one of your images (only now: the list carries thumbnails) and pastes it in place of its token. */
    async function pickImage(f: Field, token: string, name: string): Promise<void> {
      const NO_ANSWER = Symbol('no answer');
      const url: unknown = await browser.runtime.sendMessage({ type: 'image', name }).catch(() => NO_ANSWER);
      if (url === NO_ANSWER || !f.textBefore()?.endsWith(token)) return; // just updated, or the text moved on
      if (typeof url !== 'string') return popup.note(`:${name}: is missing its picture: add it again in My emoji`, f.anchor(0));
      if (!f.pasteImage(token.length, url, name)) popup.note("Image emoji can't go in here", f.anchor(0));
    }

    /** Asks the worker for matches; [] when it can't answer (and stops for good if the extension went away). */
    async function ask(q: string, images: boolean): Promise<Hit[]> {
      try {
        const hits: unknown = await browser.runtime.sendMessage({ type: 'search', q, images, top });
        return Array.isArray(hits) ? hits : [];
      } catch {
        if (!browser.runtime?.id) dispose();
        return [];
      }
    }

    async function update(f: Field): Promise<void> {
      const before = f.textBefore();
      const t = before === null ? null : findTrigger(before);
      // Layout and ancestors are read only once a ":xx" token is there.
      if (!t || !onScreen(f.el) || inCodeEditor(f.el)) {
        if (!t && hushed?.el === f.el) hushed = null; // the word is over: the same word later gets its list
        return close();
      }
      const token = (before ?? '').slice(-t.length);
      if (isHushed(f, token)) return close();
      const my = ++seq;
      watching = { f, token };
      const hits = await ask(t.query, f.acceptsImages);
      if (my !== seq) return; // a newer keystroke (or a close) came in while the worker answered
      if (!hits.length) return close();
      // A field with its own autocomplete may be about to show the site's emoji list (X does, 14–43 ms after the
      // input): give it a moment, so ours never flashes up under it.
      if (hasOwnAutocomplete(f.el)) {
        await new Promise((r) => setTimeout(r, RIVAL_WAIT_MS));
        if (my !== seq) return;
      }
      // The site's own emoji list is showing: ours stays out. Not a dismiss: the next keystroke looks again, so where
      // the site finds nothing (your own emoji, say), ours shows.
      if (siteListShowing(f.el)) return close();
      field = f;
      tokenLen = t.length;
      popup.show(hits, t.query, f.anchor(t.length));
    }

    function onInput(e: Event): void {
      if ((e as InputEvent).isComposing) return;
      const f = fieldFrom(e);
      if (f) void update(f);
      else if (popup.isOpen) close();
    }

    function onKeyDown(e: KeyboardEvent): void {
      if (e.isComposing) return;
      // Steal keys only while the list is really there: shown, with a selection, its field still on screen.
      if (!popup.isOpen || !popup.current() || !field || !onScreen(field.el)) {
        if (popup.isOpen) close();
        else if (e.key === 'Escape' && watching) dismiss(); // a list on its way must not open after Esc
        else if (CLOSERS.has(e.key)) seq++;
        return;
      }
      // The site's own emoji list came up after ours: Enter, Tab, arrows and Esc are its now.
      if (siteListShowing(field.el)) return close();
      if (CLOSERS.has(e.key)) return close();
      const plain = !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey;
      if (e.key === 'ArrowDown') popup.move(1);
      else if (e.key === 'ArrowUp') popup.move(-1);
      else if (e.key === 'Escape') dismiss();
      else if ((e.key === 'Enter' && plain) || e.key === 'Tab') {
        const hit = popup.current();
        if (!hit || !pick(hit)) return close(); // nothing replaced: the key keeps its usual job
      } else return;
      e.preventDefault();
      e.stopImmediatePropagation();
      swallowed = e.key;
    }

    /** Hides the keypress/keyup of a key the list used, so pages that send on keyup don't fire too. */
    function onKeyRest(e: KeyboardEvent): void {
      if (e.key !== swallowed) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.type === 'keyup') swallowed = null;
    }

    /** An editor that cancels beforeinput and applies the text itself fires no input event: look once it has. */
    function onBeforeInput(e: Event): void {
      if ((e as InputEvent).isComposing) return;
      const f = fieldFrom(e);
      if (f) setTimeout(() => e.defaultPrevented && void update(f));
    }

    /** IME composition (Japanese, Chinese, Hindi transliteration) owns Enter/Tab until it ends; then look again. */
    function onCompose(e: Event): void {
      if (e.type === 'compositionstart') close();
      else onInput(e);
    }

    function onAway(e: Event): void {
      if (popup.isOpen && !isOwnEvent(e)) close();
    }

    function onScroll(): void {
      if (popup.isOpen && field) popup.moveTo(field.anchor(tokenLen));
    }

    const listeners: [string, EventListener][] = [
      ['input', onInput as EventListener],
      ['beforeinput', onBeforeInput],
      ['compositionstart', onCompose],
      ['compositionend', onCompose],
      ['keydown', onKeyDown as EventListener],
      ['keypress', onKeyRest as EventListener],
      ['keyup', onKeyRest as EventListener],
      ['mousedown', onAway],
      ['focusout', onAway],
      ['scroll', onScroll],
      ['resize', onAway],
      ['selectionchange', onSelectionChange],
    ];
    for (const [type, fn] of listeners) window.addEventListener(type, fn, true);

    // The toolbar popup asks the top frame which site this is, for its "On for <site>" switch.
    const onMessage = (msg: unknown, _sender: unknown, reply: (v: unknown) => void): undefined => {
      if ((msg as { type?: unknown } | null)?.type === 'host' && window === window.top) reply(location.hostname);
      return undefined;
    };
    browser.runtime.onMessage.addListener(onMessage);
    window.addEventListener(TAKEOVER, dispose);

    function dispose(): void {
      for (const [type, fn] of listeners) window.removeEventListener(type, fn, true);
      window.removeEventListener(TAKEOVER, dispose);
      try {
        browser.runtime.onMessage.removeListener(onMessage);
      } catch {
        // An old copy cut off by an update can't reach the runtime any more; its listener died with it.
      }
      close();
      removeHost();
    }
  },
});
