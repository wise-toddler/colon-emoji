// Watches typing for ":query", asks the background worker for matches and swaps the token for the picked emoji.
import { browser } from 'wxt/browser';
import { defineContentScript } from 'wxt/utils/define-content-script';
import { fieldFrom, onScreen, type Field } from '../lib/field';
import { isOwnEvent, removeHost } from '../lib/host';
import { Popup } from '../lib/popup';
import type { Hit } from '../lib/search';
import { inCodeEditor, SKIP_SITES } from '../lib/skip';
import { findTrigger } from '../lib/trigger';

// Keys that move the caret away from the token: the list closes and the key does its usual job.
const CLOSERS = new Set(['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown']);

export default defineContentScript({
  matches: ['http://*/*', 'https://*/*'],
  excludeMatches: SKIP_SITES,
  allFrames: true,
  matchAboutBlank: true,
  matchOriginAsFallback: true,
  // document_start so our capture keydown listener runs before the page's own (Enter must pick, not send).
  runAt: 'document_start',
  main() {
    let field: Field | null = null;
    let tokenLen = 0;
    let seq = 0;
    let swallowed: string | null = null;
    // The token whose list is shown or on its way, re-checked when the selection moves without an input event.
    let watching: { f: Field; token: string } | null = null;
    let recheckQueued = false;
    // A token the list was closed on (× or Esc): no list while that word is still being typed.
    let hushed: { el: HTMLElement; token: string } | null = null;
    const popup = new Popup({ pick: (hit) => void pick(hit), dismiss });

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
      close();
      return f?.replace(len, hit.e) ?? false;
    }

    /** Asks the worker for matches; [] when it can't answer (and stops for good if the extension went away). */
    async function ask(q: string): Promise<Hit[]> {
      try {
        const hits: unknown = await browser.runtime.sendMessage({ type: 'search', q });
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
      const hits = await ask(t.query);
      if (my !== seq) return; // a newer keystroke (or a close) came in while the worker answered
      if (!hits.length) return close();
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

    function dispose(): void {
      for (const [type, fn] of listeners) window.removeEventListener(type, fn, true);
      close();
      removeHost();
    }
  },
});
