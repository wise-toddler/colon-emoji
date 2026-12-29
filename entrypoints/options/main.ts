// The My emoji page: add your own (pictures and text shortcuts), delete them, back them up and restore them.
import { browser } from 'wxt/browser';
import {
  backupJson, CUSTOM_KEY, imageKey, MAX_IMAGE_BYTES, MAX_TEXT, MAX_TOTAL_BYTES, nameProblem, normalizeName,
  parseBackup, parseCustoms, parseTags, type Backup, type Custom,
} from '../../lib/custom';
import { dataUrlBytes } from '../../lib/image';
import { LEARN_KEY, parsePins, PINS_KEY, USAGE_KEY } from '../../lib/usage';

const FULL_PX = 128;
const THUMB_PX = 48;
const TYPES = ['image/png', 'image/gif', 'image/webp', 'image/jpeg'];
const CONFIRM_MS = 3000;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const form = $<HTMLFormElement>('add');
const nameIn = $<HTMLInputElement>('name');
const fileIn = $<HTMLInputElement>('file');
const textIn = $<HTMLTextAreaElement>('text');
const tagsIn = $<HTMLInputElement>('tags');
let customs: Custom[] = [];

/** Shows a status line (red when it's an error). */
function say(id: string, text: string, error = false): void {
  const p = $(id);
  p.textContent = text;
  p.classList.toggle('error', error);
}

const kind = (): Custom['kind'] => ((form.elements.namedItem('kind') as RadioNodeList).value === 'text' ? 'text' : 'image');

/** A PNG data URL of the picture scaled to fit `px` (never enlarged). */
function pngOf(bmp: ImageBitmap, px: number): string {
  const k = Math.min(1, px / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * k));
  c.height = Math.max(1, Math.round(bmp.height * k));
  c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}

const dataUrlOf = (blob: Blob) =>
  new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => fail(new Error("Couldn't read that file"));
    r.readAsDataURL(blob);
  });

/** Checks a picture by decoding it, then makes the stored image (GIFs kept, to stay animated) and its thumbnail. */
async function processImage(blob: Blob): Promise<{ full: string; thumb: string }> {
  if (!TYPES.includes(blob.type)) throw new Error('Use a PNG, GIF, WebP or JPG picture');
  if (blob.type === 'image/gif' && blob.size > MAX_IMAGE_BYTES) {
    throw new Error('GIFs must be under 256 KB (they are kept as they are, so they stay animated)');
  }
  const bmp = await createImageBitmap(blob).catch(() => {
    throw new Error("That file isn't a picture this browser can read");
  });
  try {
    const full = blob.type === 'image/gif' ? await dataUrlOf(blob) : pngOf(bmp, FULL_PX);
    if (full.length * 0.75 > MAX_IMAGE_BYTES) throw new Error('That picture is too big (max 256 KB)');
    return { full, thumb: pngOf(bmp, THUMB_PX) };
  } finally {
    bmp.close();
  }
}

/** Bytes everything colon-emoji keeps would take with `extra` more. */
async function bytesWith(extra: string[]): Promise<number> {
  const all = await browser.storage.local.get(null);
  return JSON.stringify(all).length + extra.reduce((n, s) => n + s.length, 0);
}

/** Saves the list plus new pictures, refusing to go over the storage cap. */
async function save(list: Custom[], images: Record<string, string>): Promise<void> {
  if ((await bytesWith(Object.values(images))) > MAX_TOTAL_BYTES) {
    throw new Error('Not enough room: your emoji can use 8 MB in all. Delete some first.');
  }
  try {
    await browser.storage.local.set({ [CUSTOM_KEY]: list, ...images });
  } catch (e) {
    throw new Error(`Couldn't save (browser storage may be full): ${(e as Error).message}`);
  }
  customs = list;
  render();
}

/** A new custom emoji from the form (and its picture, for an image). */
async function fromForm(name: string): Promise<{ custom: Custom; images: Record<string, string> }> {
  const tags = parseTags(tagsIn.value);
  if (kind() === 'text') {
    const text = textIn.value.trim();
    if (!text) throw new Error('Type the text this shortcut should put in');
    if (text.length > MAX_TEXT) throw new Error(`Keep it under ${MAX_TEXT} characters`);
    return { custom: { name, kind: 'text', text, tags }, images: {} };
  }
  const file = fileIn.files?.[0];
  if (!file) throw new Error('Choose a picture');
  const { full, thumb } = await processImage(file);
  return { custom: { name, kind: 'image', thumb, tags }, images: { [imageKey(name)]: full } };
}

async function onAdd(e: SubmitEvent): Promise<void> {
  e.preventDefault();
  const name = normalizeName(nameIn.value);
  const problem = nameProblem(name, customs.map((c) => c.name));
  if (problem) return say('msg', problem, true);
  try {
    const { custom, images } = await fromForm(name);
    await save([...customs, custom], images);
    form.reset();
    showKind();
    say('msg', `Added :${name}:`);
  } catch (err) {
    say('msg', (err as Error).message, true);
  }
}

/** Deletes on a second click within a few seconds (the first one asks). */
function deleteButton(c: Custom): HTMLButtonElement {
  const b = document.createElement('button');
  b.className = 'danger';
  b.textContent = 'Delete';
  b.addEventListener('click', async () => {
    if (b.dataset.sure !== '1') {
      b.dataset.sure = '1';
      b.textContent = 'Sure?';
      setTimeout(() => ((b.dataset.sure = ''), (b.textContent = 'Delete')), CONFIRM_MS);
      return;
    }
    // The list first, then the picture: a pick in between finds no entry, never an entry without its picture.
    await save(customs.filter((x) => x.name !== c.name), {});
    await browser.storage.local.remove(imageKey(c.name));
    // Its pin and its pick count go with it.
    const v = await browser.storage.local.get([PINS_KEY, USAGE_KEY]);
    const usage = { ...(v[USAGE_KEY] as Record<string, number> | undefined) };
    delete usage[`my:${c.name}`];
    await browser.storage.local.set({ [PINS_KEY]: parsePins(v[PINS_KEY]).filter((p) => p !== `my:${c.name}`), [USAGE_KEY]: usage });
    say('msg', `Deleted :${c.name}:`);
  });
  return b;
}

function item(c: Custom): HTMLLIElement {
  const li = document.createElement('li');
  li.dataset.name = c.name;
  let face: HTMLElement;
  if (c.kind === 'image' && c.thumb) {
    face = Object.assign(document.createElement('img'), { src: c.thumb, alt: '' });
  } else {
    face = Object.assign(document.createElement('div'), { textContent: 'Aa' });
  }
  face.className = 'face';
  const what = document.createElement('div');
  what.className = 'what';
  const n = Object.assign(document.createElement('div'), { className: 'n', textContent: `:${c.name}:` });
  const t = Object.assign(document.createElement('div'), {
    className: 't', textContent: c.kind === 'text' ? `types “${c.text}”` : 'picture',
  });
  what.append(n, t);
  if (c.tags.length) what.append(Object.assign(document.createElement('div'), { className: 'k', textContent: c.tags.join(', ') }));
  li.append(face, what, deleteButton(c));
  return li;
}

function render(): void {
  $('list').replaceChildren(...customs.map(item));
  $('count').textContent = customs.length ? `(${customs.length})` : '';
  $('empty').hidden = customs.length > 0;
  void bytesWith([]).then((n) => (
    $('usage').textContent = `Using ${(n / 1024).toFixed(0)} KB of ${MAX_TOTAL_BYTES / 1024 / 1024} MB.`
  ));
}

function showKind(): void {
  $('image-row').hidden = kind() !== 'image';
  $('text-row').hidden = kind() !== 'text';
}

/** Downloads every one of yours, pictures included, as a backup file. */
async function onExport(): Promise<void> {
  const keys = customs.filter((c) => c.kind === 'image').map((c) => imageKey(c.name));
  const pics = keys.length ? await browser.storage.local.get(keys) : {};
  const items: Backup[] = customs.map((c) =>
    c.kind === 'text'
      ? { name: c.name, kind: 'text', text: c.text, tags: c.tags }
      : { name: c.name, kind: 'image', image: pics[imageKey(c.name)] as string, tags: c.tags },
  );
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([backupJson(items)], { type: 'application/json' }));
  a.download = 'colon-emoji-backup.json';
  a.click();
  URL.revokeObjectURL(a.href);
  say('backup-msg', `Exported ${items.length}`);
}

/** Adds the emoji from a backup file; names already in use are skipped, pictures are checked again. */
async function onImport(): Promise<void> {
  const file = $<HTMLInputElement>('import').files?.[0];
  $<HTMLInputElement>('import').value = '';
  if (!file) return;
  const parsed = parseBackup(await file.text());
  if ('error' in parsed) return say('backup-msg', parsed.error, true);
  const list = [...customs];
  const images: Record<string, string> = {};
  let skipped = 0;
  for (const b of parsed.items) {
    if (nameProblem(b.name, list.map((c) => c.name))) {
      skipped++;
      continue;
    }
    if (b.kind === 'text') list.push({ name: b.name, kind: 'text', text: b.text, tags: b.tags });
    else {
      const { bytes, type } = dataUrlBytes(b.image ?? '');
      const pic = await processImage(new Blob([bytes], { type })).catch(() => null);
      if (!pic) {
        skipped++;
        continue;
      }
      list.push({ name: b.name, kind: 'image', thumb: pic.thumb, tags: b.tags });
      images[imageKey(b.name)] = pic.full;
    }
  }
  const added = list.length - customs.length;
  try {
    await save(list, images);
    say('backup-msg', `Imported ${added}${skipped ? `, skipped ${skipped} (name taken or bad picture)` : ''}`);
  } catch (err) {
    say('backup-msg', (err as Error).message, true);
  }
}

/** How a pin reads: the emoji itself, or :name: for one of yours. */
const pinLabel = (key: string) => (key.startsWith('my:') ? `:${key.slice(3)}:` : key);

/** Shows the pinned ones, each with an unpin button. */
function renderPins(pins: string[]): void {
  $('pins').replaceChildren(
    ...pins.map((key) => {
      const li = document.createElement('li');
      li.dataset.key = key;
      const x = Object.assign(document.createElement('button'), { textContent: '×', title: 'Unpin' });
      x.setAttribute('aria-label', `Unpin ${pinLabel(key)}`);
      x.addEventListener('click', () => void browser.storage.local.set({ [PINS_KEY]: pins.filter((p) => p !== key) }));
      li.append(Object.assign(document.createElement('span'), { textContent: pinLabel(key) }), x);
      return li;
    }),
  );
  $('pin-count').textContent = pins.length ? `(${pins.length})` : '';
  $('no-pins').hidden = pins.length > 0;
}

async function loadPicks(): Promise<void> {
  const v = await browser.storage.local.get([LEARN_KEY, PINS_KEY]);
  $<HTMLInputElement>('learn').checked = v[LEARN_KEY] !== false;
  renderPins(parsePins(v[PINS_KEY]));
}

/** Forgets the pick counts (and the pins, if ticked). */
async function onClear(): Promise<void> {
  const alsoPins = $<HTMLInputElement>('clear-pins').checked;
  await browser.storage.local.set({ [USAGE_KEY]: {}, ...(alsoPins && { [PINS_KEY]: [] }) });
  say('picks-msg', alsoPins ? 'History and pins cleared' : 'History cleared (pins kept)');
}

$('learn').addEventListener('change', () => void browser.storage.local.set({ [LEARN_KEY]: $<HTMLInputElement>('learn').checked }));
$('clear').addEventListener('click', () => void onClear());
void loadPicks();

form.addEventListener('submit', (e) => void onAdd(e));
form.addEventListener('change', showKind);
$('export').addEventListener('click', () => void onExport());
$('import').addEventListener('change', () => void onImport());
browser.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes[CUSTOM_KEY]) {
    customs = parseCustoms(changes[CUSTOM_KEY].newValue);
    render();
  }
  if (changes[PINS_KEY]) renderPins(parsePins(changes[PINS_KEY].newValue));
});
void browser.storage.local.get(CUSTOM_KEY).then((v) => {
  customs = parseCustoms(v[CUSTOM_KEY]);
  render();
});
