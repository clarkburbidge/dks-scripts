// Renders docs/promo/index.html to docs/promo/dks-scripts-promo.pdf (two Letter pages: front and back),
// plus preview PNGs of each side. Run from tests/ so Playwright resolves: cd tests && node ../docs/promo/render.mjs
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

// Playwright is installed in tests/ (or globally), not next to this file.
const { chromium } = createRequire(path.join(process.cwd(), 'x.js'))('playwright');
const dir = path.dirname(fileURLToPath(import.meta.url));
const exe = process.env.DKS_CHROMIUM_PATH;
// Like tests/run.mjs: fall back to the preinstalled cloud Chromium.
const browser = await chromium.launch(exe ? { executablePath: exe } : {})
  .catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }));
const page = await browser.newPage();
await page.goto(pathToFileURL(path.join(dir, 'index.html')).href);
await page.pdf({ path: path.join(dir, 'dks-scripts-promo.pdf'), format: 'Letter', printBackground: true, preferCSSPageSize: true });
const sides = await page.$$('section.page');
await sides[0].screenshot({ path: path.join(dir, 'preview-front.png') });
await sides[1].screenshot({ path: path.join(dir, 'preview-back.png') });
await browser.close();
console.log('wrote dks-scripts-promo.pdf');
