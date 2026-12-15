// The suggestion list: WhatsApp-like rows (emoji + :code:) in the closed shadow root, never taking focus.
import type { Anchor } from './caret';
import { shadow } from './host';
import type { Hit } from './search';

const GAP = 4;
const EDGE = 8;

const CSS = `
.box { position: fixed; min-width: 200px; max-width: 320px; padding: 4px; border-radius: 10px; box-sizing: border-box;
  background: #fff; color: #111b21; box-shadow: 0 4px 16px rgba(11, 20, 26, .18), 0 0 0 1px rgba(11, 20, 26, .06);
  font: 14px/1.3 system-ui, -apple-system, "Segoe UI", sans-serif; user-select: none; cursor: default;
  overflow-y: auto; overscroll-behavior: contain; }
.row { display: flex; align-items: center; gap: 10px; padding: 5px 10px; border-radius: 6px; white-space: nowrap; }
.row.on { background: #e7fce3; }
.e { font-size: 20px; width: 26px; text-align: center; font-family: "Apple Color Emoji", "Segoe UI Emoji", sans-serif; }
.c { overflow: hidden; text-overflow: ellipsis; color: #54656f; }
.row.on .c { color: #111b21; }
@media (prefers-color-scheme: dark) {
  .box { background: #233138; color: #e9edef; box-shadow: 0 4px 16px rgba(0, 0, 0, .5); }
  .row.on { background: #2a3942; }
  .c, .row.on .c { color: #d1d7db; }
}`;

export class Popup {
  private box: HTMLElement | null = null;
  private hits: Hit[] = [];
  private active = 0;

  constructor(private onPick: (hit: Hit) => void) {}

  get isOpen(): boolean {
    return this.box !== null && this.box.isConnected && !this.box.hidden;
  }

  /** Shows `hits` under (or above, if no room) the anchor, first row selected. */
  show(hits: Hit[], at: Anchor): void {
    const box = this.ensureBox();
    this.hits = hits;
    this.active = 0;
    box.replaceChildren(...hits.map((h, i) => this.row(h, i)));
    box.hidden = false;
    this.place(box, at);
  }

  /** Keeps the open list next to its token (the page or the field scrolled). */
  moveTo(at: Anchor): void {
    if (this.isOpen && this.box) this.place(this.box, at);
  }

  hide(): void {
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
    const style = document.createElement('style');
    style.textContent = CSS;
    const box = document.createElement('div');
    box.className = 'box';
    box.setAttribute('role', 'listbox');
    // Keep focus (and the caret) in the text box when the list is clicked.
    box.addEventListener('mousedown', (e) => e.preventDefault());
    root.append(style, box);
    this.box = box;
    return box;
  }

  private row(hit: Hit, i: number): HTMLElement {
    const row = document.createElement('div');
    row.className = i === this.active ? 'row on' : 'row';
    row.setAttribute('role', 'option');
    const e = document.createElement('span');
    e.className = 'e';
    e.textContent = hit.e;
    const c = document.createElement('span');
    c.className = 'c';
    c.textContent = `:${hit.code}:`;
    row.append(e, c);
    // Only a real pointer move selects: Chrome also fires mousemove when the list appears under a still pointer.
    row.addEventListener('mousemove', (e) => (e.movementX || e.movementY) && this.select(i));
    row.addEventListener('click', () => this.onPick(hit));
    return row;
  }

  private select(i: number): void {
    if (!this.box || i === this.active) return;
    this.box.children[this.active]?.classList.remove('on');
    this.box.children[i]?.classList.add('on');
    this.box.children[i]?.scrollIntoView({ block: 'nearest' });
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
