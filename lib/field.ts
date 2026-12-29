// One interface over the two kinds of text box: input/textarea (value + selection) and contenteditable (DOM ranges).
import { fieldAnchor, rangeAnchor, type Anchor } from './caret';
import { dataUrlFile } from './image';
import { isEligible } from './skip';

// How far back from the caret a ":query" token is looked for.
const LOOKBACK = 64;

export interface Field {
  el: HTMLElement;
  /** Rich editors can take a pasted image; plain inputs and textareas can't. */
  acceptsImages: boolean;
  /** Text right before a collapsed caret, or null when text is selected or the caret is elsewhere. */
  textBefore(): string | null;
  /** Screen box of the `len` characters before the caret. */
  anchor(len: number): Anchor;
  /** Replaces the `len` characters before the caret with `text`, as if typed; false if the token is gone. */
  replace(len: number, text: string): boolean;
  /** Pastes an image over the `len` characters before the caret; false if the editor didn't take it. */
  pasteImage(len: number, url: string, name: string): boolean;
}

/** Types `text` over the current selection the way the browser does; false if the page refused. */
function insertText(text: string): boolean {
  // execCommand is deprecated but is the one path whose input event React, ProseMirror, Lexical and Draft.js all
  // follow, and that lands on the undo stack. Chrome fires no beforeinput for it (see offerToEditor).
  return document.execCommand('insertText', false, text);
}

function inputField(el: HTMLInputElement | HTMLTextAreaElement): Field {
  const caret = () => (el.selectionStart !== null && el.selectionStart === el.selectionEnd ? el.selectionStart : null);
  return {
    el,
    acceptsImages: false,
    pasteImage: () => false,
    textBefore: () => {
      const c = caret();
      return c === null ? null : el.value.slice(Math.max(0, c - LOOKBACK), c);
    },
    anchor: (len) => fieldAnchor(el, (caret() ?? 0) - len),
    replace: (len, text) => {
      const c = caret();
      if (c === null) return false;
      el.setSelectionRange(c - len, c);
      if (insertText(text)) return true;
      el.setRangeText(text, c - len, c, 'end');
      el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
      return true;
    },
  };
}

/** The selection that holds the caret, including inside shadow roots (Chromium's ShadowRoot.getSelection). */
function selectionFor(el: HTMLElement): Selection | null {
  const root = el.getRootNode() as Document | (ShadowRoot & { getSelection?: () => Selection | null });
  return (root instanceof ShadowRoot && root.getSelection?.()) || document.getSelection();
}

/** The text node holding a collapsed caret inside `el`, with the caret's offset. */
function caretText(el: HTMLElement): { node: Text; offset: number; sel: Selection } | null {
  const sel = selectionFor(el);
  if (!sel || !sel.isCollapsed || !sel.focusNode) return null;
  const node = sel.focusNode;
  if (node.nodeType !== Node.TEXT_NODE || !el.contains(node)) return null;
  return { node: node as Text, offset: sel.focusOffset, sel };
}

/** Offers the insert to a model-driven editor (CKEditor 5 and the like take text only from beforeinput); true if
 * the editor took it, else the browser has to do it. */
function offerToEditor(el: HTMLElement, range: Range, text: string): boolean {
  const token = range.toString();
  const e = new InputEvent('beforeinput', {
    inputType: 'insertText', data: text, bubbles: true, cancelable: true, composed: true,
    targetRanges: [new StaticRange(range)],
  });
  const cancelled = !el.dispatchEvent(e);
  // An editor that inserts without cancelling has still changed the token (the live range moved with the DOM):
  // inserting again would double the emoji.
  return cancelled || range.toString() !== token;
}

/** A paste event carrying one image file, the way a real paste of a copied image looks to an editor. */
function imagePaste(url: string, name: string): ClipboardEvent {
  const data = new DataTransfer();
  data.items.add(dataUrlFile(url, name));
  return new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true, composed: true });
}

function editableField(el: HTMLElement): Field {
  const tokenRange = (len: number) => {
    const c = caretText(el);
    if (!c) return null;
    const range = document.createRange();
    range.setStart(c.node, Math.max(0, c.offset - len));
    range.setEnd(c.node, c.offset);
    return { range, sel: c.sel };
  };
  /** Puts `text` over `range` as if typed (empty text deletes it). */
  const put = (range: Range, sel: Selection, text: string): void => {
    sel.removeAllRanges();
    sel.addRange(range);
    if (offerToEditor(el, range, text) || insertText(text)) return;
    range.deleteContents();
    if (text) {
      const node = document.createTextNode(text);
      range.insertNode(node);
      sel.collapse(node, text.length);
    }
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
  };
  return {
    el,
    acceptsImages: true,
    pasteImage: (len, url, name) => {
      const t = tokenRange(len);
      if (!t) return false;
      const token = t.range.toString();
      t.sel.removeAllRanges();
      t.sel.addRange(t.range);
      const before = el.innerHTML;
      const cancelled = !el.dispatchEvent(imagePaste(url, name));
      if (!cancelled && el.innerHTML === before) {
        t.sel.collapseToEnd(); // nobody took it: the token stays, caret after it
        return false;
      }
      // Taken. An app that attached the picture (instead of inlining it over the token) left the token: remove it.
      if (t.range.toString() === token) put(t.range, t.sel, '');
      return true;
    },
    textBefore: () => {
      const c = caretText(el);
      return c ? c.node.data.slice(Math.max(0, c.offset - LOOKBACK), c.offset) : null;
    },
    anchor: (len) => {
      const t = tokenRange(len);
      return t ? rangeAnchor(t.range, el) : rangeAnchor(document.createRange(), el);
    },
    replace: (len, text) => {
      const t = tokenRange(len);
      if (!t) return false;
      put(t.range, t.sel, text);
      return true;
    },
  };
}

/** The editing host of a contenteditable node (the outermost editable ancestor). */
function editingHost(el: HTMLElement): HTMLElement {
  let host = el;
  while (host.parentElement?.isContentEditable) host = host.parentElement;
  return host;
}

// Smaller than this (px) is a hidden key-catcher (Google Docs, Figma), not a box someone is looking at.
const MIN_BOX = 4;
const MIN_FRAME = 40;

/** True when `r` has a real size and overlaps the `w`-by-`h` viewport. */
function visibleIn(r: DOMRect, w: number, h: number, min: number): boolean {
  return r.width >= min && r.height >= min && r.right > 0 && r.bottom > 0 && r.left < w && r.top < h;
}

/** True when the field, and every same-origin frame around it, is on screen at a real size. */
export function onScreen(el: Element): boolean {
  if (!visibleIn(el.getBoundingClientRect(), innerWidth, innerHeight, MIN_BOX)) return false;
  let w: Window = window;
  while (w !== w.parent) {
    let frame: Element | null;
    try {
      frame = w.frameElement; // null (or a throw) for a cross-origin parent: its layout is not ours to read
    } catch {
      frame = null;
    }
    if (!frame) return w.innerWidth >= MIN_FRAME && w.innerHeight >= MIN_FRAME;
    if (!visibleIn(frame.getBoundingClientRect(), w.parent.innerWidth, w.parent.innerHeight, MIN_FRAME)) return false;
    w = w.parent;
  }
  return true;
}

/** The text box an event came from (looking inside shadow DOM), if colon-emoji may complete in it. */
export function fieldFrom(e: Event): Field | null {
  const t = e.composedPath()[0];
  if (!(t instanceof Element) || !isEligible(t)) return null;
  if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) return inputField(t);
  return editableField(editingHost(t as HTMLElement));
}
