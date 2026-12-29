// What the worker keeps in storage: read once at start, kept current from change events, and written one key at a
// time (read fresh, changed, written back) so nothing saved is ever overwritten with a stale or empty copy.
import { CUSTOM_KEY, parseCustoms, type Custom } from './custom';
import { OFF_KEY, parseOff } from './sites';
import { LEARN_KEY, parsePins, parseUsage, PINS_KEY, USAGE_KEY, type Usage } from './usage';

export interface Stored {
  customs: Custom[];
  off: string[];
  usage: Usage;
  pins: string[];
  /** Learning from picks is on unless switched off. */
  learn: boolean;
}

export const STORED_KEYS = [CUSTOM_KEY, OFF_KEY, USAGE_KEY, PINS_KEY, LEARN_KEY];

/** Everything the worker keeps, from raw storage values. */
export function parseStored(v: Record<string, unknown>): Stored {
  return {
    customs: parseCustoms(v[CUSTOM_KEY]),
    off: parseOff(v[OFF_KEY]),
    usage: parseUsage(v[USAGE_KEY]),
    pins: parsePins(v[PINS_KEY]),
    learn: v[LEARN_KEY] !== false,
  };
}

/** The raw values the worker keeps, from `get` (chrome.storage.local.get); {} if the read fails (search still works). */
export async function readStored(get: (keys: string[]) => Promise<Record<string, unknown>>): Promise<Record<string, unknown>> {
  try {
    return { ...(await get(STORED_KEYS)) };
  } catch {
    return {};
  }
}

type Get = (key: string) => Promise<Record<string, unknown>>;
type Set = (items: Record<string, unknown>) => Promise<void>;

/** Changes one key at a time, in order: reads it fresh, applies `change`, writes it back. If the read fails nothing is
 * written (what's saved can't be seen, so it isn't overwritten). Resolves to the written value, or undefined. */
export function serialWriter(get: Get, set: Set): (key: string, change: (old: unknown) => unknown) => Promise<unknown> {
  let queue: Promise<unknown> = Promise.resolve();
  return (key, change) => {
    const run = queue.then(async () => {
      let old: unknown;
      try {
        old = (await get(key))[key];
      } catch {
        return undefined;
      }
      const next = change(old);
      await set({ [key]: next });
      return next;
    });
    queue = run.catch(() => undefined);
    return run.catch(() => undefined);
  };
}
