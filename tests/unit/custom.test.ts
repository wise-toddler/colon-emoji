import { describe, expect, it } from 'vitest';
import rows from '../../data/emoji.json';
import {
  backupJson, isImageData, nameProblem, normalizeName, parseBackup, parseCustoms, parseTags, type Custom,
} from '../../lib/custom';
import { buildIndex, search, type Row } from '../../lib/search';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';

describe('names and keywords', () => {
  it('normalizes typed names', () => {
    expect(normalizeName('  :Party_Parrot: ')).toBe('party_parrot');
  });

  it('only allows names the ":" trigger can type, once', () => {
    expect(nameProblem('ok_1', [])).toBe('');
    expect(nameProblem('a', [])).not.toBe('');
    expect(nameProblem('has space', [])).not.toBe('');
    expect(nameProblem('x'.repeat(33), [])).not.toBe('');
    expect(nameProblem('dup', ['dup'])).toContain('already exists');
  });

  it('splits keywords and drops junk', () => {
    expect(parseTags('Party, dance  party <b>')).toEqual(['party', 'dance']);
  });
});

describe('what storage and backups may hold', () => {
  it('accepts only base64 PNG/GIF/WebP/JPEG data URLs as pictures', () => {
    expect(isImageData(PNG)).toBe(true);
    expect(isImageData('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(isImageData('data:image/png,<svg onload=x>')).toBe(false);
    expect(isImageData('javascript:alert(1)')).toBe(false);
    expect(isImageData(42)).toBe(false);
  });

  it('keeps only well-formed customs', () => {
    const good: Custom[] = [
      { name: 'shrug', kind: 'text', text: '¯\\_(ツ)_/¯', tags: [] },
      { name: 'parrot', kind: 'image', thumb: PNG, tags: ['party'] },
    ];
    const bad = [{ name: 'x', kind: 'text', text: 'a', tags: [] }, { name: 'svg', kind: 'image', thumb: 'data:image/svg+xml;base64,AA', tags: [] },
      { name: 'empty', kind: 'text', text: '', tags: [] }, null, 'str'];
    expect(parseCustoms([...good, ...bad])).toEqual(good);
    expect(parseCustoms('nope')).toEqual([]);
  });

  it('round-trips a backup and refuses other files', () => {
    const items = [{ name: 'shrug', kind: 'text' as const, text: 'meh', tags: ['x'] }, { name: 'pic', kind: 'image' as const, image: PNG, tags: [] }];
    expect(parseBackup(backupJson(items))).toEqual({ items });
    expect(parseBackup('{')).toHaveProperty('error');
    expect(parseBackup('{"format":"other","emoji":[]}')).toHaveProperty('error');
    const mixed = JSON.parse(backupJson(items));
    mixed.emoji.push({ name: 'evil', kind: 'image', image: 'data:image/svg+xml;base64,AA', tags: [] });
    expect(parseBackup(JSON.stringify(mixed))).toEqual({ items });
  });
});

describe('search with your own emoji', () => {
  const customs: Custom[] = [
    { name: 'fire', kind: 'text', text: 'FIRE!', tags: [] },
    { name: 'partyparrot', kind: 'image', thumb: PNG, tags: ['dance'] },
  ];
  const index = buildIndex(rows as Row[], customs);

  it('puts yours before a built-in that matches as well', () => {
    expect(search(index, 'fire', 2).map((h) => h.e)).toEqual(['FIRE!', '🔥']);
  });

  it('finds pictures by name and keyword, with their thumbnail', () => {
    expect(search(index, 'partyp', 1)).toEqual([{ e: '', code: 'partyparrot', key: 'my:partyparrot', kind: 'image', thumb: PNG }]);
    expect(search(index, 'dance', 8).some((h) => h.code === 'partyparrot')).toBe(true);
  });

  it('leaves pictures out where they cannot go', () => {
    expect(search(index, 'partyp', 8, false)).toEqual([]);
  });
});
