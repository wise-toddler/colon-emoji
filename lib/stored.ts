// Reads what the worker needs from storage, falling back to nothing (never to no answers) if storage fails.
import { CUSTOM_KEY, parseCustoms, type Custom } from './custom';
import { OFF_KEY, parseOff } from './sites';

export interface Stored {
  customs: Custom[];
  off: string[];
}

/** Your emoji and the off list from `get` (chrome.storage.local.get); empty if the read fails. */
export async function loadStored(get: (keys: string[]) => Promise<Record<string, unknown>>): Promise<Stored> {
  try {
    const v = await get([CUSTOM_KEY, OFF_KEY]);
    return { customs: parseCustoms(v[CUSTOM_KEY]), off: parseOff(v[OFF_KEY]) };
  } catch {
    return { customs: [], off: [] }; // built-in emoji still answer
  }
}
