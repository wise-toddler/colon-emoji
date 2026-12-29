# Colon Emoji

Emoji autocomplete for almost any text box. Type `:` and two or more letters (`:joy`, `:+1`, `:happy`, `:thumbs_up`),
pick from the list, and the emoji replaces what you typed.

- **Keys:** ↑/↓ move, Enter or Tab picks, Esc (or the list's ×) closes for the rest of that word; clicking a row picks it.
- **Yours first:** the ones you pick most come first among equally good matches; ☆ on a row pins it to the top whenever
  it matches (a fully typed name still comes first). The toolbar button turns it off for a site.
- **Matches:** GitHub/Slack shortcodes, CLDR names and keywords, plus emojilib's extra words (ranked below those);
  popular emoji first.
- **Works in:** inputs, textareas and rich editors, iframes and shadow DOM included. Checked live: ProseMirror,
  Lexical, Draft.js, Slate, Quill, CKEditor 5, TinyMCE, Wikipedia search (`npm run sites`).
- **Doesn't trigger on:** `http://`, `10:30` or `word:word`; the fields and sites it never touches are under Privacy.
- **Not supported:** Google Docs and Figma (canvas editors; skipped on purpose).

## Privacy
- **Permissions:** `storage` (your own emoji, pins, pick counts and per-site choices, on this device), access to http/https pages (the script has to run where you type, to see `:word` and show the list), and `scripting` (after an update, to put the script back into tabs that were already open, so they keep working without a reload).
- **Network:** none. Nothing is fetched or sent anywhere, and there is no remote code. Search runs in the extension's own background worker.
- **Stored, on this device only:** your own emoji (names, keywords, text shortcuts, pictures and their thumbnails); a count per emoji you pick, so your usual ones come first (no sites, no text, no times; switch it off or clear it under My emoji → Your picks); your pins; the sites you turned it off for. Typed text is never stored: the script reads only the ~64 characters before the caret, in the focused box.
- **When you pick one of your pictures,** it is pasted into the box you're typing in, like any paste, and the site may then upload it. (Known gap: a site that cancels pastes only to block them looks like one that took the picture as an attachment, so the `:name` goes and nothing appears.)
- **Never in:** password or one-time-code fields, code editors (CodeMirror, Monaco, Ace), or hidden key-catcher boxes. **Skipped sites:** WhatsApp Web, Slack, Discord, GitHub (their own `:` lists), Google Docs and Figma (canvas editors): `SKIP_SITES` in `lib/skip.ts`.

## Your own emoji
Click ⚙ in the list (or the extension's Options) to open **My emoji**: add a picture (PNG, GIF, WebP or JPG; GIFs stay
animated up to 256 KB) or a text shortcut (`:shrug` → ¯\\_(ツ)_/¯), with optional keywords. Pictures go into editors that take
pasted images; in plain text boxes only text shortcuts are offered. **Export** saves them to a file and **Import** adds
them back: do that before reinstalling, since removing the extension removes them.

## Size (v0.4.0)
| Part | Size |
|---|---|
| Content script (loaded on every page) | 19.5 KB |
| Background worker (emoji index: 1923 emoji with names, keywords and extra search words) | 283 KB |
| Store package, `npm run zip` (Chrome and Edge use the same zip) | 103 KB |

Keystroke → list: about 0.4 ms per search in the worker; the first list after the worker wakes takes 44–53 ms
(headless Chromium, M-series Mac).

## Store
Listing text, permission justifications and the image list: [`store/LISTING.md`](store/LISTING.md). Images:
`npm run store:shots` (from our own demo page, `store/demo.html`). Privacy policy: [`PRIVACY.md`](PRIVACY.md),
published as `docs/privacy.html` (`npm run docs`).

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

## Credits
Emoji data from [emojibase](https://github.com/milesj/emojibase) (MIT, © Miles Johnson) and
[emojilib](https://github.com/muan/emojilib) (MIT, © Mu-An Chiou); both notices ship in the package as
`THIRD_PARTY_NOTICES.txt`.

## License
[MIT](LICENSE). The bundled emoji data keeps its own MIT notices (see Credits).
