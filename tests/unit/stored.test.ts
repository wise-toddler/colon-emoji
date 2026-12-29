import { describe, expect, it } from 'vitest';
import { loadStored } from '../../lib/stored';

describe('loading from storage', () => {
  it('reads your emoji and the off list', async () => {
    const got = await loadStored(async () => ({ custom: [{ name: 'shrug', kind: 'text', text: 'meh', tags: [] }], off: ['a.com'] }));
    expect(got).toEqual({ customs: [{ name: 'shrug', kind: 'text', text: 'meh', tags: [] }], off: ['a.com'] });
  });

  it('carries on with nothing when the read fails, so search still answers', async () => {
    await expect(loadStored(() => Promise.reject(new Error('IO error')))).resolves.toEqual({ customs: [], off: [] });
  });
});
