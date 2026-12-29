// After an update the old content scripts are cut off: put the new one into every open tab (no refresh needed).

export interface Tab {
  id?: number;
  discarded?: boolean;
}

/** Injects into every open http(s) tab that can take it; a tab that refuses (error page, web store, PDF) is skipped. */
export async function reinject(tabs: Tab[], inject: (tabId: number) => Promise<unknown>): Promise<void> {
  await Promise.all(
    tabs.map(async (t) => {
      if (t.id === undefined || t.discarded) return;
      await inject(t.id).catch(() => undefined);
    }),
  );
}
