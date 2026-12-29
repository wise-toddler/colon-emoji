"""Breaks one guard at a time, rebuilds, and checks the e2e tests that should catch it fail."""
import pathlib, subprocess, sys
MUTANTS = [
    ("no stopImmediatePropagation", "entrypoints/content.ts", "      e.stopImmediatePropagation();\n      swallowed = e.key;", "      swallowed = e.key;", "Enter picks|Escape closes"),
    ("no execCommand (fallback only)", "lib/field.ts", "return document.execCommand('insertText', false, text);", "return false;", "undo brings"),
    ("one-time-code allowed", "lib/skip.ts", "&& !/one-time-code/i.test(el.autocomplete)", "", "no list for"),
    ("colon anywhere triggers", "lib/trigger.ts", "(?:^|[\\\\s(\\\\[{\"'])", "", "no list for"),
    ("no mousedown preventDefault", "lib/popup.ts", "box.addEventListener('mousedown', (e) => e.preventDefault());", "", "clicking a row"),
    ("no stale-answer drop", "entrypoints/content.ts", "      if (my !== seq) return; // a newer keystroke (or a close) came in while the worker answered\n", "", "late answer"),
    ("no close on compositionstart", "entrypoints/content.ts", "if (e.type === 'compositionstart') close();\n      else onInput(e);", "if (e.type !== 'compositionstart') onInput(e);", "starting a composition"),
    ("no re-check on compositionend", "entrypoints/content.ts", "      else onInput(e);", "", "committed by an IME"),
    ("onScreen always true", "lib/field.ts", "export function onScreen(el: Element): boolean {", "export function onScreen(el: Element): boolean {\n  return true;", "hidden key-catcher"),
    ("frames not checked", "lib/field.ts", "  while (w !== w.parent) {", "  while (false) {", "hidden key-catcher \\(off\\)"),
    ("keydown steals while offscreen", "entrypoints/content.ts", " || !onScreen(shown.f.el)) {", ") {", "scrolled off screen"),
    ("content script error is seen", "entrypoints/content.ts", "  main() {", "  main() {\n    setTimeout(() => { throw new Error('cs-boom'); });", "input: "),
    ("hover selects without a real move", "lib/popup.ts", "(e) => (e.movementX || e.movementY) && this.select(i)", "() => this.select(i)", "still mouse pointer"),
    ("code editors not skipped", "lib/skip.ts", "return el.closest(CODE_EDITORS) !== null;", "return false;", "code editors"),
    ("no beforeinput offer", "lib/field.ts", "if (offerToEditor(el, range, text) || insertText(text)) return;", "if (insertText(text)) return;", "model-driven"),
    ("uncancelled beforeinput insert ignored", "lib/field.ts", "return cancelled || range.toString() !== token;", "return cancelled;", "not two"),
    ("cancelled beforeinput not watched", "entrypoints/content.ts", "      ['beforeinput', onBeforeInput],\n", "", "model-driven"),
    ("Enter swallowed when token gone", "entrypoints/content.ts", "else if (!pick(popup.current()!)) return close();", "else pick(popup.current()!);", "not swallowed"),
    ("no selectionchange re-check", "entrypoints/content.ts", "      ['selectionchange', onSelectionChange],\n", "", "fires no input event"),
    ("no hush after close", "entrypoints/content.ts", "      if (isHushed(f, token)) return close();\n", "", "rest of that word"),
    ("× does nothing", "lib/popup.ts", "() => this.actions.dismiss()", "() => undefined", "× closes the list"),
    ("no close on focusout", "entrypoints/content.ts", "      ['focusout', onAway],\n", "", "swaps the box by itself"),
    ("pictures offered in plain inputs", "lib/field.ts", "    acceptsImages: false,", "    acceptsImages: true,", "not offered in plain inputs"),
    ("attached picture leaves the token", "lib/field.ts", "      if (t.range.toString() === token) put(t.range, t.sel, '');\n", "", "attaches the picture|without cancelling"),
    ("untaken paste not noticed", "lib/field.ts", "if (!cancelled && el.innerHTML === before) {", "if (false) {", "nothing takes"),
    ("thumbnails not drawn", "lib/popup.ts", "      void drawInto(c, hit.thumb).catch(() => undefined);\n", "", "CSP"),
    ("SVG accepted", "entrypoints/options/main.ts", "  if (!TYPES.includes(blob.type)) throw new Error('Use a PNG, GIF, WebP or JPG picture');\n", "", "refuses"),
    ("GIF size not capped", "entrypoints/options/main.ts", "blob.type === 'image/gif' && blob.size > MAX_IMAGE_BYTES", "false", "refuses"),
    ("hidden rows shown", "entrypoints/options/style.css", "[hidden] { display: none !important; }", "", "never both"),
    ("off list ignored", "entrypoints/background.ts", "        if ([hostOf(top), hostOf(sender.url)].some((h) => isOff(st.off, h))) return sendResponse([]);\n", "", "switch turns the list off|also covers"),
    ("off goes by the frame only", "entrypoints/background.ts", "[hostOf(top), hostOf(sender.url)]", "[hostOf(sender.url)]", "also covers its iframes"),
    ("off not followed live", "entrypoints/background.ts", "    if (Object.keys(changed).length) take(changed);\n", "", "without a reload"),
    ("modulepreload polyfill back", "wxt.config.ts", "    build: { modulePreload: false },\n", "", "no network APIs"),
    ("missing picture is silent", "entrypoints/content.ts", "      if (typeof url !== 'string') return popup.note(", "      if (typeof url !== 'string') return void (", "missing its picture"),
    ("storage failure blocks search", "lib/stored.ts", "  } catch {\n    return {};\n  }", "  } catch {\n    throw new Error('storage');\n  }", "unit:carries on with nothing"),
    ("update check never reloads", "lib/self-update.ts", "      deps.reload();\n", "", "unit:reloads when manifest"),
    ("update check not throttled", "lib/self-update.ts", "    if (now - last < CHECK_EVERY_MS) return;\n", "", "unit:looks at most every"),
    ("one refusing tab stops re-inject", "lib/reinject.ts", "      await inject(t.id).catch(() => undefined);", "      await inject(t.id);", "unit:injects into every tab"),
    ("no takeover of an older copy", "entrypoints/content.ts", "    window.dispatchEvent(new Event(TAKEOVER));\n", "", "gets the script twice"),
    ("injected copy ignores the skip list", "entrypoints/content.ts", "    if (isSkipped(location.protocol.startsWith('http') ? location.href : top)) return;\n", "", "skipped site stays out"),
    ("keys taken over the site's list", "entrypoints/content.ts", "      if (siteListShowing(shown.f.el)) return close();\n", "", "without a keystroke"),
    ("no wait for the site's list", "entrypoints/content.ts", "        await new Promise((r) => setTimeout(r, RIVAL_WAIT_MS));\n", "", "no flash"),
    ("any site list counts", "lib/rival.ts", "    return list !== null && shown(list) && holdsEmoji(list);", "    return list !== null && shown(list);", "without emoji"),
    ("site's list ignored on show", "entrypoints/content.ts", "      if (siteListShowing(f.el)) return close();\n      if (held) {", "      if (held) {", "later in the word|no flash"),
    ("hostnames with _ or IPv6 dropped", "lib/sites.ts", "const HOST = /^(?:[a-z0-9_.-]+|\\[[0-9a-f:.]+\\])$/;", "const HOST = /^[a-z0-9.-]+$/;", "unit:keeps only hostnames"),
    ("reload closes open pages", "lib/self-update.ts", "      if (await deps.pageOpen()) return void (last = -Infinity); // look again at the next chance, not in 10 s\n", "", "unit:waits while My emoji"),
    ("Enter picks from the stale list", "entrypoints/content.ts", "        if (watching && watching.token !== shown.token) held = true;\n        else if", "        if", "newer word|held Enter"),
    ("late site list not watched", "entrypoints/content.ts", "      for (const n of [f.el, f.el.closest('[role=\"combobox\"]')]) if (n) siteWatch.observe(n, { attributeFilter });\n", "", "comes up late|opens late"),
    ("times look like emoji", "lib/rival.ts", "const EMOJI = /\\p{Extended_Pictographic}|:[a-z0-9_+-]*[a-z][a-z0-9_+-]*:/u;", "const EMOJI = /\\p{Extended_Pictographic}|:[a-z0-9_+-]+:/u;", "unit:not times"),
    ("emojilib words ignored", "lib/search.ts", "  if (best <= MORE_EXACT) return best;\n  for (const m of x.more) {", "  if (best <= MORE_EXACT) return best;\n  for (const m of []) {", "unit:finds more for words"),
    ("emojilib words outrank the rest", "lib/search.ts", "const MORE_EXACT = 2.5;", "const MORE_EXACT = 0.5;", "unit:keeps the top results"),
    ("pins ignored", "lib/search.ts", "    const pinned = prefs.pins.has(x.key);", "    const pinned = false;", "unit:pinned ones come first"),
    ("counts outrank match quality", "lib/search.ts", "a.rank - b.rank || a.s - b.s || b.n - a.n || a.i - b.i", "a.rank - b.rank || b.n - a.n || a.s - b.s || a.i - b.i", "unit:a better match still wins|a name starting with the word"),
    ("pick counted before it went in", "entrypoints/content.ts", "    function pickFor(f: Field, token: string, hit: Hit): boolean {\n", "    function pickFor(f: Field, token: string, hit: Hit): boolean {\n      used(hit);\n", "did not go in"),
    ("counting while learning is off", "entrypoints/background.ts", "    if (!st.learn) return;\n", "", "learning off"),
    ("Clear history always unpins", "entrypoints/options/main.ts", "...(alsoPins && { [PINS_KEY]: [] })", "[PINS_KEY]: []", "Clear history"),
    ("the star picks the row", "lib/popup.ts", "      e.stopPropagation(); // not a pick\n", "", "without picking it"),
    ("index kept from old customs", "entrypoints/background.ts", "    if ('custom' in changed) index = null;\n", "", "added a moment ago"),
    ("pins beat an exact name", "lib/search.ts", "rank: s === EXACT ? 0 : pinned ? 1 : 2", "rank: pinned ? 0 : s === EXACT ? 1 : 2", "unit:fully typed name still beats"),
    ("writes after a failed read", "lib/stored.ts", "      } catch {\n        return undefined;\n      }", "      } catch {\n        old = undefined;\n      }", "unit:writes nothing when it cannot read"),
    ("concurrent writes lose one", "lib/stored.ts", "    queue = run.catch(() => undefined);\n", "", "unit:losing none"),
    ("⚙ does nothing", "lib/popup.ts", "() => this.actions.settings()", "() => undefined", "opens My emoji"),
    ("Escape before answer ignored", "entrypoints/content.ts", "        else if (e.key === 'Escape' && watching) dismiss(); // a list on its way must not open after Esc\n", "", "Escape before"),
]
ONLY = sys.argv[1:]  # optional name filters: python3 scripts/mutate.py hover Escape
bad = 0
for name, path, old, new, grep in MUTANTS:
    if ONLY and not any(o in name for o in ONLY): continue
    p = pathlib.Path(path); src = p.read_text()
    if src.count(old) != 1: print(f"?? {name}: pattern not found once"); bad += 1; continue
    p.write_text(src.replace(old, new))
    try:
        subprocess.run(["npx", "wxt", "build"], check=True, capture_output=True)
        # "unit:<name>" runs that vitest test; anything else is a Playwright --grep.
        cmd = ["npx", "vitest", "run", "-t", grep[5:]] if grep.startswith("unit:") else ["npx", "playwright", "test", "--grep", grep]
        r = subprocess.run(cmd, capture_output=True, text=True)
        killed = r.returncode != 0
        print(("killed  " if killed else "SURVIVED"), name)
        bad += not killed
    finally:
        p.write_text(src)
subprocess.run(["npx", "wxt", "build"], check=True, capture_output=True)
sys.exit(bad)
