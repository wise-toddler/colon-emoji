// Only in the build that lives in installed/ (SELF_UPDATE=1): reload when that folder holds another version.

export const CHECK_EVERY_MS = 10_000;

export interface UpdateDeps {
  /** The version in manifest.json on disk (throws while it's missing or half-written). */
  onDisk(): Promise<unknown>;
  running(): string;
  reload(): void;
  now(): number;
}

/** A check that reloads when the version on disk differs from the running one; it looks at most every 10 s. */
export function makeUpdateCheck(deps: UpdateDeps): () => Promise<void> {
  let last = -Infinity;
  return async () => {
    const now = deps.now();
    if (now - last < CHECK_EVERY_MS) return;
    last = now;
    try {
      const version = await deps.onDisk();
      if (typeof version === 'string' && version !== deps.running()) deps.reload();
    } catch {
      // Missing or half-written: look again next time.
    }
  };
}
