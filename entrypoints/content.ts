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
    // The token whose list is on screen (a pick replaces exactly this text, never a newer word's).
    let shown: { f: Field; token: string } | null = null;
    // Enter/Tab came while a newer word was still being looked up: pick that word's first hit when it arrives.
    let held = false;
    // While ours shows: closes it the moment the site's own emoji list comes up (no keystroke needed).
    let siteWatch: MutationObserver | null = null;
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
      pin: (hit) => void togglePin(hit),
    });

    /** Pins or unpins a row's emoji, then shows the list again, re-ranked. */
    async function togglePin(hit: Hit): Promise<void> {
      await browser.runtime.sendMessage({ type: 'pin', key: hit.key, on: !hit.pinned }).catch(() => undefined);
      if (shown) void update(shown.f);
    }

    /** Counts a pick (after it really went in) so your usual emoji come first next time. */
    const used = (hit: Hit) => void browser.runtime.sendMessage({ type: 'used', key: hit.key }).catch(() => undefined);

    function close(): void {
      seq++;
      shown = null;
      watching = null;
      held = false;
      siteWatch?.disconnect();
      siteWatch = null;
      popup.hide();
    }

    /** Shows `hits` for the token, and watches the field for the site's own list coming up. */
    function show(f: Field, token: string, hits: Hit[]): void {
      shown = { f, token };
      popup.show(hits, token.slice(1), f.anchor(token.length));
      siteWatch?.disconnect();
      siteWatch = new MutationObserver(() => void (shown && siteListShowing(shown.f.el) && close()));
      const attributeFilter = ['aria-controls', 'aria-owns', 'aria-expanded', 'aria-activedescendant'];
      for (const n of [f.el, f.el.closest('[role="combobox"]')]) if (n) siteWatch.observe(n, { attributeFilter });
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

    /** Swaps the shown list's token for the pick; false (nothing changed) when that token is no longer at the caret. */
    function pick(hit: Hit): boolean {
      const s = shown;
      close();
      return s ? pickFor(s.f, s.token, hit) : false;
    }

    function pickFor(f: Field, token: string, hit: Hit): boolean {
      if (!f.textBefore()?.endsWith(token)) return false;
      if (hit.kind === 'image') {
        void pickImage(f, token, hit);
        return true;
      }
      if (!f.replace(token.length, hit.e)) return false;
      used(hit);
      return true;
    }

    /** Fetches one of your images (only now: the list carries thumbnails) and pastes it in place of its token. */
    async function pickImage(f: Field, token: string, hit: Hit): Promise<void> {
      const name = hit.code;
      const NO_ANSWER = Symbol('no answer');
      const url: unknown = await browser.runtime.sendMessage({ type: 'image', name }).catch(() => NO_ANSWER);
      if (url === NO_ANSWER || !f.textBefore()?.endsWith(token)) return; // just updated, or the text moved on
      if (typeof url !== 'string') return popup.note(`:${name}: is missing its picture: add it again in My emoji`, f.anchor(0));
      if (f.pasteImage(token.length, url, name)) used(hit);
      else popup.note("Image emoji can't go in here", f.anchor(0));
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
      // the site finds nothing (your own emoji, say), ours shows. A held Enter/Tab is dropped with it.
      if (siteListShowing(f.el)) return close();
      if (held) {
        close();
        pickFor(f, token, hits[0]!);
        return;
      }
      show(f, token, hits);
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
      if (!popup.isOpen || !popup.current() || !shown || !onScreen(shown.f.el)) {
        if (popup.isOpen) close();
        else if (e.key === 'Escape' && watching) dismiss(); // a list on its way must not open after Esc
        else if (CLOSERS.has(e.key)) seq++;
        return;
      }
      // The site's own emoji list came up after ours: Enter, Tab, arrows and Esc are its now.
      if (siteListShowing(shown.f.el)) return close();
      if (CLOSERS.has(e.key)) return close();
      const plain = !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey;
      if (e.key === 'ArrowDown') popup.move(1);
      else if (e.key === 'ArrowUp') popup.move(-1);
      else if (e.key === 'Escape') dismiss();
      else if ((e.key === 'Enter' && plain) || e.key === 'Tab') {
        // Typed right before Enter: the list on screen is for the shorter word. Hold the key for the newer one.
        if (watching && watching.token !== shown.token) held = true;
        else if (!pick(popup.current()!)) return close(); // nothing replaced: the key keeps its usual job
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
      if (popup.isOpen && shown) popup.moveTo(shown.f.anchor(shown.token.length));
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
