// Where a character of an input/textarea sits on screen, via a hidden mirror div styled like the field.
import { shadow } from './host';

/** Box of one text line on screen, in viewport coordinates. */
export interface Anchor {
  left: number;
  top: number;
  bottom: number;
}

// Computed styles that change where text wraps and lands.
const COPIED = [
  'direction', 'boxSizing', 'width', 'height', 'overflowX', 'overflowY',
  'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderStyle',
  'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
  'fontStyle', 'fontVariant', 'fontWeight', 'fontStretch', 'fontSize', 'fontSizeAdjust', 'lineHeight', 'fontFamily',
  'textAlign', 'textTransform', 'textIndent', 'letterSpacing', 'wordSpacing', 'tabSize',
] as const;
const LINE_HEIGHT_FALLBACK = 1.2;

/** Screen box of the line at character `pos` of an input or textarea. */
export function fieldAnchor(el: HTMLInputElement | HTMLTextAreaElement, pos: number): Anchor {
  const css = getComputedStyle(el);
  const mirror = document.createElement('div');
  const s = mirror.style;
  for (const p of COPIED) s[p] = css[p];
  s.position = 'absolute';
  s.visibility = 'hidden';
  s.top = '0';
  s.left = '-99999px';
  s.whiteSpace = el instanceof HTMLTextAreaElement ? 'pre-wrap' : 'pre';
  s.overflowWrap = el instanceof HTMLTextAreaElement ? 'break-word' : 'normal';
  mirror.textContent = el.value.slice(0, pos);
  const marker = document.createElement('span');
  marker.textContent = el.value.slice(pos) || '.';
  mirror.append(marker);
  shadow().append(mirror);
  const box = el.getBoundingClientRect();
  // offsetLeft/Top count from the mirror's padding edge, so the border comes back in here.
  const left = box.left + parseFloat(css.borderLeftWidth) + marker.offsetLeft - el.scrollLeft;
  const top = box.top + parseFloat(css.borderTopWidth) + marker.offsetTop - el.scrollTop;
  mirror.remove();
  // A one-line input centres its text vertically, so the field's own box is the line.
  if (el instanceof HTMLInputElement) return { left, top: box.top, bottom: box.bottom };
  const line = parseFloat(css.lineHeight) || parseFloat(css.fontSize) * LINE_HEIGHT_FALLBACK;
  return { left, top, bottom: top + line };
}

/** Screen box of a DOM range (contenteditable), or of `fallback` when the range has no box. */
export function rangeAnchor(range: Range, fallback: Element): Anchor {
  const r = range.getBoundingClientRect();
  const box = r.width || r.height ? r : fallback.getBoundingClientRect();
  return { left: box.left, top: box.top, bottom: box.bottom };
}
