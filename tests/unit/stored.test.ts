import { describe, expect, it } from 'vitest';
import { parseStored, readStored, serialWriter } from '../../lib/stored';

describe('reading what the worker keeps', () => {
  it('parses your emoji, the off list, counts, pins and the learn switch', () => {
    expect(parseStored({ custom: [{ name: 'shrug', kind: 'text', text: 'meh', tags: [] }], off: ['a.com'], usage: { '🔥': 2 }, pins: ['🧯'] }))
      .toEqual({ customs: [{ name: 'shrug', kind: 'text', text: 'meh', tags: [] }], off: ['a.com'], usage: { '🔥': 2 }, pins: ['🧯'], learn: true });
  });

  it('carries on with nothing when the read fails, so search still answers', async () => {
    await expect(readStored(() => Promise.reject(new Error('IO error')))).resolves.toEqual({});
    expect(parseStored({})).toEqual({ customs: [], off: [], usage: {}, pins: [], learn: true });
  });
});

describe('writing one key at a time', () => {
  /** A fake storage whose reads and writes take a little while, like the real one. */
  function fakeStorage(initial: Record<string, unknown>, failReads = false) {
    const data = { ...initial };
    let sets = 0;
    const later = () => new Promise((r) => setTimeout(r, 1));
    return {
      data,
      sets: () => sets,
      get: async (k: string) => {
        await later();
        if (failReads) throw new Error('IO error');
        return { [k]: data[k] };
      },
      set: async (v: Record<string, unknown>) => {
        await later();
        sets++;
        Object.assign(data, v);
      },
    };
  }

  it('applies changes made at the same time one after another, losing none', async () => {
    const s = fakeStorage({ n: 0 });
    const write = serialWriter(s.get, s.set);
    await Promise.all([1, 2, 3].map(() => write('n', (old) => (old as number) + 1)));
    expect(s.data.n).toBe(3);
  });

  it('writes nothing when it cannot read what is saved', async () => {
    const s = fakeStorage({ pins: ['🧯'] }, true);
    const write = serialWriter(s.get, s.set);
    expect(await write('pins', () => ['🔥'])).toBeUndefined();
    expect(s.sets()).toBe(0);
    expect(s.data.pins).toEqual(['🧯']);
  });
});
