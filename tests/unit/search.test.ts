import { describe, expect, it } from 'vitest';
import rows from '../../data/emoji.json';
import { buildIndex, search, type Row } from '../../lib/search';

const index = buildIndex(rows as Row[]);
const top = (q: string, n = 1) => search(index, q, n).map((h) => h.e);

describe('search', () => {
  it('puts the exact shortcode first', () => {
    expect(top('joy')).toEqual(['😂']);
    expect(top('fire')).toEqual(['🔥']);
    expect(top('heart')).toEqual(['❤️']);
  });

  it('matches shortcodes with symbols', () => {
    expect(top('+1')).toEqual(['👍']);
    expect(top('-1')).toEqual(['👎']);
  });

  it('matches CLDR names with _ for spaces', () => {
    expect(top('thumbs_up')).toEqual(['👍']);
    expect(top('face_with_tears')).toEqual(['😂']);
  });

  it('matches keywords like WhatsApp does', () => {
    expect(top('lol', 3)).toContain('😂');
    expect(top('happy', 8).length).toBe(8);
  });

  it('is case-insensitive', () => {
    expect(top('JOY')).toEqual(['😂']);
  });

  it('ranks prefix matches above keyword matches', () => {
    const hits = search(index, 'smil', 8);
    expect(hits[0]?.code.startsWith('smil')).toBe(true);
  });

  it('returns nothing for gibberish and respects the limit', () => {
    expect(search(index, 'zzqxj', 8)).toEqual([]);
    expect(search(index, 'fa', 3)).toHaveLength(3);
  });

  it('drops skin-tone components and regional letters', () => {
    expect(index.some((x) => x.label.startsWith('regional indicator'))).toBe(false);
    expect(index.some((x) => x.label === 'light skin tone')).toBe(false);
  });
});
