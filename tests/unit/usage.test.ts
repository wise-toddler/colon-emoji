import { describe, expect, it } from 'vitest';
import rows from '../../data/emoji.json';
import { buildIndex, search, type Row } from '../../lib/search';
import { FADE, parsePins, parseUsage, recordPick } from '../../lib/usage';

const index = buildIndex(rows as Row[]);
const top = (q: string, prefs: { usage?: Record<string, number>; pins?: string[] }, n = 3) =>
  search(index, q, n, true, { usage: prefs.usage ?? {}, pins: new Set(prefs.pins ?? []) }).map((h) => h.e);

describe('pick counts', () => {
  it('count a pick and fade the others a little', () => {
    const u = recordPick(recordPick({}, '🔥'), '🚒');
    expect(u['🚒']).toBe(1);
    expect(u['🔥']).toBeCloseTo(FADE);
  });

  it('forget tiny counts and keep at most 300', () => {
    let u: Record<string, number> = { '🔥': 0.051 };
    u = recordPick(u, '🚒');
    expect(u['🔥']).toBeUndefined();
    for (let i = 0; i < 400; i++) u = recordPick(u, `my:e${i}`);
    expect(Object.keys(u).length).toBeLessThanOrEqual(300);
  });

  it('keep only emoji or my:name keys with sane counts from storage', () => {
    expect(parseUsage({ '🔥': 2, 'my:shrug': 1, 'bad key': 3, '🚒': -1, '🧯': 'x' })).toEqual({ '🔥': 2, 'my:shrug': 1 });
    expect(parsePins(['🔥', '🔥', 'my:ok', 'a b', 7])).toEqual(['🔥', 'my:ok']);
  });
});

describe('ranking with your picks and pins', () => {
  it('your usual one comes first among equally good matches', () => {
    expect(top(':fir'.slice(1), {})[0]).toBe('🔥');
    expect(top('fir', { usage: { '🚒': 3 } })[0]).toBe('🚒');
  });

  it('but a better match still wins: exact beats a much-used prefix match', () => {
    expect(top('fire', { usage: { '🚒': 50 } })[0]).toBe('🔥');
  });

  it('and a name starting with the word beats a much-used one that only has it mid-name', () => {
    // 🙂 is "slightly_smiling_face": ":smi" matches it mid-name, below the names that start with "smi".
    expect(top('smi', { usage: { '🙂': 50 } })[0]).toBe(top('smi', {})[0]);
    expect(top('smi', {})[0]).not.toBe('🙂');
  });

  it('pinned ones come first whenever they match, and only then', () => {
    expect(top('fir', { pins: ['🧯'] })[0]).toBe('🧯');
    expect(top('joy', { pins: ['🧯'] })).not.toContain('🧯');
    expect(search(index, 'fir', 1, true, { usage: {}, pins: new Set(['🧯']) })[0]?.pinned).toBe(true);
  });

  it('a fully typed name still beats a pin (":fire" + Enter is 🔥, even with 🚒 pinned)', () => {
    expect(top('fire', { pins: ['🚒'] }).slice(0, 2)).toEqual(['🔥', '🚒']);
  });

  it('sends the page only what each row shows: no counts', () => {
    const [hit] = search(index, 'fir', 1, true, { usage: { '🔥': 9 }, pins: new Set() });
    expect(Object.keys(hit!).sort()).toEqual(['code', 'e', 'key', 'kind', 'thumb'].sort());
  });
});

describe('no history', () => {
  it('gives exactly the order without any picks or pins', () => {
    const none = { usage: {}, pins: new Set<string>() };
    for (const q of ['fi', 'fir', 'fire', 'he', 'heart', 'sm', 'smi', 'ok', 'pink', 'party', 'joy', 'thu', '+1', 'cry', 'sad']) {
      expect(search(index, q, 8, true, none), q).toEqual(search(index, q, 8));
    }
  });
});
