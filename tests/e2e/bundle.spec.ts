// The built extension makes no network calls: no fetch, XHR, WebSocket, beacon or EventSource anywhere in it.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const OUT = path.resolve(import.meta.dirname, '../../.output/chrome-mv3');
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => (statSync(path.join(dir, f)).isDirectory() ? files(path.join(dir, f)) : [path.join(dir, f)]));

test('the built extension has no network APIs', () => {
  const hits = files(OUT)
    .filter((f) => /\.(js|html)$/.test(f))
    .flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/\b(fetch|XMLHttpRequest|WebSocket|sendBeacon|EventSource)\s*\(/g)]
      .map((m) => `${path.relative(OUT, f)}: ${m[1]}`));
  expect(hits).toEqual([]);
});
