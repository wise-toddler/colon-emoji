// Reads what the worker needs from storage, falling back to nothing (never to no answers) if storage fails.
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

/** What the worker keeps, from `get` (chrome.storage.local.get); empty if the read fails. */
export async function loadStored(get: (keys: string[]) => Promise<Record<string, unknown>>): Promise<Stored> {
  try {
    return parseStored(await get(STORED_KEYS));
  } catch {
    return parseStored({}); // built-in emoji still answer
  }
}
