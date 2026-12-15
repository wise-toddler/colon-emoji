// The one element colon-emoji adds to a page: a host with a closed shadow root, made on first use.

const TAG = 'colon-emoji-ui';
let host: HTMLElement | null = null;
let root: ShadowRoot | null = null;

/** The closed shadow root (created and attached on first call; re-attached if the page removed it). */
export function shadow(): ShadowRoot {
  if (!host || !root) {
    host = document.createElement(TAG);
    host.style.cssText = 'all: initial; position: fixed; top: 0; left: 0; z-index: 2147483647;';
    root = host.attachShadow({ mode: 'closed' });
  }
  if (!host.isConnected) document.documentElement.append(host);
  return root;
}

/** True when an event passed through colon-emoji's own UI. */
export function isOwnEvent(e: Event): boolean {
  return host !== null && e.composedPath().includes(host);
}

/** Removes the host (the extension was reloaded or removed). */
export function removeHost(): void {
  host?.remove();
  host = null;
  root = null;
}
