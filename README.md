# Colon Emoji

WhatsApp-style emoji autocomplete for any text box. Type `:` and two or more letters (`:joy`, `:+1`, `:happy`, `:thumbs_up`),
pick from the list, and the emoji replaces what you typed.

- **Keys:** ↑/↓ move, Enter or Tab picks, Esc closes; clicking a row picks it too.
- **Matches:** GitHub/Slack shortcodes, CLDR names and keywords; popular emoji first.
- **Works in:** inputs, textareas and rich editors, iframes and shadow DOM included. Checked live: ProseMirror,
  Lexical, Draft.js, Slate, Quill, CKEditor 5, TinyMCE, Wikipedia search (`npm run sites`).
- **Stays out of:** password and one-time-code fields, `http://`, `10:30`, `word:word`, and sites with their own list
  (WhatsApp Web, Slack, Discord, GitHub: `SKIP_SITES` in `lib/skip.ts`).
- **Not supported:** Google Docs (it draws text on a canvas).

## Privacy
- **No permissions:** the manifest has no `permissions` key; only a content script on http/https pages, which is needed to see typing.
- **No network:** nothing is fetched or sent anywhere, and there is no remote code. Search runs in the extension's own background worker.
- **No storage:** nothing is saved; the script reads only the ~64 characters before the caret, and only in the focused text box.
- **Never in:** password or one-time-code fields, code editors (CodeMirror, Monaco, Ace), or hidden key-catcher boxes.
- **Skipped sites:** WhatsApp Web, Slack, Discord, GitHub (their own `:` lists), Google Docs and Figma (canvas editors): `SKIP_SITES` in `lib/skip.ts`.

## Size (v0.1.0)
| Part | Size |
|---|---|
| Content script (loaded on every page) | 12.6 KB |
| Background worker (emoji index: 1923 emoji, 175 KB) | 187 KB |
| Store package, `npm run zip` (Chrome and Edge use the same zip) | 58 KB |

Keystroke → list: 2–9 ms warm, 44–53 ms when the worker has to wake up (headless Chromium, M-series Mac).

## Develop
```
npm install
npm run dev:edge      # Edge on a separate test profile, reloads on save
npm run build         # .output/chrome-mv3 (Chrome and Edge); build:firefox for Firefox
npm run zip           # .output/colon-emoji-<version>-chrome.zip, the package for Chrome Web Store and Edge Add-ons
npm test              # unit tests (vitest)
npm run e2e           # Playwright, headless Chromium with the built extension (run `npm run build` first)
npm run mutate        # breaks each guard in turn; the e2e tests must catch every one
npm run sites         # real-site smoke on public editor demos (network, logged out, typing only)
npm run data          # regenerates data/emoji.json from emojibase-data
```
