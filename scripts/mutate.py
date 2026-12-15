"""Breaks one guard at a time, rebuilds, and checks the e2e tests that should catch it fail."""
import pathlib, subprocess, sys
MUTANTS = [
    ("no stopImmediatePropagation", "entrypoints/content.ts", "      e.stopImmediatePropagation();\n      swallowed = e.key;", "      swallowed = e.key;", "Enter picks|Escape closes"),
    ("no execCommand (fallback only)", "lib/field.ts", "return document.execCommand('insertText', false, text);", "return false;", "undo brings"),
    ("one-time-code allowed", "lib/skip.ts", "&& !/one-time-code/i.test(el.autocomplete)", "", "no list for"),
    ("colon anywhere triggers", "lib/trigger.ts", "(?:^|[\\\\s(\\\\[{\"'])", "", "no list for"),
    ("no mousedown preventDefault", "lib/popup.ts", "box.addEventListener('mousedown', (e) => e.preventDefault());", "", "clicking a row"),
    ("no stale-answer drop", "entrypoints/content.ts", "      if (my !== seq) return;", "      ", "late answer"),
    ("Escape before answer ignored", "entrypoints/content.ts", "if (e.key === 'Escape' || CLOSERS.has(e.key)) seq++;", "", "Escape before"),
]
bad = 0
for name, path, old, new, grep in MUTANTS:
    p = pathlib.Path(path); src = p.read_text()
    if src.count(old) != 1: print(f"?? {name}: pattern not found once"); bad += 1; continue
    p.write_text(src.replace(old, new))
    try:
        subprocess.run(["npx", "wxt", "build"], check=True, capture_output=True)
        r = subprocess.run(["npx", "playwright", "test", "--grep", grep], capture_output=True, text=True)
        killed = r.returncode != 0
        print(("killed  " if killed else "SURVIVED"), name)
        bad += not killed
    finally:
        p.write_text(src)
subprocess.run(["npx", "wxt", "build"], check=True, capture_output=True)
sys.exit(bad)
