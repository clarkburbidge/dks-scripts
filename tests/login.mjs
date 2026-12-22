// Save a signed-in session for a test profile.
//   node login.mjs <profile>            -> opens a browser; you sign in by hand
//   DKS_EMAIL=.. DKS_PASSWORD=.. node login.mjs <profile>   -> signs in automatically
// Only the session (cookies/storage) is saved, to .auth/<profile>.json (git-ignored).
// Credentials are read from the environment and never written to disk.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const profile = process.argv[2];
if (!profile || !/^[a-z0-9-]+$/.test(profile)) {
  console.error('Usage: node login.mjs <profile>   (e.g. patron, free)');
  process.exit(1);
}
const out = path.join(here, '.auth', profile + '.json');
fs.mkdirSync(path.dirname(out), { recursive: true });

const auto = process.env.DKS_EMAIL && process.env.DKS_PASSWORD;
const browser = await chromium.launch({ headless: !!auto });
const context = await browser.newContext();
const page = await context.newPage();
await page.goto('https://www.dailykillersudoku.com/account/sign_in', { waitUntil: 'domcontentloaded' });

if (auto) {
  await page.fill('#user_email', process.env.DKS_EMAIL);
  await page.fill('#user_password', process.env.DKS_PASSWORD);
  await page.check('#user_remember_me').catch(() => {});
  await Promise.all([page.waitForLoadState('domcontentloaded'), page.click('input[type=submit][name=commit]')]);
} else {
  console.log('Sign in in the browser window (leave it open; it closes by itself). Waiting up to 10 minutes...');
}

const deadline = Date.now() + (auto ? 30000 : 600000);
let signedIn = false;
let checkPage = page;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
while (Date.now() < deadline) {
  // If the tab was closed (or wandered off-site, e.g. a Patreon sign-in), check with a fresh DKS page.
  const onSite = !checkPage.isClosed() && /dailykillersudoku\.com/.test(checkPage.url());
  if (!onSite && browser.isConnected()) {
    try {
      checkPage = await context.newPage();
      await checkPage.goto('https://www.dailykillersudoku.com/', { waitUntil: 'domcontentloaded' });
    } catch (e) { /* browser closing */ }
  }
  signedIn = await checkPage.evaluate(() => !!(window.DKS && window.DKS.isUserSignedIn)).catch(() => false);
  if (signedIn || !browser.isConnected()) break;
  await sleep(1500);
}
if (!signedIn) {
  const msg = await page.locator('.alert, .flash, .error, .invalid-feedback').allTextContents().catch(() => []);
  console.error('Not signed in.', msg.join(' ').trim());
  await browser.close();
  process.exit(2);
}
await context.storageState({ path: out });
console.log('Saved session for "' + profile + '" to ' + path.relative(here, out));
await browser.close();
