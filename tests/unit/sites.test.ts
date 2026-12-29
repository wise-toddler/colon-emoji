import { describe, expect, it } from 'vitest';
import { hostOf, isOff, parseOff } from '../../lib/sites';

describe('per-site switch', () => {
  it('reads hostnames from web URLs only', () => {
    expect(hostOf('https://mail.example.com/u/0')).toBe('mail.example.com');
    expect(hostOf('about:srcdoc')).toBe('');
    expect(hostOf('chrome-extension://abc/options.html')).toBe('');
    expect(hostOf('not a url')).toBe('');
    expect(hostOf(undefined)).toBe('');
  });

  it('covers subdomains, but not look-alike domains', () => {
    expect(isOff(['example.com'], 'example.com')).toBe(true);
    expect(isOff(['example.com'], 'mail.example.com')).toBe(true);
    expect(isOff(['example.com'], 'badexample.com')).toBe(false);
    expect(isOff(['mail.example.com'], 'example.com')).toBe(false);
    expect(isOff(['example.com'], '')).toBe(false);
  });

  it('keeps only hostnames from storage', () => {
    expect(parseOff(['a.com', 7, 'x y', 'B.com', null])).toEqual(['a.com']);
    // Whatever the switch saved from URL.hostname must survive the next read.
    for (const url of ['http://my_site.example.com/', 'http://[::1]:8080/', 'http://127.0.0.1/']) {
      expect(parseOff([hostOf(url)])).toEqual([hostOf(url)]);
    }
    expect(parseOff('a.com')).toEqual([]);
  });
});

import { isSkipped } from '../../lib/skip';

describe('skip list check (for copies injected after an update)', () => {
  it('matches the skipped sites the way the manifest does', () => {
    expect(isSkipped('https://web.whatsapp.com/')).toBe(true);
    expect(isSkipped('https://www.figma.com/file/x')).toBe(true);
    expect(isSkipped('https://figma.com/')).toBe(true);
    expect(isSkipped('https://github.com/a/b')).toBe(true);
    expect(isSkipped('https://notgithub.com/')).toBe(false);
    expect(isSkipped('https://mail.google.com/')).toBe(false);
    expect(isSkipped('about:srcdoc')).toBe(false);
  });
});

import { looksLikeEmoji } from '../../lib/rival';

describe("what counts as a site's emoji list", () => {
  it('sees emoji and :names:, not times', () => {
    expect(looksLikeEmoji('🩷 :pink_heart:')).toBe(true);
    expect(looksLikeEmoji(':shipit:')).toBe(true);
    expect(looksLikeEmoji('Meeting at 12:30:45')).toBe(false);
    expect(looksLikeEmoji('fire station')).toBe(false);
  });
});
