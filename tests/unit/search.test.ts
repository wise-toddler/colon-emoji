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

describe('extra words from emojilib', () => {
  // The top results before emojilib's words came in (0.3.2): they must not change.
  const BEFORE: Record<string, string[]> = {
    100: ['💯', '💶'], fire: ['🔥', '🧑‍🚒', '🚒'], ok: ['🆗', '👌', '🙆'], sad: ['😥', '😭', '🥺'],
    heart: ['❤️', '😍', '♥️'], joy: ['😂', '😹', '🕹️'], smile: ['😄', '😃', '😺'], lol: ['🍭', '😂', '🤣'],
    thumbs_up: ['👍'], cry: ['😢', '😿', '🔮'], love: ['💌', '🤟', '🏩'], party: ['🎉', '🥳', '😜'],
    check: ['✅', '☑️', '✔️'], eyes: ['👀', '😊', '😁'], clap: ['👏', '🎬', '🪭'], pray: ['🙏', '📿', '🤲'],
    cool: ['🆒', '😎', '😛'], laugh: ['😆', '😂', '🤣'], ship: ['🚢', '⚓', '🛳️'],
  };

  it('keeps the top results of common queries', () => {
    for (const [q, want] of Object.entries(BEFORE)) {
      expect(search(index, q, 3).map((h) => h.e).slice(0, want.length), q).toEqual(want);
    }
  });

  it('finds more for words the CLDR keywords lack', () => {
    expect(search(index, 'pink', 8).length).toBe(8);
    expect(top('pink', 8)).toContain('🌸');
    expect(top('deploy', 8)).toContain('🚀');
    expect(top('valentines', 8)).toContain('❤️'); // matched although emojilib writes ❤ without U+FE0F
  });

  it('keeps prefix noise below the real matches', () => {
    const bug = top('bug', 8);
    expect(bug.indexOf('📯')).toBeGreaterThan(bug.indexOf('🐞')); // bugle after the bugs
  });
});
