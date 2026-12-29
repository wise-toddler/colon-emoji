# Store listing: Colon Emoji (Chrome Web Store + Edge Add-ons)

Package: `npm run zip` → `.output/colon-emoji-<version>-chrome.zip` (the same zip for both stores).
Images: `npm run store:shots` → `store/images/` (all made from our own demo page).

## Name
Colon Emoji

## Summary (Chrome: max 132 characters; it's the manifest description)
Type ":" and a word in almost any text box to pick an emoji. Add your own pictures and text shortcuts. Works offline.

## Description (Edge: 250–10,000 characters)
Type a colon and a word in almost any text box, and Colon Emoji suggests matching emoji right there. Pick one with
Enter, Tab or a click, and it replaces what you typed. It's the quick emoji autocomplete you know from chat apps, now
in almost any text box on the web: email, social posts, chats, comments and forms.

• Find emoji by name or keyword: :fire, :thumbs_up, :+1, :happy, :pink, :ship
• Add your own: pictures (PNG, GIF, WebP or JPG; GIFs stay animated) and text shortcuts, such as :shrug → ¯\_(ツ)_/¯
• Your usual emoji come first, and you can pin favorites to the top
• Keyboard first: ↑ ↓ to move, Enter or Tab to pick, Esc to close
• Light and dark themes
• Stays out of the way: never in password fields or code editors, and on sites with their own emoji suggestions it
  lets theirs work
• Turn it off for any site from the toolbar button
• Back up your own emoji to a file and restore them in any browser

Doesn't work in Google Docs or Figma, which draw their own text.

Private by design: Colon Emoji works entirely in your browser and makes no network requests. It reads only the few
characters before your cursor, to notice a :word, and never stores or sends what you type. Your own emoji, pins and
pick counts are kept in your browser only.

## Category
- Chrome Web Store: Productivity → Communication
- Edge Add-ons: Communication

## Language
English

## Search terms (Edge: up to 7, max 30 characters each)
emoji, emoji autocomplete, emoji picker, custom emoji, emoji shortcodes, text shortcuts, emoji keyboard

## Images
| File | Use |
|---|---|
| `public/icon/128.png` | Chrome store icon (128×128, also inside the zip) |
| `store/images/logo-300.png` | Edge extension logo (300×300) |
| `store/images/1-suggest.png` … `5-dark.png` | Screenshots, 1280×800 (Chrome: up to 5; Edge: up to 10) |
| `store/images/tile-440x280.png` | Small promo tile (optional in both) |
| `store/images/marquee-1400x560.png` | Chrome marquee / Edge large promo tile (optional) |

## Privacy (Chrome "Privacy practices" tab, Edge "Privacy")
**Single purpose:** Suggests emoji while you type: type ":" and a word in any text box, pick an emoji (or one of your
own), and it goes in place of what you typed.

**Permission justifications**
- `storage`: Keeps the user's own emoji (pictures and text shortcuts), their pins, a per-emoji pick count used to order
  suggestions, and per-site on/off choices, all locally on the device.
- `scripting`: After the extension updates, it puts its own content script back into tabs that were already open, so
  suggestions keep working there without the user reloading each tab.
- Host permissions (`http://*/*`, `https://*/*`): The content script has to run on the pages where the user types, to
  notice ":" followed by a word in a text box and show suggestions there; the same access is needed to put the script
  back into open tabs after an update. No page content is collected or sent anywhere.
- Remote code: **No**. All code ships in the package.

**Data usage:** tick none of the data types. Nothing leaves the device: the extension makes no network requests.
The few characters before the cursor are read locally to find a ":word" and are never stored or transmitted.
Then tick the three certifications (not sold to third parties; not used for unrelated purposes; not used for
creditworthiness or lending).

**Privacy policy URL:** https://wise-toddler.github.io/colon-emoji/privacy.html (live once the repo is public with
Pages on `/docs`).

## Notes for the reviewers (Edge "Notes for certification")
No account or setup needed. Open any page with a text box (for example a search box or a comment field), type
":fire" and press Enter: 🔥 replaces ":fire". The toolbar button turns it off per site and opens My emoji, where you
can add your own emoji. The extension makes no network requests.

## Support / website
https://github.com/wise-toddler/colon-emoji
