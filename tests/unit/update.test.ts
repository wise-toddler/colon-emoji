import { describe, expect, it, vi } from 'vitest';
import { reinject } from '../../lib/reinject';
import { CHECK_EVERY_MS, makeUpdateCheck } from '../../lib/self-update';

function setup(onDisk: () => Promise<unknown>, pageOpen = async () => false) {
  let t = 1000;
  const reload = vi.fn();
  const check = makeUpdateCheck({ onDisk, running: () => '0.3.1', pageOpen, reload, now: () => t });
  return { check, reload, later: (ms: number) => (t += ms) };
}

describe('installed/ self-update check', () => {
  it('reloads when manifest.json on disk has another version', async () => {
    const { check, reload } = setup(async () => '0.3.2');
    await check();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('does nothing for the same version', async () => {
    const { check, reload } = setup(async () => '0.3.1');
    await check();
    expect(reload).not.toHaveBeenCalled();
  });

  it('looks at most every 10 s', async () => {
    const onDisk = vi.fn(async () => '0.3.1');
    const { check, later } = setup(onDisk);
    await check();
    later(CHECK_EVERY_MS - 1);
    await check();
    expect(onDisk).toHaveBeenCalledTimes(1);
    later(1);
    await check();
    expect(onDisk).toHaveBeenCalledTimes(2);
  });

  it('ignores a missing or half-written manifest, and tries again later', async () => {
    let disk: () => Promise<unknown> = () => Promise.reject(new SyntaxError('Unexpected end of JSON'));
    const { check, reload, later } = setup(() => disk());
    await check();
    expect(reload).not.toHaveBeenCalled();
    disk = async () => '0.3.2';
    later(CHECK_EVERY_MS);
    await check();
    expect(reload).toHaveBeenCalledOnce();
  });
});

describe('installed/ self-update and open extension pages', () => {
  it('waits while My emoji (or the popup) is open, then reloads at the next chance', async () => {
    let open = true;
    const { check, reload } = setup(async () => '0.3.2', async () => open);
    await check();
    expect(reload).not.toHaveBeenCalled();
    open = false;
    await check(); // no 10 s wait after a deferral
    expect(reload).toHaveBeenCalledOnce();
  });
});

describe('re-inject after an update', () => {
  it('injects into every tab that can take it; refusing, discarded and id-less tabs stop nothing', async () => {
    const injected: number[] = [];
    const inject = async (id: number) => {
      if (id === 2) throw new Error('Frame with ID 0 is showing error page');
      injected.push(id);
    };
    await reinject([{ id: 1 }, { id: 2 }, { id: 3, discarded: true }, {}, { id: 4 }], inject);
    expect(injected).toEqual([1, 4]);
  });
});
