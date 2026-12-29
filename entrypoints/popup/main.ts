// The toolbar popup: an "On for <site>" switch for the current tab, and a way to My emoji.
import { browser } from 'wxt/browser';
import { isOff, OFF_KEY, parseOff } from '../../lib/sites';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** The tab this popup is about: the active one (tests open the popup as a page and pass ?tab=). */
async function tabId(): Promise<number | undefined> {
  const given = Number(new URLSearchParams(location.search).get('tab'));
  if (given) return given;
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  return tab?.id;
}

/** The site of that tab's top frame, asked from colon-emoji's own script there ('' where it doesn't run). */
async function siteOf(id: number | undefined): Promise<string> {
  if (id === undefined) return '';
  try {
    const host: unknown = await browser.tabs.sendMessage(id, { type: 'host' }, { frameId: 0 });
    return typeof host === 'string' ? host : '';
  } catch {
    return ''; // browser pages, skipped sites, or a tab opened before the extension was installed
  }
}

/** Turns colon-emoji off (or back on) for `host`; on also clears any parent domain that had turned it off. */
async function setOn(host: string, on: boolean): Promise<void> {
  const off = parseOff((await browser.storage.local.get(OFF_KEY))[OFF_KEY]);
  const next = on ? off.filter((o) => !isOff([o], host)) : [...new Set([...off, host])];
  await browser.storage.local.set({ [OFF_KEY]: next });
}

async function main(): Promise<void> {
  $('mine').addEventListener('click', () => void browser.runtime.openOptionsPage());
  const host = await siteOf(await tabId());
  if (!host) {
    $('na').hidden = false;
    return;
  }
  const off = parseOff((await browser.storage.local.get(OFF_KEY))[OFF_KEY]);
  const box = $<HTMLInputElement>('on');
  $('host').textContent = host;
  box.checked = !isOff(off, host);
  $('site-row').hidden = false;
  box.addEventListener('change', () => void setOn(host, box.checked));
}

void main();
