import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('published privacy policy', () => {
  it('docs/privacy.html matches PRIVACY.md (run npm run docs after editing it)', () => {
    const md = readFileSync(new URL('../../PRIVACY.md', import.meta.url), 'utf8');
    const html = readFileSync(new URL('../../docs/privacy.html', import.meta.url), 'utf8').replace(/<[^>]+>/g, '');
    const plain = (s: string) => s.replace(/\*\*|`|_/g, '').replace(/\s+/g, ' ').trim();
    for (const line of md.split('\n').filter((l) => /\w/.test(l))) {
      const text = plain(line.replace(/^#+ |^- |^ {2}/, '')).replace(/&/g, '&amp;').replace(/'/g, "'");
      expect(plain(html), line).toContain(text);
    }
  });
});
