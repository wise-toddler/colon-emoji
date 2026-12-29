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
    expect(parseOff('a.com')).toEqual([]);
  });
});
