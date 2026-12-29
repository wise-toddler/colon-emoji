// Builds docs/privacy.html (GitHub Pages) from PRIVACY.md, so the published policy and the repo's never drift apart.
import { readFileSync, writeFileSync } from 'node:fs';

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Inline markdown this file uses: **bold**, _italic_, `code`, bare https links. */
const inline = (s) =>
  esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|\s)_(.+?)_(?=\s|$|\.)/g, '$1<em>$2</em>')
    .replace(/`(.+?)`/g, '<code>$1</code>')
    .replace(/(https:\/\/[^\s<]+?)(\.?)(?=\s|$)/g, '<a href="$1">$1</a>$2');

const out = [];
let list = false;
let para = [];
const flush = () => {
  if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`);
  para = [];
};
for (const line of readFileSync(new URL('../PRIVACY.md', import.meta.url), 'utf8').split('\n')) {
  const item = /^- (.*)/.exec(line);
  const cont = /^ {2}(\S.*)/.exec(line);
  if (cont && list) {
    out[out.length - 1] = out[out.length - 1].replace(/<\/li>$/, ` ${inline(cont[1])}</li>`);
    continue;
  }
  if (!item && list) out.push('</ul>'), (list = false);
  if (/^# /.test(line)) flush(), out.push(`<h1>${inline(line.slice(2))}</h1>`);
  else if (/^## /.test(line)) flush(), out.push(`<h2>${inline(line.slice(3))}</h2>`);
  else if (item) {
    flush();
    if (!list) out.push('<ul>'), (list = true);
    out.push(`<li>${inline(item[1])}</li>`);
  } else if (line.trim() === '') flush();
  else para.push(line.trim());
}
flush();
if (list) out.push('</ul>');

writeFileSync(
  new URL('../docs/privacy.html', import.meta.url),
  `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Colon Emoji: privacy policy</title>
<style>
  body { max-width: 720px; margin: 40px auto; padding: 0 20px; font: 16px/1.6 system-ui, -apple-system, "Segoe UI", sans-serif; color: #16181d; }
  h1 { font-size: 28px; } h2 { font-size: 19px; margin-top: 28px; }
  code { background: #eef0f3; padding: 1px 5px; border-radius: 4px; }
  a { color: #b07400; }
  @media (prefers-color-scheme: dark) { body { background: #15171b; color: #eceef1; } code { background: #2e333b; } a { color: #f5b62a; } }
</style>
</head>
<body>
${out.join('\n')}
</body>
</html>
`,
);
console.log('docs/privacy.html written');
