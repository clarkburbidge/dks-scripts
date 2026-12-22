// Remove session data from a recorded HAR (and its attached bodies) so it is safe to commit.
//   node scrub-har.mjs fixtures/<profile>/pages.har     (run.mjs --record calls this automatically)
// Drops cookie/auth headers. In HTML/JSON bodies, blanks CSRF tokens and emails, and replaces the account's
// username and ids with placeholders. Puzzle stats and preferences (e.g. DarkMode) are kept: tests use them.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DROP_HEADERS = new Set(['cookie', 'set-cookie', 'authorization', 'x-csrf-token', 'cf-ray', 'report-to', 'nel']);
const BODY_RULES = [
  [/(<meta name="csrf-token" content=")[^"]*/g, '$1scrubbed'],
  [/(name="authenticity_token" value=")[^"]*/g, '$1scrubbed'],
  [/(data-cfemail=")[^"]*/g, '$1'],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, 'scrubbed@example.com'],
  [/(<div class="user-name">)[^<]*/g, '$1TestUser'],
  [/(DKS\.currentUserId = )\d+/g, '$1' + '1'],
  [/("user_id":)\d+/g, '$1' + '1'],
  [/(userState: \{"id":)\d+/g, '$1' + '1'],
];

export function scrubHar(harPath) {
  const dir = path.dirname(harPath);
  const har = JSON.parse(fs.readFileSync(harPath, 'utf8'));
  let headers = 0;
  let bodies = 0;
  for (const e of har.log.entries) {
    for (const part of [e.request, e.response]) {
      const n = part.headers.length;
      part.headers = part.headers.filter((h) => !DROP_HEADERS.has(h.name.toLowerCase()));
      headers += n - part.headers.length;
      part.cookies = [];
    }
    const c = e.response.content || {};
    if (!/html|json/.test(c.mimeType || '')) continue; // never touch JS/CSS: patterns could corrupt code
    if (c._file) {
      const f = path.join(dir, c._file);
      const before = fs.readFileSync(f, 'utf8');
      let after = before;
      for (const [re, to] of BODY_RULES) after = after.replace(re, to);
      if (after !== before) { fs.writeFileSync(f, after); bodies++; }
    } else if (typeof c.text === 'string' && c.encoding !== 'base64') {
      let after = c.text;
      for (const [re, to] of BODY_RULES) after = after.replace(re, to);
      if (after !== c.text) { c.text = after; bodies++; }
    }
  }
  fs.writeFileSync(harPath, JSON.stringify(har, null, 1));
  return `${har.log.entries.length} requests, ${headers} headers removed, ${bodies} bodies scrubbed`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const f of process.argv.slice(2)) console.log(f + ': ' + scrubHar(f));
}
