# Colon Emoji: privacy policy

_Effective 29 December 2026._

Colon Emoji suggests emoji while you type: type `:` and a word in a text box, pick one, and it goes in place of what
you typed. It works entirely inside your browser.

## What it reads
- **The few characters right before your cursor** in the text box you're typing in (at most 64), to notice a `:word`.
  This is read on your device and is never stored or sent anywhere.
- It never runs in password or one-time-code fields or code editors, and stays off on a few sites with their own
  emoji suggestions (WhatsApp Web, Slack, Discord, GitHub). When another site shows its own emoji list, it hides.

## What it keeps, on your device only
Stored with your browser's extension storage (`chrome.storage.local`), never synced or sent:
- **Your own emoji:** the names, keywords, text shortcuts and pictures you add on the My emoji page.
- **A count per emoji you pick**, so your usual ones come first. Only the emoji and a number: no sites, no text, no
  times. You can switch this off or clear it under My emoji → Your picks.
- **Your pins**, and **the sites you turned it off for** (from the toolbar button).

## What it sends
**Nothing.** Colon Emoji makes no network requests: no analytics, no tracking, no ads, no remote code, and no data is
sold or shared with anyone. When you pick one of your own pictures, it is pasted into the text box you're typing in,
like any paste, and that site may then upload it as it would any pasted picture.

## Permissions
- **storage:** keeps your own emoji, pins, pick counts and per-site settings on your device.
- **Access to the sites you visit (http/https):** the script has to run where you type, to notice `:` and show the
  suggestions there.
- **scripting:** after the extension updates, it puts its script back into tabs that were already open, so they keep
  working without a reload.

## Removing your data
Delete your own emoji on the My emoji page, clear your picks under Your picks, or remove the extension: removing it
deletes everything it stored.

## Contact
Questions or problems: open an issue at https://github.com/wise-toddler/colon-emoji/issues.
