# Colon Emoji

WhatsApp-style emoji autocomplete for any text box. Type `:` and two or more letters (`:joy`, `:+1`, `:happy`, `:thumbs_up`),
pick from the list, and the emoji replaces what you typed.

- **Keys:** ↑/↓ move, Enter or Tab picks, Esc closes; clicking a row picks it too.
- **Matches:** GitHub/Slack shortcodes, CLDR names and keywords; popular emoji first.
- **Works in:** inputs, textareas and contenteditable editors, iframes included (tested on fixture pages; real sites
  still to be tried).
- **Stays out of:** password and one-time-code fields, `http://`, `10:30`, `word:word`, and sites with their own list
  (WhatsApp Web, Slack, Discord, GitHub: `SKIP_SITES` in `lib/skip.ts`).
- **Not supported:** Google Docs (it draws text on a canvas).

## Privacy and permissions
No permissions beyond the content script on http/https pages, which is needed to see typing on every site. No network,
no storage, no remote code. The content script reads only the text just before the caret in the focused box, and
sends only the `:query` to the extension's own background worker, which holds the emoji index.

## Develop
```
npm install
npm run dev:edge      # Edge on a separate test profile, reloads on save
npm run build         # .output/chrome-mv3 (Chrome and Edge); build:firefox for Firefox
npm test              # unit tests (vitest)
npm run e2e           # Playwright, headless Chromium with the built extension (run `npm run build` first)
npm run mutate        # breaks each guard in turn; the e2e tests must catch every one
npm run data          # regenerates data/emoji.json from emojibase-data
```
