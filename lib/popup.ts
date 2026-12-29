// The suggestion list (emoji or yours + :code:) in the closed shadow root: a header with ×, rows, and a footer
// with key hints and a ⚙ to My emoji. It never takes focus.
import type { Anchor } from './caret';
import { shadow } from './host';
import { drawInto } from './image';
import type { Hit } from './search';

const GAP = 4;
const EDGE = 8;
const NOTE_MS = 2500;
const THUMB_PX = 48; // canvas pixels for a 24px thumbnail on 2x screens

const CSS = `
.box { position: fixed; min-width: 220px; max-width: 320px; padding: 4px; border-radius: 10px; box-sizing: border-box;
  display: flex; flex-direction: column; background: #fff; color: #111b21;
  box-shadow: 0 4px 16px rgba(11, 20, 26, .18), 0 0 0 1px rgba(11, 20, 26, .06);
  font: 14px/1.3 system-ui, -apple-system, "Segoe UI", sans-serif; user-select: none; cursor: default; }
.box[hidden] { display: none; }
.hd, .ft { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 2px 6px 2px 10px;
  font-size: 12px; color: #667781; }
.hd b { color: #111b21; font-weight: 600; }
.ft { border-top: 1px solid rgba(11, 20, 26, .08); margin-top: 2px; padding-top: 4px; font-size: 11px; }
.btn { all: unset; width: 22px; height: 22px; border-radius: 6px; text-align: center; line-height: 22px; font-size: 14px;
  color: #667781; cursor: pointer; }
.btn:hover { background: rgba(11, 20, 26, .08); color: #111b21; }
.rows { overflow-y: auto; overscroll-behavior: contain; min-height: 0; }
.row { display: flex; align-items: center; gap: 10px; padding: 5px 10px; border-radius: 6px; white-space: nowrap; }
.row.on { background: #e7fce3; }
.e { font-size: 20px; min-width: 26px; max-width: 120px; overflow: hidden; text-overflow: ellipsis; text-align: center;
  font-family: "Apple Color Emoji", "Segoe UI Emoji", sans-serif; }
.e.t { font-size: 14px; font-family: inherit; color: #111b21; }
canvas.e { width: 24px; height: 24px; min-width: 24px; margin: 0 1px; }
.c { overflow: hidden; text-overflow: ellipsis; color: #54656f; }
.row.on .c { color: #111b21; }
.note { padding: 6px 10px; color: #54656f; }
.star { margin-left: auto; visibility: hidden; font-size: 15px; }
.star::before { content: '☆'; }
.star.on::before { content: '★'; color: #e8a10c; }
.row:hover .star, .row.on .star, .star.on { visibility: visible; }
.box[data-mode="note"] .hd, .box[data-mode="note"] .ft { display: none; }
@media (prefers-color-scheme: dark) {
  .box { background: #233138; color: #e9edef; box-shadow: 0 4px 16px rgba(0, 0, 0, .5); }
  .hd, .ft, .btn, .note { color: #8696a0; }
  .hd b, .btn:hover, .e.t { color: #e9edef; }
  .btn:hover { background: rgba(255, 255, 255, .08); }
  .ft { border-top-color: rgba(255, 255, 255, .08); }
  .row.on { background: #2a3942; }
  .c, .row.on .c { color: #d1d7db; }
}`;

export interface PopupActions {
  pick(hit: Hit): void;
  /** The × was clicked. */
  dismiss(): void;
  /** The ⚙ was clicked. */
  settings(): void;
  /** A row's ☆ (or ★) was clicked. */
  pin(hit: Hit): void;
}

/** A small element with a class and optional text. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

export class Popup {
  private box: HTMLElement | null = null;
  private query: HTMLElement | null = null;
  private rows: HTMLElement | null = null;
  private hits: Hit[] = [];
  private active = 0;
  private noteTimer = 0;

  constructor(private actions: PopupActions) {}

  get isOpen(): boolean {
    return this.box !== null && this.box.isConnected && !this.box.hidden && this.hits.length > 0;
  }

  /** Shows `hits` for ":query" under (or above, if no room) the anchor, first row selected. */
  show(hits: Hit[], query: string, at: Anchor): void {
    const box = this.ensureBox();
    clearTimeout(this.noteTimer);
    this.hits = hits;
    this.active = 0;
    this.query!.replaceChildren('Emoji matching ', el('b', '', `:${query}`));
    this.rows!.replaceChildren(...hits.map((h, i) => this.row(h, i)));
    box.dataset.mode = 'list';
    box.hidden = false;
    this.place(box, at);
  }

  /** Shows a short message at the anchor instead of the list, then hides it. */
  note(text: string, at: Anchor): void {
    const box = this.ensureBox();
    this.hits = [];
    this.rows!.replaceChildren(el('div', 'note', text));
    box.dataset.mode = 'note';
    box.hidden = false;
    this.place(box, at);
    clearTimeout(this.noteTimer);
    this.noteTimer = window.setTimeout(() => this.hide(), NOTE_MS);
  }

  /** Keeps the open list next to its token (the page or the field scrolled). */
  moveTo(at: Anchor): void {
    if (this.isOpen && this.box) this.place(this.box, at);
  }

  hide(): void {
    this.hits = [];
    if (this.box) this.box.hidden = true;
  }

  /** Moves the selection by `delta`, wrapping around. */
  move(delta: number): void {
    this.select((this.active + delta + this.hits.length) % this.hits.length);
  }

  current(): Hit | undefined {
    return this.hits[this.active];
  }

  private ensureBox(): HTMLElement {
    const root = shadow();
    if (this.box && this.box.isConnected) return this.box;
    const style = el('style', '', CSS);
    const box = el('div', 'box');
    // Keep focus (and the caret) in the text box when anything in the list is clicked.
    box.addEventListener('mousedown', (e) => e.preventDefault());
    const close = this.button('×', 'Close (Esc)', () => this.actions.dismiss());
    const cog = this.button('⚙', 'My emoji', () => this.actions.settings());
    this.query = el('span', 'q');
    this.rows = el('div', 'rows');
    this.rows.setAttribute('role', 'listbox');
    const hd = el('div', 'hd');
    hd.append(this.query, close);
    const ft = el('div', 'ft');
    ft.append(el('span', '', '↑↓ move · ↵ pick · esc close'), cog);
    box.append(hd, this.rows, ft);
    root.append(style, box);
    this.box = box;
    return box;
  }

  private button(text: string, label: string, onClick: () => void): HTMLElement {
    const b = el('button', 'btn', text);
    b.setAttribute('aria-label', label);
    b.title = label;
    b.tabIndex = -1;
    b.addEventListener('click', onClick);
    return b;
  }

  private row(hit: Hit, i: number): HTMLElement {
    const row = el('div', i === this.active ? 'row on' : 'row');
    row.setAttribute('role', 'option');
    row.append(this.face(hit), el('span', 'c', `:${hit.code}:`), this.star(hit));
    // Only a real pointer move selects: Chrome also fires mousemove when the list appears under a still pointer.
    row.addEventListener('mousemove', (e) => (e.movementX || e.movementY) && this.select(i));
    row.addEventListener('click', () => this.actions.pick(hit));
    return row;
  }

  /** The pin toggle at the end of a row (its ☆/★ is CSS, so a row's text stays the emoji and its :code:). */
  private star(hit: Hit): HTMLElement {
    const b = el('button', hit.pinned ? 'btn star on' : 'btn star');
    const label = hit.pinned ? `Unpin :${hit.code}:` : `Pin :${hit.code}:`;
    b.setAttribute('aria-label', label);
    b.title = hit.pinned ? 'Unpin' : 'Pin: show it at the top (a fully typed name still comes first)';
    b.tabIndex = -1;
    b.addEventListener('click', (e) => {
      e.stopPropagation(); // not a pick
      this.actions.pin(hit);
    });
    return b;
  }

  /** The left cell: the emoji, a text shortcut's text, or an image drawn on a canvas (never a data: URL load). */
  private face(hit: Hit): HTMLElement {
    if (hit.kind === 'image' && hit.thumb) {
      const c = el('canvas', 'e');
      c.width = c.height = THUMB_PX;
      void drawInto(c, hit.thumb).catch(() => undefined);
      return c;
    }
    return el('span', hit.kind === 'text' ? 'e t' : 'e', hit.e);
  }

  private select(i: number): void {
    const rows = this.rows;
    if (!rows || i === this.active) return;
    rows.children[this.active]?.classList.remove('on');
    rows.children[i]?.classList.add('on');
    rows.children[i]?.scrollIntoView({ block: 'nearest' });
    this.active = i;
  }

  /** Below the token if it fits, else above; if neither fits, the roomier side, scrolling. Never over the token. */
  private place(box: HTMLElement, at: Anchor): void {
    box.style.maxHeight = '';
    const { width, height } = box.getBoundingClientRect();
    const below = innerHeight - EDGE - (at.bottom + GAP);
    const above = at.top - GAP - EDGE;
    const goBelow = height <= below || (height > above && below >= above);
    const room = goBelow ? below : above;
    const h = Math.min(height, Math.max(room, 0));
    if (h < height) box.style.maxHeight = `${h}px`;
    box.style.left = `${Math.max(EDGE, Math.min(at.left, innerWidth - width - EDGE))}px`;
    box.style.top = `${goBelow ? at.bottom + GAP : at.top - GAP - h}px`;
  }
}
