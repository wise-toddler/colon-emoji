// Pure: finds a ":query" token right before the caret, the way WhatsApp opens its emoji list.

/** A ":query" token ending at the caret; `length` counts the colon. */
export interface Trigger {
  query: string;
  length: number;
}

export const MIN_QUERY = 2;
const MAX_QUERY = 32;

// The ":" must start the text or follow a space/opening bracket/quote, so "http://x" and "10:30" never trigger.
const TOKEN = new RegExp(`(?:^|[\\s(\\[{"'])(:([a-z0-9_+\\-]{${MIN_QUERY},${MAX_QUERY}}))$`, 'i');

/** The trigger token at the end of `before` (the text before the caret), or null. */
export function findTrigger(before: string): Trigger | null {
  const [, token, query] = TOKEN.exec(before) ?? [];
  return token && query ? { query, length: token.length } : null;
}
