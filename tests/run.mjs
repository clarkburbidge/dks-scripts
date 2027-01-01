// DKS Scripts test matrix: loads live puzzle pages in Chromium, Firefox and WebKit across DKS layouts,
// screen sizes, dark mode and signed-in profiles, injects a userscript, measures layout, and screenshots.
//
//   node run.mjs [script-file]   smoke test (the default; run it after every change): offline, Chromium and
//                                Firefox, small phone portrait, tablet portrait and landscape, desktop, killer puzzle, light mode,
//                                signed out (plus the free profile for the signed-out border script).
//                                About 24 runs, two minutes or so. Checks depend on the script.
//   node run.mjs --quick         full matrix at phone-small-portrait, both tablet sizes and desktop only (layout-sensitive changes)
//   node run.mjs --full          full matrix (releases)
//   node run.mjs --record        save the test pages (needs the live site; see fixturesDir for where)
//   --offline / --live           replay saved pages / use the live site. --quick and --full are live unless
//                                --offline; the smoke test is offline unless --live.
//   --only=chromium,firefox  --profiles=signed-out,patron  --vp=desktop  --workers=N   narrow any mode
//   DKS_CHROMIUM_PATH=/path/to/chrome   use a Chromium binary other than Playwright's own (also tried
//                                automatically from /opt/pw-browsers/chromium when Playwright's is missing)
//
// Offline runs load the site's real HTML/JS, but ads never load, so ad-driven layout shifts are only
// covered by live runs.
//
// Results: results/report.html (open in a browser), results/results.json, results/<...>.png
import { chromium, firefox, webkit } from 'playwright';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name) => (args.find((a) => a.startsWith('--' + name + '=')) || '').split('=')[1];
const flag = (name) => args.includes('--' + name);
const scriptFile = path.resolve(here, args.find((a) => !a.startsWith('--')) || '../scripts/dks-mobile-info-bar.user.js');
const userscript = fs.readFileSync(scriptFile, 'utf8');
// Every script in scripts/ must at least parse: one stray quote stops a whole script (Settings 0.6.3 did, Dec 28).
for (const f of fs.readdirSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts')).filter((x) => x.endsWith('.user.js'))) {
  const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', f);
  try { new vm.Script('(function(){' + fs.readFileSync(file, 'utf8') + '\n})', { filename: file }); }
  catch (e) { console.error(`${f} does not parse: ${e.message}`); process.exit(1); }
}
const SCRIPT = path.basename(scriptFile).replace(/\.user\.js$/, '');
const IS_BORDER = SCRIPT === 'dks-signed-out-border';
const IS_FILL = SCRIPT === 'dks-combination-fill';
const IS_BUTTONS = SCRIPT === 'dks-button-visibility';
const IS_HUB = SCRIPT === 'dks-settings';
const IS_CALC = SCRIPT === 'dks-calculator-keeps-selection';
const IS_KEYS = SCRIPT === 'dks-shortcuts';
const IS_LPM = SCRIPT === 'dks-long-press-menu';
const IS_SNAP = SCRIPT === 'dks-snapshots';
const IS_PEERS = SCRIPT === 'dks-peers-conflicts';
const IS_INNIES = SCRIPT === 'dks-innies-outies';
const IS_NOTES = SCRIPT === 'dks-cell-notes';
const IS_ADVCALC = SCRIPT === 'dks-advanced-calculator';
const IS_PLOCK = SCRIPT === 'dks-p-lock';
const IS_COLOURS = SCRIPT === 'dks-cell-colours';
const IS_CORNERS = SCRIPT === 'dks-corner-marks';
const IS_ENTRY = SCRIPT === 'dks-entry-modes';
const IS_MAG = SCRIPT === 'dks-magnify';
const IS_CLUES = SCRIPT === 'dks-cage-clues';
const IS_SITEFIX = SCRIPT === 'dks-site-fixes';
// Which profiles the smoke test covers: the border script needs a signed-in page too.
const SMOKE_PROFILES = IS_BORDER ? ['signed-out', 'free'] : ['signed-out'];
const outDir = path.join(here, 'results');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const BASE = 'https://www.dailykillersudoku.com';
const PUZZLES = { killer: 15168, greater: 1832 };

const ENGINES = { chromium, firefox, webkit };
const MOBILE_UA = {
  chromium: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  firefox: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
  webkit: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
};

const VIEWPORTS = [
  { name: 'phone-small-portrait', w: 360, h: 640, mobile: true },
  { name: 'phone-small-landscape', w: 640, h: 360, mobile: true },
  { name: 'phone-large-portrait', w: 412, h: 915, mobile: true },
  { name: 'phone-large-landscape', w: 915, h: 412, mobile: true },
  { name: 'tablet-portrait', w: 768, h: 1024, mobile: true },
  { name: 'tablet-landscape', w: 1024, h: 768, mobile: true },
  { name: 'desktop', w: 1366, h: 768, mobile: false },
  { name: 'desktop-wide', w: 1920, h: 1080, mobile: false },
];
// URL prefix per DKS layout
const LAYOUTS = { desktop: '', touch: '/m', 'touch-keyboard': '/k', 'desktop-on-mobile': '/d' };
const TOUCH_LAYOUTS = new Set(['touch', 'touch-keyboard']);

// Signed-in sessions live in .auth/<profile>.json (git-ignored). In the cloud they come from secret
// environment variables DKS_AUTH_<PROFILE> (base64 of the file; make one with `node export-auth.mjs <profile>`).
const authDir = path.join(here, '.auth');
fs.mkdirSync(authDir, { recursive: true });
for (const [key, val] of Object.entries(process.env)) {
  const m = key.match(/^DKS_AUTH_([A-Z0-9_]+)$/);
  if (!m || !val) continue;
  const profile = m[1].toLowerCase().replace(/_/g, '-');
  try {
    const json = Buffer.from(val.trim(), 'base64').toString('utf8');
    JSON.parse(json);
    fs.writeFileSync(path.join(authDir, profile + '.json'), json);
  } catch {
    console.error(`${key} is not a valid base64 session; skipping profile ${profile}`);
  }
}
const RECORD = flag('record');
const SMOKE = !RECORD && !flag('full') && !flag('quick');
const OFFLINE = flag('offline') || (SMOKE && !flag('live'));
const MODE = SMOKE ? 'smoke' : flag('quick') ? 'quick' : RECORD ? 'record' : 'full';
// The recordings are copies of the site's own pages and code, so they are not kept in this repo: DKS_FIXTURES if set,
// else the owner's private repo cloned beside this one, else fixtures/ here (git-ignored).
const privateFixtures = path.join(here, '..', '..', 'dks-scripts-private', 'tests', 'fixtures');
const fixturesDir = process.env.DKS_FIXTURES ? path.resolve(process.env.DKS_FIXTURES)
  : fs.existsSync(privateFixtures) ? privateFixtures : path.join(here, 'fixtures');
// Two recordings per profile: pages.har as a desktop browser, pages-phone.har as a phone one. The site decides some
// things from the browser it is told it is, not from the URL (a phone gets "rotate to portrait" on a sideways screen;
// a phone browser asking for the desktop site does not), so phone-size runs replay the phone recording.
const harFile = (profile, phone = false) => path.join(fixturesDir, profile, phone ? 'pages-phone.har' : 'pages.har');
// What a recording keeps: the site and its Google Fonts. Ads, analytics and Cloudflare beacons are left out.
const KEEP_URL = /^https:\/\/(www\.dailykillersudoku\.com\/(?!cdn-cgi\/rum)|fonts\.googleapis\.com\/|fonts\.gstatic\.com\/)/;
const knownProfiles = OFFLINE
  ? (fs.existsSync(fixturesDir) ? fs.readdirSync(fixturesDir).filter((d) => fs.existsSync(harFile(d))) : [])
  : ['signed-out', ...fs.readdirSync(authDir).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, ''))];
const profiles = knownProfiles
  .filter((p) => (opt('profiles') ? opt('profiles').split(',').includes(p) : !SMOKE || SMOKE_PROFILES.includes(p)));
const engines = Object.keys(ENGINES)
  .filter((e) => (opt('only') ? opt('only').split(',').includes(e) : !SMOKE || e !== 'webkit'));

if (OFFLINE && !profiles.length) {
  console.error(`No recordings in ${fixturesDir}. Save them from the live site with: node run.mjs --record`);
  process.exit(1);
}

// ---- record mode: save every test page per profile, scrubbed of session data ----
if (RECORD) {
  const { scrubHar } = await import('./scrub-har.mjs');
  for (const profile of profiles) {
    const dir = path.join(fixturesDir, profile);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const browser = await chromium.launch();
    for (const phone of [false, true]) {
    const ctx = await browser.newContext({
      ...(phone ? { viewport: { width: 412, height: 915 }, userAgent: MOBILE_UA.chromium, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 768 } }),
      ...(profile !== 'signed-out' ? { storageState: path.join(authDir, profile + '.json') } : {}),
      recordHar: { path: harFile(profile, phone), content: 'attach', urlFilter: KEEP_URL },
    });
    await ctx.addInitScript(() => { try { document.cookie = 'cookieconsent_status=dismiss; path=/'; } catch (e) {} });
    await ctx.route((u) => !KEEP_URL.test(u.href), (r) => r.abort());
    const page = await ctx.newPage();
    for (const layout of Object.keys(LAYOUTS)) {
      for (const puzzle of Object.keys(PUZZLES)) {
        const url = `${BASE}${LAYOUTS[layout]}/puzzle/${PUZZLES[puzzle]}`;
        await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
        await page.waitForFunction(() => window.DKS && window.DKS.puzzle, null, { timeout: 30000, polling: 250 });
        await page.waitForTimeout(1500);
        const signedIn = await page.evaluate(() => !!window.DKS.isUserSignedIn);
        if (signedIn !== (profile !== 'signed-out')) throw new Error(`${profile}: page is ${signedIn ? 'signed in' : 'signed out'}; run node login.mjs ${profile}`);
        console.log(`recorded ${profile}${phone ? ' (phone)' : ''} ${url}`);
      }
    }
    await ctx.close(); // writes the HAR
    console.log(`saved ${harFile(profile, phone)} (${scrubHar(harFile(profile, phone))})`);
    }
    await browser.close();
  }
  console.log(`Recordings are in ${fixturesDir}. They hold the site's own pages: never commit them to a public repo.`);
  process.exit(0);
}

// ---- build task list ----
const tasks = [];
for (const profile of profiles) {
  for (const engine of engines) {
    for (const vp of VIEWPORTS) {
      // Touchscreen is also a tablet (a wider screen), so every mode covers one (Clark, 2026-12-19).
      if (MODE !== 'full' && !['phone-small-portrait', 'tablet-portrait', 'tablet-landscape', 'desktop'].includes(vp.name)) continue;
      if (opt('vp') && !opt('vp').split(',').includes(vp.name)) continue;
      const layouts = vp.mobile ? ['touch', 'touch-keyboard', 'desktop-on-mobile'] : ['desktop', 'touch', 'touch-keyboard'];
      for (const layout of layouts) {
        // Cage clues work only in a Greater-Than puzzle; one run on a killer shows they stay out of it.
        tasks.push({ profile, engine, vp, layout, puzzle: IS_CLUES ? 'greater' : 'killer', dark: false });
        if (IS_CLUES && SMOKE && engine === 'chromium' && vp.name === 'desktop' && layout === 'desktop') tasks.push({ profile, engine, vp, layout, puzzle: 'killer', dark: false });
        // Extra coverage on Chromium only, to keep run time sensible. The smoke test skips it.
        if (engine === 'chromium' && !SMOKE) {
          tasks.push({ profile, engine, vp, layout, puzzle: 'greater', dark: false });
          tasks.push({ profile, engine, vp, layout, puzzle: 'killer', dark: true });
        }
      }
    }
  }
}

// ---- userscript injection with Tampermonkey shims ----
// Each script gets its own storage, as in Tampermonkey; the page can peek at it as window.__dksmStore[name].
const shim = (src) => {
  const name = (src.match(/@name\s+(.+)/) || [])[1] || 'script';
  const version = (src.match(/@version\s+(\S+)/) || [])[1] || '';
  return `(() => {
  const __s = Object.assign({}, (window.__dksmSeed || {})[${JSON.stringify(name.trim())}]);
  (window.__dksmStore = window.__dksmStore || {})[${JSON.stringify(name.trim())}] = __s;
  const GM_getValue = (k, d) => (k in __s ? __s[k] : d);
  const GM_setValue = (k, v) => { __s[k] = JSON.parse(JSON.stringify(v)); };
  const GM_deleteValue = (k) => { delete __s[k]; };
  const GM_info = { script: { name: ${JSON.stringify(name.trim())}, version: ${JSON.stringify(version)} } };
  // Menu commands are kept on the page so tests can open them like a player would from Tampermonkey.
  const GM_registerMenuCommand = (label, fn) => { (window.__dksmMenu = window.__dksmMenu || []).push({ label, fn }); };
  // Gist requests go to window.__dksmXhr when a test sets it; otherwise they fail, as offline.
  const GM_xmlhttpRequest = (o) => setTimeout(() => (window.__dksmXhr ? window.__dksmXhr(o) : o.onerror && o.onerror({})), 0);
  const unsafeWindow = window;${IS_HUB ? `
  // Settings tests: page events between scripts are switched off (renamed so nobody hears them), as some
  // Tampermonkey setups do, so the panel has to work through the shared #dksm-bus element alone.
  const CustomEvent = class extends Event { constructor(type) { super('dksm-test-blocked-' + type); } };` : ''}
  ${src}
})()`;
};
// The settings script is tested together with the others it controls (all but Combination-aware Fill, so
// the panel also has a "not installed" row to show).
// The Calculator script is tested with combination-aware Fill, which it is used together with.
// Cell colours and Corner marks are tested with Entry modes, their way in (the number pad flag and pads, the mode
// keys and tab), each without the other, to show neither needs it; Entry modes with both, for the flag's full set.
// P-lock is tested with Cell notes, whose Notes tab its desktop tab sits beside; Shortcuts too, whose phone
// tabs share a row with it.
// Shortcuts and the Long-press menu are tested together (the menu moved out of Shortcuts; its checks are in the
// Shortcuts scenario), and Magnify with the Long-press menu, not Shortcuts, for its Mag tab.
const companions = (IS_HUB ? ['dks-mobile-info-bar', 'dks-signed-out-border', 'dks-button-visibility']
  : IS_CALC ? ['dks-combination-fill'] : IS_PLOCK ? ['dks-cell-notes'] : IS_KEYS ? ['dks-cell-notes', 'dks-long-press-menu'] : IS_LPM ? ['dks-shortcuts', 'dks-cell-notes'] : IS_CORNERS ? ['dks-entry-modes'] : IS_MAG ? ['dks-long-press-menu', 'dks-entry-modes', 'dks-corner-marks'] : IS_COLOURS ? ['dks-entry-modes'] : IS_ENTRY ? ['dks-cell-colours', 'dks-corner-marks']
  : IS_CLUES ? ['dks-shortcuts', 'dks-long-press-menu', 'dks-cell-notes', 'dks-corner-marks', 'dks-magnify', 'dks-combination-fill', 'dks-innies-outies'] : [])
  .map((n) => fs.readFileSync(path.join(here, '..', 'scripts', n + '.user.js'), 'utf8'));
const injected = [userscript, ...companions].map(shim).join(';\n');

function measure() {
  const r = (sel) => {
    const e = document.querySelector(sel);
    if (!e) return null;
    const b = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    const vis = cs.display !== 'none' && cs.visibility !== 'hidden' && b.width > 0 && b.height > 0;
    return { x: b.x, y: b.y, w: b.width, h: b.height, bottom: b.bottom, right: b.right, vis };
  };
  const bar = document.getElementById('dksm-info-bar');
  const ad = document.getElementById('puzzleBottomPhoneBannerAd');
  return {
    url: location.pathname,
    htmlClass: document.documentElement.className,
    signedIn: !!(window.DKS && window.DKS.isUserSignedIn),
    adsEnabled: ad ? ad.getAttribute('data-ads-enabled') : null,
    vw: innerWidth,
    vh: innerHeight,
    bar: r('#dksm-info-bar'),
    barText: bar ? bar.textContent : null,
    barOverflow: bar ? bar.scrollWidth - bar.clientWidth : null,
    fitState: bar ? (bar.dataset.fit || 'none') + (bar.dataset.err ? ': ' + bar.dataset.err : '') : null,
    board: r('#puzzleBoard'),
    numpad: r('.number-pad-container'),
    rotatePrompt: r('.puzzle-portrait-prompt'),
    adBox: r('#puzzleBottomPhoneBannerAd'),
    border: (() => {
      const e = document.getElementById('dksm-signed-out-border');
      if (!e) return null;
      const cs = getComputedStyle(e);
      return { ...r('#dksm-signed-out-border'), width: cs.borderTopWidth, color: cs.borderTopColor,
        sides: [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth].join(' '),
        pointerEvents: cs.pointerEvents };
    })(),
    // What a tap in the middle of the grid would hit.
    tapTarget: (() => {
      const b = document.getElementById('puzzleBoard');
      if (!b) return null;
      const x = b.getBoundingClientRect();
      const e = document.elementFromPoint(x.x + x.width / 2, x.y + Math.min(x.height, innerHeight - x.y) / 2);
      return e ? (e.id || e.tagName.toLowerCase()) : null;
    })(),
  };
}

const overlap = (a, b) => (a && b && a.vis && b.vis
  ? Math.max(0, Math.min(a.right, b.right) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y))
  : 0);

function evaluateBorder(t, before, after, extra) {
  const checks = [];
  const add = (name, ok, detail = '') => checks.push({ name, ok, detail });
  // Orange while signed out; green while signed in (setting signedIn, on by default).
  const shown = !!(after.border && after.border.vis);
  const want = after.signedIn ? 'rgb(34, 120, 50)' : 'rgb(255, 79, 31)';
  add(after.signedIn ? 'green border while signed in' : 'orange border while signed out', shown && after.border.color === want, shown ? after.border.color : 'no border');
  if (shown) {
    const b = after.border;
    add('border covers the whole screen', Math.abs(b.x) <= 1 && Math.abs(b.y) <= 1 && Math.abs(b.w - after.vw) <= 1 && Math.abs(b.h - after.vh) <= 1,
      `${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.w)}×${Math.round(b.h)} on ${after.vw}×${after.vh}`);
    add('border 4px on every edge', b.sides === '4px 4px 4px 4px', `${b.sides} ${b.color}`);
    add('border lets taps through', b.pointerEvents === 'none' && after.tapTarget !== 'dksm-signed-out-border', `pointer-events ${b.pointerEvents}, tap hits ${after.tapTarget}`);
    add('border comes back when the tab is shown again', extra.redrawn === true);
  }
  if (before.board && after.board) {
    add('grid not moved or resized', Math.abs(before.board.x - after.board.x) < 1 && Math.abs(before.board.y - after.board.y) < 1 && Math.abs(before.board.w - after.board.w) < 1,
      `${Math.round(before.board.w)}→${Math.round(after.board.w)}px`);
  }
  add('profile signed-in state as expected', after.signedIn === (t.profile !== 'signed-out'), after.signedIn ? 'signed in' : 'signed out');
  return checks;
}

// ---- combination-aware Fill: drive the real panel, Calculator and Fill, and read the cells back ----
const sameDigits = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
const fmtDigits = (a) => (a && a.length ? a.join('') : '(none)');

async function runFillScenario(page, t) {
  const calcReady = () => page.evaluate(() => { const e = document.getElementById('puzzleCalculator'); return !!e && e.classList.contains('dksm-calc-ready'); });
  const checks = [];
  const add = (name, ok, detail = '') => checks.push({ name, ok, detail });
  const touch = TOUCH_LAYOUTS.has(t.layout);
  // Headless Firefox never fires the visibility event that wakes the site's timer, and while it sleeps the
  // site ignores all input. Wake it the way the site does when a tab becomes visible.
  const FILL = await page.evaluate(() => {
    if (DKS.puzzle.isSleeping()) DKS.puzzle.onDocumentVisible();
    return DKS.Constants.NUMBER_PAD_BUTTON_FILL;
  });
  // Click a combination like a player; on a zoomed-out phone page it can sit outside the visual viewport,
  // so fall back to sending the click event straight to it.
  const clickCombo = async (panel) => {
    const el = page.locator(`#${panel} .combination-container`).first();
    await el.click({ timeout: 3000 }).catch(() => el.dispatchEvent('click'));
  };
  // Tabs only switch on touch layouts; clicking a header is how a player does it.
  const openTab = async (id) => { if (touch) await page.click(`#${id} > header`, { timeout: 5000 }); };
  const select = (cells) => page.evaluate((rc) => {
    const b = DKS.puzzle.board;
    b._removeHighlightFromHighlightedCells();
    b.highlightedCells = rc.map(([r, c]) => b._cells[r][c]);
    b._drawHighlightedCells();
    DKS.puzzle.focus(); // as a click on the board does
  }, cells);
  const fill = () => page.evaluate((f) => DKS.puzzle.handleButtonPress(f), FILL);
  const read = (cells) => page.evaluate((rc) => rc.map(([r, c]) => {
    const x = DKS.puzzle.board._cells[r][c];
    return x.value ? [x.value] : x.pencilMarks.slice();
  }), cells);
  const allMatch = (got, want) => got.every((g) => sameDigits(g, want));
  const show = (got) => got.map(fmtDigits).join(' ');

  // A cage of 2+ empty cells where fading its first combination removes at least one digit.
  const cage = await page.evaluate(() => {
    const left = (list) => [...new Set(list.filter((c) => c.isEnabled).flatMap((c) => c.values))].sort((a, b) => a - b);
    for (const g of DKS.puzzle.board._cages) {
      const list = g.combinations && g.combinations.combinations;
      if (!list || list.length < 2 || g.cells.length < 2 || g.cells.some((c) => c.value || c.pencilMarks.length || c.isValueFixed)) continue;
      const all = left(list);
      const rest = [...new Set(list.slice(1).flatMap((c) => c.values))].sort((a, b) => a - b);
      if (rest.length < all.length) return { cells: g.cells.map((c) => [c.row, c.column]), sum: g.sum, all, rest, first: list[0].values.join('') };
    }
    return null;
  });
  // A recorded game can already have every multi-combination cage filled in; nothing to test then.
  if (!cage) { checks.push({ name: 'no empty cage with 2+ combinations on this page; Fill not tested', ok: true, info: true }); return checks; }

  // 1. Fade one combination in the Combinations panel, then Fill.
  await openTab('puzzleCombinations');
  await select(cage.cells);
  await clickCombo('puzzleCombinations');
  const faded = await page.evaluate(() => DKS.puzzle.board.highlightedCells[0].cage.combinations.combinations[0].isEnabled === false);
  add('combination faded by clicking it', faded);
  await fill();
  let got = await read(cage.cells);
  add('cage fade: Fill enters only unfaded digits', allMatch(got, cage.rest), `cage ${cage.sum}/${cage.cells.length}, faded ${cage.first}: want ${fmtDigits(cage.rest)}, got ${show(got)}`);

  // 2. Undo puts the cells back.
  await page.evaluate(() => DKS.puzzle.undo());
  got = await read(cage.cells);
  add('Undo clears the Fill', got.every((g) => g.length === 0), show(got));

  // The site's Undo also restores the fades made just before (preference "UndoCombinations").
  const undoState = await page.evaluate((rc) => ({
    pref: !!DKS.preferences.get('UndoCombinations'),
    allOn: DKS.puzzle.board._cells[rc[0]][rc[1]].cage.combinations.combinations.every((c) => c.isEnabled),
  }), cage.cells[0]);
  add('Undo handles the fade as the site does', undoState.allOn === undoState.pref,
    `UndoCombinations ${undoState.pref ? 'on' : 'off'}, combination ${undoState.allOn ? 'un-faded' : 'still faded'}`);

  // 3. No fades: Fill is the site's own again.
  await select(cage.cells);
  if (!undoState.allOn) await clickCombo('puzzleCombinations');
  const unfaded = await page.evaluate(() => DKS.puzzle.board.highlightedCells[0].cage.combinations.combinations.every((c) => c.isEnabled));
  add('no combinations faded', unfaded);
  await fill();
  got = await read(cage.cells);
  add('no fades: Fill unchanged', allMatch(got, cage.all), `want ${fmtDigits(cage.all)}, got ${show(got)}`);
  await page.evaluate(() => DKS.puzzle.undo());

  // 4. Calculator: same cell count, a different sum, first combination faded.
  const calc = await page.evaluate(({ n, all }) => {
    const left = (list) => [...new Set(list.filter((c) => c.isEnabled).flatMap((c) => c.values))].sort((a, b) => a - b);
    const calc = DKS.puzzle._calculator;
    for (let sum = 3; sum <= 45; sum++) {
      const list = new DKS.Combinations(sum, n, 9).combinations;
      if (list.length < 2) continue;
      const rest = [...new Set(list.slice(1).flatMap((c) => c.values))].sort((a, b) => a - b);
      // Fill gives the Calculator's digits that the cell's own cage also allows.
      const want = rest.filter((d) => all.includes(d));
      if (rest.length < left(list).length && want.length && JSON.stringify(want) !== JSON.stringify(all)) {
        calc._sizeInput.val(n); calc._sumInput.val(sum);
        calc._onSizeChanged(n); calc._onSumChanged(sum);
        return { sum, rest: want };
      }
    }
    return null;
  }, { n: cage.cells.length, all: cage.all });
  if (!calc) { add('found a Calculator sum to test', false); return checks; }
  await openTab('puzzleCalculator');
  if (await calculatorSquashed(page)) checks.push(SQUASHED);
  else {
    await clickCombo('puzzleCalculator');
    await select(cage.cells);
    await page.waitForTimeout(400);
    add('Calculator outlined green when Fill will use it (faded combination)', await calcReady());
    await fill();
    got = await read(cage.cells);
    add('Calculator fade: Fill uses the Calculator, within the cage', allMatch(got, calc.rest), `calc ${calc.sum}/${cage.cells.length}: want ${fmtDigits(calc.rest)}, got ${show(got)}`);
    await page.evaluate(() => DKS.puzzle.undo());

    // 4b. Issue 1: two cells from two cages, Calculator total set while they are selected, nothing faded.
    // Each cell gets the Calculator's digits that its own cage allows.
    const pair = await page.evaluate((rc) => {
      const b = DKS.puzzle.board;
      const a = b._cells[rc[0]][rc[1]];
      const free = (c) => !c.value && !c.pencilMarks.length && !c.isValueFixed;
      const digits = (g) => [...new Set(g.combinations.combinations.flatMap((c) => c.values))].sort((x, y) => x - y);
      for (const g of b._cages) {
        if (g === a.cage || !g.combinations) continue;
        const o = g.cells.find(free);
        if (!o) continue;
        for (let sum = 3; sum <= 17; sum++) {
          const calcDigits = [...new Set(new DKS.Combinations(sum, 2, 9).combinations.flatMap((c) => c.values))];
          const wantA = digits(a.cage).filter((d) => calcDigits.includes(d)), wantB = digits(g).filter((d) => calcDigits.includes(d));
          if (wantA.length && wantB.length && wantA.join() !== wantB.join() && (wantA.length < digits(a.cage).length || wantB.length < digits(g).length)) {
            return { cells: [rc, [o.row, o.column]], sum, wantA, wantB, allA: digits(a.cage) };
          }
        }
      }
      return null;
    }, cage.cells[0]);
    if (pair) {
      await select(pair.cells);
      await page.evaluate((sum) => { const c = DKS.puzzle._calculator; c._sizeInput.val(2); c._sumInput.val(sum); c._onSizeChanged(2); c._onSumChanged(sum); }, pair.sum);
      await page.waitForTimeout(400);
      add('Calculator outlined green when its total was set for these cells', await calcReady());
      // Typed into the Sum box: F goes to the box while the cursor is there, so no outline until Enter.
      await page.evaluate(() => { const c = DKS.puzzle._calculator; c._sumInput.val(''); c._onSumChanged(0); c._sumInput[0].focus(); });
      await page.keyboard.type(String(pair.sum));
      await page.waitForTimeout(400);
      const typing = await page.evaluate(() => ({ focus: document.activeElement && document.activeElement.id, sum: DKS.puzzle._calculator._sum, sel: DKS.puzzle.board.highlightedCells.length }));
      // 0.4.0: with a keyboard (Laptop/Desktop, Touchscreen with keyboard) F fills from the box, so it is outlined there.
      const keyed = t.layout !== 'touch'; // desktop, desktop-on-mobile, touch-keyboard
      add(keyed ? 'green outline in the Sum box too, where F now fills' : 'no green outline while the cursor is still in the Sum box', (await calcReady()) === keyed, JSON.stringify(typing));
      await page.keyboard.press('Enter');
      await page.waitForTimeout(400);
      const entered = await page.evaluate(() => ({ inFocus: DKS.puzzle._isInFocus, calcMode: DKS.puzzle._isInCalculatorMode, focus: document.activeElement && document.activeElement.id, sum: DKS.puzzle._calculator._sum, sel: DKS.puzzle.board.highlightedCells.length }));
      const readyAfterEnter = await calcReady();
      await page.keyboard.press('f');
      await page.waitForTimeout(200);
      got = await read(pair.cells);
      add('after Enter: outlined green, and F fills from the Calculator', readyAfterEnter && sameDigits(got[0], pair.wantA) && sameDigits(got[1], pair.wantB),
        `${JSON.stringify(entered)} ready ${readyAfterEnter}; want ${fmtDigits(pair.wantA)} + ${fmtDigits(pair.wantB)}, got ${show(got)}`);
      await page.evaluate(() => DKS.puzzle.undo());
      if (t.layout === 'desktop') {
        // A click elsewhere on the page takes the board's focus away, and F with it.
        await page.evaluate(() => DKS.puzzle._removeFocus && DKS.puzzle._removeFocus());
        await select(pair.cells);
        await page.evaluate(() => { DKS.puzzle._isInFocus = false; });
        await page.waitForTimeout(400);
        add('desktop: no green outline while the board has no keyboard focus', !(await calcReady()));
      }
      await page.evaluate(() => DKS.puzzle.undo());
      await select(pair.cells);
      await fill();
      got = await read(pair.cells);
      add('Calculator set for these cells, nothing faded: each cell gets its digits within its cage', sameDigits(got[0], pair.wantA) && sameDigits(got[1], pair.wantB),
        `calc ${pair.sum}/2: want ${fmtDigits(pair.wantA)} + ${fmtDigits(pair.wantB)}, got ${show(got)}`);
      await page.evaluate(() => DKS.puzzle.undo());
      // The same total left on screen does not narrow Fill for other cells.
      const others = [cage.cells[0], cage.cells[1]];
      await select(others);
      await page.waitForTimeout(400);
      add('no green outline when the total was set for other cells', !(await calcReady()));
      await fill();
      got = await read(others);
      add('Calculator total set for other cells: site\'s Fill', allMatch(got, cage.all), `want ${fmtDigits(cage.all)}, got ${show(got)}`);
      await page.evaluate(() => DKS.puzzle.undo());
    } else checks.push({ name: 'no two cages here to test a Calculator total across cages', ok: true, info: true });
  }

  // 5. Calculator size differs from the selection: the cage (no fades) wins, so the site's Fill.
  const fewer = cage.cells.slice(0, cage.cells.length - 1);
  await select(fewer);
  await page.waitForTimeout(400);
  add('no green outline when the Calculator size differs', !(await calcReady()));
  await fill();
  got = await read(fewer);
  add('Calculator ignored when its size differs', allMatch(got, cage.all), `want ${fmtDigits(cage.all)}, got ${show(got)}`);
  await page.evaluate(() => DKS.puzzle.undo());

  // 6. Touch only: with the Combinations tab showing, the Calculator is closed and ignored.
  if (touch) {
    await openTab('puzzleCombinations');
    await select(cage.cells);
    await fill();
    got = await read(cage.cells);
    add('Calculator ignored when its tab is closed', allMatch(got, cage.all), `want ${fmtDigits(cage.all)}, got ${show(got)}`);
    await page.evaluate(() => DKS.puzzle.undo());
  }
  // 7. Cells from two cages: each cell gets the digits left in its own cage.
  const two = await page.evaluate((rc) => {
    const b = DKS.puzzle.board;
    DKS.puzzle._calculator._onSizeChanged(0); // Calculator out of the way
    const a = b._cells[rc[0]][rc[1]].cage;
    const other = b._cages.find((g) => g !== a && g.combinations && g.combinations.combinations.length > 1
      && g.cells.some((c) => !c.value && !c.pencilMarks.length && !c.isValueFixed));
    if (!other) return null;
    const cb = other.cells.find((c) => !c.value && !c.pencilMarks.length && !c.isValueFixed);
    a.combinations.combinations[0].isEnabled = false; // fade in cage A only
    const left = (g) => [...new Set(g.combinations.combinations.filter((c) => c.isEnabled).flatMap((c) => c.values))].sort((x, y) => x - y);
    return { cells: [rc, [cb.row, cb.column]], wantA: left(a), wantB: left(other) };
  }, cage.cells[0]);
  if (two) {
    await select(two.cells);
    await fill();
    got = await read(two.cells);
    add('two cages: each cell uses its own cage', sameDigits(got[0], two.wantA) && sameDigits(got[1], two.wantB),
      `want ${fmtDigits(two.wantA)} + ${fmtDigits(two.wantB)}, got ${show(got)}`);
    await page.evaluate((rc) => { DKS.puzzle.undo(); DKS.puzzle.board._cells[rc[0]][rc[1]].cage.combinations.enableAll(); }, cage.cells[0]);
  }
  // 8. 0.4.0, Laptop/Desktop: F inside the Calculator fills (no Esc first), from its Size box and from a combination.
  if (t.layout === 'desktop') {
    const sum = await page.evaluate((rc) => DKS.puzzle.board._cells[rc[0]][rc[1]].cage.sum, cage.cells[0]);
    const setCalc = async () => {
      await select(cage.cells);
      await page.fill('#calculatorSumInput', '');
      await page.fill('#calculatorSizeInput', '');
      await page.focus('#calculatorSumInput'); // as Shortcuts' , does (a click would clear the selection on the site)
      await page.keyboard.type(String(sum));
      await page.keyboard.press('Tab');
      await page.keyboard.type(String(cage.cells.length));
    };
    await setCalc();
    await page.keyboard.press('f');
    await page.waitForTimeout(200);
    const fromBox = await read(cage.cells);
    const back = await page.evaluate(() => DKS.puzzle._isInFocus !== false && !document.activeElement.closest('#puzzleCalculator'));
    await page.evaluate(() => DKS.puzzle.undo());
    await setCalc();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
    await page.locator('#puzzleCalculator .combination-container').first().focus();
    await page.waitForTimeout(300);
    const green = await calcReady();
    await page.keyboard.press('f');
    await page.waitForTimeout(200);
    const fromCombo = await read(cage.cells);
    await page.evaluate(() => { DKS.puzzle.undo(); DKS.puzzle._calculator._onSizeChanged(0); });
    add('F inside the Calculator fills from it (Size box, and a focused combination, outlined green); the grid gets the keyboard back',
      allMatch(fromBox, cage.all) && allMatch(fromCombo, cage.all) && green && back,
      `want ${fmtDigits(cage.all)}, from box ${show(fromBox)}, from combination ${show(fromCombo)}, green ${green}, back ${back}`);
    // 9. 0.4.1: F with the keyboard on a combination in Combinations fills from the ones not faded, and shows a sign.
    await openTab('puzzleCombinations');
    await select(cage.cells);
    const want = await page.evaluate((rc) => { const g = DKS.puzzle.board._cells[rc[0]][rc[1]].cage; if (g.combinations.combinations.length > 1) g.combinations.combinations[0].isEnabled = false;
      DKS.puzzle.updateControlsBasedOnHighlightedCells();
      return [...new Set(g.combinations.combinations.filter((c) => c.isEnabled).flatMap((c) => c.values))].sort((x, y) => x - y); }, cage.cells[0]);
    await page.evaluate(() => { const c = document.querySelector('#puzzleCombinations .combination-container'); if (c) { c.setAttribute('tabindex', '-1'); c.focus(); } if ('_isInFocus' in DKS.puzzle) DKS.puzzle._isInFocus = false; });
    await page.keyboard.press('f');
    await page.waitForTimeout(150);
    const inCombos = await read(cage.cells);
    const sg = await page.evaluate(() => { const a = document.getElementById('dksm-act-sign'); return a ? a.innerText.replace(/\n/g, ' / ') : ''; });
    const back2 = await page.evaluate(() => DKS.puzzle._isInFocus !== false && !document.activeElement.closest('#puzzleCombinations'));
    await page.evaluate((rc) => { DKS.puzzle.undo(); DKS.puzzle.board._cells[rc[0]][rc[1]].cage.combinations.enableAll(); }, cage.cells[0]);
    add('F inside Combinations fills from the combinations not faded, shows the F sign, and the grid gets the keyboard back',
      allMatch(inCombos, want) && /^F/.test(sg) && back2, `want ${fmtDigits(want)}, got ${show(inCombos)}, sign "${sg}", back ${back2}`);
  }
  return checks;
}

// ---- hide play buttons: look at the pad and menus, press the real keys, use the settings panel ----
async function runButtonsScenario(page, t) {
  const checks = [];
  const add = (name, ok, detail = '') => checks.push({ name, ok, detail });
  await page.evaluate(() => { if (DKS.puzzle.isSleeping()) DKS.puzzle.onDocumentVisible(); });
  const state = () => page.evaluate(() => {
    const C = DKS.Constants;
    const touch = document.documentElement.classList.contains('touchscreen-layout');
    const b = (id) => {
      const e = document.getElementById('numberPadButton' + id);
      if (!e) return null;
      // "shown" = not hidden by the script (wide desktop pages don't draw the pad at all, so size can't tell).
      const cs = getComputedStyle(e), r = e.getBoundingClientRect();
      return { shown: cs.visibility !== 'hidden', display: cs.display, x: Math.round(r.x), y: Math.round(r.y),
        enabled: !e.classList.contains('number-pad-button-disabled') };
    };
    return {
      touch,
      U: b(C.NUMBER_PAD_BUTTON_UNDERLINE), Q: b(C.NUMBER_PAD_BUTTON_QUESTION_MARK), P: b(C.NUMBER_PAD_BUTTON_PROMOTE_PENCIL_MARK),
      M: b(C.NUMBER_PAD_BUTTON_MULTI_SELECT), five: b(5), clear: b(C.NUMBER_PAD_BUTTON_CLEAR),
      hintShown: [...document.querySelectorAll('li[onclick*="hint("]')].filter((e) => getComputedStyle(e).display !== 'none').length,
      hintCount: document.querySelectorAll('li[onclick*="hint("]').length,
    };
  });
  const s = await state();
  add('Hint menu items hidden', s.hintCount > 0 && s.hintShown === 0, `${s.hintShown} of ${s.hintCount} shown`);
  add('P button hidden', s.P && !s.P.shown);
  if (s.touch) {
    add('underline/? button hidden (touch)', s.U && !s.U.shown);
    add('multi-select button still shown', s.M && s.M.shown);
  } else {
    add('underline button hidden', s.U && !s.U.shown);
    add('question mark button hidden', s.Q && !s.Q.shown);
  }
  add('digit and Clear buttons still shown', s.five && s.five.shown && s.clear && s.clear.shown);

  // Hint does nothing: no cell gets filled, no hint counted.
  const hint = await page.evaluate(() => {
    const P = DKS.puzzle, filled = () => P.board._cells.flat().filter((c) => c.value).length;
    const before = [filled(), P._numHintsUsed];
    P.hint();
    return { before, after: [filled(), P._numHintsUsed] };
  });
  add('Hint gives no hint', JSON.stringify(hint.before) === JSON.stringify(hint.after), `filled/hints ${hint.before} → ${hint.after}`);

  // Keys: on an empty cell, 5 still works; P, U and Q do nothing.
  const cell = await page.evaluate(() => {
    // An empty cell; a recorded game may have none, so empty one (offline pages only; nothing is saved).
    const P = DKS.puzzle, all = P.board._cells.flat();
    const c = all.find((x) => !x.value && !x.pencilMarks.length && !x.isValueFixed) || all.find((x) => !x.isValueFixed);
    c.value = 0; c.pencilMarks = []; c.render();
    P.board._moveCursor(c); P.focus();
    return [c.row, c.column];
  });
  const cellState = () => page.evaluate(([r, c]) => {
    const x = DKS.puzzle.board._cells[r][c];
    return { value: x.value, notes: x.pencilMarks.join(''), u: !!x._underlinePencilMarks, q: !!x._addQuestionMarkToPencilMarks };
  }, cell);
  await page.keyboard.press('5');
  let c1 = await cellState();
  add('digit key still works', c1.value === 5, `value ${c1.value}`);
  // The site only acts on P while its button is enabled (it is, with a digit in the cell): check, so the test can't pass by accident.
  const pEnabled = (await state()).P.enabled;
  await page.keyboard.press('p');
  let c2 = await cellState();
  add('P key ignored', pEnabled && c2.value === 5 && c2.notes === '', `P button ${pEnabled ? 'enabled' : 'disabled'} by the site, value ${c2.value}, notes ${c2.notes || '-'}`);
  await page.evaluate(([r, c]) => { const x = DKS.puzzle.board._cells[r][c]; x.value = 0; x.pencilMarks = [1, 2]; x.render(); }, cell);
  await page.keyboard.press('u');
  await page.keyboard.press('q');
  c2 = await cellState();
  add('U and Q keys ignored', !c2.u && !c2.q, `underline ${c2.u}, question ${c2.q}`);

  // Settings panel: un-hide P; its button and key come back.
  const opened = await page.evaluate(() => {
    const cmd = (window.__dksmMenu || []).find((m) => /hide play buttons/i.test(m.label));
    if (!cmd) return 0;
    cmd.fn();
    return document.querySelectorAll('#dksm-buttons-panel input[type=checkbox]:checked').length;
  });
  add('settings panel opens with all four ticked', opened === 4, `${opened} ticked`);
  await page.locator('#dksm-buttons-panel input[data-key=promote]').click({ timeout: 3000 }).catch(() =>
    page.evaluate(() => { const b = document.querySelector('#dksm-buttons-panel input[data-key=promote]'); b.checked = false; b.dispatchEvent(new Event('change')); }));
  // Keys (0.3.0): the keyboard is in the window; Q unticks Question mark; Esc closes it.
  await page.evaluate(() => { const b = document.querySelector('#dksm-buttons-panel input[data-key=hint]'); if (b) b.focus(); });
  await page.keyboard.press('q');
  const qOff = await page.evaluate(() => !document.querySelector('#dksm-buttons-panel input[data-key=question]').checked);
  await page.keyboard.press('Escape');
  const shut = await page.evaluate(() => !document.getElementById('dksm-buttons-panel'));
  add('keys: Q unticks Question mark, Esc closes the window', qOff && shut, `Q off ${qOff}, closed ${shut}`);
  await page.evaluate(([r, c]) => { const x = DKS.puzzle.board._cells[r][c]; x.value = 5; x.pencilMarks = []; x.render(); DKS.puzzle.board._moveCursor(x); DKS.puzzle.focus(); }, cell); // the panel click took focus and the selection
  await page.keyboard.press('p');
  c2 = await cellState();
  const s2 = await state();
  add('un-hiding P brings back its button and key', s2.P && s2.P.shown && c2.value === 0 && c2.notes === '5', `button ${s2.P && s2.P.shown ? 'shown' : 'hidden'}, value ${c2.value}, notes ${c2.notes || '-'}`);
  add('other pad buttons did not move', s2.five.x === s.five.x && s2.five.y === s.five.y && s2.five.display === s.five.display);
  return checks;
}

// ---- settings script: menu entry, panel, live changes, export and import ----
async function runHubScenario(page, t) {
  const checks = [];
  const add = (name, ok, detail = '') => checks.push({ name, ok, detail });
  const touch = await page.evaluate(() => document.documentElement.classList.contains('touchscreen-layout'));
  const signedOut = t.profile === 'signed-out';
  const vis = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const cs = getComputedStyle(e), r = e.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; }, sel);
  const click = async (sel) => { const l = page.locator(sel).first(); await l.click({ timeout: 3000 }).catch(() => l.dispatchEvent('click')); };

  // Behind the site's "rotate to portrait" screen (a phone held sideways) the puzzle, its small menu and the info bar
  // are hidden, as on a real phone; the main site menu still works.
  const rotate = touch && await page.evaluate(() => {
    const e = document.querySelector('.puzzle-portrait-prompt');
    return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0;
  });
  // The ? key list (0.5.39, Laptop/Desktop): hold ? to peek, tap to keep it open, Escape closes. With only these
  // companions (none has keys) it lists the site's keys alone.
  if (!touch && !rotate) {
    const keysOpen = () => page.evaluate(() => !!document.getElementById('dksm-keys-list'));
    const groups = () => page.evaluate(() => [...document.querySelectorAll('#dksm-keys-list h4')].map((h) => h.textContent).join(','));
    await page.keyboard.down('Shift');
    await page.keyboard.down('Slash');
    await page.waitForTimeout(600);
    const held = await keysOpen();
    const g = await groups();
    await page.keyboard.up('Slash');
    await page.keyboard.up('Shift');
    await page.waitForTimeout(100);
    const afterHold = await keysOpen();
    await page.keyboard.press('Shift+Slash');
    await page.waitForTimeout(150);
    const tapped = await keysOpen();
    // It fits the window: smaller text in a short window (no scrollbar), a scrollbar only in a tiny one.
    const vp0 = page.viewportSize();
    const fit = () => page.evaluate(() => { const b = document.getElementById('dksm-keys-list');
      return b ? { font: parseFloat(b.style.fontSize), three: b.classList.contains('dksm-keys-3'), scroll: b.classList.contains('dksm-keys-scroll'), fits: b.scrollHeight <= b.clientHeight + 1 } : null; });
    const full = await fit();
    await page.setViewportSize({ width: 1000, height: 300 });
    await page.waitForTimeout(200);
    const short = await fit();
    await page.setViewportSize({ width: 600, height: 120 });
    await page.waitForTimeout(200);
    const tiny = await fit();
    await page.setViewportSize(vp0);
    await page.waitForTimeout(300);
    add('? key list fits the window: full size when it fits, smaller text in a short window, a scrollbar only in a tiny one',
      !!full && full.font === 17 && full.fits && !full.scroll && !!short && short.font < 17 && short.fits && !short.scroll && !!tiny && tiny.scroll,
      JSON.stringify({ full, short, tiny }));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
    const afterEsc = await keysOpen();
    add('? key list: hold to peek (closes on release), tap keeps it open, Escape closes; only the site\'s keys with no keyed scripts on',
      held && !afterHold && tapped && !afterEsc && /The site/.test(g) && !/Shortcuts/.test(g), `held ${held} [${g}], after release ${afterHold}, tapped ${tapped}, after Escape ${afterEsc}`);
    // 0.6.0: / works too; Alt+/ opens the panel with the keyboard inside; down moves through the rows; Esc closes it.
    await page.keyboard.press('/');
    await page.waitForTimeout(100);
    const slash = await keysOpen();
    await page.keyboard.press('/');
    await page.waitForTimeout(100);
    // 0.6.1: the shared pop-up look: solid background, a title and a ✕ that closes it.
    await page.keyboard.press('/');
    await page.waitForTimeout(100);
    const look = await page.evaluate(() => { const b = document.getElementById('dksm-keys-list'); if (!b) return null;
      const bg = getComputedStyle(b).backgroundColor; const x = b.querySelector('.dksm-pop-x');
      return { pop: b.classList.contains('dksm-pop'), solid: !/rgba\(.*,\s*0?\.\d+\)$/.test(bg) && bg !== 'transparent', bg, title: !!b.querySelector('.dksm-pop-title'), x: !!x }; });
    const xb = await page.evaluate(() => { const x = document.querySelector('#dksm-keys-list .dksm-pop-x'); if (!x) return null; const r = x.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    if (xb) await page.mouse.click(xb.x, xb.y);
    await page.waitForTimeout(150);
    const xClosed = !(await keysOpen());
    add('/ key list has the shared pop-up look (solid, title, \u2715) and its \u2715 closes it',
      !!look && look.pop && look.solid && look.title && look.x && xClosed, JSON.stringify({ look, xClosed }));
    await page.keyboard.press('Alt+Slash');
    await page.waitForTimeout(300);
    const inside = await page.evaluate(() => { const p = document.getElementById('dksm-settings-panel'); return !!p && p.contains(document.activeElement); });
    await page.keyboard.press('ArrowDown');
    const moved = await page.evaluate(() => { const a = document.activeElement; return !!a && a.classList.contains('dksm-head'); });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    const shut = await page.evaluate(() => !document.getElementById('dksm-settings-panel') || getComputedStyle(document.getElementById('dksm-settings-panel')).display === 'none');
    add('/ opens the key list too; Alt+/ opens the panel with the keyboard inside; arrows move; Esc closes it', slash && inside && moved && shut, `/ ${slash}, inside ${inside}, moved ${moved}, closed ${shut}`);
  }
  // Gists: Settings and the border have a newer version out; the others don't.
  await page.evaluate(() => {
    window.__dksmXhr = (o) => {
      const newer = /dks-settings|dks-signed-out-border/.test(o.url);
      // Settings: GitHub redirects to a commit-pinned copy (finalUrl); the border: no redirect seen.
      const finalUrl = /dks-settings/.test(o.url) ? 'https://gist.githubusercontent.com/clarkburbidge/81d5926eccc92b696bbbacb552ab05d7/raw/0123456789abcdef0123456789abcdef01234567/dks-settings.user.js' : o.url;
      o.onload({ status: 200, finalUrl, responseText: '// ==UserScript==\n// @version      ' + (newer ? '9.9.9' : '0.0.1') + '\n' });
    };
  });
  // The timer, before the panel opens (the panel pauses it while open, and starts it again on close).
  const timerState = () => page.evaluate(() => (window.DKS && DKS.puzzle && DKS.puzzle._timer ? !DKS.puzzle._timer._isRunning : null));
  await page.evaluate(() => { if (window.DKS && DKS.puzzle && DKS.puzzle.isSleeping && DKS.puzzle.isSleeping()) DKS.puzzle.onDocumentVisible(); });
  const timer0 = await timerState();
  // Menu entry.
  if (rotate) {
    checks.push({ name: 'site shows "rotate to portrait": phone menu and info bar checks not run', ok: true, info: true });
    await click('#nav li.dksm-settings-item');
  } else if (touch) {
    add('phone menu: item hidden on the first page', !(await vis('#puzzleSmallMenu li.dksm-settings-item')));
    await page.evaluate(() => DKS.puzzle.smallMenuMore()); // what tapping More... does
    const fit = await page.evaluate(() => {
      const ul = document.querySelector('#puzzleSmallMenu ul'), u = ul.getBoundingClientRect();
      const items = [...ul.children].filter((li) => getComputedStyle(li).display !== 'none');
      return { names: items.map((li) => li.textContent.trim()).join(', '), inside: items.every((li) => { const r = li.getBoundingClientRect(); return r.top >= u.top - 1 && r.bottom <= u.bottom + 1 && r.height > 0; }) };
    });
    add('phone menu: item shown after More...', await vis('#puzzleSmallMenu li.dksm-settings-item'), fit.names);
    add('phone menu: all items fit', fit.inside);
    await click('#puzzleSmallMenu li.dksm-settings-item');
  } else {
    add('desktop puzzle menu has the item', await page.evaluate(() => !!document.querySelector('#puzzleMenu li.dksm-settings-item')));
    await click('#puzzleMenu li.dksm-settings-item');
  }
  await page.waitForTimeout(200);
  add('panel opens', await vis('#dksm-settings-panel'));
  const timer1 = await timerState();
  // Main site menu: the item follows Preferences and opens the same panel.
  const nav = await page.evaluate(() => {
    const items = [...document.querySelectorAll('#nav ul > li')].map((li) => li.textContent.trim());
    const i = items.indexOf('DKS Scripts');
    return { after: i > 0 ? items[i - 1] : null, items: items.slice(0, 5).join(', ') };
  });
  add('main menu has the item after Preferences', nav.after === 'Preferences', nav.items);
  await click('#dksm-settings-panel .dksm-close');
  await page.waitForTimeout(150);
  const timer2 = await timerState();
  if (timer0 === false) add('the puzzle timer pauses while the panel is open and starts again on ✕', timer1 === true && timer2 === false, `before ${timer0}, open ${timer1}, closed ${timer2}`);
  else checks.push({ name: 'timer not running before the panel opened (' + timer0 + '); pause not tested', ok: true, info: true });
  await click('#nav li.dksm-settings-item');
  await page.waitForTimeout(200);
  add('main menu item opens the panel', await vis('#dksm-settings-panel'));
  // Dark mode: the panel's own scrollbar is dark too (color-scheme), not the browser's light default.
  const scheme = await page.evaluate(() => {
    const html = document.documentElement, had = html.classList.contains('dark-mode');
    html.classList.add('dark-mode');
    const cs = getComputedStyle(document.getElementById('dksm-settings-panel'));
    const out = { scheme: cs.colorScheme, bar: cs.scrollbarColor };
    if (!had) html.classList.remove('dark-mode');
    return out;
  });
  add('dark mode: the panel and its scrollbar are dark', /dark/.test(scheme.scheme || ''), JSON.stringify(scheme));

  const rows = await page.evaluate(() => [...document.querySelectorAll('#dksm-settings-panel .dksm-script')].map((r) => ({
    id: r.dataset.script, missing: r.classList.contains('dksm-missing'), text: r.textContent.trim(), install: !!r.querySelector('a[href*="gist.github.com"]'),
  })));
  const row = (id) => rows.find((r) => r.id === id) || {};
  add('lists the installed scripts with versions', ['info-bar', 'signed-out-border', 'button-visibility'].every((id) => row(id).id && !row(id).missing && /\(\d+\.\d+\.\d+\)/.test(row(id).text)), rows.map((r) => r.text).join(' | '));
  add('offers the missing script with an install link', row('combination-fill').missing && row('combination-fill').install);
  // Settings itself: first row, its version, no switch or Install link; opened, it explains installing.
  await page.waitForTimeout(200);
  const self = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#dksm-settings-panel .dksm-script')];
    const r = rows[0] || null;
    const upd = (id) => { const a = document.querySelector(`#dksm-settings-panel [data-script="${id}"] a.dksm-update`); return a ? a.textContent : ''; };
    return r && { id: r.dataset.script, text: r.textContent, box: !!r.querySelector('input'), install: [...r.querySelectorAll('a')].some((a) => a.textContent === 'Install'),
      updSelf: upd('settings'), updBorder: upd('signed-out-border'), updBar: upd('info-bar') };
  });
  const ownVersion = (userscript.match(/@version\s+(\S+)/) || [])[1];
  add('Settings is the first row, with its version', self && self.id === 'settings' && self.text.includes('(' + ownVersion + ')') && !self.box && !self.install, self && self.text);
  // The Green signs switch: second row, under Settings; it sets or removes <html data-dksm-signs="off"> (0.7.0).
  const signsRow = await page.evaluate(async () => {
    const rows = [...document.querySelectorAll('#dksm-settings-panel .dksm-script')];
    const r = document.querySelector('#dksm-settings-panel [data-switch="signs"]');
    const at = () => document.documentElement.getAttribute('data-dksm-signs') || 'on';
    const box = () => document.querySelector('#dksm-settings-panel [data-switch="signs"] input[type=checkbox]');
    if (!r || !box()) return null;
    const out = { second: rows[1] === r, text: r.textContent, start: box().checked + ':' + at() };
    box().click(); await new Promise((res) => setTimeout(res, 50)); out.off = box().checked + ':' + at();
    box().click(); await new Promise((res) => setTimeout(res, 50)); out.on = box().checked + ':' + at();
    return out;
  });
  add('Green signs switch under Settings turns every sign off and on', !!signsRow && signsRow.second && /Green signs/.test(signsRow.text) && signsRow.start === 'true:on' && signsRow.off === 'false:off' && signsRow.on === 'true:on', JSON.stringify(signsRow));
  add('Update links show where the gist is newer', self && self.updSelf === 'Update to 9.9.9' && self.updBorder === 'Update to 9.9.9' && !self.updBar, self && JSON.stringify([self.updSelf, self.updBorder, self.updBar]));
  // GitHub caches a gist's /raw/ link for minutes: Update must open the copy the check read, not the cached link.
  const hrefs = await page.evaluate(() => ['settings', 'signed-out-border'].map((id) => { const a = document.querySelector(`#dksm-settings-panel [data-script="${id}"] a.dksm-update`); return a ? a.getAttribute('href') : ''; }));
  add('Update links open the new copy, not GitHub\'s cached one', /\/raw\/0123456789abcdef0123456789abcdef01234567\/dks-settings\.user\.js$/.test(hrefs[0]) && /\/raw\/dks-signed-out-border\.user\.js\?v=9\.9\.9$/.test(hrefs[1]), JSON.stringify(hrefs));
  // Show/hide buttons, red dots and Acknowledge (first run: the catalog is acknowledged, the updates are new).
  const viewState = () => page.evaluate(() => {
    const q = (s) => document.querySelector('#dksm-settings-panel ' + s);
    const upd = (id) => q(`[data-script="${id}"] a.dksm-update`);
    return {
      missingBtn: (q('.dksm-toggle-missing') || {}).textContent || '', updatesBtn: (q('.dksm-toggle-updates') || {}).textContent || '',
      missingDot: !!q('.dksm-toggle-missing .dksm-dot'), updatesDot: !!q('.dksm-toggle-updates .dksm-dot'),
      ackUpdates: !!q('.dksm-ack-updates'), ackScripts: !!q('.dksm-ack-scripts'),
      borderUpd: upd('signed-out-border') ? upd('signed-out-border').className : null, selfUpd: upd('settings') ? upd('settings').className : null,
      fillRow: !!q('[data-script="combination-fill"]'), fillNew: !!q('[data-script="combination-fill"] .dksm-name.dksm-new'),
    };
  });
  let vs = await viewState();
  add('view buttons: counts, and a red dot on Updates for new versions only', /Hide not installed \(\d+\)/.test(vs.missingBtn) && /Hide updates \(2\)/.test(vs.updatesBtn) && !vs.missingDot && vs.updatesDot && vs.ackUpdates && !vs.ackScripts && /dksm-new/.test(vs.borderUpd || ''), JSON.stringify(vs));
  await click('#dksm-settings-panel .dksm-ack-updates');
  vs = await viewState();
  add('Acknowledge updates clears the dot and the red', !vs.updatesDot && !vs.ackUpdates && vs.borderUpd === 'dksm-update' && vs.selfUpd === 'dksm-update', JSON.stringify(vs));
  await click('#dksm-settings-panel .dksm-toggle-updates');
  vs = await viewState();
  const viewSaved = () => page.evaluate(() => ((window.__dksmStore || {})['DKS Scripts: Settings'] || {})['dksm.view'] || {});
  add('Hide updates hides Update links (but Settings\' own) and remembers it', vs.borderUpd === null && vs.selfUpd !== null && /Show updates/.test(vs.updatesBtn) && (await viewSaved()).updates === false, JSON.stringify(vs));
  await click('#dksm-settings-panel .dksm-toggle-updates');
  await click('#dksm-settings-panel .dksm-toggle-missing');
  vs = await viewState();
  add('Hide not installed hides their rows and remembers it', !vs.fillRow && /Show not installed/.test(vs.missingBtn) && (await viewSaved()).missing === false, JSON.stringify(vs));
  await click('#dksm-settings-panel .dksm-toggle-missing');
  vs = await viewState();
  add('Show not installed brings them back', vs.fillRow && vs.borderUpd !== null, JSON.stringify(vs));

  await click('#dksm-settings-panel [data-script="settings"] .dksm-name');
  const help = await page.evaluate(() => (document.querySelector('#dksm-settings-panel [data-script="settings"] .dksm-help') || {}).textContent || '');
  add('Settings row opens to explain installing', /only script you install in Tampermonkey yourself/.test(help) && /Allow User Scripts/.test(help), help.slice(0, 80));
  // Issue 5: Info and Instructions tabs; instructions for every script, installed or not.
  await click('#dksm-settings-panel [data-script="settings"] button[data-tab="howto"]');
  const selfHowto = await page.evaluate(() => (document.querySelector('#dksm-settings-panel [data-script="settings"] .dksm-howto') || {}).textContent || '');
  add('Settings row has an Instructions tab', /One place for all the DKS Scripts/.test(selfHowto), selfHowto.slice(0, 60));
  await click('#dksm-settings-panel [data-script="settings"] .dksm-name');
  await click('#dksm-settings-panel [data-script="button-visibility"] .dksm-name');
  await click('#dksm-settings-panel [data-script="button-visibility"] button[data-tab="howto"]');
  const btnHowto = await page.evaluate(() => {
    const r = document.querySelector('#dksm-settings-panel [data-script="button-visibility"]');
    return { text: (r.querySelector('.dksm-howto') || {}).textContent || '', dts: [...r.querySelectorAll('.dksm-howto dt')].map((d) => d.textContent), boxes: r.querySelectorAll('.dksm-tabs input').length };
  });
  add('Instructions tab: description, steps and each setting explained', /Hide the play buttons/.test(btnHowto.text) && btnHowto.dts.includes('Hide Hint') && btnHowto.dts.length === 4 && btnHowto.boxes === 0, btnHowto.dts.join(' | '));
  await click('#dksm-settings-panel [data-script="button-visibility"] button[data-tab="info"]');
  add('Info tab has the settings', await page.evaluate(() => !!document.querySelector('#dksm-settings-panel [data-script="button-visibility"] .dksm-tabs input[data-key="hint"]')));
  await click('#dksm-settings-panel [data-script="button-visibility"] .dksm-name');
  await click('#dksm-settings-panel [data-script="combination-fill"] .dksm-name');
  await click('#dksm-settings-panel [data-script="combination-fill"] button[data-tab="howto"]');
  const missingHowto = await page.evaluate(() => (document.querySelector('#dksm-settings-panel [data-script="combination-fill"] .dksm-howto') || {}).textContent || '');
  add('a script not installed opens to its instructions', /Fill \(the Fill button, or F\)/.test(missingHowto), missingHowto.slice(0, 60));
  await click('#dksm-settings-panel [data-script="combination-fill"] .dksm-name');
  const look = await page.evaluate(() => ({
    accent: getComputedStyle(document.querySelector('#dksm-settings-panel input[type=checkbox]')).accentColor,
    width: document.getElementById('dksm-settings-panel').getBoundingClientRect().width, vw: innerWidth, wide: matchMedia('(min-width: 700px)').matches,
    touch: document.documentElement.classList.contains('touchscreen-layout'),
  }));
  add('switches are the logo green', look.accent === 'rgb(34, 120, 50)', look.accent);
  const touchWidth = Math.min(look.vw * 0.92, Math.max(360, look.vw * 0.8), 720);
  add('panel width: up to 80% of a desktop browser; Touchscreen 80% up to 720px on a tablet, 360px on a phone', look.touch ? Math.abs(look.width - touchWidth) <= 1 : !look.wide ? look.width <= 360.5 : look.width > 360 && look.width <= look.vw * 0.8 + 1, `${Math.round(look.width)} of ${look.vw} (touch ${look.touch})`);
  // Only the list scrolls: the top (title, disclaimer, view buttons) and the bottom (Export, Import) stay put.
  const fixedBars = await page.evaluate(() => {
    const p = document.querySelector('#dksm-settings-panel');
    const list = p.querySelector('.dksm-list');
    const r = (sel) => p.querySelector(sel).getBoundingClientRect().top;
    list.style.maxHeight = '80px'; // make sure there is something to scroll
    const before = { title: r('h3') };
    const done0 = r('.dksm-export');
    list.scrollTop = 60;
    const out = { scrolled: list.scrollTop > 0, titleSame: Math.abs(r('h3') - before.title) < 1, doneSame: Math.abs(r('.dksm-export') - done0) < 1,
      panelScroll: p.scrollHeight - p.clientHeight, disclaimer: (p.querySelector('.dksm-top .dksm-disclaimer') || {}).textContent || '',
      order: [...p.querySelector('.dksm-top').children].map((c) => c.className || c.tagName).join(',') };
    list.style.maxHeight = '';
    list.scrollTop = 0;
    return out;
  });
  add('only the list scrolls; disclaimer above the Patreon ask', fixedBars.scrolled && fixedBars.titleSame && fixedBars.doneSame && fixedBars.panelScroll <= 1 && /unofficial and not associated with Daily Killer Sudoku/.test(fixedBars.disclaimer) && /^dksm-pop-title,dksm-pop-x dksm-close,dksm-disclaimer,dksm-support/.test(fixedBars.order), JSON.stringify(fixedBars));
  // A redraw (a script announcing, an update check coming back) keeps the list where it was, even at the very end,
  // and waits while the list is held (dragging its scroll bar), so the bar never jumps back up (Clark, Dec 31).
  const keepScroll = await page.evaluate(async () => {
    const p = document.querySelector('#dksm-settings-panel');
    const bus = document.getElementById('dksm-bus');
    const name = [...bus.attributes].map((a) => a.name).find((n) => n.startsWith('data-a-'));
    const reannounce = () => bus.setAttribute(name, bus.getAttribute(name));
    const wait = () => new Promise((r) => setTimeout(r, 100));
    p.style.maxHeight = '300px'; // make sure there is something to scroll
    let list = p.querySelector('.dksm-list');
    list.scrollTop = 1e6;
    const end = list.scrollTop;
    reannounce(); await wait();
    list = p.querySelector('.dksm-list');
    const out = { end, afterRedraw: list.scrollTop, max: list.scrollHeight - list.clientHeight };
    list.scrollTop = 40;
    const held = list;
    held.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    reannounce(); await wait();
    out.keptWhileHeld = p.querySelector('.dksm-list') === held;
    window.dispatchEvent(new MouseEvent('mouseup'));
    await wait();
    list = p.querySelector('.dksm-list');
    out.redrawnAfter = list !== held;
    out.topAfter = list.scrollTop;
    p.style.maxHeight = '';
    list.scrollTop = 0;
    return out;
  });
  add('a redraw keeps the list scrolled where it was, even at the end, and waits while the scroll bar is held',
    keepScroll.end > 0 && Math.abs(keepScroll.afterRedraw - keepScroll.end) <= 1 && keepScroll.keptWhileHeld && keepScroll.redrawnAfter && Math.abs(keepScroll.topAfter - 40) <= 1,
    JSON.stringify(keepScroll));
  const notes = await page.evaluate(() => [...document.querySelectorAll('#dksm-settings-panel .dksm-support')].map((p) => [...p.querySelectorAll('a')].map((a) => a.href + (a.target === '_blank' ? '' : ' (same tab)'))));
  add('support note at the top only, with Patreon and YouTube links', notes.length === 1 && notes.every((l) => l.join() === 'https://www.dailykillersudoku.com/patron,https://www.youtube.com/@KillerFundoku'), JSON.stringify(notes));

  // Live changes: border off and on (signed out only shows it).
  const border = () => page.evaluate(() => !!document.getElementById('dksm-signed-out-border'));
  await click('#dksm-settings-panel [data-script="signed-out-border"] input[data-key="enabled"]');
  const borderOff = await border();
  await click('#dksm-settings-panel [data-script="signed-out-border"] input[data-key="enabled"]');
  const borderOn = await border();
  add('border switches off and on from the panel', !borderOff && borderOn === signedOut, `off: ${borderOff ? 'shown' : 'gone'}, on: ${borderOn ? 'shown' : 'gone'}`);

  // Sub-setting: expand Hide play buttons, untick Hide Hint.
  await click('#dksm-settings-panel [data-script="button-visibility"] .dksm-name');
  await click('#dksm-settings-panel [data-script="button-visibility"] input[data-key="hint"]');
  const hintBack = await page.evaluate(() => !document.documentElement.classList.contains('dksm-hide-hint'));
  const saved = await page.evaluate(() => window.__dksmStore['DKS Scripts: Hide play buttons']['dksm.buttons']);
  add('sub-setting changes apply and are saved by their own script', hintBack && saved && saved.hint === false, JSON.stringify(saved));
  if (touch && !rotate) {
    // With Hint showing again the "More..." page has five items; they must still fit.
    const fit5 = await page.evaluate(() => {
      const ul = document.querySelector('#puzzleSmallMenu ul'), u = ul.getBoundingClientRect();
      const items = [...ul.children].filter((li) => getComputedStyle(li).display !== 'none');
      return { n: items.length, inside: items.every((li) => { const r = li.getBoundingClientRect(); return r.top >= u.top - 1 && r.bottom <= u.bottom + 1 && r.height > 0; }) };
    });
    add('phone menu: five items fit when Hint is shown', fit5.n === 5 && fit5.inside, `${fit5.n} items`);
  }

  // Info bar master switch (it only draws on touch layouts).
  if (touch && !rotate) {
    const barBefore = await vis('#dksm-info-bar');
    await click('#dksm-settings-panel [data-script="info-bar"] input[data-key="enabled"]');
    await page.waitForTimeout(300);
    add('info bar switches off from the panel', barBefore && !(await vis('#dksm-info-bar')));
  }

  // Export, then import a changed copy.
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), click('#dksm-settings-panel .dksm-export')]);
  const exported = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
  add('export downloads every installed script', exported.format === 'dks-monkey-settings' && ['info-bar', 'signed-out-border', 'button-visibility'].every((id) => exported.scripts[id]),
    Object.keys(exported.scripts || {}).join(', '));
  const changed = JSON.parse(JSON.stringify(exported));
  changed.scripts['button-visibility'].hint = true;
  changed.scripts['signed-out-border'].enabled = false;
  changed.scripts['combination-fill'] = { enabled: false };
  await page.locator('#dksm-settings-panel input[type=file]').setInputFiles({ name: 'dks-monkey-settings.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(changed)) });
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => ({
    hint: document.documentElement.classList.contains('dksm-hide-hint'), border: !!document.getElementById('dksm-signed-out-border'),
    status: (document.querySelector('#dksm-settings-panel .dksm-status') || {}).textContent || '',
  }));
  add('import applies the file', after.hint && !after.border && /Imported settings for 3/.test(after.status) && /Not installed here: 1/.test(after.status), after.status);
  await page.setInputFiles('#dksm-settings-panel input[type=file]', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('not json') });
  await page.waitForTimeout(200);
  add('import rejects a wrong file', /not a DKS Scripts settings export/.test(await page.evaluate(() => document.querySelector('#dksm-settings-panel .dksm-status').textContent)));

  await click('#dksm-settings-panel .dksm-close');
  add('✕ closes the panel', !(await vis('#dksm-settings-panel')));

  // The rest reloads the page and opens another one. Signed in on the live site each puzzle load adds an attempt
  // to the account, so it runs only offline or signed out.
  if (!OFFLINE && !signedOut) return checks;
  const SETTINGS = 'DKS Scripts: Settings';
  const store = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__dksmStore || {})));
  // Scripts are injected by the test, so their storage lives on the page; carry it across loads, as Tampermonkey would.
  const loadWith = async (url, seed0, src) => {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.evaluate((seed) => { window.__dksmSeed = seed; }, seed0);
    await page.evaluate(src);
  };
  const seenIds = (st) => Object.keys((st[SETTINGS] || {})['dksm.seen'] || {}).sort().join(',');
  add('remembers the scripts seen on the puzzle page', seenIds(await store()) === 'button-visibility,info-bar,signed-out-border', seenIds(await store()));

  // Install, then the reload offer; after the reload the panel comes back up by itself.
  await click('#nav li.dksm-settings-item');
  await page.waitForTimeout(200);
  await page.evaluate(() => document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('#dksm-settings-panel a[href*="gist"]')) e.preventDefault(); }, true));
  await click('#dksm-settings-panel [data-script="combination-fill"] a');
  const prompt = await page.evaluate(() => { const s = document.querySelector('#dksm-settings-panel .dksm-status'); return s ? { text: s.textContent, ok: !!s.querySelector('button.dksm-reload') } : null; });
  add('Install offers a reload', !!prompt && /Reload to show install status\?/.test(prompt.text) && prompt.ok, prompt && prompt.text);
  const puzzleUrl = page.url();
  await page.evaluate(() => window.addEventListener('beforeunload', () => sessionStorage.setItem('dksmTestStore', JSON.stringify(window.__dksmStore || {}))));
  await Promise.all([page.waitForEvent('load', { timeout: 45000 }), click('#dksm-settings-panel button.dksm-reload')]);
  await page.waitForFunction(() => window.DKS && window.DKS.puzzle, null, { timeout: 30000, polling: 250 });
  let carried = await page.evaluate(() => JSON.parse(sessionStorage.getItem('dksmTestStore') || '{}'));
  await page.evaluate((seed) => { window.__dksmSeed = seed; }, carried);
  await page.evaluate(injected);
  await page.waitForTimeout(1200);
  const reopened = await vis('#dksm-settings-panel');
  add('after the reload the panel opens again', reopened && !((await store())[SETTINGS] || {})['dksm.reopen']);
  await click('#dksm-settings-panel .dksm-close');
  carried = await store();

  // Another page of the site (not a puzzle): the main menu item, the remembered scripts, changes kept for later.
  const navHtml = await page.evaluate(() => { const n = document.querySelector('#nav').cloneNode(true); n.querySelectorAll('.dksm-settings-item').forEach((x) => x.remove()); return n.outerHTML; });
  const homeUrl = new URL('/dksm-test-home', puzzleUrl).href;
  await page.route(homeUrl, (r) => r.fulfill({ contentType: 'text/html', body: `<!DOCTYPE html><html><head><title>Home</title></head><body>${navHtml}<p>Home page</p></body></html>` }));
  await loadWith(homeUrl, carried, shim(userscript));
  await page.waitForTimeout(400);
  const homeNav = await page.evaluate(() => { const items = [...document.querySelectorAll('#nav ul > li')].map((li) => li.textContent.trim()); const i = items.indexOf('DKS Scripts'); return i > 0 ? items[i - 1] : null; });
  add('other pages: main menu has the item after Preferences', homeNav === 'Preferences', String(homeNav));
  await click('#nav li.dksm-settings-item');
  await page.waitForTimeout(200);
  const away = await page.evaluate(() => ({
    rows: [...document.querySelectorAll('#dksm-settings-panel .dksm-script')].filter((r) => !r.classList.contains('dksm-missing') && r.dataset.script && r.dataset.script !== 'settings').map((r) => r.dataset.script).sort().join(','),
    note: (document.querySelector('#dksm-settings-panel .dksm-away') || {}).textContent || '',
  }));
  add('other pages, older scripts: panel lists them from the last puzzle', away.rows === 'button-visibility,info-bar,signed-out-border' && /next open a puzzle/.test(away.note), away.rows);
  // A script uninstalled since the last puzzle: its Info tab offers Remove from list, which forgets it for good.
  {
    await loadWith(homeUrl, carried, shim(userscript));
    await page.waitForTimeout(400);
    await click('#nav li.dksm-settings-item');
    await page.waitForTimeout(200);
    await click('#dksm-settings-panel [data-script="info-bar"] .dksm-name');
    await page.waitForTimeout(100);
    const hasBtn = await vis('#dksm-settings-panel [data-script="info-bar"] .dksm-forget-btn');
    await click('#dksm-settings-panel [data-script="info-bar"] .dksm-forget-btn');
    await page.waitForTimeout(100);
    const left = await page.evaluate(() => [...document.querySelectorAll('#dksm-settings-panel .dksm-script')].filter((r) => !r.classList.contains('dksm-missing') && r.dataset.script && r.dataset.script !== 'settings').map((r) => r.dataset.script).sort().join(','));
    const st = seenIds(await store());
    add('other pages: Remove from list forgets an uninstalled script', hasBtn && left === 'button-visibility,signed-out-border' && st === 'button-visibility,signed-out-border', `${hasBtn} ${left} / ${st}`);
  }
  // A script added to the catalog since you last looked: red name and a dot on Not installed, until acknowledged.
  await click('#dksm-settings-panel .dksm-close');
  {
    const seeded = JSON.parse(JSON.stringify(carried));
    const sa = (seeded[SETTINGS] = seeded[SETTINGS] || {})['dksm.ack'] || {};
    sa.catalog = (sa.catalog || []).filter((id) => id !== 'combination-fill');
    seeded[SETTINGS]['dksm.ack'] = sa;
    await loadWith(homeUrl, seeded, shim(userscript));
    await page.waitForTimeout(400);
    await click('#nav li.dksm-settings-item');
    await page.waitForTimeout(200);
    let ns = await viewState();
    add('a new script in the catalog: red name and a dot on Not installed', ns.fillNew && ns.missingDot && ns.ackScripts, JSON.stringify(ns));
    await click('#dksm-settings-panel .dksm-ack-scripts');
    ns = await viewState();
    const savedAck = await page.evaluate(() => ((window.__dksmStore || {})['DKS Scripts: Settings'] || {})['dksm.ack'] || {});
    add('Acknowledge new scripts clears them and remembers it', !ns.fillNew && !ns.missingDot && !ns.ackScripts && (savedAck.catalog || []).includes('combination-fill'), JSON.stringify(ns));
    await click('#dksm-settings-panel .dksm-close');
    await loadWith(homeUrl, carried, shim(userscript));
    await page.waitForTimeout(400);
    await click('#nav li.dksm-settings-item');
    await page.waitForTimeout(200);
  }
  const borderStore = carried['DKS Scripts: Signed-out warning border'] || {};
  const borderWas = (borderStore[Object.keys(borderStore).find((k) => k.startsWith('dksm.'))] || {}).enabled !== false;
  await click('#dksm-settings-panel [data-script="signed-out-border"] input[data-key="enabled"]');
  carried = await store();
  const pend = (carried[SETTINGS] || {})['dksm.pending'] || {};
  add('other pages, older scripts: a change waits for the next puzzle', pend['signed-out-border'] && pend['signed-out-border'].enabled === !borderWas, JSON.stringify(pend));

  // Back on a puzzle, the waiting change is handed to its script, which saves it.
  await loadWith(puzzleUrl, carried, injected);
  await page.waitForTimeout(1200);
  const back = await store();
  const borderKey = Object.keys(back['DKS Scripts: Signed-out warning border'] || {}).find((k) => k.startsWith('dksm.')) || '';
  const borderNow = (back['DKS Scripts: Signed-out warning border'] || {})[borderKey] || {};
  add('next puzzle: the waiting change is applied and cleared', borderNow.enabled === !borderWas && !Object.keys((back[SETTINGS] || {})['dksm.pending'] || {}).length
    && (await page.evaluate(() => !!document.getElementById('dksm-signed-out-border'))) === (!borderWas && signedOut), JSON.stringify(borderNow));

  // Other pages with the current scripts, which load everywhere and answer the panel there (doing nothing else).
  carried = await store();
  await loadWith(homeUrl, carried, injected);
  await page.waitForTimeout(400);
  await click('#nav li.dksm-settings-item');
  await page.waitForTimeout(300);
  const home = await page.evaluate(() => ({
    rows: [...document.querySelectorAll('#dksm-settings-panel .dksm-script')].filter((r) => !r.classList.contains('dksm-missing') && r.dataset.script && r.dataset.script !== 'settings').map((r) => r.dataset.script).sort().join(','),
    note: !!document.querySelector('#dksm-settings-panel .dksm-away'),
    feature: !!document.getElementById('dksm-signed-out-border') || !!document.getElementById('dksm-info-bar') || document.documentElement.classList.contains('dksm-hide-hint'),
  }));
  add('other pages: the scripts answer the panel themselves', home.rows === 'button-visibility,info-bar,signed-out-border' && !home.note, home.rows + (home.note ? ' (with the older-scripts note)' : ''));
  add('other pages: the scripts do nothing else there', !home.feature);
  await click('#dksm-settings-panel [data-script="signed-out-border"] input[data-key="enabled"]');
  const homeStore = await store();
  const hb = homeStore['DKS Scripts: Signed-out warning border'] || {};
  add('other pages: a change is saved by its script at once', (hb[borderKey] || {}).enabled === borderWas && !Object.keys((homeStore[SETTINGS] || {})['dksm.pending'] || {}).length
    && !(await page.evaluate(() => !!document.getElementById('dksm-signed-out-border'))), JSON.stringify(hb[borderKey]));
  await page.evaluate(() => document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('#dksm-settings-panel a[href*="gist"]')) e.preventDefault(); }, true));
  await click('#dksm-settings-panel [data-script="combination-fill"] a');
  const homePrompt = await page.evaluate(() => { const s = document.querySelector('#dksm-settings-panel .dksm-status'); return s ? s.textContent : ''; });
  add('other pages: Install offers a reload too', /Reload to show install status\?/.test(homePrompt) && await page.evaluate(() => !!document.querySelector('#dksm-settings-panel button.dksm-reload')), homePrompt);
  return checks;
}

// ---- Calculator keeps selection: tap the real boxes, type, fade, Fill ----
// ---- P-lock (scripts/dks-p-lock.user.js) ----
// Alt+P cycles Normal, Pencil lock, Value lock; digits typed (number pad on touch layouts, keys elsewhere)
// go in as pencil marks or values; Undo still works; on phones a long press on the promote button changes
// the mode and a short tap still promotes; the green P shows the mode; switching the script off.
// ---- Corner marks (scripts/dks-corner-marks.user.js), tested with Cell colours ----
// Laptop/Desktop: Shift plus a digit, the order of the spots, hidden under a digit, the site's Clear, Undo, the
// keyboard list, the mode tab (123, corners, colours). Touchscreen: the flag's corner button and corner pad,
// CLEAR on the corner pad, and the Cell colours flag in corner mode. Both: the hook, the cage-sum cell, off.
async function runCornersScenario(page, t) {
  const checks = [];
  const add = (name, ok, detail = '') => checks.push({ name, ok, detail });
  const touch = await page.evaluate(() => {
    if (DKS.puzzle.isSleeping()) DKS.puzzle.onDocumentVisible();
    return document.documentElement.classList.contains('touchscreen-layout');
  });
  const fingers = !!t.vp.mobile;
  const pick = await page.evaluate(() => {
    const b = DKS.puzzle.board;
    const empty = (x) => !x.value && !x.pencilMarks.length && !x.isValueFixed;
    const sums = new Set(b._cages.map((c) => c._cellThatWouldHoldSum).filter(Boolean));
    const cells = [].concat(...b._cells).filter(empty);
    const A = cells.find((x) => !sums.has(x)), S = cells.find((x) => sums.has(x));
    return A ? { A: [A.row, A.column], S: S ? [S.row, S.column] : null, size: b.size } : null;
  });
  if (!pick) { add('no empty cells on this page; not tested', true); return checks; }
  const [ar, ac] = pick.A;
  const at = (r, c) => page.evaluate(([r, c, n]) => {
    const pos = () => { const b = DKS.puzzle.board._canvas.getBoundingClientRect(); return { x: b.x + b.width * (c + 0.5) / n, y: b.y + b.height * (r + 0.5) / n }; };
    const v = window.visualViewport, p = pos();
    if (v && (p.x < v.offsetLeft || p.y < v.offsetTop || p.x > v.offsetLeft + v.width || p.y > v.offsetTop + v.height))
      window.scrollBy(p.x - v.offsetLeft - v.width / 2, p.y - v.offsetTop - v.height / 2);
    return pos();
  }, [r, c, pick.size]);
  const tapCell = async (r, c) => {
    const p = await at(r, c);
    if (fingers) await page.touchscreen.tap(p.x, p.y);
    else await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(150);
  };
  const key = async (k) => { await page.keyboard.press(k); await page.waitForTimeout(150); };
  // The marks of a cell: digits in order, and where each sits (% of the cell, rounded).
  const marks = (r = ar, c = ac) => page.evaluate(([r, c]) => {
    const x = DKS.puzzle.board._cells[r][c]; const el = x.element[0];
    const sp = [...el.querySelectorAll(':scope > .dksm-cm')];
    return { v: x.value, d: sp.map((s) => s.textContent).join(''), at: sp.map((s) => parseFloat(s.style.left) + '/' + parseFloat(s.style.top)) };
  }, [r, c]);
  const api = (fn, arg) => page.evaluate(([fn, arg]) => { const A = window.__dksmCornerMarks; return A ? !!A[fn](arg) : null; }, [fn, arg]);
  const tapEl = async (sel) => { try { await page.locator(sel).first().tap({ timeout: 3000 }); } catch (e) { throw new Error('tap ' + sel + ': ' + String(e.message).split('\n').slice(0, 6).join(' | ')); } await page.waitForTimeout(150); };
  const padShown = touch && fingers && await page.locator('#numberPadButton5').isVisible().catch(() => false);
  // With Cell colours (the Entry modes run) the flag and tab offer colours too; without it (the Corner marks run)
  // they offer only numbers and corner marks.
  const C = await page.evaluate(() => !!window.__dksmCellColours);
  const col = C ? '' : '-';

  await tapCell(ar, ac);
  // Through the hook first: it works on every layout.
  await api('toggle', 3); await api('toggle', 1); await api('toggle', 8);
  const a1 = await marks();
  add('marks go smallest first: top right, bottom right, bottom left', a1.d === '138' && a1.at.join(' ') === '81/19 81/81 19/81', JSON.stringify(a1));
  for (const d of [2, 4, 5, 6]) await api('toggle', d);
  const a2 = await marks();
  add('7 marks fill top left, middle bottom, middle right, middle left (the middle top is Cell notes\' letters); an 8th is not added',
    a2.d === '1234568' && a2.at.slice(3).join(' ') === '19/19 50/81 81/50 19/50' && (await api('toggle', 7)) === false, JSON.stringify(a2));
  for (let i = 0; i < 5; i++) await key('Backspace');
  const a3 = await marks();
  add('each mark is one Undo step', a3.d === '13', JSON.stringify(a3));
  await page.evaluate(([r, c]) => DKS.puzzle.board._cells[r][c].render(), [ar, ac]);
  const a4 = await marks();
  add('the marks stay when the site redraws the cell', a4.d === '13', JSON.stringify(a4));
  if (pick.S) {
    await tapCell(pick.S[0], pick.S[1]);
    for (const d of [1, 2, 3, 4, 5]) await api('toggle', d);
    const s1 = await marks(pick.S[0], pick.S[1]);
    const [x4] = (s1.at[3] || '0/0').split('/').map(Number), [x5] = (s1.at[4] || '0/0').split('/').map(Number);
    add('in the cell with the cage sum, mark 4 sits right of the sum; mark 5 is middle bottom', s1.d === '12345' && x4 >= 30 && x5 === 50 && s1.at[4] === '50/81', JSON.stringify(s1));
    for (let i = 0; i < 5; i++) await key('Backspace');
    await tapCell(ar, ac);
  }
  // The hook for Shortcuts' Clear tab.
  const h = await page.evaluate(([r, c]) => {
    const A = window.__dksmCornerMarks; const k = JSON.stringify([r + ',' + c]);
    const had = A.has(k), stand = A.clear(k), gone = !DKS.puzzle.board._cells[r][c].element[0].querySelector('.dksm-cm');
    if (stand) DKS.puzzle.addCellsToUndoList([stand]);
    return { had, stand: !!stand, gone };
  }, [ar, ac]);
  await key('Backspace');
  const a5 = await marks();
  add('__dksmCornerMarks: has() sees the marks, clear() takes them off and hands back an Undo step that puts them back', h.had && h.stand && h.gone && a5.d === '13', `${JSON.stringify(h)} ${JSON.stringify(a5)}`);

  if (!touch) {
    const tabS = () => page.evaluate(() => { const t = document.getElementById('dksm-cc-tab'); const s = document.getElementById('dksm-act-sign'); return t ? t.dataset.show + (s && !s.hidden ? ' ' + s.dataset.mode : '') : null; });
    await page.waitForTimeout(1100);
    await key('s');
    const s1 = await tabS();
    await key('5');
    const k1 = await marks();
    await key('5');
    const k2 = await marks();
    await key('a');
    const s2 = await tabS();
    add('Laptop/Desktop: S locks the number keys into corner marks (corner icon on the tab, the corner sign); 5 adds corner mark 5, 5 again takes it off; A: numbers',
      s1 === 'corners+' + col + ' corner' && k1.d === '135' && k1.v === 0 && k2.d === '13' && s2 === 'numbers+' + col + ' number', `${s1} ${JSON.stringify(k1)} ${JSON.stringify(k2)} ${s2}`);
    await key('Backspace'); await key('Backspace');
    const list = await page.evaluate(() => [...document.querySelectorAll('.intro-text ul li')].map((l) => l.textContent.trim()));
    add('the keyboard list ends "A - Number mode", "S - Corner mark mode" (and "D - Colour mode" with Cell colours)',
      !list.length || list.slice(C ? -3 : -2).join('|') === (C ? 'A - Number mode|S - Corner mark mode|D - Colour mode' : 'A - Number mode|S - Corner mark mode'), JSON.stringify(list.slice(-3)));
    await key('7');
    const k3 = await marks();
    await key('Backspace');
    const k4 = await marks();
    add('a digit hides the corner marks; Undo brings them back', k3.v === 7 && k3.d === '' && k4.d === '13', `${JSON.stringify(k3)} ${JSON.stringify(k4)}`);
    await key('c');
    const k5 = await marks();
    await key('Backspace');
    const k6 = await marks();
    add('C (the site\'s Clear) takes the corner marks off; one Undo puts them back', k5.d === '' && k6.d === '13', `${JSON.stringify(k5)} ${JSON.stringify(k6)}`);
    // The Cell colours tab: 123, corners, colours.
    const tab = () => page.evaluate(() => { const t = document.getElementById('dksm-cc-tab'); const s = document.getElementById('dksm-act-sign'); return t ? t.dataset.show + (s && !s.hidden ? ' ' + s.dataset.mode : '') : null; });
    const clickTab = async () => { await page.evaluate(() => document.getElementById('dksm-cc-tab').click()); await page.waitForTimeout(150); };
    await page.waitForTimeout(2200);
    const t0 = await tab();
    await clickTab();
    const t1 = await tab();
    await key('9');
    const k7 = await marks();
    await key('c');
    const k8 = await marks();
    add('the tab goes from 123 to corner marks (the corner sign over the grid); 9 then puts corner mark 9, C takes the corner marks off',
      t0 === 'numbers+' + col && t1 === 'corners+' + col + ' corner' && k7.d === '139' && k7.v === 0 && k8.d === '', `${t0} ${t1} ${JSON.stringify(k7)} ${JSON.stringify(k8)}`);
    await key('Backspace'); await key('Backspace');
    await clickTab();
    const t2 = await tab();
    // Esc never changes the mode (0.2.0); A goes back to numbers.
    await key('Escape');
    const t2e = await tab();
    await key('a');
    const t3 = await tab();
    await key('4');
    const k9 = await marks();
    add('the tab again: colours (numbers without Cell colours); Esc keeps the mode; A: numbers, and 4 types a digit', (C ? t2 === 'wheel+ colour' && t2e.split(' ')[0] === t2.split(' ')[0] : t2 === 'numbers+- number') && t3.startsWith('numbers+' + col) && k9.v === 4, `${t2} ${t2e} ${t3} ${JSON.stringify(k9)}`);
    await key('Backspace');
  } else if (padShown) {
    const hold = (d, ms = 700) => page.evaluate(async ([d, ms]) => {
      const el = document.getElementById('numberPadButton' + d);
      const r = el.getBoundingClientRect();
      const mk = () => new Touch({ identifier: 7, target: el, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 });
      el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [mk()], targetTouches: [mk()], changedTouches: [mk()] }));
      await new Promise((res) => setTimeout(res, ms));
      el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [mk()] }));
      await new Promise((res) => setTimeout(res, 150));
    }, [d, ms]);
    const flag = () => page.evaluate(() => { const f = document.getElementById('dksm-cc-flag'); return f ? [...f.querySelectorAll('button')].map((b) => b.dataset.act).join(' ') : null; });
    const mode = () => page.evaluate(() => { const p = document.getElementById('dksm-cc-pad'); return p ? (p.classList.contains('dksm-cc-corner-mode') ? 'corner' : p.classList.contains('dksm-cc-colour-mode') ? 'colour' : 'number') : 'none'; });
    await hold(5);
    const f1 = await flag();
    await tapEl('#dksm-cc-flag .dksm-cc-corner');
    const p1 = await marks();
    add('Touchscreen: holding 5 shows colour, corner, colour pad and corner pad; the corner button puts corner mark 5',
      f1 === (C ? 'colour corner colour-pad corner-pad' : 'corner corner-pad') && p1.d === '135' && p1.v === 0, `${f1} ${JSON.stringify(p1)}`);
    await key('Backspace');
    // 0.2.0: the flag stays until closed (no 4-second timer), and its ✕ closes it.
    await hold(5);
    await page.waitForTimeout(4300);
    const stays = (await flag()) !== null;
    await tapEl('#dksm-cc-flag .dksm-cc-x');
    const shut = (await flag()) === null;
    add('Touchscreen: the flag stays open (no timer) and its ✕ closes it', stays && shut, `still open after 4.3s ${stays}, closed by ✕ ${shut}`);
    await hold(5);
    await tapEl('#dksm-cc-flag .dksm-cc-cpad');
    const m1 = await mode();
    const sign = await page.evaluate(() => { const f = document.getElementById('dksm-act-sign'); return f && !f.hidden ? f.dataset.mode : null; });
    const white = await page.evaluate(() => { const k = document.querySelector('#dksm-cc-pad .dksm-cc-key:not([hidden]) .dksm-cc-num'); return k ? getComputedStyle(k).color : null; });
    await tapEl('#numberPadButton6');
    const p2 = await marks();
    add('the corner pad (white digits, the corner sign over the grid): a tap on 6 puts corner mark 6',
      m1 === 'corner' && sign === 'corner' && white === 'rgb(232, 234, 238)' && p2.d === '136' && p2.v === 0, `${m1} ${sign} ${white} ${JSON.stringify(p2)}`);
    // The clear flag: a long press on CLEAR (or FILL) opens it over the number pad; on the corner pad it has All.
    const cflag = () => page.evaluate(() => { const f = document.querySelector('#dksm-cc-flag.dksm-cc-clear-flag'); if (!f) return null; const key = [...document.querySelectorAll('#numberPadButton20, #numberPadButton21')].find((e) => e.offsetParent); const below = key ? f.getBoundingClientRect().top >= key.getBoundingClientRect().bottom : false; return [...f.querySelectorAll('button')].map((b) => b.dataset.clear + (b.disabled ? '-' : '')).join(' ') + (below ? ' (below)' : ' (not below)'); });
    const tapClear = (k) => tapEl('#dksm-cc-flag button[data-clear="' + k + '"]');
    await hold(20);
    const cf1 = await cflag();
    await tapClear('all');
    const cf2 = await cflag(), p3a = await marks();
    await key('Backspace');
    const p3b = await marks();
    add('corner pad: holding CLEAR opens the clear flag below it (Digit and Pencil greyed here, All on this pad); All takes the corner marks off and closes it; Undo puts them back',
      cf1 === 'digit- pencil- corner' + (C ? ' colour-' : '') + ' all (below)' && cf2 === null && p3a.d === '' && p3b.d === '136', `${cf1} | ${cf2} ${p3a.d} ${p3b.d}`);
    // The corner pad always shows CLEAR, not FILL, even on a cell with only corner marks.
    const shows = () => page.evaluate(() => ({ clear: !!document.getElementById('numberPadButton20')?.offsetParent, fill: !!document.getElementById('numberPadButton21')?.offsetParent }));
    const sh1 = await shows();
    if (sh1.clear) await tapEl('#numberPadButton20');
    const p3 = await marks();
    await key('Backspace');
    const p4 = await marks();
    add('corner pad: always CLEAR (not FILL, even on a cell with only corner marks); CLEAR takes the corner marks off; Undo puts them back', sh1.clear && !sh1.fill && p3.d === '' && p4.d === '136', `${JSON.stringify(sh1)} ${JSON.stringify(p3)} ${JSON.stringify(p4)}`);
    await hold(6);
    const f2 = await flag();
    await tapEl('#dksm-cc-flag .dksm-cc-numpad');
    const m2 = await mode();
    await tapEl('#numberPadButton2');
    const p5 = await marks();
    add('corner pad: holding a key shows digit, colour, number pad and colour pad; the number pad icon goes back, and 2 types a digit',
      f2 === (C ? 'digit colour number-pad colour-pad' : 'digit number-pad') && m2 === 'number' && p5.v === 2 && p5.d === '', `${f2} ${m2} ${JSON.stringify(p5)}`);
    await key('Backspace'); await key('Backspace');
    // The site's CLEAR, number pad: needs something the site sees (a digit) to show.
    await tapEl('#numberPadButton7');
    if (await page.locator('#numberPadButton20').isVisible()) {
      await tapEl('#numberPadButton20');
      const p6 = await marks();
      await key('Backspace');
      const p7 = await marks();
      add('the number pad CLEAR takes the digit and the corner marks off; one Undo puts both back', p6.v === 0 && p6.d === '' && p7.v === 7 && p7.d === '', `${JSON.stringify(p6)} ${JSON.stringify(p7)}`);
      await key('Backspace');
      const p8 = await marks();
      add('…and Undo of the digit shows the corner marks again', p8.v === 0 && p8.d === '13', JSON.stringify(p8));
    }
    // Number pad: a long press on FILL takes the colours (with Cell colours) and the corner marks off, in one Undo step.
    if (C) { await hold(3); await tapEl('#dksm-cc-flag .dksm-cc-swatch'); }
    const colOf = () => page.evaluate(([r, c]) => DKS.puzzle.board._cells[r][c].element[0].getAttribute('data-dksm-colour') || '', [ar, ac]);
    const want = C ? '3' : '';
    const q0 = await marks(), c0 = await colOf();
    // The number pad keeps the site's own FILL on a cell with only corner marks (and colours); holding it opens the
    // clear flag (no All on the number pad). Each button is one Undo step, and the flag stays open for the next.
    const sh2 = await shows();
    await hold(21);
    const nf1 = await cflag();
    await tapClear('corner');
    const q1 = await marks(), c1 = await colOf(), nf2 = await cflag();
    if (C) await tapClear('colour');
    const q1b = await colOf(), nf3 = await cflag();
    for (let i = 0; i < (C ? 2 : 1); i++) await key('Backspace');
    const q2 = await marks(), c2 = await colOf();
    add('number pad: FILL stays on a cell with only corner marks; holding it opens the clear flag (Digit, Pencil, Corner' + (C ? ', Colour' : '') + ', no All); Corner takes just the corner marks off and the flag stays open' + (C ? ', Colour then the colour, and it closes' : '') + '; each is one Undo step',
      sh2.fill && !sh2.clear && nf1 === 'digit- pencil- corner' + (C ? ' colour' : '') + ' (below)' && q0.d === '13' && c0 === want && q1.d === '' && c1 === want
        && (C ? nf2 === 'digit- pencil- corner- colour (below)' && q1b === '' && nf3 === null : nf2 === null) && q2.d === '13' && c2 === want,
      `${JSON.stringify(sh2)} ${nf1} | ${q1.d}/${c1} ${nf2} | ${q1b} ${nf3} | ${q2.d}/${c2}`);
    // A digit over corner marks: the flag's Digit takes just the digit off, and the corner marks show again.
    await tapEl('#numberPadButton7');
    await hold(20);
    const df1 = await cflag();
    await tapClear('digit');
    const d1 = await marks(), df2 = await cflag();
    await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F13' })));
    const df3 = await cflag();
    await key('Backspace');
    const d2 = await marks();
    add('clear flag on a digit over corner marks: Digit takes just the digit off (the corner marks show again; the flag stays open), a key closes it, and Undo puts the digit back',
      df1 === 'digit pencil- corner' + (C ? ' colour' : '') + ' (below)' && d1.v === 0 && d1.d === '13' && df2 === 'digit- pencil- corner' + (C ? ' colour' : '') + ' (below)' && df3 === null && d2.v === 7,
      `${df1} | ${JSON.stringify(d1)} ${df2} | ${df3} | ${JSON.stringify(d2)}`);
    await key('Backspace');
    if (C) await key('Backspace');
  } else {
    await key('5');
    const k1 = await marks();
    add('no number pad to tap here: digits type as usual, over the corner marks', k1.v === 5 && k1.d === '', JSON.stringify(k1));
    await key('Backspace');
  }
  // Off through the settings bus.
  const set = (v) => page.evaluate((v) => document.getElementById('dksm-bus').setAttribute('data-s-corner-marks', JSON.stringify({ id: 'corner-marks', values: { enabled: v } })), v);
  await set(false); await page.waitForTimeout(200);
  const o1 = await marks();
  await set(true); await page.waitForTimeout(200);
  const o2 = await marks();
  add('switched off: the corner marks go; switched on: they come back', o1.d === '' && o2.d === '13', `${JSON.stringify(o1)} ${JSON.stringify(o2)}`);
  // Start Again (the site's "Yes") takes every corner mark of the puzzle off, saved ones too.
  await page.evaluate(() => DKS.puzzle.startAgain());
  await page.locator('#modal button.btn-danger').filter({ hasText: 'Yes' }).waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  await page.evaluate(() => {
    const m = document.getElementById('modal');
    const b = m && [...m.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Yes');
    const i = b && /buttonAction\[(\d+)\]/.exec(b.getAttribute('onclick') || '');
    if (i) m.buttonAction[Number(i[1])]();
  });
  await page.waitForTimeout(600);
  const sa = await page.evaluate(() => document.querySelectorAll('.dksm-cm').length);
  add('Start Again takes every corner mark off', o2.d === '13' && sa === 0, `${sa} marks left`);
  return checks;
}

// ---- Cell colours (scripts/dks-cell-colours.user.js) ----
// Touchscreen: hold a number key for the colour flag, colour from it, the colour pad and back, enter-on-lift,
// Undo, the selection outline, CLEAR, and switching off. Other layouts: digits still type, nothing breaks.
async function runColoursScenario(page, t) {
  const checks = [];
  const add = (name, ok, detail = '') => checks.push({ name, ok, detail });
  const touch = await page.evaluate(() => {
    if (DKS.puzzle.isSleeping()) DKS.puzzle.onDocumentVisible();
    return document.documentElement.classList.contains('touchscreen-layout');
  });
  const fingers = !!t.vp.mobile;
  const pick = await page.evaluate(() => {
    const b = DKS.puzzle.board;
    const empty = (x) => !x.value && !x.pencilMarks.length && !x.isValueFixed;
    const A = [].concat(...b._cells).filter(empty)[0];
    return A ? { A: [A.row, A.column], size: b.size } : null;
  });
  if (!pick) { add('no empty cells on this page; not tested', true); return checks; }
  const [ar, ac] = pick.A;
  const at = (r, c) => page.evaluate(([r, c, n]) => {
    const pos = () => { const b = DKS.puzzle.board._canvas.getBoundingClientRect(); return { x: b.x + b.width * (c + 0.5) / n, y: b.y + b.height * (r + 0.5) / n }; };
    const v = window.visualViewport, p = pos();
    if (v && (p.x < v.offsetLeft || p.y < v.offsetTop || p.x > v.offsetLeft + v.width || p.y > v.offsetTop + v.height))
      window.scrollBy(p.x - v.offsetLeft - v.width / 2, p.y - v.offsetTop - v.height / 2);
    return pos();
  }, [r, c, pick.size]);
  const tapCell = async (r, c) => {
    const p = await at(r, c);
    if (fingers) await page.touchscreen.tap(p.x, p.y);
    else await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(150);
  };
  const key = async (k) => { await page.keyboard.press(k); await page.waitForTimeout(150); };
  const cell = () => page.evaluate(([r, c]) => {
    const x = DKS.puzzle.board._cells[r][c]; const el = x.element[0];
    return { v: x.value, colour: +(el.getAttribute('data-dksm-colour') || 0), edge: el.getAttribute('data-dksm-edge') || '', before: getComputedStyle(el, '::before').opacity, sel: el.hasAttribute('data-dksm-sel') };
  }, [ar, ac]);
  const flag = () => page.evaluate(() => { const f = document.getElementById('dksm-cc-flag'); return f ? [...f.querySelectorAll('button')].map((b) => b.dataset.act) : null; });
  const mode = () => page.evaluate(() => { const p = document.getElementById('dksm-cc-pad'); return p ? (p.classList.contains('dksm-cc-colour-mode') ? 'colour' : 'number') : 'none'; });
  const hold = (d, ms = 700) => page.evaluate(async ([d, ms]) => {
    const el = document.getElementById('numberPadButton' + d);
    const r = el.getBoundingClientRect();
    const mk = () => new Touch({ identifier: 7, target: el, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 });
    el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [mk()], targetTouches: [mk()], changedTouches: [mk()] }));
    await new Promise((res) => setTimeout(res, ms));
    el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [mk()] }));
    await new Promise((res) => setTimeout(res, 150));
  }, [d, ms]);
  const tapEl = async (sel) => { try { await page.locator(sel).first().tap({ timeout: 3000 }); } catch (e) { throw new Error('tap ' + sel + ': ' + String(e.message).split('\n').slice(0, 6).join(' | ')); } await page.waitForTimeout(150); };
  const padShown = touch && fingers && await page.locator('#numberPadButton5').isVisible().catch(() => false);

  if (!padShown) {
    // No number pad here: digits still type, and no colour overlay appears.
    await tapCell(ar, ac);
    await key('5');
    const c1 = await cell();
    add('no number pad to tap here: digits type as usual', c1.v === 5 && (touch || (await mode()) === 'none'), JSON.stringify(c1) + ' ' + (await mode()));
    await key('Backspace');
    if (touch) return checks;
    // Laptop/Desktop (0.3.0): O, the tab in Combinations, the colour bar under the grid, the keyboard list.
    const multi = () => page.evaluate(([r, c]) => { const x = DKS.puzzle.board._cells[r][c]; return { v: x.value, list: x.element[0].getAttribute('data-dksm-colour') || '' }; }, [ar, ac]);
    const desk = () => page.evaluate(() => {
      const tab = document.getElementById('dksm-cc-tab'), bar = document.getElementById('dksm-cc-bar'), sign = document.getElementById('dksm-act-sign');
      const cv = DKS.puzzle.board._canvas.getBoundingClientRect();
      const tr = tab && tab.getBoundingClientRect(), br = bar && bar.getBoundingClientRect();
      const li = [...document.querySelectorAll('.intro-text ul li')].map((l) => l.textContent.trim());
      return { tab: tab ? tab.textContent.trim() || tab.dataset.show : null, inRow: !!(tab && tab.parentElement.classList.contains('dksm-tab-row')), tabH: tr ? Math.round(tr.height) : 0,
        bar: bar ? bar.children.length : 0, under: !!br && br.top >= cv.bottom - 1 && br.top - cv.bottom < 20 && Math.abs(br.width - cv.width) < 2,
        list: li.slice(-2).join('|') === 'A - Number mode|D - Colour mode', sign: sign && !sign.hidden ? sign.dataset.mode : null };
    });
    const d0 = await desk();
    add('Laptop/Desktop: a "123" tab in the row of tabs (33px), no colour bar, and "A - Number mode", "D - Colour mode" in the keyboard list',
      d0.tab === '123' && d0.inRow && d0.tabH === 33 && d0.bar === 0 && d0.list, JSON.stringify(d0));
    await key('d');
    const d1 = await desk();
    await key('5');
    await key('2');
    const m1 = await multi();
    add('D: colour mode (the tab shows the wheel, the colour sign over the grid, a colour bar of 9 under the grid); 5 and 2 give colours, no digit',
      d1.tab === 'wheel' && d1.sign === 'colour' && d1.bar === 9 && d1.under && m1.list === '2,5' && m1.v === 0, `${JSON.stringify(d1)} ${JSON.stringify(m1)}`);
    await key('c');
    const m2 = await multi();
    await key('Backspace');
    const m3 = await multi();
    add('C takes the colours off; Undo puts them back', m2.list === '' && m3.list === '2,5', `${JSON.stringify(m2)} ${JSON.stringify(m3)}`);
    await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', code: 'KeyA', repeat: true, bubbles: true })));
    const d2 = await desk();
    await key('a');
    const d3 = await desk();
    await key('7');
    const m4 = await multi();
    add('a held A (key repeat) changes nothing; A: numbers (tab "123", the 123 sign, no bar), 7 types a digit', d2.tab === 'wheel' && d3.tab === '123' && d3.sign === 'number' && d3.bar === 0 && m4.v === 7 && m4.list === '2,5', `${JSON.stringify(d2)} ${JSON.stringify(d3)} ${JSON.stringify(m4)}`);
    await key('Backspace');
    await page.evaluate(() => document.getElementById('dksm-cc-tab').click()); // desktop-on-mobile: Playwright's click can't land there
    await page.waitForTimeout(150);
    const d4 = await desk();
    await page.evaluate(() => document.querySelector('#dksm-cc-bar .dksm-cc-c3').click());
    await page.waitForTimeout(150);
    const m5 = await multi();
    await page.evaluate(() => document.getElementById('dksm-cc-tab').click());
    await page.waitForTimeout(150);
    const d5 = await desk();
    add('a click on the tab: colours; a click on 3 in the colour bar colours the selected cell 3; the tab again: numbers',
      d4.tab === 'wheel' && d4.bar === 9 && m5.list === '2,3,5' && m5.v === 0 && d5.tab === '123' && d5.bar === 0, `${JSON.stringify(d4)} ${JSON.stringify(m5)} ${JSON.stringify(d5)}`);
    for (let i = 0; i < 3; i++) await key('Backspace');
    const m6 = await multi();
    add('Undo takes the colours off, back to none', m6.list === '' && m6.v === 0, JSON.stringify(m6));
    // The hook for other scripts (Shortcuts' long-press Clear tab): has / clear, with the caller's Undo step.
    await key('d'); await key('4'); await key('a');
    const api = await page.evaluate(([r, c]) => {
      const A = window.__dksmCellColours; if (!A) return null;
      const k = JSON.stringify([r + ',' + c]);
      const had = A.has(k), none = A.has(JSON.stringify([r === 8 && c === 8 ? '0,0' : '8,8']));
      const stand = A.clear(k);
      const gone = !DKS.puzzle.board._cells[r][c].element[0].getAttribute('data-dksm-colour');
      if (stand) DKS.puzzle.addCellsToUndoList([stand]);
      return { had, none, stand: !!stand, gone };
    }, [ar, ac]);
    await key('Backspace');
    const m7 = await multi();
    add('__dksmCellColours: has() sees the colour, clear() takes it off and hands back an Undo step that puts it back', !!api && api.had && !api.none && api.stand && api.gone && m7.list === '4', `${JSON.stringify(api)} ${JSON.stringify(m7)}`);
    // C (the site's Clear, in number mode) also takes the colours off; one Undo puts them back (0.3.2).
    await key('c');
    const m8 = await multi();
    await key('Backspace');
    const m9 = await multi();
    add('C in number mode takes the colours off too (a cell with only a colour); one Undo puts them back', m8.list === '' && m9.list === '4', `${JSON.stringify(m8)} ${JSON.stringify(m9)}`);
    await key('Backspace');
    return checks;
  }
  await tapCell(ar, ac);
  const m0 = await mode();
  const dots = await page.evaluate(() => [...document.querySelectorAll('#dksm-cc-pad .dksm-cc-key')].filter((k) => !k.hidden).map((k) => getComputedStyle(k, '::after').backgroundColor));
  add('number pad: each number key shows a small dot of its colour', m0 === 'number' && dots.length === 9 && new Set(dots).size === 9, `${m0} ${JSON.stringify(dots)}`);
  // Enter on lift: a short tap still types.
  await tapEl('#numberPadButton5');
  const c0 = await cell();
  add('a short tap on a number key enters it (when the finger lifts)', c0.v === 5, JSON.stringify(c0));
  await key('Backspace');
  // Hold: the flag, nothing typed.
  await hold(3);
  const f1 = await flag();
  const c1 = await cell();
  add('holding 3 pops the flag (its colour and the colour wheel) and types nothing', JSON.stringify(f1) === JSON.stringify(['colour', 'colour-pad']) && c1.v === 0, `${JSON.stringify(f1)} ${JSON.stringify(c1)}`);
  await tapEl('#dksm-cc-flag .dksm-cc-swatch');
  const c2 = await cell();
  add('tapping the colour in the flag colours the selected cell 3; it shows at 75% under the selection with an outline', c2.colour === 3 && c2.v === 0 && c2.sel && Math.abs(+c2.before - 0.75) < 0.01 && c2.edge === 't b l r' && !(await flag()), JSON.stringify(c2));
  await tapEl('#numberPadButton5');
  const c3 = await cell();
  await key('Backspace');
  const c4 = await cell();
  await key('Backspace');
  const c5 = await cell();
  add('a digit goes on top of the colour; Undo takes the digit, then the colour', c3.v === 5 && c3.colour === 3 && c4.v === 0 && c4.colour === 3 && c5.colour === 0, `${JSON.stringify(c3)} → ${JSON.stringify(c4)} → ${JSON.stringify(c5)}`);
  // The colour pad.
  await hold(3);
  await tapEl('#dksm-cc-flag .dksm-cc-wheel');
  const m1 = await mode();
  const s1 = await page.evaluate(() => { const f = document.getElementById('dksm-act-sign'); if (!f || f.hidden) return null; const g = DKS.puzzle.board._canvas.getBoundingClientRect(), r = f.getBoundingClientRect(); return f.dataset.mode + (Math.abs(r.width - g.width / 2) < 3 && Math.abs(r.left + r.width / 2 - (g.left + g.width / 2)) < 3 && getComputedStyle(f).pointerEvents === 'none' ? ' over-grid' : ' misplaced'); });
  add('switching to the colour pad shows the colour sign over the grid (0.3.1)', s1 === 'colour over-grid', String(s1));
  await tapEl('#numberPadButton6');
  const c6 = await cell();
  await tapEl('#numberPadButton6');
  const c7 = await cell();
  add('colour pad: a tap colours (6), the same colour again takes it off; no digits typed', m1 === 'colour' && c6.colour === 6 && c7.colour === 0 && c6.v === 0 && c7.v === 0, `${m1} ${JSON.stringify(c6)} ${JSON.stringify(c7)}`);
  // Several colours in a cell, added and taken off like notes, drawn as slices.
  const multi = () => page.evaluate(([r, c]) => { const el = DKS.puzzle.board._cells[r][c].element[0]; return { list: el.getAttribute('data-dksm-colour') || '', fill: el.style.getPropertyValue('--dksm-cc').replace(/\s+/g, ' ').trim() }; }, [ar, ac]);
  for (const d of [6, 2, 9]) await tapEl('#numberPadButton' + d);
  const k3 = await multi();
  await tapEl('#numberPadButton4');
  const k4 = await multi();
  await tapEl('#numberPadButton6');
  const k5 = await multi();
  await key('Backspace');
  const k6 = await multi();
  add('several colours: 6, 2, 9 make three slices from a line straight up; 4 more make an X; 6 again takes it off; Undo puts it back',
    k3.list === '2,6,9' && /^conic-gradient\(from 0deg/.test(k3.fill) && k4.list === '2,4,6,9' && /^conic-gradient\(from -45deg/.test(k4.fill) && k5.list === '2,4,9' && k6.list === '2,4,6,9',
    `${JSON.stringify(k3)} ${JSON.stringify(k4)} ${JSON.stringify(k5)} ${JSON.stringify(k6)}`);
  for (let i = 0; i < 4; i++) await key('Backspace');
  const k7 = await multi();
  add('Undo takes the colours off one by one, back to none', k7.list === '' && k7.fill === '', JSON.stringify(k7));
  // CLEAR shows only when the site thinks the cell has something to clear (a digit or marks).
  await tapEl('#numberPadButton6');
  if (await page.locator('#numberPadButton20').isVisible()) {
    await tapEl('#numberPadButton20');
    const c8 = await cell();
    add('colour pad: CLEAR takes the colour off', c8.colour === 0 && c8.v === 0, JSON.stringify(c8));
  } else {
    checks.push({ name: 'CLEAR is not on the pad for a cell with only a colour (the site shows FILL); not tested', ok: true, info: true });
    await tapEl('#numberPadButton6');
  }
  await tapEl('#numberPadButton2');
  await page.evaluate(([r, c]) => DKS.puzzle.board._cells[r][c].render(), [ar, ac]);
  const c9 = await cell();
  add('the colour stays when the site redraws the cell', c9.colour === 2, JSON.stringify(c9));
  await hold(4);
  const f2 = await flag();
  await tapEl('#dksm-cc-flag .dksm-cc-numpad');
  const m2 = await mode();
  const s2 = await page.evaluate(() => { const f = document.getElementById('dksm-act-sign'); if (!f || f.hidden) return null; const g = DKS.puzzle.board._canvas.getBoundingClientRect(), r = f.getBoundingClientRect(); return f.dataset.mode + (Math.abs(r.width - g.width / 2) < 3 && Math.abs(r.left + r.width / 2 - (g.left + g.width / 2)) < 3 && getComputedStyle(f).pointerEvents === 'none' ? ' over-grid' : ' misplaced'); });
  add('switching back to the number pad shows the 123 sign over the grid', s2 === 'number over-grid', String(s2));
  add('colour pad: holding a key pops its digit and the number pad icon, which switches back', JSON.stringify(f2) === JSON.stringify(['digit', 'number-pad']) && m2 === 'number', `${JSON.stringify(f2)} ${m2}`);
  // The site's CLEAR (number pad) also takes the colours off, in the same Undo step (0.3.2).
  {
    const st = () => page.evaluate(([r, c]) => { const x = DKS.puzzle.board._cells[r][c]; return { v: x.value, list: x.element[0].getAttribute('data-dksm-colour') || '' }; }, [ar, ac]);
    await tapEl('#numberPadButton5');
    const k0 = await st();
    let k1 = null, k2 = null;
    if (await page.locator('#numberPadButton20').isVisible()) {
      await tapEl('#numberPadButton20');
      k1 = await st();
      await key('Backspace');
      k2 = await st();
    }
    add('the number pad CLEAR takes the digit and the colours off together; one Undo puts both back',
      k0.v === 5 && !!k0.list && !!k1 && k1.v === 0 && k1.list === '' && k2.v === 5 && k2.list === k0.list, `${JSON.stringify(k0)} ${JSON.stringify(k1)} ${JSON.stringify(k2)}`);
    await key('Backspace');
    // FILL (shown for a cell with no digit or marks): a long press opens the clear flag, whose Colour takes the
    // colours off (and closes it, with nothing left to clear); a tap still fills.
    const f0 = await page.evaluate(([r, c]) => { const x = DKS.puzzle.board._cells[r][c]; return { v: x.value, marks: x.pencilMarks.length, list: x.element[0].getAttribute('data-dksm-colour') || '', fill: !!document.getElementById('numberPadButton21') && document.getElementById('numberPadButton21').getBoundingClientRect().width > 0 && getComputedStyle(document.getElementById('numberPadButton21')).display !== 'none' }; }, [ar, ac]);
    let f1 = null, f2 = null, f3 = null;
    if (f0.fill && f0.list) {
      await hold(21);
      const kinds = await page.evaluate(() => { const f = document.querySelector('#dksm-cc-flag.dksm-cc-clear-flag'); return f ? [...f.querySelectorAll('button')].map((b) => b.dataset.clear + (b.disabled ? '-' : '')).join(' ') : null; });
      await tapEl('#dksm-cc-flag button[data-clear="colour"]');
      f1 = await st();
      f1.kinds = kinds;
      f1.open = await page.evaluate(() => !!document.getElementById('dksm-cc-flag'));
      await key('Backspace');
      f2 = await st();
      await tapEl('#numberPadButton21');
      f3 = await page.evaluate(([r, c]) => { const x = DKS.puzzle.board._cells[r][c]; return { marks: x.pencilMarks.length, list: x.element[0].getAttribute('data-dksm-colour') || '' }; }, [ar, ac]);
      await key('Backspace');
    }
    add('a long press on FILL opens the clear flag (Digit, Pencil greyed; Colour); Colour takes the colours off and closes it (Undo puts them back); a short tap still fills the notes and keeps the colour',
      !!f1 && /^digit- pencil-( corner-)? colour$/.test(f1.kinds) && !f1.open && f1.list === '' && f1.v === 0 && f2.list === f0.list && f3.marks > 0 && f3.list === f0.list, `${JSON.stringify(f0)} ${JSON.stringify(f1)} ${JSON.stringify(f2)} ${JSON.stringify(f3)}`);
  }
  // Off through the settings bus.
  await page.evaluate(() => document.getElementById('dksm-bus').setAttribute('data-s-cell-colours', JSON.stringify({ id: 'cell-colours', values: { enabled: false } })));
  await page.waitForTimeout(200);
  const off = await cell();
  // Entry modes takes its pad away on its next half-second check.
  await page.waitForFunction(() => !document.getElementById('dksm-cc-pad'), null, { timeout: 1500 }).catch(() => {});
  const offMode = await mode();
  await page.evaluate(() => document.getElementById('dksm-bus').setAttribute('data-s-cell-colours', JSON.stringify({ id: 'cell-colours', values: { enabled: true } })));
  await page.waitForTimeout(200);
  const back = await cell();
  add('switched off: colours and the colour pad go; switched on: the colours come back', off.colour === 0 && offMode === 'none' && back.colour === 2, `${JSON.stringify(off)} ${offMode} ${JSON.stringify(back)}`);
  await key('Backspace');
  return checks;
}

async function runPLockScenario(page, t) {
  const checks = [];
  const add = (name, ok, detail = '') => checks.push({ name, ok, detail });
  const touch = await page.evaluate(() => {
    if (DKS.puzzle.isSleeping()) DKS.puzzle.onDocumentVisible();
    return document.documentElement.classList.contains('touchscreen-layout');
  });
  const fingers = !!t.vp.mobile;
  const pick = await page.evaluate(() => {
    const b = DKS.puzzle.board;
    const empty = (x) => !x.value && !x.pencilMarks.length && !x.isValueFixed;
    const all = [].concat(...b._cells).filter(empty);
    const A = all[0];
    const B = all.find((x) => x.row !== A.row && x.column !== A.column);
    return A && B ? { A: [A.row, A.column], B: [B.row, B.column], size: b.size } : null;
  });
  if (!pick) { add('no empty cells on this page; not tested', true); return checks; }
  const [ar, ac] = pick.A;
  const [br, bc] = pick.B;
  const at = (r, c) => page.evaluate(([r, c, n]) => {
    const pos = () => { const b = DKS.puzzle.board._canvas.getBoundingClientRect(); return { x: b.x + b.width * (c + 0.5) / n, y: b.y + b.height * (r + 0.5) / n }; };
    const v = window.visualViewport, p = pos();
    if (v && (p.x < v.offsetLeft || p.y < v.offsetTop || p.x > v.offsetLeft + v.width || p.y > v.offsetTop + v.height))
      window.scrollBy(p.x - v.offsetLeft - v.width / 2, p.y - v.offsetTop - v.height / 2);
    return pos();
  }, [r, c, pick.size]);
  const tapCell = async (r, c) => {
    const p = await at(r, c);
    if (fingers) await page.touchscreen.tap(p.x, p.y);
    else await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(120);
  };
  const key = async (k) => { await page.keyboard.press(k); await page.waitForTimeout(120); };
  const digit = async (d) => {
    const l = page.locator('#numberPadButton' + d);
    if (touch && fingers && await l.isVisible()) { await l.tap({ timeout: 3000 }).catch(() => l.click({ timeout: 3000 })); await page.waitForTimeout(120); }
    else await key(String(d));
  };
  const cell = (r, c) => page.evaluate(([r, c]) => { const x = DKS.puzzle.board._cells[r][c]; return { v: x.value, m: x.pencilMarks.slice().sort() }; }, [r, c]);
  const mode = () => page.evaluate(() => document.documentElement.getAttribute('data-dksm-plock'));
  // What shows the mode: the ↑ promote button on touch layouts, the P ↗ p tab in Combinations on desktop.
  const GREEN = 'rgb(63, 207, 90)';
  const look = () => page.evaluate((GREEN) => {
    const touchL = document.documentElement.classList.contains('touchscreen-layout');
    const col = (el) => (el ? getComputedStyle(el).color : null);
    const badge = document.getElementById('dksm-plock');
    const out = { badge: !!(badge && !badge.hidden) };
    if (touchL) {
      const pe = document.getElementById('numberPadButton' + DKS.Constants.NUMBER_PAD_BUTTON_PROMOTE_PENCIL_MARK);
      const L = document.getElementById('promote-button-large-number');
      const S = document.getElementById('promote-button-small-number');
      out.kind = 'button';
      out.border = !!pe && /47, 160, 70/.test(getComputedStyle(pe).boxShadow);
      out.padVisible = !!pe && pe.getBoundingClientRect().width > 0;
      out.big = L ? getComputedStyle(L, '::before').content : null;
      out.bigGreen = col(L) === GREEN;
      out.smallGreen = col(S) === GREEN;
    } else {
      const tab = document.getElementById('dksm-plock-tab');
      const notes = document.getElementById('dksm-notes-pill');
      out.kind = 'tab';
      out.tab = !!tab && tab.offsetWidth > 0;
      if (tab) {
        const r = tab.getBoundingClientRect();
        const box = tab.parentElement.getBoundingClientRect();
        out.inBox = r.left >= box.left - 1 && r.right <= box.right + 1 && Math.abs(r.bottom - box.bottom) < 2;
        if (notes) { const n = notes.getBoundingClientRect(); out.besideNotes = r.left >= n.right && r.left - n.right < 14 && Math.abs(r.bottom - n.bottom) < 2; }
        out.tall = Math.round(r.height) === 33; // the row of tabs, as on Touchscreen (0.1.4)
        out.bigGreen = col(tab.querySelector('.dksm-plock-big')) === GREEN;
        out.smallGreen = col(tab.querySelector('.dksm-plock-small')) === GREEN;
      }
    }
    const f = document.getElementById('dksm-act-sign');
    const g = DKS.puzzle.board._canvas.getBoundingClientRect();
    if (f && !f.hidden) { const r = f.getBoundingClientRect(); out.flash = Math.abs(r.width - g.width / 2) < 3 && Math.abs(r.left + r.width / 2 - (g.left + g.width / 2)) < 3 && getComputedStyle(f).pointerEvents === 'none'; }
    return out;
  }, GREEN);
  // A touch layout whose number pad is hidden (keyboard layout on a big screen) falls back to the green badge.
  const shows = (l, m) => l && (l.kind === 'button' && !l.padVisible ? l.badge === (m !== 'normal')
    : !l.badge && (l.kind === 'button' ? l.border : l.tab && l.inBox && l.besideNotes !== false && l.tall)
      && l.bigGreen === (m === 'value') && l.smallGreen === (m === 'pencil'));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  await page.waitForTimeout(400); // the Notes tab and this one settle side by side
  const l0 = await look();
  const keyLine = () => page.evaluate(() => {
    const li = document.querySelector('.intro-text ul li.dksm-plock-key');
    return li ? { text: li.textContent.trim(), shown: getComputedStyle(li).display !== 'none' } : null;
  });
  const desktopL = await page.evaluate(() => document.documentElement.classList.contains('desktop-layout'));
  const kl = await keyLine();
  if (desktopL) add('the keyboard list shows "Alt+P - Toggle entry lock"', !!kl && kl.text === 'Alt+P - Toggle entry lock' && kl.shown, JSON.stringify(kl));
  else add('the keyboard list line stays hidden off the desktop layout', !kl || !kl.shown, JSON.stringify(kl));
  add('starts in Normal: ' + (touch ? 'the ↑ button has the green border, no green letters' : 'P ↗ p tab in Combinations (beside Notes), no green letters'), (await mode()) === 'normal' && shows(l0, 'normal'), JSON.stringify(l0));

  // ---- P lock (values) comes first ----
  await tapCell(ar, ac);
  await key('Alt+p');
  const lv = await look();
  add('Alt+P: P lock, the big P is green, and the flash shows over the grid', (await mode()) === 'value' && shows(lv, 'value') && lv.flash, JSON.stringify(lv));
  await key('Alt+p');
  const lp = await look();
  add('Alt+P again: p lock, the little p is green', (await mode()) === 'pencil' && shows(lp, 'pencil'), JSON.stringify(lp));

  // ---- p lock (pencil marks) ----
  await digit(5);
  const p1 = await cell(ar, ac);
  await digit(7);
  const p2 = await cell(ar, ac);
  await digit(7);
  const p3 = await cell(ar, ac);
  add('p lock: an empty cell gets a small mark, not a value', same(p1, { v: 0, m: [5] }), JSON.stringify(p1));
  add('p lock: marks are added and removed as usual, and the last one stays a mark', same(p2, { v: 0, m: [5, 7] }) && same(p3, { v: 0, m: [5] }), `${JSON.stringify(p2)} then ${JSON.stringify(p3)}`);
  // A digit on a cell holding a value: the value turns into marks (none of it is lost).
  await tapCell(br, bc);
  await key('Alt+p'); // to Normal
  const ln = await look();
  add('Alt+P a third time: back to Normal, no green letters', (await mode()) === 'normal' && shows(ln, 'normal'), JSON.stringify(ln));
  await digit(4);
  const n1 = await cell(br, bc);
  add('Normal: an empty cell gets a value, as usual', same(n1, { v: 4, m: [] }), JSON.stringify(n1));
  await key('Alt+p'); await key('Alt+p'); // p lock
  await digit(6);
  const p4 = await cell(br, bc);
  add('p lock: a digit on a value cell makes pencil marks', same(p4, { v: 0, m: [4, 6] }), JSON.stringify(p4));

  // ---- P lock (values) ----
  await tapCell(ar, ac);
  await key('Alt+p'); await key('Alt+p'); // Normal, then P lock
  await digit(3);
  const v1 = await cell(ar, ac);
  add('P lock: a cell with marks loses them and gets the value', same(v1, { v: 3, m: [] }), JSON.stringify(v1));
  if (touch) {
    const lb = await look();
    if (lb.padVisible) add('P lock: the site\'s own digit stays on the ↑ button, in green', lb.big === '"3"' && lb.bigGreen && lb.border, JSON.stringify(lb));
  }
  await key('Backspace');
  const u1 = await cell(ar, ac);
  add('Undo brings the marks back', same(u1, { v: 0, m: [5] }), JSON.stringify(u1));
  await digit(3);
  await digit(3);
  const v2 = await cell(ar, ac);
  add('P lock: typing the same value again takes it away, as usual', same(v2, { v: 0, m: [] }), JSON.stringify(v2));
  await key('Alt+p'); await key('Alt+p'); // Normal

  // ---- phone: long press on the promote button ----
  const promote = await page.evaluate(() => {
    const id = DKS.Constants.NUMBER_PAD_BUTTON_PROMOTE_PENCIL_MARK;
    const el = document.getElementById('numberPadButton' + id);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return r.width > 0 && getComputedStyle(el).display !== 'none' ? { id: el.id, x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  });
  if (touch && fingers && promote) {
    const press = (ms) => page.evaluate(async ([id, x, y, ms]) => {
      const el = document.getElementById(id);
      const mk = () => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
      el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [mk()], targetTouches: [mk()], changedTouches: [mk()] }));
      await new Promise((r) => setTimeout(r, ms));
      el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [mk()] }));
      await new Promise((r) => setTimeout(r, 150));
    }, [promote.id, promote.x, promote.y, ms]);
    await tapCell(ar, ac);
    await key('Alt+p'); await key('Alt+p'); // p lock
    await digit(8);
    const before = await cell(ar, ac);
    await key('Alt+p'); // Normal
    await press(700);
    const afterLong = await cell(ar, ac);
    add('phone: long press on ↑ promote: P lock, and nothing promoted', (await mode()) === 'value' && same(before, { v: 0, m: [8] }) && same(afterLong, before), `mode ${await mode()}, ${JSON.stringify(before)} → ${JSON.stringify(afterLong)}`);
    await press(60);
    const afterTap = await cell(ar, ac);
    add('phone: a short tap on ↑ still promotes the mark', (await mode()) === 'value' && same(afterTap, { v: 8, m: [] }), `mode ${await mode()}, ${JSON.stringify(afterTap)}`);
    await key('Alt+p'); await key('Alt+p'); // Normal
  }

  // ---- off through the settings bus ----
  await page.evaluate(() => document.getElementById('dksm-bus').setAttribute('data-s-p-lock', JSON.stringify({ id: 'p-lock', values: { enabled: false } })));
  await page.waitForTimeout(150);
  await tapCell(br, bc);
  await key('Alt+p');
  const offMode = await mode();
  await key('c');
  await digit(2);
  const off = await cell(br, bc);
  const lo = await look();
  if (desktopL) add('switched off: the Alt+P line leaves the keyboard list', !(await keyLine()));
  add('switched off: Alt+P does nothing, digits go in as usual, and the border or tab goes away', offMode === 'normal' && !lo.badge && !lo.border && !lo.tab && same(off, { v: 2, m: [] }), `mode ${offMode}, ${JSON.stringify(off)}, ${JSON.stringify(lo)}`);
  return checks;
}

// ---- Shortcuts (scripts/dks-shortcuts.user.js) ----
// Real keys on every layout, real taps on touch layouts: Redo (keys and button), selecting units (keys and
// long-press popup), showing a digit (double click / double tap), fading combinations by key, the button
// keys, and switching it all off through the settings bus.
async function runShortcutsScenario(page, t) {
  const checks = [];
  const add = (name, ok, detail = '') => checks.push({ name, ok, detail });
  const touch = await page.evaluate(() => {
    if (DKS.puzzle.isSleeping()) DKS.puzzle.onDocumentVisible();
    return document.documentElement.classList.contains('touchscreen-layout');
  });
  const fingers = !!t.vp.mobile; // a touchscreen to tap with (touch layouts on a desktop-size window use the mouse)
  // An empty cell A in a cage of 2+ empty cells, and an empty cell B in another cage.
  const pick = await page.evaluate(() => {
    const b = DKS.puzzle.board;
    const empty = (x) => !x.value && !x.pencilMarks.length && !x.isValueFixed;
    const g = b._cages.find((c) => c.cells.length >= 2 && c.cells.length <= 5 && c.cells.every(empty));
    if (!g) return null;
    const A = g.cells[0];
    const B = [].concat(...b._cells).find((x) => empty(x) && x.cage !== g && x.row !== A.row && x.column !== A.column);
    return B ? { A: [A.row, A.column], B: [B.row, B.column], cage: g.cells.length, size: b.size } : null;
  });
  if (!pick) { checks.push({ name: 'no empty cage on this page; not tested', ok: true, info: true }); return checks; }
  const [ar, ac] = pick.A;
  const [br, bc] = pick.B;
  // Where a cell is on screen; a player pans it into view first (a desktop page on a phone can leave it off screen).
  const at = async (r, c) => {
    const n = pick.size;
    return page.evaluate(([r, c, n]) => {
      const pos = () => { const b = DKS.puzzle.board._canvas.getBoundingClientRect(); return { x: b.x + b.width * (c + 0.5) / n, y: b.y + b.height * (r + 0.5) / n }; };
      const v = window.visualViewport, p = pos();
      if (v && (p.x < v.offsetLeft || p.y < v.offsetTop || p.x > v.offsetLeft + v.width || p.y > v.offsetTop + v.height))
        window.scrollBy(p.x - v.offsetLeft - v.width / 2, p.y - v.offsetTop - v.height / 2);
      return pos();
    }, [r, c, n]);
  };
  const tapCell = async (r, c) => {
    const p = await at(r, c);
    if (fingers) await page.touchscreen.tap(p.x, p.y);
    else await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(120);
  };
  // Digits: the number pad on touch layouts, the keyboard on desktop ones (as players do).
  const digit = async (d) => {
    if (touch && fingers && await page.locator('#numberPadButton' + d).isVisible()) await tapEl('#numberPadButton' + d);
    else await key(String(d));
  };
  const tapEl = async (sel, opts = {}) => {
    const l = page.locator(sel).first();
    if (fingers) await l.tap({ timeout: 3000, ...opts }).catch(() => l.click({ timeout: 3000, ...opts }));
    else await l.click({ timeout: 3000, ...opts }).catch(() => l.dispatchEvent('click'));
    await page.waitForTimeout(120);
  };
  const value = (r, c) => page.evaluate(([r, c]) => DKS.puzzle.board._cells[r][c].value, [r, c]);
  const key = async (k) => { await page.keyboard.press(k); await page.waitForTimeout(120); };
  const selected = () => page.evaluate(() => DKS.puzzle.board.highlightedCells.map((x) => [x.row, x.column]));

  // ---- Redo ----
  await tapCell(ar, ac);
  await digit(5);
  const typed = await value(ar, ac);
  await key('Backspace'); // the site's Undo key
  const undone = await value(ar, ac);
  await key('Control+Shift+z');
  const redone = await value(ar, ac);
  await key('Backspace');
  await key('Shift+Backspace');
  const redone2 = await value(ar, ac);
  add('Redo by key brings back what Undo took (Ctrl+Shift+Z, Shift+Backspace)', typed === 5 && undone === 0 && redone === 5 && redone2 === 5, `typed ${typed}, undo ${undone}, Ctrl+Shift+Z ${redone}, Shift+Backspace ${redone2}`);
  await key('Backspace');
  const afterUndoAgain = await value(ar, ac);
  add('Undo still works after a Redo', afterUndoAgain === 0, `value ${afterUndoAgain}`);
  await key('Control+y');
  const afterCtrlY = await value(ar, ac);
  add('Ctrl+Y still redoes (not listed)', afterCtrlY === 5, `value ${afterCtrlY}`);
  await key('Backspace');
  {
    // Redo shows the site's own Undo icon, mirrored (not a text arrow).
    const icon = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      const i = el && el.querySelector('.dksm-redo-icon');
      if (!i) return el ? { missing: true } : null;
      return { tag: i.tagName.toLowerCase(), cls: String(i.getAttribute('class') || ''), transform: getComputedStyle(i).transform, text: i.textContent.trim() };
    }, touch ? '#puzzleSmallMenu .dksm-redo' : '#puzzleMenu li.dksm-redo-item');
    if (icon) add('Redo uses the site\'s Undo icon, flipped', !icon.missing && /undo|rotate-left/.test(icon.cls) && /^matrix\(-1/.test(icon.transform), JSON.stringify(icon));
  }
  if (touch) {
    const before = await page.evaluate(() => { const r = document.querySelector('#puzzleSmallMenu .dksm-redo'); return r ? !r.classList.contains('dksm-redo-none') : null; });
    if (!(await page.locator('#puzzleSmallMenu').evaluate((e) => e.classList.contains('active')))) await page.click('#puzzleSmallMenu > header', { timeout: 3000 }).catch(() => {});
    await tapEl('#puzzleSmallMenu .dksm-redo');
    const v = await value(ar, ac);
    const greyed = await page.evaluate(() => document.querySelector('#puzzleSmallMenu .dksm-redo').classList.contains('dksm-redo-none'));
    add('phone Redo button beside Undo works, then greys out', before === true && v === 5 && greyed, `available before: ${before}, value ${v}, greyed after: ${greyed}`);
  } else {
    const item = await page.evaluate(() => !!document.querySelector('#puzzleMenu li.dksm-redo-item'));
    add('Puzzle Menu has a Redo item', item || !(await page.evaluate(() => !!document.querySelector('#puzzleMenu'))));
    await key('Control+Shift+z');
  }
  // A new change clears the redo list.
  await key('Backspace');
  await tapCell(br, bc);
  await digit(6);
  await key('Control+Shift+z');
  add('a new change clears Redo', (await value(ar, ac)) === 0 && (await value(br, bc)) === 6, `A ${await value(ar, ac)}, B ${await value(br, bc)}`);
  await key('Backspace'); // B empty again

  // ---- Show a digit ----
  await tapCell(ar, ac);
  await digit(5);
  await page.evaluate(([r, c]) => { const x = DKS.puzzle.board._cells[r][c]; x.pencilMarks = [5, 7]; x.render(); }, [br, bc]);
  const p = await at(ar, ac);
  if (fingers) { await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(80); await page.touchscreen.tap(p.x, p.y); }
  else await page.mouse.dblclick(p.x, p.y);
  await page.waitForTimeout(150);
  const rings = await page.evaluate(([ar, ac, br, bc]) => {
    const b = DKS.puzzle.board;
    return { placed: document.querySelectorAll('.dksm-digit-placed').length, note: document.querySelectorAll('.dksm-digit-note').length,
      a: b._cells[ar][ac].element[0].classList.contains('dksm-digit-placed'), b: b._cells[br][bc].element[0].classList.contains('dksm-digit-note') };
  }, [ar, ac, br, bc]);
  add('double tap on a digit rings every cell with it (placed solid, notes dashed)', rings.a && rings.b, JSON.stringify(rings));
  add('selection unchanged by showing a digit', JSON.stringify(await selected()) === JSON.stringify([[ar, ac]]));
  await tapCell(br, bc);
  add('next tap clears the rings', await page.evaluate(() => !document.querySelector('.dksm-digit-placed, .dksm-digit-note')));
  await page.evaluate(([r, c]) => { const x = DKS.puzzle.board._cells[r][c]; x.pencilMarks = []; x.render(); }, [br, bc]);

  // ---- Select units by key ----
  await tapCell(ar, ac);
  const unit = async (k) => { await key(k); return selected(); };
  const row = await unit('r');
  const col = await unit('i');
  const box = await unit('b');
  const cage = await unit('g');
  const valueAfter = await value(ar, ac);
  const rows = Math.floor(Math.sqrt(pick.size));
  const cols = pick.size / rows;
  add('R / I / B / G select the row, column, box and cage', row.length === pick.size && row.every(([r]) => r === ar)
    && col.length === pick.size && col.every(([, c]) => c === ac)
    && box.length === pick.size && box.every(([r, c]) => Math.floor(r / rows) === Math.floor(ar / rows) && Math.floor(c / cols) === Math.floor(ac / cols))
    && cage.length === pick.cage, `row ${row.length}, column ${col.length}, box ${box.length}, cage ${cage.length} of ${pick.cage}`);
  add('unit keys do not change the cell', valueAfter === 5, `value ${valueAfter}`);

  // ---- Right-click and L (Laptop/Desktop: the long-press menu by mouse or key) ----
  if (!fingers && await page.evaluate(() => !!window.__dksmLongPressMenu)) {
    const popOpen = () => page.evaluate(() => !!document.getElementById('dksm-unit-popup'));
    await key('g');
    const cageBefore = (await selected()).map(([r, c]) => r + ',' + c).sort().join(' ');
    const other = await at(ar, ac + (ac + 1 < pick.size ? 1 : -1));
    await page.evaluate(() => { window.__dksmCtx = null; window.addEventListener('contextmenu', (e) => { window.__dksmCtxEv = e; }, { once: true, capture: true }); });
    await page.mouse.click(other.x, other.y, { button: 'right' });
    await page.waitForTimeout(150);
    const rc = { open: await popOpen(), kept: (await selected()).map(([r, c]) => r + ',' + c).sort().join(' ') === cageBefore,
      browserMenuStopped: await page.evaluate(() => !!window.__dksmCtxEv && window.__dksmCtxEv.defaultPrevented) };
    add('right-click a cell opens the menu and keeps the selection; no browser menu on the grid', rc.open && rc.kept && rc.browserMenuStopped === true, JSON.stringify(rc));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
    const shutEsc = !(await popOpen());
    await key('l');
    await page.waitForTimeout(150);
    const lOpen = await popOpen();
    const lKept = (await selected()).map(([r, c]) => r + ',' + c).sort().join(' ') === cageBefore;
    await page.mouse.click(other.x, other.y);
    await page.waitForTimeout(150);
    const leftShut = !(await popOpen());
    const leftSel = await selected();
    add('Escape closes it; L opens it at the cursor and keeps the selection; a left click closes it and selects as before',
      shutEsc && lOpen && lKept && leftShut && leftSel.length === 1, JSON.stringify({ shutEsc, lOpen, lKept, leftShut, left: leftSel.length }));
    await page.evaluate(() => document.getElementById('dksm-bus').setAttribute('data-s-long-press-menu', JSON.stringify({ id: 'long-press-menu', values: { rightClick: false } })));
    await page.waitForTimeout(100);
    await key('g');
    await page.mouse.click(other.x, other.y, { button: 'right' });
    await page.waitForTimeout(150);
    const offShut = !(await popOpen());
    await page.evaluate(() => document.getElementById('dksm-bus').setAttribute('data-s-long-press-menu', JSON.stringify({ id: 'long-press-menu', values: { rightClick: true } })));
    await page.waitForTimeout(100);
    add('with the right-click setting off, a right-click opens no menu', offShut, `menu ${offShut ? 'stayed shut' : 'opened'}`);
  }

  // ---- Long press (touch) ----
  if (fingers) {
    const q = await at(ar, ac);
    const pressed = await page.evaluate(async ({ x, y }) => {
      const canvas = DKS.puzzle.board._canvas;
      const mk = (type, list) => {
        const touches = list ? [new Touch({ identifier: 1, target: canvas, clientX: x, clientY: y })] : [];
        return new TouchEvent(type, { bubbles: true, cancelable: true, touches, targetTouches: touches,
          changedTouches: [new Touch({ identifier: 1, target: canvas, clientX: x, clientY: y })] });
      };
      try { canvas.dispatchEvent(mk('touchstart', true)); } catch (e) { return 'no touch events: ' + e.message; }
      await new Promise((r) => setTimeout(r, 700));
      document.body.dispatchEvent(mk('touchend', false));
      return !!document.getElementById('dksm-unit-popup');
    }, q);
    if (typeof pressed === 'string') checks.push({ name: 'long-press not tested: ' + pressed, ok: true, info: true });
    else {
      const keptCage = await selected();
      add('long press keeps the selection (the cage stays selected while the popup is open)', pressed && keptCage.length === pick.cage,
        `popup ${pressed}, ${keptCage.length} of ${pick.cage} cells`);
      const popOpen = () => page.evaluate(() => !!document.getElementById('dksm-unit-popup'));
      const longPress = async (r, c) => {
        const q = await at(r, c);
        await page.evaluate(async ({ x, y }) => {
          const canvas = DKS.puzzle.board._canvas;
          const t = () => [new Touch({ identifier: 3, target: canvas, clientX: x, clientY: y })];
          canvas.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: t(), targetTouches: t(), changedTouches: t() }));
          await new Promise((r) => setTimeout(r, 700));
          document.body.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: t() }));
          await new Promise((r) => setTimeout(r, 50));
        }, q);
        return popOpen();
      };
      // Two fingers (the site's two-finger select) never open the menu, even when held.
      {
        await page.evaluate(() => { const p = document.getElementById('dksm-unit-popup'); if (p) p.remove(); });
        const q2 = await at(ar, ac + (ac + 1 < pick.size ? 1 : -1));
        const two = await page.evaluate(async ({ a, b }) => {
          const canvas = DKS.puzzle.board._canvas;
          const T = (id, p) => new Touch({ identifier: id, target: canvas, clientX: p.x, clientY: p.y });
          const ev = (type, touches, changed) => new TouchEvent(type, { bubbles: true, cancelable: true, touches, targetTouches: touches, changedTouches: changed });
          canvas.dispatchEvent(ev('touchstart', [T(5, a)], [T(5, a)]));
          await new Promise((r) => setTimeout(r, 120));
          canvas.dispatchEvent(ev('touchstart', [T(5, a), T(6, b)], [T(6, b)]));
          await new Promise((r) => setTimeout(r, 800));
          const open = !!document.getElementById('dksm-unit-popup');
          document.body.dispatchEvent(ev('touchend', [], [T(5, a), T(6, b)]));
          await new Promise((r) => setTimeout(r, 50));
          return open;
        }, { a: q, b: q2 });
        add('two fingers held on the grid do not open the long-press menu', !two, `menu ${two ? 'opened' : 'stayed shut'}`);
        await page.evaluate(() => { const p = document.getElementById('dksm-unit-popup'); if (p) p.remove(); });
      }
      const again = await longPress(ar, ac);
      let sel = [];
      if (again) { await tapEl('#dksm-unit-popup button[data-unit="column"]'); sel = await selected(); }
      add('long-press a cell, then Column, selects its column and the menu stays open', pressed && sel.length === pick.size && sel.every(([, c]) => c === ac) && await popOpen(),
        `popup ${pressed}, ${sel.length} cells`);
      const nc = ac + 1 < pick.size ? ac + 1 : ac - 1;
      const plusKey = nc > ac ? 'col-right' : 'col-left';
      const upGrey = await page.evaluate(() => { const b = document.querySelector('#dksm-unit-popup [data-plus="row-up"]'); return b ? b.disabled : null; });
      add('the + above Row is greyed only at the top edge', upGrey === (ar === 0), `disabled ${upGrey}, row ${ar}`);
      await tapEl(`#dksm-unit-popup [data-plus="${plusKey}"]`);
      const sel3 = await selected();
      const cols3 = new Set(sel3.map(([, c]) => c));
      add('the + beside Column adds the next column', sel3.length === 2 * pick.size && cols3.has(ac) && cols3.has(nc), `${sel3.length} cells in columns ${[...cols3].join(',')}`);
      // A box +: only the box it names joins (Row selected first, then the box diagonally below right or left).
      await tapEl('#dksm-unit-popup button[data-unit="row"]');
      const bdc = Math.floor(ac / 3) < 2 ? 2 : 0;
      const bkey = 'box2' + bdc;
      const boxAdd = await page.evaluate((k) => { const b = document.querySelector(`#dksm-unit-popup [data-plus="${k}"]`); return b && !b.disabled; }, bkey);
      if (boxAdd && pick.size === 9 && Math.floor(ar / 3) < 2) {
        await tapEl(`#dksm-unit-popup [data-plus="${bkey}"]`);
        const s4 = await selected();
        const br = Math.floor(ar / 3) + 1, bc = Math.floor(ac / 3) + bdc - 1;
        const inBox = (r, c) => Math.floor(r / 3) === br && Math.floor(c / 3) === bc;
        const onlyRowAndBox = s4.every(([r, c]) => r === ar || inBox(r, c));
        add('a box + adds only the box it names', onlyRowAndBox && s4.length === 18, `${s4.length} cells; only row ${ar} and box (${br},${bc}): ${onlyRowAndBox}`);
      }
      await tapEl('#dksm-unit-popup .dksm-unit-close');
      add('✕ closes the menu', !(await popOpen()));

      // With Cell notes (0.4.13): the Notes tab has the Start with row, and a Save beside the ✕ that saves the note.
      if (await page.evaluate(() => !!document.querySelector('#dksm-bus[data-a-cell-notes]'))) {
        await longPress(ar, ac);
        const hiddenBefore = await page.evaluate(() => { const b = document.querySelector('#dksm-unit-popup .dksm-gn-pop-save'); return !b || !b.getClientRects().length; });
        await tapEl('#dksm-unit-popup [data-tab="note"]');
        await page.waitForTimeout(100);
        const pane = await page.evaluate(() => {
          // One Save, at the top of the tab (under the ✕), above the starters and the text box.
          const b = document.querySelector('#dksm-unit-popup .dksm-gn-pop-save');
          const t = document.querySelector('#dksm-unit-popup .dksm-gn-pop-text');
          const saves = [...document.querySelectorAll('#dksm-unit-popup button')].filter((x) => x.getClientRects().length && /^Save$/.test(x.textContent.trim())).length;
          return { top: b ? !b.disabled && b.getBoundingClientRect().width > 0 && t && b.getBoundingClientRect().bottom <= t.getBoundingClientRect().top : null, saves,
            starters: document.querySelectorAll('#dksm-unit-popup .dksm-gn-starter').length,
            text: (document.querySelector('#dksm-unit-popup .dksm-gn-pop-text') || {}).value };
        });
        await page.evaluate(() => { const t = document.querySelector('#dksm-unit-popup .dksm-gn-pop-text'); t.value += 'top save'; });
        await tapEl('#dksm-unit-popup .dksm-gn-pop-save');
        await page.waitForTimeout(150);
        const saved = await page.evaluate(([r, c]) => {
          const m = DKS.puzzle.board._cells[r][c].element[0].querySelector('.dksm-gn-marks');
          return { closed: !document.getElementById('dksm-unit-popup'), mark: m ? m.textContent : '' };
        }, [ar, ac]);
        add('Notes tab: Start with row (6), one Save at the top of the tab saves the note',
          hiddenBefore === true && pane.top === true && pane.saves === 1 && pane.starters === 6 && saved.closed && saved.mark !== '',
          `hidden first ${hiddenBefore}; ${JSON.stringify(pane)}; ${JSON.stringify(saved)}`);
        await page.evaluate(() => { const p = document.getElementById('dksm-unit-popup'); if (p) p.remove(); });
        // Delete it again (the Delete under the note), so later checks see no notes.
        await longPress(ar, ac);
        await tapEl('#dksm-unit-popup [data-tab="note"]');
        await tapEl('#dksm-unit-popup .dksm-gn-pop-del');
        await page.waitForTimeout(150);
        await page.evaluate(() => { const p = document.getElementById('dksm-unit-popup'); if (p) p.remove(); });
      }

      // Clear tab: pencil marks in the pressed cell, a value in the next cell of its row.
      const setCells = () => page.evaluate(([r, c, c2]) => {
        const b = DKS.puzzle.board;
        const a = b._cells[r][c]; a.value = 0; a.pencilMarks.splice(0, a.pencilMarks.length, 1, 2); a.render();
        const v = b._cells[r][c2]; v.value = 3; v.render();
      }, [ar, ac, nc]);
      const state = () => page.evaluate(([r, c, c2]) => { const b = DKS.puzzle.board; return { marks: b._cells[r][c].pencilMarks.join(''), value: b._cells[r][c2].value }; }, [ar, ac, nc]);
      await setCells();
      await tapCell(ar, ac);
      await longPress(ar, ac);
      await tapEl('#dksm-unit-popup [data-tab="clear"]');
      await tapEl('#dksm-unit-popup [data-where="row"]');
      const tinted = await page.evaluate(() => document.querySelectorAll('.dksm-clear-preview').length);
      await tapEl('#dksm-unit-popup [data-clear="marks"]');
      const afterMarks = await state();
      const closed = !(await popOpen());
      await page.evaluate(() => DKS.puzzle.undo());
      await page.waitForTimeout(100);
      const undone = await state();
      add('Clear, Row, Pencil marks: tints the row, clears only the marks, closes; Undo brings them back',
        tinted === pick.size && afterMarks.marks === '' && afterMarks.value === 3 && closed && undone.marks === '12',
        `tinted ${tinted}; after ${JSON.stringify(afterMarks)}; closed ${closed}; undo ${JSON.stringify(undone)}`);
      await longPress(ar, ac);
      await tapEl('#dksm-unit-popup [data-tab="clear"]');
      await tapEl('#dksm-unit-popup [data-where="row"]');
      await tapEl('#dksm-unit-popup [data-clear="all"]');
      const afterAll = await state();
      await page.evaluate(() => DKS.puzzle.undo());
      await page.waitForTimeout(100);
      const undoneAll = await state();
      add('Clear, Row, All clears marks and values in one Undo step', afterAll.marks === '' && afterAll.value === 0 && undoneAll.marks === '12' && undoneAll.value === 3,
        `after ${JSON.stringify(afterAll)}; undo ${JSON.stringify(undoneAll)}`);
      await page.evaluate(([r, c, c2]) => { const b = DKS.puzzle.board; for (const x of [b._cells[r][c], b._cells[r][c2]]) { x.value = 0; x.pencilMarks.splice(0); x.render(); } }, [ar, ac, nc]);
      // Band in Clear in, and Colours when Cell colours' hook is there (a stand-in here, as the smoke test loads one script).
      await page.evaluate(([r, c2]) => {
        const hook = (store) => ({ has: (j) => JSON.parse(j).some((k) => store[k]),
          clear: (j) => { const keys = JSON.parse(j).filter((k) => store[k]); if (!keys.length) return null; for (const k of keys) delete store[k];
            const stand = { value: 'before', row: -1, column: -1, pencilMarks: [], removeErrorTint() {}, render() { if (stand.value === 'before') for (const k of keys) store[k] = true; } };
            stand.toUndoListEntry = () => ({ cell: stand, value: 'before', pencilMarks: [], underlinePencilMarks: false, addQuestionMarkToPencilMarks: false });
            return stand; } });
        const store = { [r + ',' + c2]: true }, corners = { [r + ',' + c2]: true };
        window.__dksmCellColours = hook(store); window.__dksmTestColours = store;
        window.__dksmCornerMarks = hook(corners); window.__dksmTestCorners = corners; // Corner marks' hook, the same shape
        const b = DKS.puzzle.board; const a = b._cells[r][c2 === 0 ? 1 : 0]; a.pencilMarks.splice(0, a.pencilMarks.length, 5); a.render();
      }, [ar, nc]);
      await longPress(ar, ac);
      await tapEl('#dksm-unit-popup [data-tab="clear"]');
      await tapEl('#dksm-unit-popup [data-where="band"]');
      const bandTint = await page.evaluate(() => document.querySelectorAll('.dksm-clear-preview').length);
      const hasColBtn = await page.evaluate(() => { const b = document.querySelector('#dksm-unit-popup [data-clear="colours"]'); return b ? !b.disabled : null; });
      const hasCornBtn = await page.evaluate(() => { const b = document.querySelector('#dksm-unit-popup [data-clear="corners"]'); return b ? !b.disabled && b.textContent.trim() : null; });
      await tapEl('#dksm-unit-popup [data-clear="all"]');
      const gone = await page.evaluate(([r, c2]) => ({ colour: !!window.__dksmTestColours[r + ',' + c2], corner: !!window.__dksmTestCorners[r + ',' + c2], marks: DKS.puzzle.board._cells[r][c2 === 0 ? 1 : 0].pencilMarks.join('') }), [ar, nc]);
      await page.evaluate(() => DKS.puzzle.undo());
      await page.waitForTimeout(100);
      const back = await page.evaluate(([r, c2]) => ({ colour: !!window.__dksmTestColours[r + ',' + c2], corner: !!window.__dksmTestCorners[r + ',' + c2], marks: DKS.puzzle.board._cells[r][c2 === 0 ? 1 : 0].pencilMarks.join('') }), [ar, nc]);
      add('Clear, Band, All clears marks, colours and corner marks in one Undo step; Colours shows with Cell colours, Corner marks with Corner marks',
        bandTint === 3 * pick.size && hasColBtn === true && hasCornBtn === 'Corner marks' && !gone.colour && !gone.corner && gone.marks === '' && back.colour && back.corner && back.marks === '5',
        `band tint ${bandTint}; colours button ${hasColBtn}; corners button ${hasCornBtn}; after ${JSON.stringify(gone)}; undo ${JSON.stringify(back)}`);
      await page.evaluate(([r, c2]) => { delete window.__dksmCellColours; delete window.__dksmCornerMarks; const x = DKS.puzzle.board._cells[r][c2 === 0 ? 1 : 0]; x.pencilMarks.splice(0); x.render(); }, [ar, nc]);

      // Adding to the selection (a setting, off by default): with a column selected, long-press a cell in the next
      // column. The selection stays, Row shows the overlap dot, and Column adds the second column.
      await tapCell(ar, ac);
      await key('i');
      await page.evaluate(() => document.getElementById('dksm-bus').setAttribute('data-s-long-press-menu', JSON.stringify({ id: 'long-press-menu', values: { addUnits: true } })));
      await page.waitForTimeout(100);
      const popped = await longPress(ar, nc);
      const held = await page.evaluate(() => {
        const btn = (k) => document.querySelector(`#dksm-unit-popup button[data-unit="${k}"]`);
        return { rowOverlap: !!(btn('row') && btn('row').classList.contains('dksm-unit-overlap')), kept: DKS.puzzle.board.highlightedCells.length };
      });
      let sel2 = [];
      if (popped) { await tapEl('#dksm-unit-popup button[data-unit="column"]'); sel2 = await selected(); }
      const cols2 = new Set(sel2.map(([, c]) => c));
      add('add units: long-press beside a selected column keeps it, and Column adds the second column',
        popped && held.kept === pick.size && held.rowOverlap && sel2.length === 2 * pick.size && cols2.has(ac) && cols2.has(nc),
        `${JSON.stringify(held)}; then ${sel2.length} cells in columns ${[...cols2].join(',')}`);
      await page.evaluate(() => document.getElementById('dksm-bus').setAttribute('data-s-long-press-menu', JSON.stringify({ id: 'long-press-menu', values: { addUnits: false } })));
      await key('Escape');
    }
  }
  // ---- Select on release (touch): a tap selects as the finger lifts; a drag selects as it did ----
  if (fingers) {
    const nc = ac + 1 < pick.size ? ac + 1 : ac - 1;
    const p1 = await at(ar, ac);
    const p2 = await at(ar, nc);
    const gesture = (pts) => page.evaluate(async (pts) => {
      const canvas = DKS.puzzle.board._canvas;
      const sel = () => DKS.puzzle.board.highlightedCells.map((x) => x.row + ',' + x.column).sort().join(' ');
      const t = (p) => [new Touch({ identifier: 7, target: canvas, clientX: p.x, clientY: p.y })];
      const ev = (type, p, list) => new TouchEvent(type, { bubbles: true, cancelable: true, touches: list ? t(p) : [], targetTouches: list ? t(p) : [], changedTouches: t(p) });
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      canvas.dispatchEvent(ev('touchstart', pts[0], true));
      await wait(60);
      const afterStart = sel();
      const pending = !!document.querySelector('.dksm-hold-pending');
      for (const p of pts.slice(1)) { canvas.dispatchEvent(ev('touchmove', p, true)); await wait(40); }
      document.body.dispatchEvent(ev('touchend', pts[pts.length - 1], false));
      await wait(60);
      return { afterStart, pending, end: sel(), pendingAfter: !!document.querySelector('.dksm-hold-pending') };
    }, pts);
    const setHold = (v) => page.evaluate((v) => document.getElementById('dksm-bus').setAttribute('data-s-long-press-menu', JSON.stringify({ id: 'long-press-menu', values: { holdKeeps: v } })), v);
    await key('g'); // the cage is selected
    const cageSel = (await selected()).map(([r, c]) => r + ',' + c).sort().join(' ');
    const tap = await gesture([p1]);
    add('tap on the grid selects as the finger lifts, not as it lands', tap.afterStart === cageSel && tap.pending && !tap.pendingAfter && tap.end === ar + ',' + ac,
      JSON.stringify({ cage: cageSel, ...tap }));
    await key('g');
    const dragOn = await gesture([p1, p2]);
    await setHold(false);
    await page.waitForTimeout(100);
    await key('g');
    const dragOff = await gesture([p1, p2]);
    await setHold(true);
    await page.waitForTimeout(100);
    add('a drag selects the same with the setting on as with it off', dragOn.end === dragOff.end && dragOff.afterStart === ar + ',' + ac,
      `on ${dragOn.end}; off ${dragOff.end} (off, on landing: ${dragOff.afterStart})`);
  }
  // ---- Add units by key (Shift+R/I/B/G), with the setting on ----
  await page.evaluate(() => document.getElementById('dksm-bus').setAttribute('data-s-shortcuts', JSON.stringify({ id: 'shortcuts', values: { addUnits: true } })));
  await tapCell(ar, ac);
  await key('i');
  await key('Shift+r');
  const grown = await selected();
  add('Shift+R adds the row to a selected column', grown.length === 2 * pick.size - 1 && grown.every(([r, c]) => r === ar || c === ac), `${grown.length} cells`);
  await page.evaluate(() => document.getElementById('dksm-bus').setAttribute('data-s-shortcuts', JSON.stringify({ id: 'shortcuts', values: { addUnits: false } })));
  await key('i');
  await key('Shift+r');
  const notGrown = await selected();
  add('setting off: Shift+R does not add', notGrown.length === pick.size, `${notGrown.length} cells`);

  // ---- Fade combinations by key ----
  await tapCell(ar, ac);
  await key('g');
  if (touch) await page.click('#puzzleCombinations > header', { timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(150);
  const combos = () => page.evaluate(() => {
    const l = DKS.puzzle._combinations;
    const cs = l && l._combinations && l._combinations.combinations;
    return cs ? cs.map((c) => ({ v: c.values.slice(), on: c.isEnabled })) : null;
  });
  const list = await combos();
  const d = list && [1, 2, 3, 4, 5, 6, 7, 8, 9].find((n) => list.some((c) => c.v.includes(n)) && list.some((c) => !c.v.includes(n)));
  if (!d) checks.push({ name: 'cage has no digit that splits its combinations; fade keys not tested', ok: true, info: true });
  else {
    const vals = await page.evaluate(() => DKS.puzzle.board.highlightedCells.map((x) => x.value).join());
    await key(`Alt+Digit${d}`);
    const a = await combos();
    add(`Alt+${d} fades every combination containing ${d}`, a.every((c) => c.on === !c.v.includes(d)), a.map((c) => c.v.join('') + (c.on ? '' : '×')).join(' '));
    {
      // The shared green sign shows "−d" over the grid with what it did, then goes; taps pass through.
      const sign = () => page.evaluate(() => {
        const el = document.getElementById('dksm-act-sign');
        if (!el || getComputedStyle(el).opacity === '0') return null;
        const c = el.getBoundingClientRect();
        const g = DKS.puzzle.board._canvas.getBoundingClientRect();
        const inside = c.left >= g.left - 1 && c.right <= g.right + 1 && c.top >= g.top - 1 && c.bottom <= g.bottom + 1;
        const line = el.querySelector('.dksm-sign-line');
        return { text: el.querySelector('.dksm-sign-sym').textContent, line: line ? line.textContent : '', flash: true, none: getComputedStyle(el).pointerEvents === 'none', where: inside ? 'grid' : 'off' };
      });
      const f1 = await sign();
      await page.waitForTimeout(2400);
      const f2 = await sign();
      add(`Alt+${d}: "−${d}" and "Faded with ${d}" show over the grid, let taps through, and go after 2 s`, !!f1 && f1.text === '−' + d && /^Faded with /.test(f1.line) && f1.none && f1.where !== 'off' && !f2, `${JSON.stringify(f1)} then ${JSON.stringify(f2)}`);
    }
    await page.evaluate(() => DKS.puzzle._combinations.enableAll());
    await key(`Shift+Alt+Digit${d}`);
    const b = await combos();
    add(`Shift+Alt+${d} fades every combination without ${d}`, b.every((c) => c.on === c.v.includes(d)), b.map((c) => c.v.join('') + (c.on ? '' : '×')).join(' '));
    const vals2 = await page.evaluate(() => DKS.puzzle.board.highlightedCells.map((x) => x.value).join());
    add('fade keys do not type the digit', vals === vals2, `${vals} → ${vals2}`);
    await page.evaluate(() => DKS.puzzle._combinations.enableAll());
  }

  // ---- Phone: − ! Show/Hide Reset tabs in the Combinations window (one row with Cell notes' ✎) ----
  if (touch && fingers && d) {
    const tabState = () => page.evaluate(() => {
      const row = document.querySelector('#puzzleCombinations .controls-inner > .dksm-tab-row');
      const kids = row ? [...row.children].filter((e) => e.offsetWidth > 0).sort((a, b) => (+getComputedStyle(a).order) - (+getComputedStyle(b).order)) : [];
      const lit = (k) => !!document.querySelector('.dksm-sc-' + k + '.dksm-sc-lit');
      const lock = (k) => !!document.querySelector('.dksm-sc-' + k + ' .dksm-sc-lock');
      // While − or ! is on, the pad's 1 to 9 get a green border and read −1…−9 (a fallback sign when there is no pad);
      // the fade's result shows over the grid in the shared sign.
      const edge = document.getElementById('dksm-pad-arm-edge'), l5 = document.querySelector('#numberPadButton5 > .dksm-pad-arm');
      const old = document.getElementById('dksm-fade-sign'), act = document.getElementById('dksm-act-sign');
      const locked = !!document.querySelector('.dksm-sc-lit .dksm-sc-lock');
      const sign = edge ? edge.dataset.sym + (l5 && l5.textContent === edge.dataset.sym + '5' ? '' : '?') + (locked ? '+lock' : '')
        : old && !old.dataset.flash ? old.querySelector('.dksm-fs-sym').textContent + (old.querySelector('.dksm-fs-lock').hidden ? '' : '+lock') : '';
      const actSym = act && act.querySelector('.dksm-sign-sym');
      return { order: kids.map((e) => (e.id === 'dksm-notes-pill' ? 'notes:' + e.textContent : e.className.match(/dksm-sc-(minus|bang|eye|reset)/)[1])),
        minus: lit('minus'), bang: lit('bang'), mLock: lock('minus'), bLock: lock('bang'), sign, flash: actSym ? actSym.textContent : '' };
    });
    const hold = (sel) => page.evaluate(async (sel) => {
      const el = document.querySelector(sel);
      const r = el.getBoundingClientRect();
      const mk = () => new Touch({ identifier: 3, target: el, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 });
      el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [mk()], targetTouches: [mk()], changedTouches: [mk()] }));
      await new Promise((res) => setTimeout(res, 750));
      el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [mk()] }));
      await new Promise((res) => setTimeout(res, 150));
    }, sel);
    const vals = () => page.evaluate(() => DKS.puzzle.board.highlightedCells.map((x) => x.value + ':' + x.pencilMarks.join('')).join());
    const fadedWith = (l, n) => l.every((c) => c.on === !c.v.includes(n));
    const fadedWithout = (l, n) => l.every((c) => c.on === c.v.includes(n));
    const s0 = await tabState();
    add('phone: Combinations tabs in order ✎ − ! Show/Hide Reset', JSON.stringify(s0.order.map((o) => o.replace(/\d+$/, ''))) === JSON.stringify(['notes:✎', 'minus', 'bang', 'eye', 'reset']) && !s0.minus && !s0.bang && !s0.sign, JSON.stringify(s0));
    const v0 = await vals();
    await tapEl('.dksm-sc-minus');
    const s1 = await tabState();
    await digit(d);
    const a1 = await combos();
    const s2 = await tabState();
    add(`phone: − then pad ${d} fades combinations with ${d}, enters nothing, turns off, and shows "−${d}" over the grid`, s1.minus && s1.sign === '−' && fadedWith(a1, d) && (await vals()) === v0 && !s2.minus && !s2.sign && s2.flash === '−' + d,
      `${JSON.stringify(s1)} ${a1.map((c) => c.v.join('') + (c.on ? '' : '×')).join(' ')} ${JSON.stringify(s2)}`);
    await tapEl('.dksm-sc-reset');
    const r1 = await combos();
    add('phone: Reset tab brings every combination back', r1.every((c) => c.on), r1.map((c) => c.v.join('') + (c.on ? '' : '×')).join(' '));
    await tapEl('.dksm-sc-bang');
    await digit(d);
    const b1 = await combos();
    add(`phone: ! then pad ${d} fades combinations without ${d}`, fadedWithout(b1, d) && (await vals()) === v0, b1.map((c) => c.v.join('') + (c.on ? '' : '×')).join(' '));
    await tapEl('.dksm-sc-reset');
    await tapEl('.dksm-sc-minus');
    await tapEl('.dksm-sc-minus');
    const s3 = await tabState();
    add('phone: a second tap on − turns it off', !s3.minus && !s3.sign, JSON.stringify(s3));
    // Held: stays on (a lock shows) until tapped again.
    await hold('.dksm-sc-minus');
    const s4 = await tabState();
    const other = list.map((c) => c.v).flat().find((n) => n !== d) || d;
    await digit(d);
    const s5 = await tabState();
    await page.evaluate(() => DKS.puzzle._combinations.enableAll());
    await digit(other);
    const h2 = await combos();
    await tapEl('.dksm-sc-minus');
    const s6 = await tabState();
    add('phone: holding − keeps it on, with a lock, through two digits; a tap turns it off', s4.minus && s4.mLock && s4.sign === '−+lock' && s5.minus && fadedWith(h2, other) && (await vals()) === v0 && !s6.minus && !s6.sign,
      `${JSON.stringify(s4)} ${JSON.stringify(s5)} ${h2.map((c) => c.v.join('') + (c.on ? '' : '×')).join(' ')} ${JSON.stringify(s6)}`);
    await page.evaluate(() => DKS.puzzle._combinations.enableAll());
    await digit(d);
    add('phone: with − and ! off, the pad enters digits again', (await vals()) !== v0, `${v0} → ${await vals()}`);
    await key('Backspace');
    // Show/Hide: the site's own setting; the tabs stay so the combinations can be shown again.
    const pref = () => page.evaluate(() => DKS.preferences.get('DisplayCombinations'));
    const p0 = await pref();
    await tapEl('.dksm-sc-eye');
    const p1 = await pref();
    const hid = await page.evaluate(() => ({ combos: document.querySelectorAll('#puzzleCombinations .controls-inner .combination, #puzzleCombinations .controls-inner [class*="combination"]:not(.dksm-sc-tab)').length, tabs: !!document.querySelector('.dksm-tab-row .dksm-sc-eye'), title: (document.querySelector('.dksm-sc-eye') || {}).title }));
    await tapEl('.dksm-sc-eye');
    const p2 = await pref();
    add('phone: Show/Hide tab switches the site\'s setting and stays to switch it back', p0 !== false && p1 === false && hid.tabs && /Show/.test(hid.title) && p2 === true, `${p0} → ${p1} → ${p2}, ${JSON.stringify(hid)}`);
    // Each tab has its own setting; the ones left share the width and are 33px tall.
    const setTabs = (values) => page.evaluate((values) => document.getElementById('dksm-bus').setAttribute('data-s-shortcuts', JSON.stringify({ id: 'shortcuts', values })), values);
    await setTabs({ hideTab: false, resetTab: false });
    await page.waitForTimeout(150);
    const s7 = await tabState();
    const size7 = await page.evaluate(() => [...document.querySelectorAll('.dksm-tab-row > *')].map((e) => [Math.round(e.getBoundingClientRect().width), Math.round(e.getBoundingClientRect().height)]));
    await setTabs({ fadeTabs: false, hideTab: true });
    await page.waitForTimeout(150);
    const s8 = await tabState();
    await setTabs({ fadeTabs: true, resetTab: true });
    await page.waitForTimeout(150);
    const s9 = await tabState();
    add('phone: each tab has its own setting (− and ! together, Show/Hide, Reset); the tabs are 33px tall',
      JSON.stringify(s7.order.map((o) => o.replace(/\d+$/, ''))) === JSON.stringify(['notes:✎', 'minus', 'bang']) && JSON.stringify(s8.order.map((o) => o.replace(/\d+$/, ''))) === JSON.stringify(['notes:✎', 'eye']) && s9.order.length === 5 && size7.every(([, h]) => h === 33),
      `${JSON.stringify(s7.order)} ${JSON.stringify(size7)} ${JSON.stringify(s8.order)} ${JSON.stringify(s9.order)}`);
    // The Calculator window has its own − and !: its fades go to the Calculator's combinations.
    await key('k');
    await page.evaluate(() => { const c = DKS.puzzle._calculator; c._sizeInput.val(3); c._onSizeChanged(3); c._sumInput.val(15); c._onSumChanged(15); if (document.activeElement) document.activeElement.blur(); });
    await page.waitForTimeout(200);
    const calcList = () => page.evaluate(() => { const l = DKS.puzzle._calculator._combinations; const cs = l && l._combinations && l._combinations.combinations; return cs ? cs.map((c) => ({ v: c.values.slice(), on: c.isEnabled })) : null; });
    const cl0 = await calcList();
    const cd = cl0 && [1, 2, 3, 4, 5, 6, 7, 8, 9].find((n) => cl0.some((c) => c.v.includes(n)) && cl0.some((c) => !c.v.includes(n)));
    const calcRow = await page.evaluate(() => { const row = document.querySelector('#puzzleCalculator .controls-inner > .dksm-tab-row'); return row ? [...row.children].filter((e) => e.offsetWidth).map((e) => e.className.replace(/.*dksm-sc-(cminus|cbang|creset).*/, '$1')) : null; });
    if (!cd) checks.push({ name: 'Calculator 15/3 has no digit that splits its combinations; Calculator tabs not tested', ok: true, info: true });
    else {
      const panel0 = await combos();
      await tapEl('.dksm-sc-cminus');
      const lit = await page.evaluate(() => !!document.querySelector('.dksm-sc-cminus.dksm-sc-lit'));
      await digit(cd);
      const cl1 = await calcList();
      const panel1 = await combos();
      add(`phone: the Calculator has − and !; − then pad ${cd} fades the Calculator's combinations with ${cd}, not the panel's`,
        JSON.stringify(calcRow) === JSON.stringify(['cminus', 'cbang', 'creset']) && lit && fadedWith(cl1, cd) && JSON.stringify(panel1) === JSON.stringify(panel0) && (await vals()) === v0,
        `${JSON.stringify(calcRow)} lit ${lit} ${cl1.map((c) => c.v.join('') + (c.on ? '' : '×')).join(' ')}`);
      await tapEl('.dksm-sc-creset');
      const cl2 = await calcList();
      const size = await page.evaluate(() => [...document.querySelectorAll('#puzzleCalculator .dksm-tab-row > *')].filter((e) => e.offsetWidth).map((e) => Math.round(e.getBoundingClientRect().height)));
      add('phone: the Calculator\'s Reset tab brings its combinations back; its tabs are 33px tall like Combinations\'', cl2.every((c) => c.on) && size.length && size.every((h) => h === 33), `${cl2.map((c) => c.v.join('') + (c.on ? '' : '×')).join(' ')} ${JSON.stringify(size)}`);
    }
    await page.evaluate(() => DKS.puzzle._calculator.clear());
    await page.click('#puzzleCombinations > header', { timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(150);
  }

  // ---- Fade keys on the Calculator once it's been used for these cells (desktop shows both panels) ----
  // Desktop layout only: in desktop-on-mobile the Calculator sits below the fold on a phone.
  if (t.layout === 'desktop') {
    const calcCombos = () => page.evaluate(() => {
      const l = DKS.puzzle._calculator && DKS.puzzle._calculator._combinations;
      const cs = l && l._combinations && l._combinations.combinations;
      return cs ? cs.map((c) => ({ v: c.values.slice(), on: c.isEnabled })) : null;
    });
    await tapCell(ar, ac);
    await key('g');
    const before = await combos();
    await page.evaluate(() => { const c = DKS.puzzle._calculator; c._sizeInput.val(3); c._onSizeChanged(3); c._sumInput.val(''); c._onSumChanged(0); });
    const clicked = await page.click('#calculatorSumInput', { timeout: 3000 }).then(() => true, () => false);
    if (clicked) { await page.keyboard.type('15'); await key('Enter'); }
    const cl = clicked ? await calcCombos() : null;
    const cd = cl && [1, 2, 3, 4, 5, 6, 7, 8, 9].find((n) => cl.some((c) => c.v.includes(n)) && cl.some((c) => !c.v.includes(n)));
    if (!clicked) checks.push({ name: 'Calculator Sum box not clickable at this size; fade keys on the Calculator not tested', ok: true, info: true });
    else if (!cd) checks.push({ name: 'Calculator 15/3 has no digit that splits its combinations; not tested', ok: true, info: true });
    else {
      await key(`Alt+Digit${cd}`);
      const after = await calcCombos();
      const panel = await combos();
      add(`desktop: after typing in the Calculator, Alt+${cd} fades its combinations, not the panel's`,
        after.every((c) => c.on === !c.v.includes(cd)) && JSON.stringify(panel) === JSON.stringify(before),
        after.map((c) => c.v.join('') + (c.on ? '' : '×')).join(' ') + ' | panel ' + (panel || []).map((c) => c.v.join('') + (c.on ? '' : '×')).join(' '));
      await page.evaluate(() => DKS.puzzle._calculator.enableAll());
      // A new selection: the keys go back to the Combinations panel.
      await tapCell(ar, ac);
      await key('g');
      const p0 = await combos();
      const pd = p0 && [1, 2, 3, 4, 5, 6, 7, 8, 9].find((n) => p0.some((c) => c.v.includes(n)) && p0.some((c) => !c.v.includes(n)));
      if (pd) {
        await key(`Alt+Digit${pd}`);
        const p1 = await combos();
        const c1 = await calcCombos();
        add('desktop: after the selection changes, the fade keys go to the Combinations panel again', p1.every((c) => c.on === !c.v.includes(pd)) && c1.every((c) => c.on),
          p1.map((c) => c.v.join('') + (c.on ? '' : '×')).join(' '));
        await page.evaluate(() => DKS.puzzle._combinations.enableAll());
      }
    }
    await page.evaluate(() => DKS.puzzle._calculator.clear());
  }

  // ---- The site's keyboard shortcuts list (desktop page, above the puzzle) ----
  const listed = () => page.evaluate(() => { const sec = document.querySelector('.intro-text'); return sec ? [...sec.querySelectorAll('li.dksm-shortcut-item b')].map((b) => b.textContent) : null; });
  const listOn = await listed();
  if (listOn === null) checks.push({ name: 'no keyboard shortcuts list on this page', ok: true, info: true });
  else add('the keyboard shortcuts list shows the keys that are on, and not Ctrl+Y', !listOn.some((k) => /Ctrl\+Y/i.test(k)) && ['Shift+Backspace', 'R', 'I', 'B', 'G', 'Alt+1–9', 'Shift+Alt+1–9', 'T', 'K or ,', '.', 'W', 'Space', 'Alt+A'].every((k) => listOn.includes(k)), JSON.stringify(listOn));

  // ---- Desktop: the instructions fold under "Intro & Shortcuts", closed until clicked ----
  const fold = () => page.evaluate(() => {
    const h = document.getElementById('dksm-intro-fold');
    const i = document.querySelector('.intro-text');
    return { head: !!h && h.getBoundingClientRect().height > 0, text: h ? h.textContent : '', open: !!i && i.getBoundingClientRect().height > 20, desktop: document.documentElement.classList.contains('desktop-layout'), hasIntro: !!i };
  });
  const f0 = await fold();
  if (!f0.hasIntro) checks.push({ name: 'no instructions on this page to fold', ok: true, info: true });
  else if (!f0.desktop) add('not a desktop page: instructions not folded', !f0.head);
  else {
    await page.evaluate(() => document.getElementById('dksm-intro-fold').click());
    await page.waitForTimeout(100);
    const f1 = await fold();
    await page.evaluate(() => document.getElementById('dksm-intro-fold').click());
    await page.waitForTimeout(100);
    const f2 = await fold();
    add('instructions folded under "Intro & Shortcuts", open on click, close again', f0.head && f0.text === 'Intro & Shortcuts' && !f0.open && f1.open && !f2.open, `${f0.text}: ${f0.open} → ${f1.open} → ${f2.open}`);
  }

  // ---- Off through the settings bus ----
  await page.evaluate(() => {
    const bus = document.getElementById('dksm-bus');
    bus.setAttribute('data-s-shortcuts', JSON.stringify({ id: 'shortcuts', values: { enabled: false } }));
  });
  await page.waitForTimeout(150);
  await tapCell(ar, ac);
  await key('r');
  const offSel = await selected();
  await key('Backspace');
  await key('Control+Shift+z');
  const offRedo = await value(ar, ac);
  const btnHidden = await page.evaluate(() => [...document.querySelectorAll('.dksm-redo, .dksm-redo-item')].every((e) => getComputedStyle(e).display === 'none'));
  add('switched off: keys do nothing and Redo is hidden', offSel.length === 1 && offRedo === 0 && btnHidden, `selected ${offSel.length}, value after Ctrl+Shift+Z ${offRedo}, buttons hidden ${btnHidden}`);
  if (listOn !== null) { const listOff = await listed(); add('switched off: its keys leave the shortcuts list', listOff.length === 0, JSON.stringify(listOff)); }
  await page.evaluate(() => {
    document.getElementById('dksm-bus').setAttribute('data-s-shortcuts', JSON.stringify({ id: 'shortcuts', values: { enabled: true } }));
  });
  await page.waitForTimeout(150);
  await tapCell(ar, ac);
  await digit(5); // the switched-off Undo above emptied A; the Start Again check needs a filled cell

  // ---- Button keys ----
  const running = () => page.evaluate(() => DKS.puzzle._timer._isRunning);
  const r0 = await running();
  await key('t');
  const r1 = await running();
  await key('t');
  const r2 = await running();
  add('T pauses and restarts the timer', r0 === true && r1 === false && r2 === true, `${r0} → ${r1} → ${r2}`);
  await key('k');
  const calc = await page.evaluate(() => ({ tab: DKS.idOfTabInFocus, focus: document.activeElement && document.activeElement.id }));
  add('K opens the Calculator with the sum box ready', calc.focus === 'calculatorSumInput' && (!touch || calc.tab === 'puzzleCalculator'), JSON.stringify(calc));
  await page.evaluate(() => document.activeElement.blur());
  await tapCell(ar, ac);
  await key('Alt+a');
  await page.waitForTimeout(300);
  const modal = await page.evaluate(() => DKS.modal.isVisible() && /start again/i.test((document.querySelector('.modal.show') || {}).innerText || ''));
  await page.evaluate(() => DKS.modal.hide());
  await page.waitForTimeout(600); // the dialog fades out
  const kept = await value(ar, ac);
  add('Alt+A asks to Start Again (the site\'s own question); No keeps the grid', modal && kept === 5, `question shown ${modal}, cell ${kept}`);

  // ---- Laptop/Desktop keys (0.6.0) ----
  if (!fingers && !touch) {
    // Start Again: Tab to No, then Enter, keeps the grid (the site's question took Enter as Yes on any button).
    await tapCell(ar, ac);
    await page.waitForTimeout(800); // the last question must finish fading out, or the site ignores the next one
    await key('Alt+a');
    await page.waitForFunction(() => DKS.modal.isVisible(), null, { timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(500);
    const isNo = () => page.evaluate(() => !!document.activeElement && /^no$/i.test(document.activeElement.textContent.trim()) && !!document.activeElement.closest('#modal'));
    for (let i = 0; i < 6 && !(await isNo()); i++) await key('Tab');
    const onNo = await isNo();
    await key('Enter');
    await page.waitForTimeout(700);
    const safe = await value(ar, ac);
    add('Start Again: Tab to No, then Enter, keeps the grid', onNo && safe === 5 && !(await page.evaluate(() => DKS.modal.isVisible())), `on No ${onNo}, cell ${safe}`);
    // . goes into Combinations; Enter fades the one the keyboard is on; R resets; Esc goes back to the grid.
    await tapCell(ar, ac);
    await key('g');
    const comboOn = () => page.evaluate(() => (DKS.puzzle._combinations._combinations.combinations || []).filter((c) => c.isEnabled).length);
    const c0 = await comboOn();
    await key('.');
    const inCombos = await page.evaluate(() => !!document.activeElement && !!document.activeElement.closest('#puzzleCombinations .combination-container'));
    // The arrows move between the combinations (0.6.5: they stayed put before).
    const focusIdx = () => page.evaluate(() => [...document.querySelectorAll('#puzzleCombinations .combination-container')].indexOf(document.activeElement));
    const f0 = await focusIdx();
    let moved = null;
    if (c0 > 1) {
      for (const k of ['ArrowDown', 'ArrowRight']) { await key(k); const f = await focusIdx(); if (f !== f0 && f >= 0) { moved = k; break; } }
      await key(moved === 'ArrowDown' ? 'ArrowUp' : 'ArrowLeft');
      const f1 = await focusIdx();
      add('arrows move between the combinations after . (and back)', !!moved && f1 === f0, `from ${f0}, moved with ${moved}, back to ${f1}`);
    }
    await key('Enter');
    const c1 = await comboOn();
    const still = await page.evaluate(() => !!document.activeElement && !!document.activeElement.closest('#puzzleCombinations'));
    await key('r');
    const c2 = await comboOn();
    await key('Escape');
    const back = await page.evaluate(() => DKS.puzzle._isInFocus && (!document.activeElement || document.activeElement === document.body));
    await key('5');
    const typed = await value(ar, ac);
    add('. goes into Combinations: Enter fades one (the keyboard stays there), R resets, Esc goes back to the grid',
      inCombos && c0 > 0 && c1 === c0 - 1 && still && c2 === c0 && back && typed === 0, `in ${inCombos}, combos ${c0} → ${c1} → ${c2}, still there ${still}, back ${back}, 5 toggled the cell to ${typed}`);
    await key('5');
    // W shows every cell with the digit under the cursor; W again clears it.
    await tapCell(ar, ac);
    await page.evaluate(([r, c]) => { const x = DKS.puzzle.board._cells[r][c]; if (!x.value) { x.pencilMarks = []; x.value = 5; x.render(); } }, [ar, ac]);
    await key('w');
    const rings = await page.evaluate(() => document.querySelectorAll('.dksm-digit-placed').length);
    // 0.7.0: its row and column get a dotted line through every cell but the digit's; its box gets the darker tint.
    const scan = await page.evaluate(([r, c]) => { const b = DKS.puzzle.board, n = b.size; const el = (rr, cc) => b._cells[rr][cc].element[0];
      const own = el(r, c).querySelector('.dksm-scan'); const other = el(r, (c + 1) % n).querySelector('.dksm-scan-h'); const down = el((r + 1) % n, c).querySelector('.dksm-scan-v');
      return { own: !!own && !own.querySelector('.dksm-scan-h, .dksm-scan-v') && own.classList.contains('dksm-scan-box'), row: !!other, col: !!down, none: getComputedStyle(own || document.body).pointerEvents === 'none' }; }, [ar, ac]);
    await key('w');
    const gone = await page.evaluate(() => document.querySelectorAll('.dksm-digit-placed, .dksm-digit-note, .dksm-scan').length);
    add('W shows the digit under the cursor (rings, and tints with dotted lines through its row and column); W again clears it', rings >= 1 && scan.own && scan.row && scan.col && scan.none && gone === 0, `${rings} rings, scan ${JSON.stringify(scan)}, then ${gone}`);
    // Space keeps the selection; arrows move the outline; Space adds that cell; a digit goes into them all; Esc ends it.
    const nc = ac + 2 < pick.size ? ac + 2 : ac - 2;
    const er = ar + 1 < pick.size ? ar + 1 : ar - 1;
    await tapCell(er, ac);
    await key('Space');
    for (let i = 0; i < Math.abs(nc - ac); i++) await key(nc > ac ? 'ArrowRight' : 'ArrowLeft');
    await key('Space');
    const picked = await selected();
    const outline = await page.evaluate(() => document.querySelectorAll('.dksm-pick').length);
    await key('Escape');
    const ended = await page.evaluate(() => document.querySelectorAll('.dksm-pick').length);
    add('Space keeps the selection, arrows move an outline, Space adds the cell; Esc ends it',
      picked.length === 2 && picked.some(([r, c]) => r === er && c === ac) && picked.some(([r, c]) => r === er && c === nc) && outline === 1 && ended === 0,
      `${JSON.stringify(picked)}, outline ${outline} then ${ended}`);
    // Any arrow starts on the grid when nothing has the keyboard (at R1C1 with no cursor).
    await page.evaluate(() => { const b = DKS.puzzle.board; b._removeHighlightFromHighlightedCells(); b.highlightedCells = []; b._currentCursor = null; DKS.puzzle._isInFocus = false; if (document.activeElement) document.activeElement.blur(); });
    await key('ArrowDown');
    const start = await page.evaluate(() => { const c = DKS.puzzle.board._currentCursor; return c ? [c.row, c.column] : null; });
    add('an arrow key starts the grid at R1C1', JSON.stringify(start) === '[0,0]' && await page.evaluate(() => DKS.puzzle._isInFocus), JSON.stringify(start));
  }

  return checks;
}

// ---- Snapshots (scripts/dks-snapshots.user.js) ----
// Take a snapshot from the real menu entry, change the grid and the fades, roll back, Undo the rollback,
// the keys, deleting, storage per puzzle, and switching off through the settings bus.
async function runSnapshotsScenario(page, t) {
  const checks = [];
  const add = (name, ok, detail = '') => checks.push({ name, ok, detail });
  const touch = await page.evaluate(() => {
    if (DKS.puzzle.isSleeping()) DKS.puzzle.onDocumentVisible();
    return document.documentElement.classList.contains('touchscreen-layout');
  });
  const fingers = !!t.vp.mobile;
  const pick = await page.evaluate(() => {
    const b = DKS.puzzle.board;
    const empty = (x) => !x.value && !x.pencilMarks.length && !x.isValueFixed;
    // Only cells whose centre is on screen (a phone-size desktop-on-mobile page is wider than the window).
    const r = b._canvas.getBoundingClientRect();
    const onScreen = (x) => {
      const cx = r.left + r.width * (x.column + 0.5) / b.size;
      const cy = r.top + r.height * (x.row + 0.5) / b.size;
      return cx > 0 && cx < window.innerWidth && cy > 0 && cy < window.innerHeight;
    };
    const all = [].concat(...b._cells).filter((x) => empty(x) && onScreen(x));
    const A = all.find((x) => x.cage && x.cage.combinations && x.cage.combinations.combinations.length > 1);
    if (!A) return null;
    const rest = all.filter((x) => x.cage !== A.cage && x.row !== A.row && x.column !== A.column);
    if (rest.length < 2) return null;
    return { A: [A.row, A.column], B: [rest[0].row, rest[0].column], C: [rest[1].row, rest[1].column], size: b.size };
  });
  if (!pick) { checks.push({ name: 'no empty cells on this page; not tested', ok: true, info: true }); return checks; }
  const at = async ([r, c]) => {
    const box = await page.evaluate(() => { const b = DKS.puzzle.board._canvas.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; });
    return { x: box.x + box.w * (c + 0.5) / pick.size, y: box.y + box.h * (r + 0.5) / pick.size };
  };
  const key = async (k) => { await page.keyboard.press(k); await page.waitForTimeout(120); };
  const tapEl = async (sel) => {
    const l = page.locator(sel).first();
    // Desktop-on-mobile on a phone: the page is wider than the window (a real phone zooms out to show it), so
    // the panel's buttons are outside the test window; click them directly rather than scroll to them.
    if (fingers && t.layout === 'desktop-on-mobile') await l.dispatchEvent('click');
    // Fall back to a direct click where something covers the element.
    else if (fingers) await l.tap({ timeout: 3000 }).catch(() => l.click({ timeout: 3000 })).catch(() => l.dispatchEvent('click'));
    else await l.click({ timeout: 3000 }).catch(() => l.dispatchEvent('click'));
    // Desktop-on-mobile pages are wider than a phone window, which a real phone shows zoomed out; Playwright
    // scrolls to reach the panel instead, so scroll back to where the grid is.
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(150);
  };
  const put = async (rc, d) => {
    const p = await at(rc);
    if (fingers) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(100);
    if (touch && fingers && await page.locator('#numberPadButton' + d).isVisible()) await tapEl('#numberPadButton' + d); else await key(String(d));
  };
  const grid = () => page.evaluate(({ A, B, C }) => {
    const b = DKS.puzzle.board;
    const v = ([r, c]) => b._cells[r][c].value;
    return { A: v(A), B: v(B), C: v(C), fade: b._cells[A[0]][A[1]].cage.combinations.combinations[0].isEnabled };
  }, pick);
  const setFade = (on) => page.evaluate(([[r, c], on]) => { DKS.puzzle.board._cells[r][c].cage.combinations.combinations[0].isEnabled = on; }, [pick.A, on]);
  const stored = () => page.evaluate(() => {
    const s = Object.values(window.__dksmStore).find((x) => x['dksm.snapshots']);
    const e = s && s['dksm.snapshots'][String(DKS.puzzle.id())];
    return e ? e.list.map((x) => x.id) : [];
  });
  // Open the panel the way a player would on this layout.
  const openPanel = async () => {
    const phoneBtn = await page.locator('#puzzleSmallMenu .dksm-snap-button').isVisible().catch(() => false);
    if (phoneBtn) { await tapEl('#puzzleSmallMenu .dksm-snap-button'); return 'Menu tab'; }
    const deskItem = await page.locator('#puzzleMenu li.dksm-snap-item').isVisible().catch(() => false);
    if (deskItem) { await tapEl('#puzzleMenu li.dksm-snap-item'); return 'Puzzle Menu'; }
    await page.evaluate(() => window.__dksmMenu.find((m) => m.label === 'Snapshots…').fn());
    await page.waitForTimeout(150);
    return 'Tampermonkey menu';
  };
  const panelOpen = () => page.evaluate(() => !!document.getElementById('dksm-snapshots-panel'));


  // Phone: the Menu tab must be showing for its button.
  if (fingers && touch) await page.click('#puzzleSmallMenu > header', { timeout: 3000 }).catch(() => {});
  await put(pick.A, 5);
  await put(pick.B, 3);
  await setFade(false);
  const s0 = await grid();
  const vvAt = () => page.evaluate(() => visualViewport.offsetLeft + ',' + visualViewport.offsetTop);
  const v0 = await vvAt();
  const via = await openPanel();
  const v1 = await vvAt();
  add('Snapshots panel opens from the menu', await panelOpen(), 'via ' + via);
  await tapEl('#dksm-snapshots-panel .dksm-take');
  const rows = await page.evaluate(() => document.querySelectorAll('#dksm-snapshots-panel .dksm-snap').length);
  add('Take snapshot lists it and saves it for this puzzle', rows === 1 && (await stored()).length === 1, `${rows} rows, stored ${JSON.stringify(await stored())}`);
  if (via === 'Menu tab') {
    const badge = await page.evaluate(() => document.querySelector('#puzzleSmallMenu .dksm-snap-count').textContent);
    add('phone button shows the number of snapshots', badge === '1', `badge "${badge}"`);
  }
  await tapEl('#dksm-snapshots-panel .dksm-done');
  // Drawing the list again never pans a zoomed-out page (the cell taps after it would miss).
  add('✕ closes the list, and the page has not moved', !(await panelOpen()) && v0 === v1 && v1 === (await vvAt()), `visible area at ${v0} / ${v1} / ${await vvAt()}`);

  // Change things: clear A, fill C, unfade.
  const pa = await at(pick.A);
  if (fingers) await page.touchscreen.tap(pa.x, pa.y); else await page.mouse.click(pa.x, pa.y);
  await page.waitForTimeout(100);
  if (touch && fingers && await page.locator('#numberPadButton5').isVisible()) await tapEl('#numberPadButton5'); else await key('5'); // toggles the 5 off
  await put(pick.C, 7);
  await setFade(true);
  const s1 = await grid();
  const undoLen = await page.evaluate(() => DKS.puzzle._undoList.length);
  await openPanel();
  await tapEl('#dksm-snapshots-panel .dksm-rollback');
  const s2 = await grid();
  add('Roll back restores digits and faded combinations', s0.A === 5 && s0.B === 3 && s1.A === 0 && s1.C === 7
    && s2.A === 5 && s2.B === 3 && s2.C === 0 && s2.fade === false, `snapshot ${JSON.stringify(s0)}, changed ${JSON.stringify(s1)}, rolled back ${JSON.stringify(s2)}`);
  const undoLen2 = await page.evaluate(() => DKS.puzzle._undoList.length);
  await tapEl('#dksm-snapshots-panel .dksm-done');
  await page.evaluate(() => DKS.puzzle.undo());
  await page.waitForTimeout(150);
  const s3 = await grid();
  add('Undo reverses a rollback in one step', undoLen2 > undoLen && s3.A === 0 && s3.C === 7 && s3.B === 3, `undo list ${undoLen} → ${undoLen2}; after Undo ${JSON.stringify(s3)}`);

  // Keys: Alt+N, then change, then Alt+Backspace (which must not also Undo).
  const pc = await at(pick.C);
  if (fingers) await page.touchscreen.tap(pc.x, pc.y); else await page.mouse.click(pc.x, pc.y);
  await page.waitForTimeout(100);
  await key('Alt+n');
  const afterN = await stored();
  await put(pick.B, 3); // toggles B's 3 off
  const beforeBack = await grid();
  await key('Alt+Backspace');
  const afterBack = await grid();
  add('Alt+N takes a snapshot; Alt+Backspace rolls back to it (and is not also Undo)', afterN.length === 2 && beforeBack.B === 0
    && afterBack.B === 3 && afterBack.C === 7 && afterBack.A === 0, `stored ${JSON.stringify(afterN)}; ${JSON.stringify(beforeBack)} → ${JSON.stringify(afterBack)}`);

  // Delete.
  await openPanel();
  await tapEl('#dksm-snapshots-panel .dksm-delete');
  const asked = (await stored()).length === 2 && await page.locator('#dksm-snapshots-panel .dksm-delete-yes').count() === 1;
  await tapEl('#dksm-snapshots-panel .dksm-delete-yes');
  const afterDel = await stored();
  add('Delete asks first, then Yes, delete removes the snapshot', asked && afterDel.length === 1, `asked ${asked}; ${JSON.stringify(afterDel)}`);
  await tapEl('#dksm-snapshots-panel .dksm-done');

  // Laptop/Desktop keys (0.2.0): Z opens the list with the keyboard inside; T takes one; D asks, C cancels;
  // Esc closes with the keyboard back on the grid; no key pressed in the list reaches the grid.
  if (!touch) {
    const g0 = await grid();
    await key('z');
    const opened = await page.evaluate(() => { const p = document.getElementById('dksm-snapshots-panel'); return !!p && p.contains(document.activeElement); });
    await key('t');
    const took = (await stored()).length;
    await key('ArrowDown');
    await key('d');
    const ask = await page.locator('#dksm-snapshots-panel .dksm-delete-yes').count();
    await key('c');
    const kept = (await stored()).length;
    await key('5');
    await key('Escape');
    const shut = await page.evaluate(() => !document.getElementById('dksm-snapshots-panel') && DKS.puzzle._isInFocus);
    add('keys: Z opens the list, T takes, D asks first, C cancels, Esc closes; the grid gets none of them',
      opened && took === 2 && ask === 1 && kept === 2 && shut && JSON.stringify(await grid()) === JSON.stringify(g0),
      `open ${opened}, took ${took}, ask ${ask}, kept ${kept}, closed ${shut}`);
  }

  // Off through the settings bus.
  await page.evaluate(() => {
    document.getElementById('dksm-bus').setAttribute('data-s-snapshots', JSON.stringify({ id: 'snapshots', values: { enabled: false } }));
  });
  await page.waitForTimeout(150);
  const onStored = (await stored()).length;
  await key('Alt+n');
  const offStored = await stored();
  const hidden = await page.evaluate(() => [...document.querySelectorAll('.dksm-snap-button, .dksm-snap-item')].every((e) => getComputedStyle(e).display === 'none'));
  add('switched off: menu entries hidden and keys do nothing', hidden && offStored.length === onStored, `hidden ${hidden}, stored ${JSON.stringify(offStored)}`);
  return checks;
}

// ---- Peers and conflicts (scripts/dks-peers-conflicts.user.js) ----
// Real taps and keys: the tinted peers of the cursor, a repeated digit, a cage that adds up wrong, a note
// that a placed digit rules out, each clearing again when put right, and switching off through the bus.
async function runPeersScenario(page, t) {
  const checks = [];
  const add = (name, ok, detail = '') => checks.push({ name, ok, detail });
  const touch = await page.evaluate(() => {
    if (DKS.puzzle.isSleeping()) DKS.puzzle.onDocumentVisible();
    return document.documentElement.classList.contains('touchscreen-layout');
  });
  const fingers = !!t.vp.mobile;
  // A: empty cell in an empty cage of 2; B: empty cell in A's row outside A's cage; a digit d free in both
  // their units (givens included); C: an empty cell that sees A but not B.
  const pick = await page.evaluate(() => {
    const b = DKS.puzzle.board;
    const n = b.size;
    const rows = Math.floor(Math.sqrt(n));
    const cols = n / rows;
    const box = (x) => Math.floor(x.row / rows) * 100 + Math.floor(x.column / cols);
    const sees = (a, c) => a !== c && (a.row === c.row || a.column === c.column || box(a) === box(c) || a.cage === c.cage);
    const r = b._canvas.getBoundingClientRect();
    const onScreen = (x) => {
      const cx = r.left + r.width * (x.column + 0.5) / n;
      const cy = r.top + r.height * (x.row + 0.5) / n;
      return cx > 0 && cx < window.innerWidth && cy > 0 && cy < window.innerHeight;
    };
    const all = [].concat(...b._cells);
    const empty = (x) => !x.value && !x.pencilMarks.length && !x.isValueFixed && onScreen(x);
    for (const cage of b._cages) {
      if (cage.cells.length !== 2 || !cage.cells.every(empty)) continue;
      const A = cage.cells[0];
      const B = all.find((x) => empty(x) && x.row === A.row && x.cage !== A.cage && box(x) !== box(A));
      if (!B) continue;
      const used = new Set(all.filter((x) => x.value && (sees(A, x) || sees(B, x))).map((x) => x.value));
      const d = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((v) => !used.has(v));
      const C = all.find((x) => empty(x) && x !== A && x !== B && sees(A, x) && !sees(B, x) && x.cage !== A.cage);
      if (!d || !C) continue;
      const peers = all.filter((x) => sees(A, x)).map((x) => [x.row, x.column, x.cage === A.cage]);
      const other = cage.cells[1];
      return { A: [A.row, A.column], B: [B.row, B.column], C: [C.row, C.column], O: [other.row, other.column], d, sum: cage.sum, peers, size: n };
    }
    return null;
  });
  if (!pick) { checks.push({ name: 'no suitable empty cells on this page; not tested', ok: true, info: true }); return checks; }
  const at = async ([r, c]) => {
    const box = await page.evaluate(() => { const b = DKS.puzzle.board._canvas.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; });
    return { x: box.x + box.w * (c + 0.5) / pick.size, y: box.y + box.h * (r + 0.5) / pick.size };
  };
  const key = async (k) => { await page.keyboard.press(k); await page.waitForTimeout(120); };
  const tapCell = async (rc) => {
    const p = await at(rc);
    if (fingers) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(120);
  };
  const digit = async (d) => {
    if (touch && fingers && await page.locator('#numberPadButton' + d).isVisible()) { await page.locator('#numberPadButton' + d).tap({ timeout: 3000 }); await page.waitForTimeout(120); }
    else await key(String(d));
  };
  const classes = (rc) => page.evaluate(([r, c]) => [...DKS.puzzle.board._cells[r][c].element[0].classList].filter((x) => x.startsWith('dksm-')), rc);
  const undo = () => page.evaluate(() => DKS.puzzle.undo());

  // Peers.
  await tapCell(pick.A);
  const tinted = await page.evaluate((peers) => peers.map(([r, c, cage]) => {
    const cl = DKS.puzzle.board._cells[r][c].element[0].classList;
    return cage ? cl.contains('dksm-peer-cage') : cl.contains('dksm-peer');
  }), pick.peers);
  const extra = await page.evaluate(() => document.querySelectorAll('.dksm-peer, .dksm-peer-cage').length);
  add('selecting a cell tints its row, column and box, and its cage more strongly', tinted.every(Boolean) && extra === pick.peers.length,
    `${tinted.filter(Boolean).length} of ${pick.peers.length} peers tinted, ${extra} tinted in all`);

  // Repeated digit.
  await digit(pick.d);
  await tapCell(pick.B);
  await digit(pick.d);
  const rep = [await classes(pick.A), await classes(pick.B)];
  const red = await page.evaluate(([r, c]) => getComputedStyle(DKS.puzzle.board._cells[r][c].element[0].querySelector('.cell-contents')).color, pick.B);
  add(`a ${pick.d} placed twice in a row turns both red`, rep.every((c) => c.includes('dksm-repeat')) && /211, 47, 47|255, 107, 107/.test(red), `${JSON.stringify(rep)}, colour ${red}`);
  await undo();
  await page.waitForTimeout(120);
  add('putting it right clears the red', !(await classes(pick.A)).includes('dksm-repeat'));

  // Note ruled out by A's digit: C sees A.
  await page.evaluate(([[r, c], d]) => {
    const x = DKS.puzzle.board._cells[r][c];
    x.pencilMarks = [d, d === 9 ? 8 : 9];
    DKS.puzzle.updateControlsBasedOnHighlightedCells();
  }, [pick.C, pick.d]);
  await page.waitForTimeout(120);
  const noteRed = await page.evaluate(([r, c]) => [...DKS.puzzle.board._cells[r][c].element[0].querySelectorAll('.dksm-note-clash')].map((e) => e.textContent).join(), pick.C);
  add('a note that a placed digit rules out turns red (that digit only)', noteRed === String(pick.d), `red notes "${noteRed}"`);
  // 0.2.0: X takes the red note digits out of the selected cell (one Undo step), and does nothing on a big selection.
  // 0.2.1: a last note left becomes the value; two cells that see each other and would get the same digit stay notes.
  if (!touch) {
    const state = (rc) => page.evaluate(([r, c]) => { const x = DKS.puzzle.board._cells[r][c]; return x.value + '/' + x.pencilMarks.join(''); }, rc);
    const other = pick.d === 9 ? 8 : 9;
    await tapCell(pick.C);
    await key('x');
    const zapped = await state(pick.C);
    await undo();
    await page.waitForTimeout(120);
    const back = await state(pick.C);
    await page.evaluate(() => { const b = DKS.puzzle.board; b._removeHighlightFromHighlightedCells(); b.highlightedCells = [].concat(...b._cells); b._drawHighlightedCells(); DKS.puzzle.updateControlsBasedOnHighlightedCells(); });
    await key('x');
    const big = await state(pick.C);
    // C and B's row neighbour... use C and another empty cell in C's row, both noted only "other": neither is placed.
    const twin = await page.evaluate(([[r, c], o]) => { const b = DKS.puzzle.board; const C = b._cells[r][c];
      const T = b._cells[r].find((x) => x !== C && !x.value && !x.isValueFixed && !x.pencilMarks.length);
      if (!T) return null;
      C.pencilMarks = [o]; T.pencilMarks = [o]; C.render(); T.render();
      b._removeHighlightFromHighlightedCells(); b.highlightedCells = [C, T]; b._drawHighlightedCells(); DKS.puzzle.updateControlsBasedOnHighlightedCells();
      return [T.row, T.column]; }, [pick.C, other]);
    await key('x');
    const twins = twin ? (await state(pick.C)) + ' ' + (await state(twin)) : 'none';
    if (twin) await page.evaluate(([[r, c], [tr, tc], d, o]) => { const b = DKS.puzzle.board; b._cells[tr][tc].pencilMarks = []; b._cells[tr][tc].render();
      b._cells[r][c].pencilMarks = [d, o]; b._cells[r][c].render(); DKS.puzzle.updateControlsBasedOnHighlightedCells(); }, [pick.C, twin, pick.d, other]);
    await tapCell(pick.C);
    add('X removes the red note and places the last note as the value; Undo puts it back; nothing with the whole grid selected; two cells that see each other stay notes',
      zapped === other + '/' && back === '0/' + [pick.d, other].join('') && big === back && (twins === 'none' || twins === `0/${other} 0/${other}`),
      `after X "${zapped}", after Undo "${back}", whole grid "${big}", twins "${twins}"`);
  }
  // Remove A's digit: the note is fine again.
  await tapCell(pick.A);
  await digit(pick.d); // toggles it off
  const noteRed2 = await page.evaluate(([r, c]) => DKS.puzzle.board._cells[r][c].element[0].querySelectorAll('.dksm-note-clash').length, pick.C);
  add('removing the placed digit clears the red note', noteRed2 === 0, `${noteRed2} red`);
  await page.evaluate(([r, c]) => { const x = DKS.puzzle.board._cells[r][c]; x.pencilMarks = []; DKS.puzzle.updateControlsBasedOnHighlightedCells(); }, pick.C);

  // Naked sets in the player's notes (0.1.6; both switches off to start). Cage: A and O (A's 2-cell cage)
  // noted only p q; E, an empty cell outside the cage sharing a row, column or box with both, noted p r.
  // At large: A and B (A's row, another cage) noted only p q; F, another empty cell of that row, noted q r.
  const setBus = (values) => page.evaluate((values) => {
    document.getElementById('dksm-bus').setAttribute('data-s-peers-conflicts', JSON.stringify({ id: 'peers-conflicts', values }));
  }, values);
  const sets = await page.evaluate(([A, O, B]) => {
    const b = DKS.puzzle.board;
    const all = [].concat(...b._cells);
    const cell = ([r, c]) => b._cells[r][c];
    const a = cell(A); const o = cell(O); const bb = cell(B);
    const box = (x) => Math.floor(x.row / 3) * 3 + Math.floor(x.column / 3);
    const same = (x, y, z) => (x.row === y.row && y.row === z.row) || (x.column === y.column && y.column === z.column) || (box(x) === box(y) && box(y) === box(z));
    const free = (x) => !x.value && !x.pencilMarks.length && !x.isValueFixed;
    const E = all.find((x) => free(x) && x.cage !== a.cage && x !== bb && same(a, o, x));
    const F = all.find((x) => free(x) && x.row === a.row && x !== a && x !== bb && x !== E && x.cage !== a.cage && x.cage !== bb.cage);
    if (!E || !F) return null;
    return { E: [E.row, E.column], F: [F.row, F.column] };
  }, [pick.A, pick.O, pick.B]);
  if (sets) {
    const [p, q, r] = [1, 2, 3];
    const setNotes = (list) => page.evaluate((list) => {
      const b = DKS.puzzle.board;
      for (const [[rr, cc], m] of list) { b._cells[rr][cc].pencilMarks = m; b._cells[rr][cc].render(); }
      DKS.puzzle.updateControlsBasedOnHighlightedCells();
    }, list);
    const reds = (rc) => page.evaluate(([rr, cc]) => [...DKS.puzzle.board._cells[rr][cc].element[0].querySelectorAll('.dksm-note-clash')].map((e) => e.textContent).join(''), rc);
    await setNotes([[pick.A, [p, q]], [pick.O, [p, q]], [sets.E, [p, r]]]);
    await page.waitForTimeout(120);
    const off = await reds(sets.E);
    await setBus({ cageSets: true });
    await page.waitForTimeout(150);
    const onE = await reds(sets.E);
    const onA = await reds(pick.A);
    add('cage set switch (off to start): a naked pair in a cage turns its digits red in a row, column or box holding it, not in the pair',
      off === '' && onE === String(p) && onA === '', `off "${off}", on: E "${onE}", A "${onA}"`);
    await setNotes([[pick.O, []], [sets.E, []], [pick.A, [p, q]], [pick.B, [p, q]], [sets.F, [q, r]]]);
    await page.waitForTimeout(120);
    const cageOnly = await reds(sets.F);
    await setBus({ houseSets: true });
    await page.waitForTimeout(150);
    const atLarge = await reds(sets.F);
    add('sets at large switch: a naked pair across two cages in a row turns its digits red in the rest of the row (only when on)',
      cageOnly === '' && atLarge === String(q), `cage switch only "${cageOnly}", both "${atLarge}"`);
    await setBus({ cageSets: false, houseSets: false });
    await page.waitForTimeout(150);
    const back = await reds(sets.F);
    add('both set switches off: no red from sets', back === '', `"${back}"`);
    await setNotes([[pick.A, []], [pick.B, []], [sets.F, []]]);
  } else checks.push({ name: 'naked sets: no suitable cells on this page; not tested', ok: true, info: true });

  // Cage that adds up wrong: two different digits whose total isn't the cage sum.
  const [x, y] = [[1, 2], [1, 3], [2, 4]].find(([a, b]) => a + b !== pick.sum);
  await tapCell(pick.A);
  await digit(x);
  await tapCell(pick.O);
  await digit(y);
  const bad = [await classes(pick.A), await classes(pick.O)];
  add(`a full cage that doesn't add up to ${pick.sum} gets a red tint`, bad.every((c) => c.includes('dksm-cage-bad')), `${x}+${y}: ${JSON.stringify(bad)}`);
  await undo();
  await page.waitForTimeout(120);
  add('emptying a cell of it clears the tint', !(await classes(pick.A)).includes('dksm-cage-bad'));

  // Off through the settings bus.
  await tapCell(pick.B);
  await digit(x); // B, in A's row, now repeats A's digit: something red to clear when switched off
  await page.evaluate(() => {
    document.getElementById('dksm-bus').setAttribute('data-s-peers-conflicts', JSON.stringify({ id: 'peers-conflicts', values: { enabled: false } }));
  });
  await page.waitForTimeout(150);
  const left = await page.evaluate(() => document.querySelectorAll('.dksm-peer, .dksm-peer-cage, .dksm-repeat, .dksm-cage-bad, .dksm-note-clash').length);
  await tapCell(pick.C);
  const left2 = await page.evaluate(() => document.querySelectorAll('.dksm-peer, .dksm-peer-cage, .dksm-repeat, .dksm-cage-bad, .dksm-note-clash').length);
  add('switched off: no tints or red anywhere', left === 0 && left2 === 0, `${left} then ${left2}`);
  return checks;
}

// ---- Innies and outies (scripts/dks-innies-outies.user.js) ----
// Selects whole rows, then a block of three rows, the way a player does (a mouse drag on desktop; on touch the
// site's own selection drawing, which the Shortcuts long-press uses), and compares the panel and the outlines
// with the 45 rule worked out here from the board. Then: a placed digit is counted, a selection that isn't
// whole units shows nothing, the Calculator's list is left alone, and switching off through the bus.
async function runInniesScenario(page, t) {
  const checks = [];
  const add = (name, ok, detail = '') => checks.push({ name, ok, detail });
  const touch = await page.evaluate(() => {
    if (DKS.puzzle.isSleeping()) DKS.puzzle.onDocumentVisible();
    return document.documentElement.classList.contains('touchscreen-layout');
  });
  if (touch) await page.click('#puzzleCombinations > header', { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(150);
  const size = await page.evaluate(() => DKS.puzzle.board.size);
  const at = async (r, c) => {
    const b = await page.evaluate(() => { const x = DKS.puzzle.board._canvas.getBoundingClientRect(); return { x: x.x, y: x.y, w: x.width, h: x.height }; });
    return { x: b.x + b.w * (c + 0.5) / size, y: b.y + b.h * (r + 0.5) / size };
  };
  // Select whole rows: a drag along each row with Shift held after the first, on desktop; the site's own
  // selection drawing on touch.
  const selectRows = async (rows) => {
    if (!touch && !t.vp.mobile) {
      for (let i = 0; i < rows.length; i++) {
        if (i) await page.keyboard.down('Shift');
        const a = await at(rows[i], 0);
        const b = await at(rows[i], size - 1);
        await page.mouse.move(a.x, a.y);
        await page.mouse.down();
        for (let c = 1; c < size; c++) { const p = await at(rows[i], c); await page.mouse.move(p.x, p.y, { steps: 2 }); }
        await page.mouse.move(b.x, b.y);
        await page.mouse.up();
        if (i) await page.keyboard.up('Shift');
      }
    } else {
      await page.evaluate((rows) => {
        const b = DKS.puzzle.board;
        const cells = [].concat(...rows.map((r) => b._cells[r]));
        b._removeHighlightFromHighlightedCells();
        b._currentCursor = cells[0];
        b.highlightedCells = cells;
        b._drawHighlightedCells();
        DKS.puzzle.focus();
      }, rows);
    }
    await page.waitForTimeout(150);
  };
  // The 45 rule, worked out here for the selection.
  const expected = () => page.evaluate(() => {
    const b = DKS.puzzle.board;
    const sel = new Set(b.highlightedCells);
    const n = b.size;
    let whole = 0, crossing = 0;
    const inn = [], out = [];
    for (const cage of new Set([...sel].map((c) => c.cage))) {
      if (!cage.sum) return { selected: sel.size, unknown: true, inn: [], out: [] };
      const inside = cage.cells.filter((c) => sel.has(c));
      if (inside.length === cage.cells.length) whole += cage.sum;
      else { crossing += cage.sum; inn.push(...inside); out.push(...cage.cells.filter((c) => !sel.has(c))); }
    }
    const innSum = (sel.size / n) * (n * (n + 1) / 2) - whole;
    const lbl = (c) => 'R' + (c.row + 1) + 'C' + (c.column + 1);
    return { selected: sel.size, inn: inn.length === sel.size ? [] : inn.map(lbl), innSum, out: out.map(lbl), outSum: crossing - innSum };
  });
  const shown = () => page.evaluate(() => {
    const box = document.getElementById('dksm-innies');
    const lbl = (e) => { const c = [].concat(...DKS.puzzle.board._cells).find((x) => x.element[0] === e); return 'R' + (c.row + 1) + 'C' + (c.column + 1); };
    const vis = box ? box.getBoundingClientRect() : null;
    return {
      text: box ? box.innerText.replace(/\s+/g, ' ').trim() : null,
      inCombinations: !!(box && box.closest('#puzzleCombinations')),
      visible: !!(vis && vis.width > 0 && vis.height > 0),
      inn: [...document.querySelectorAll('.dksm-innie')].map(lbl).sort(),
      out: [...document.querySelectorAll('.dksm-outie')].map(lbl).sort(),
    };
  });
  const agree = (e, s) => {
    if (e.unknown) return !!s.text && /no sum, so innies and outies/.test(s.text) && !s.inn.length && !s.out.length;
    const sameCells = (a, b) => a.slice().sort().join() === b.slice().sort().join();
    const want = [];
    if (e.inn.length) want.push(e.inn.length === 1 ? `Innie ${e.inn[0]} = ${e.innSum}` : `Innies (${e.inn.length} cells) ${e.innSum}`);
    if (e.out.length) want.push(e.out.length === 1 ? `Outie ${e.out[0]} = ${e.outSum}` : `Outies (${e.out.length} cells) ${e.outSum}`);
    return s.text && want.every((w) => s.text.includes(w)) && sameCells(e.inn, s.inn) && sameCells(e.out, s.out);
  };

  // Greater-Than and other puzzles without cage sums: nothing is ever shown.
  const killer = await page.evaluate(() => DKS.puzzle.board._cages.some((c) => c.sum));
  if (!killer) {
    await selectRows([0]);
    const s0 = await shown();
    add('no cage sums on this puzzle: nothing shown for a whole row', !s0.text && !s0.inn.length && !s0.out.length, JSON.stringify(s0));
    return checks;
  }
  // 1. Row 1.
  await selectRows([0]);
  let e = await expected(), s = await shown();
  add('row 1: the Combinations panel shows the outies and their sum, and they are outlined', e.selected === size && agree(e, s) && s.inCombinations && s.visible,
    `want ${JSON.stringify(e)}, shown "${s.text}" (${s.inn.length} innie, ${s.out.length} outie outlines)`);
  // 2. Rows 1 to 3.
  await selectRows([0, 1, 2]);
  e = await expected(); s = await shown();
  add('rows 1 to 3: innies and outies match the 45 rule', e.selected === 3 * size && agree(e, s),
    `want ${JSON.stringify(e)}, shown "${s.text}"`);
  // 3. Box 5 (the site's own selection drawing).
  await page.evaluate(() => {
    const b = DKS.puzzle.board;
    const cells = [];
    for (let r = 3; r < 6; r++) for (let c = 3; c < 6; c++) cells.push(b._cells[r][c]);
    b._removeHighlightFromHighlightedCells();
    b._currentCursor = cells[0];
    b.highlightedCells = cells;
    b._drawHighlightedCells();
    DKS.puzzle.focus();
  });
  await page.waitForTimeout(150);
  const eb = await expected(); const sb = await shown();
  add('box 5: matches the 45 rule', (!eb.unknown && !eb.inn.length && !eb.out.length) ? !sb.text : agree(eb, sb), `want ${JSON.stringify(eb)}, shown "${sb.text}"`);
  // 4. A placed digit in an outie of row 1 is counted.
  await selectRows([0]);
  e = await expected();
  const target = !e.unknown && e.out.length > 1 ? e.out[0] : null;
  if (target) {
    const [r, c] = target.slice(1).split('C').map((x) => Number(x) - 1);
    const d = await page.evaluate(([r, c]) => {
      const b = DKS.puzzle.board;
      const x = b._cells[r][c];
      const seen = new Set([].concat(...b._cells).filter((y) => y.value && (y.row === x.row || y.column === x.column || y.cage === x.cage)).map((y) => y.value));
      return x.value ? 0 : [1, 2, 3, 4, 5, 6, 7, 8, 9].find((v) => !seen.has(v) && v < 9);
    }, [r, c]);
    if (d) {
      await page.evaluate(([r, c, d]) => {
        const b = DKS.puzzle.board;
        const x = b._cells[r][c];
        b._removeHighlightFromHighlightedCells();
        b._currentCursor = x;
        b.highlightedCells = [x];
        b._drawHighlightedCells();
        DKS.puzzle.focus();
      }, [r, c, d]);
      if (touch && await page.locator('#numberPadButton' + d).isVisible()) await page.locator('#numberPadButton' + d).tap({ timeout: 3000 }).catch(() => page.locator('#numberPadButton' + d).click());
      else await page.keyboard.press(String(d));
      await page.waitForTimeout(150);
      // A tap on a small screen can miss the pad button: the digit key does the same, as a player with a keyboard would.
      if (!(await page.evaluate(([r, c]) => DKS.puzzle.board._cells[r][c].value, [r, c]))) {
        await page.evaluate(() => DKS.puzzle.focus());
        await page.keyboard.press(String(d));
        await page.waitForTimeout(150);
      }
      const placed = await page.evaluate(([r, c]) => DKS.puzzle.board._cells[r][c].value, [r, c]);
      await selectRows([0]);
      s = await shown();
      const left = e.outSum - d;
      add(`a ${d} placed in outie ${target} is counted ("${d} placed; ${left} left")`, placed === d && s.text && s.text.includes(`${d} placed; ${left} left in ${e.out.length - 1}`),
        `placed ${placed}, shown "${s.text}"`);
      await page.evaluate(() => DKS.puzzle.undo());
      await page.waitForTimeout(120);
    }
  }
  // 4b. Innies and outies together: a row plus the outside cells of a cage poking out of it. Those cells are
  // outies, the row cells of the other cages poking out are innies, and the panel shows innies − outies.
  const mix = await page.evaluate(() => {
    const b = DKS.puzzle.board;
    const n = b.size;
    const lbl = (c) => 'R' + (c.row + 1) + 'C' + (c.column + 1);
    for (let r = n - 1; r >= 0; r--) {
      const row = new Set(b._cells[r]);
      const cages = [...new Set(b._cells[r].map((c) => c.cage))];
      if (cages.some((g) => !g.sum)) continue;
      const crossing = cages.filter((g) => g.cells.some((c) => !row.has(c)));
      if (crossing.length < 2) continue;
      const add = crossing[0].cells.filter((c) => !row.has(c));
      // The added cells must not complete another row, column or box, or start a second cage.
      if (add.some((c) => c.cage !== crossing[0])) continue;
      const sel = new Set([...row, ...add]);
      let whole = 0;
      const inn = [];
      for (const g of cages) {
        if (g.cells.every((c) => sel.has(c))) whole += g.sum;
        else inn.push(...g.cells.filter((c) => row.has(c)));
      }
      return { row: r, add: add.map(lbl), inn: inn.map(lbl), out: add.map(lbl), diff: n * (n + 1) / 2 - whole };
    }
    return null;
  });
  if (mix) {
    await page.evaluate(([r, add]) => {
      const b = DKS.puzzle.board;
      const cells = b._cells[r].concat(add.map((l) => { const [x, y] = l.slice(1).split('C').map(Number); return b._cells[x - 1][y - 1]; }));
      b._removeHighlightFromHighlightedCells();
      b._currentCursor = cells[0];
      b.highlightedCells = cells;
      b._drawHighlightedCells();
      DKS.puzzle.focus();
    }, [mix.row, mix.add]);
    await page.waitForTimeout(150);
    s = await shown();
    const sameCells = (a, b) => a.slice().sort().join() === b.slice().sort().join();
    const want = '= ' + (mix.diff < 0 ? '\u2212' + -mix.diff : mix.diff);
    const one = mix.inn.length === 1 && mix.out.length === 1;
    const sentence = !one ? '' : mix.diff === 0 ? 'are the same digit'
      : mix.diff > 0 ? `${mix.inn[0]} is ${mix.diff} more than ${mix.out[0]}` : `${mix.out[0]} is ${-mix.diff} more than ${mix.inn[0]}`;
    add(`row ${mix.row + 1} + ${mix.add.join(', ')}: innies − outies ${want}, cells outlined`,
      !!s.text && s.text.includes(want) && s.text.includes(sentence) && sameCells(mix.inn, s.inn) && sameCells(mix.out, s.out),
      `want ${JSON.stringify(mix)}, shown "${s.text}" (innies ${s.inn.join(' ')}; outies ${s.out.join(' ')})`);
  }
  // 4b2. The same row alone lists that innie and outie pair too, without the extra cell selected.
  if (mix && mix.inn.length === 1 && mix.out.length === 1) {
    // The site's own selection drawing: on a desktop-size window the bottom row can be below the fold for a drag.
    await page.evaluate((r) => {
      const b = DKS.puzzle.board;
      const cells = b._cells[r].slice();
      b._removeHighlightFromHighlightedCells();
      b._currentCursor = cells[0];
      b.highlightedCells = cells;
      b._drawHighlightedCells();
      DKS.puzzle.focus();
    }, mix.row);
    await page.waitForTimeout(150);
    s = await shown();
    const want = `${mix.inn[0]} − ${mix.out[0]} = ${mix.diff < 0 ? '\u2212' + -mix.diff : mix.diff}`;
    add(`row ${mix.row + 1} alone also lists the pair ${want}`, !!s.text && s.text.startsWith(`row ${mix.row + 1} Innie`) && s.text.includes(want), `shown "${s.text}"`);
  }
  // 4c. A row and a column both selected: their shared cell would count twice, so a warning instead of sums.
  await page.evaluate(() => {
    const b = DKS.puzzle.board;
    const cells = b._cells[8].concat(b._cells.slice(0, 8).map((r) => r[2]));
    b._removeHighlightFromHighlightedCells();
    b._currentCursor = cells[0];
    b.highlightedCells = cells;
    b._drawHighlightedCells();
    DKS.puzzle.focus();
  });
  await page.waitForTimeout(150);
  s = await shown();
  add('row 9 + column 3: warns that R9C3 counts twice, no outlines', !!s.text && /R9C3 is in both/.test(s.text) && !s.inn.length && !s.out.length, JSON.stringify(s));
  // 5. Not whole units: nothing.
  await page.evaluate(() => {
    const b = DKS.puzzle.board;
    const cells = b._cells[0].slice(0, 5);
    b._removeHighlightFromHighlightedCells();
    b._currentCursor = cells[0];
    b.highlightedCells = cells;
    b._drawHighlightedCells();
  });
  await page.waitForTimeout(120);
  s = await shown();
  add('part of a row: nothing shown, no outlines', !s.text && !s.inn.length && !s.out.length, JSON.stringify(s));
  // 6. The Calculator's list is never touched.
  const calcHas = await page.evaluate(() => !!document.querySelector('#puzzleCalculator #dksm-innies'));
  add('nothing added to the Calculator', !calcHas);
  // 7. Off through the settings bus.
  await selectRows([0, 1, 2]);
  await page.evaluate(() => {
    document.getElementById('dksm-bus').setAttribute('data-s-innies-outies', JSON.stringify({ id: 'innies-outies', values: { enabled: false } }));
  });
  await page.waitForTimeout(150);
  s = await shown();
  await selectRows([3]);
  const s2 = await shown();
  add('switched off: nothing shown, no outlines', !s.text && !s.inn.length && !s.out.length && !s2.text && !s2.out.length, `${JSON.stringify(s)} then ${JSON.stringify(s2)}`);
  return checks;
}

// ---- Cell notes (scripts/dks-cell-notes.user.js) ----
// Real taps, keys and typing: a note from the selection (phone: the timer row's Notes button; desktop: N),
// its letter marks, a second note on a shared cell, the phone's "notes" tab, editing, deleting (letters not
// reused), Use selected cells, a Calculator snapshot put back, the focus the site's timer would steal, the
// puzzle limit (asking, then quietly), export and import, Start Again, and switching off through the bus.
async function runNotesScenario(page, t) {
  const checks = [];
  let add = (name, ok, detail = '') => checks.push({ name, ok, detail });
  const STORE = 'DKS Scripts: Cell notes';
  if (process.env.DEBUG_NOTES) { const add0 = add; add = (n, ok, d = '') => { console.log('  check', ok ? 'ok' : 'FAILED', n, '|', String(d).slice(0, 200)); add0(n, ok, d); }; }
  let step = '';
  const touch = await page.evaluate(() => {
    if (DKS.puzzle.isSleeping()) DKS.puzzle.onDocumentVisible();
    return document.documentElement.classList.contains('touchscreen-layout');
  });
  const fingers = !!t.vp.mobile;
  // Fingers tap where the button shows on screen. Desktop-on-mobile is zoomed out, so the page is first
  // panned to bring the button into view (Playwright's own tap waits forever there, site buttons included).
  let lastTap = 0;
  let lastPress = '';
  const press = async (sel, tries = 0) => {
    const l = page.locator(sel).first();
    try {
      await l.waitFor({ state: 'attached', timeout: 5000 });
      if (fingers) {
        const p = await page.evaluate((sel) => {
          const x = document.querySelector(sel);
          const vv = window.visualViewport || { offsetLeft: 0, offsetTop: 0, width: innerWidth, height: innerHeight };
          if (x.closest('#dksm-notes, #modal')) x.scrollIntoView({ block: 'nearest', inline: 'nearest' }); // the list scrolls
          let r = x.getBoundingClientRect();
          const under = () => { const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!h && (h === x || x.contains(h)); };
          // Off screen, or under something (the site's bar at the top): bring it to the middle, as a finger would.
          if (r.left < vv.offsetLeft || r.right > vv.offsetLeft + vv.width || r.top < vv.offsetTop || r.bottom > vv.offsetTop + vv.height || !under()) {
            window.scrollBy(r.left + r.width / 2 - (vv.offsetLeft + vv.width / 2), r.top + r.height / 2 - (vv.offsetTop + vv.height / 2));
            r = x.getBoundingClientRect();
          }
          // Some layouts scroll a box inside the page, not the page: scroll that, as a finger would.
          for (let a = x.parentElement; a && (r.top < vv.offsetTop || r.bottom > vv.offsetTop + vv.height); a = a.parentElement) {
            if (a.scrollHeight > a.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(a).overflowY)) {
              a.scrollTop += r.top + r.height / 2 - (vv.offsetTop + vv.height / 2);
              r = x.getBoundingClientRect();
            }
          }
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return { x: r.left + r.width / 2 - vv.offsetLeft, y: r.top + r.height / 2 - vv.offsetTop, ok: !!hit && (hit === x || x.contains(hit)),
            dbg: `r ${Math.round(r.left)},${Math.round(r.top)} vv ${vv.offsetLeft},${vv.offsetTop} ${vv.width}x${vv.height}@${vv.scale} hit ${hit && (hit.tagName + "#" + hit.id + " " + hit.outerHTML.slice(0, 80))}` };
        }, sel);
        // The page may still be moving (a panel that just changed): check what is under the finger first.
        if (!p.ok && tries < 3) { tries += 1; await page.waitForTimeout(250); return press(sel, tries); }
        // Two taps close together read as a double-tap zoom in desktop-on-mobile, and the second is lost.
        const gap = Date.now() - lastTap;
        if (gap < 450) await page.waitForTimeout(450 - gap);
        await page.touchscreen.tap(p.x, p.y);
        lastTap = Date.now();
        lastPress = p.dbg + ` tries ${tries}`;
        if (process.env.DEBUG_NOTES) console.log('  tap', sel, lastPress.slice(0, 160));
      } else await l.click({ timeout: 5000 });
    } catch (e) {
      const why = await page.evaluate((sel) => {
        const x = document.querySelector(sel);
        const m = document.getElementById('modal');
        const modal = m && m.classList.contains('show') ? ` dialog: "${m.innerText.replace(/\s+/g, ' ').slice(0, 120)}"` : '';
        const pn = document.getElementById('dksm-notes');
        if (!x) return `not on the page (panel: ${pn ? '"' + pn.innerText.replace(/\s+/g, ' ').slice(0, 160) + '"' : 'none'})${modal}`;
        const r = x.getBoundingClientRect();
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return `at ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}, covered by ${top ? top.tagName + '.' + top.className + '#' + top.id : 'nothing'}`;
      }, sel).catch(() => '');
      throw new Error(`step ${step}: ${sel}: ${String(e.message).split("\n")[0]} (${why}; last tap: ${lastPress})`);
    }
    await page.waitForTimeout(150);
  };
  const select = (cells) => page.evaluate((cells) => {
    const b = DKS.puzzle.board;
    const cs = cells.map(([r, c]) => b._cells[r][c]);
    b._removeHighlightFromHighlightedCells();
    b._currentCursor = cs[0];
    b.highlightedCells = cs;
    b._drawHighlightedCells();
    DKS.puzzle.focus();
  }, cells);
  const marks = (r, c) => page.evaluate(([r, c]) => {
    const m = DKS.puzzle.board._cells[r][c].element[0].querySelector('.dksm-gn-marks');
    return m ? [...m.children].map((s) => s.textContent).join(' ') : '';
  }, [r, c]);
  const store = () => page.evaluate((k) => JSON.parse(JSON.stringify(window.__dksmStore[k] || {})), STORE);
  const pid = await page.evaluate(() => String(DKS.puzzle.id()));
  const gridValues = () => page.evaluate(() => [].concat(...DKS.puzzle.board._cells).map((c) => c.value + ':' + c.pencilMarks.join('')).join());
  // Phone: the Menu tab's first page has the Notes button at the right of the timer row.
  const openList = async () => {
    if (touch) {
      await page.click('#puzzleSmallMenu > header', { timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(150);
      const back = page.locator('#puzzleSmallMenu li.sm-menu-back');
      if (await back.isVisible().catch(() => false)) await press('#puzzleSmallMenu li.sm-menu-back');
      await press('#puzzleSmallMenu li.sm-menu-timer .dksm-gn-button');
    } else if (!(await page.locator('#dksm-notes').count())) await press('#dksm-notes-pill'); // desktop: the Notes tab
    // With no noted cell selected the button starts a new note (0.4.0); Cancel goes back to the list.
    if (await page.locator('#dksm-notes .dksm-gn-cancel').isVisible().catch(() => false)) await press('#dksm-notes .dksm-gn-cancel');
  };
  // The button or N without going back to the list: a new note, or the selection's own note.
  const noteButton = async () => {
    if (!touch) { await page.keyboard.press('n'); await page.waitForTimeout(150); return; }
    await page.click('#puzzleSmallMenu > header', { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(150);
    const back = page.locator('#puzzleSmallMenu li.sm-menu-back');
    if (await back.isVisible().catch(() => false)) await press('#puzzleSmallMenu li.sm-menu-back');
    await press('#puzzleSmallMenu li.sm-menu-timer .dksm-gn-button');
  };
  const newNote = async (text) => {
    await noteButton();
    const box = page.locator('#dksm-notes textarea');
    const start = await box.inputValue().catch(() => null);
    await page.keyboard.type(text);
    return start;
  };
  const save = async () => { await press('#dksm-notes .dksm-gn-save'); };
  // The site's "Are you sure?" dialog: its Yes button.
  const sayYes = async () => {
    const yes = page.locator('#modal button.btn-danger').filter({ hasText: 'Yes' });
    await yes.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    // The button runs modal.buttonAction[i]() (its onclick): call the same thing. Taps on the dialog are
    // unreliable in the zoomed-out layouts under emulation, and the dialog isn't what is tested here.
    await page.evaluate(() => {
      const m = document.getElementById('modal');
      const b = m && [...m.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Yes');
      const i = b && /buttonAction\[(\d+)\]/.exec(b.getAttribute('onclick') || '');
      if (i) m.buttonAction[Number(i[1])]();
    });
    // A close asked for while the dialog is still fading in is ignored by it: ask again.
    for (let k = 0; k < 10 && await page.evaluate(() => document.getElementById('modal').classList.contains('show')); k++) {
      await page.waitForTimeout(300);
      await page.evaluate(() => DKS.modal.hide());
    }
    await page.waitForFunction(() => !(DKS.modal.isVisible && DKS.modal.isVisible()), null, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(300);
  };
  const close = async () => { if (await page.locator('#dksm-notes .dksm-gn-close').count()) await press('#dksm-notes .dksm-gn-close'); };

  step = '1';
  // 1. A note on two cells.
  const timerBefore = await page.evaluate(() => DKS.puzzle._timer._isPaused);
  const before = await gridValues();
  await select([[3, 2], [4, 2]]);
  const start = await newNote('outies 1-3 = 9');
  add(touch ? 'phone: the timer row\'s Notes button starts a note, as "R4C3, R5C3: "' : 'N starts a note, as "R4C3, R5C3: "', start === 'R4C3, R5C3: ', `box started "${start}"`);
  await page.waitForTimeout(1300); // a timer tick: the site would take the focus from a text box
  const focus = await page.evaluate(() => document.activeElement && document.activeElement.tagName);
  await page.keyboard.type(' (9 typed)');
  add('typing stays in the note box, over a timer tick, and never reaches the grid', focus === 'TEXTAREA' && (await gridValues()) === before, `focus ${focus}`);
  await save();
  let s = await store();
  const n0 = s['dksm.notes.p.' + pid] && s['dksm.notes.p.' + pid].notes[0];
  add('saved with its text and cells', !!n0 && n0.text === 'R4C3, R5C3: outies 1-3 = 9 (9 typed)' && JSON.stringify(n0.cells) === '[[3,2],[4,2]]' && !!s['dksm.notes.index'][pid],
    JSON.stringify(n0));
  add('letter A in the corner of both cells', (await marks(3, 2)) === 'A' && (await marks(4, 2)) === 'A', `${await marks(3, 2)} / ${await marks(4, 2)}`);
  add('the timer row tap did not pause the timer', (await page.evaluate(() => DKS.puzzle._timer._isPaused)) === timerBefore);
  await close();

  step = '2';
  // 2. A second note sharing R5C3: "B A" there.
  await select([[4, 2], [4, 3], [4, 4]]);
  await newNote('second');
  await save();
  await close();
  // (Marks are drawn right to left: the page order "A B" shows as "B A".)
  add('a second note on a shared cell: both letters there', (await marks(4, 2)) === 'A B' && (await marks(4, 4)) === 'B', `${await marks(4, 2)} / ${await marks(4, 4)}`);

  step = '2b';
  // 2b. "Start with" starters (0.4.12): three cells, in the order selected; the sign goes between each cell after
  // the first, and the rest of the note is kept. Cancel: nothing saved.
  await select([[6, 5], [6, 3], [6, 4]]);
  await noteButton();
  {
    const n = await page.locator('#dksm-notes .dksm-gn-starter').count();
    await page.keyboard.type('\nmore');
    await press('#dksm-notes .dksm-gn-starter[data-starter="3"]');
    const v1 = await page.locator('#dksm-notes textarea').inputValue().catch(() => null);
    await press('#dksm-notes .dksm-gn-starter[data-starter="2"]');
    const v2 = await page.locator('#dksm-notes textarea').inputValue().catch(() => null);
    const focus = await page.evaluate(() => document.activeElement && document.activeElement.tagName);
    // The order strip: a tap on one cell then another swaps them; a drag onto another swaps them too.
    const chip = (pos) => `#dksm-notes .dksm-gn-order .dksm-gn-cellchip[data-pos="${pos}"]`;
    const chips = () => page.evaluate(() => [...document.querySelectorAll('#dksm-notes .dksm-gn-order .dksm-gn-cellchip')].map((c) => c.textContent).join(' '));
    const strip0 = await chips();
    await press(chip(0));
    await press(chip(2));
    const v3 = (await page.locator('#dksm-notes textarea').inputValue().catch(() => '')).split('\n')[0];
    const s1 = await chips();
    let v4 = '';
    if (!fingers) {
      const a = await page.locator(chip(0)).boundingBox();
      const b = await page.locator(chip(1)).boundingBox();
      await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
      await page.mouse.down();
      await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2, { steps: 3 });
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 5 });
      await page.mouse.up();
      await page.waitForTimeout(150);
      v4 = (await page.locator('#dksm-notes textarea').inputValue().catch(() => '')).split('\n')[0];
    }
    add('Start with: the order strip swaps cells by tap then tap' + (fingers ? '' : ', and by dragging one onto another'),
      strip0 === 'R7C6 R7C4 R7C5' && s1 === 'R7C5 R7C4 R7C6' && v3 === 'R7C5 - R7C4 - R7C6 = ' && (fingers || v4 === 'R7C4 - R7C5 - R7C6 = '),
      `strip "${strip0}" then "${s1}", "${v3}", drag "${v4}"`);
    add('Start with: 6 starters; A = B + and A − B = use the selection order and keep the rest of the note',
      n === 6 && v1 === 'R7C6 = R7C4 + R7C5 + \nmore' && v2 === 'R7C6 - R7C4 - R7C5 = \nmore' && focus === 'TEXTAREA', `${n} starters, "${v1}", "${v2}", focus ${focus}`);
  }
  await press('#dksm-notes .dksm-gn-cancel');
  await close();
  await select([[6, 5]]);
  await noteButton();
  {
    const dis = await page.evaluate(() => [...document.querySelectorAll('#dksm-notes .dksm-gn-starter')].map((b) => b.disabled ? 0 : 1).join(''));
    add('Start with, one cell: only A, B: works', dis === '100000', dis);
  }
  await press('#dksm-notes .dksm-gn-cancel');
  await close();

  step = '3';
  // 3. Tapping a cell that has notes: a "2 notes" tab; the list shows that cell's notes first, first open.
  await close();
  await select([[4, 2]]);
  {
    // The Notes tab sits inside the Combinations window (phone: the Comb tab).
    if (touch) { await page.click('#puzzleCombinations > header', { timeout: 5000 }).catch(() => {}); await page.waitForTimeout(150); }
    const pill = await page.locator('#dksm-notes-pill').textContent().catch(() => null);
    const tabSel = '#puzzleCombinations .controls-inner > #dksm-notes-pill, #puzzleCombinations .controls-inner > .dksm-tab-row > #dksm-notes-pill';
    const inside = await page.evaluate((sel) => !!document.querySelector(sel), tabSel);
    // Every layout (0.4.5): the 33px row of tabs, just the pencil and the count.
    const tabH = await page.evaluate(() => { const t = document.getElementById('dksm-notes-pill'); return t ? Math.round(t.getBoundingClientRect().height) : 0; });
    add('a cell with notes: the Notes tab inside Combinations says "✎2", 33px tall in the row of tabs',
      inside && pill === '✎2' && tabH === 33, `tab "${pill}", inside ${inside}, ${tabH}px`);
    // The site empties Combinations whenever it redraws it (nothing selected, a pause): the tab comes back.
    const kept = await page.evaluate(() => {
      const b = DKS.puzzle.board;
      if (b.clearHighlightedCells) b.clearHighlightedCells();
      DKS.puzzle._combinations.clear();
      return { selected: b.highlightedCells.length, tab: !!document.querySelector('#puzzleCombinations .controls-inner > #dksm-notes-pill, #puzzleCombinations .controls-inner > .dksm-tab-row > #dksm-notes-pill') };
    });
    add('nothing selected and Combinations redrawn: the Notes tab stays', kept.tab, JSON.stringify(kept));
    await select([[4, 2]]);
    await press('#dksm-notes-pill');
  }
  const list = await page.evaluate(() => ({
    section: (document.querySelector('#dksm-notes .dksm-gn-section') || {}).textContent,
    items: [...document.querySelectorAll('#dksm-notes .dksm-gn-item')].map((e) => e.dataset.note + (e.classList.contains('dksm-gn-item-open') ? '*' : '')),
  }));
  add('the list starts with that cell\'s notes, the first open', list.section === 'Notes for R5C3' && list.items[0] === 'A*' && String(list.items[1]).startsWith('B'),
    JSON.stringify(list) + (list.items.length ? '' : ` (last tap: ${lastPress})`));
  if (!list.items.length) throw new Error(`step 3: the list did not open (last tap: ${lastPress})`);
  // Open A (accordion): its cells get a tint, B's don't.
  if (!list.items[0].endsWith('*')) await press('#dksm-notes .dksm-gn-item[data-note="A"] .dksm-gn-row');
  const tint = await page.evaluate(() => ({ a: !!DKS.puzzle.board._cells[3][2].element[0].querySelector('.dksm-gn-tint'), b: !!DKS.puzzle.board._cells[4][4].element[0].querySelector('.dksm-gn-tint') }));
  add('an open note tints its cells only', tint.a && !tint.b, JSON.stringify(tint));

  step = '4';
  // 4. Edit A.
  await press('#dksm-notes .dksm-gn-item[data-note="A"] .dksm-gn-edit-button');
  await page.keyboard.press('End');
  await page.keyboard.type('!');
  await save();
  s = await store();
  add('Edit changes the text', s['dksm.notes.p.' + pid].notes[0].text.endsWith('typed)!'), s['dksm.notes.p.' + pid].notes[0].text);

  step = '5';
  // 5. Use selected cells: A moves to R1C1.
  await close();
  await select([[0, 0]]);
  await openList();
  if (!(await page.locator('#dksm-notes .dksm-gn-item[data-note="A"].dksm-gn-item-open').count())) await press('#dksm-notes .dksm-gn-item[data-note="A"] .dksm-gn-row');
  await press('#dksm-notes .dksm-gn-item[data-note="A"] .dksm-gn-use');
  add('Use selected cells moves the note (and its letter)', (await marks(0, 0)) === 'A' && (await marks(3, 2)) === '' && (await marks(4, 2)) === 'B', `${await marks(0, 0)} / ${await marks(3, 2)} / ${await marks(4, 2)}`);

  step = '6';
  // 6. Delete B; the next note is C, not B.
  if (!(await page.locator('#dksm-notes .dksm-gn-item[data-note="B"].dksm-gn-item-open').count())) await press('#dksm-notes .dksm-gn-item[data-note="B"] .dksm-gn-row');
  await press('#dksm-notes .dksm-gn-item[data-note="B"] .dksm-gn-delete');
  // Deleting asks first.
  const asked = (await marks(4, 2)) === 'B' && (await page.locator('#dksm-notes .dksm-gn-delete-yes').count()) === 1;
  await press('#dksm-notes .dksm-gn-delete-yes');
  add('deleting a note asks first (Yes, delete)', asked && (await marks(4, 2)) === '', `asked ${asked}, then ${await marks(4, 2)}`);
  await close();
  await select([[8, 8]]);
  await newNote('third');
  await save();
  await close();
  add('a deleted note\'s letter is not reused (next is C)', (await marks(4, 2)) === '' && (await marks(8, 8)) === 'C', `${await marks(4, 2)} / ${await marks(8, 8)}`);

  step = '6b';
  // 6b. The button or N with C's cell selected views C; with C's cell and a plain cell, it starts a new note.
  await select([[8, 8]]);
  await noteButton();
  const viewed = await page.evaluate(() => ({ editing: !!document.querySelector('#dksm-notes textarea'),
    open: [...document.querySelectorAll('#dksm-notes .dksm-gn-item-open')].map((e) => e.dataset.note) }));
  add('selection inside one note: N / Notes views it, no new note', !viewed.editing && viewed.open.join() === 'C', JSON.stringify(viewed));
  await close();
  await select([[8, 8], [8, 7]]);
  await noteButton();
  const mixedNew = await page.locator('#dksm-notes textarea').inputValue().catch(() => null);
  add('noted and plain cells together: a new note starts', !!mixedNew && /^R9C89: $/.test(mixedNew), String(mixedNew));
  if (await page.locator('#dksm-notes .dksm-gn-cancel').isVisible().catch(() => false)) await press('#dksm-notes .dksm-gn-cancel');
  await close();

  step = '7';
  // 7. Calculator snapshot: size 2, sum 10, one combination faded; cleared; put back.
  const calcOk = await page.evaluate(() => {
    const c = DKS.puzzle._calculator;
    if (!c || typeof c._onSizeChanged !== 'function') return false;
    c._sizeInput.val('2'); c._onSizeChanged(2);
    c._sumInput.val('10'); c._onSumChanged(10);
    const list = c._combinations._combinations.combinations;
    list[0].isEnabled = false;
    c._combinations._render();
    return list.length > 1;
  });
  if (calcOk) {
    await select([[2, 0], [2, 1]]);
    await newNote('with the Calculator');
    const keep = await page.locator('#dksm-notes .dksm-gn-keep input').isChecked().catch(() => false);
    await save();
    await close();
    await page.evaluate(() => DKS.puzzle._calculator.clear());
    await select([[2, 0]]);
    await openList();
    const d = await page.evaluate(() => [...document.querySelectorAll('#dksm-notes .dksm-gn-item')].map((e) => e.dataset.note).find((x) => x === 'D'));
    if (!(await page.locator('#dksm-notes .dksm-gn-item[data-note="D"].dksm-gn-item-open').count())) await press('#dksm-notes .dksm-gn-item[data-note="D"] .dksm-gn-row');
    await press('#dksm-notes .dksm-gn-item[data-note="D"] .dksm-gn-calc');
    const back = await page.evaluate(() => {
      const c = DKS.puzzle._calculator;
      const list = c._combinations._combinations ? c._combinations._combinations.combinations : [];
      return { size: c._size, sum: c._sum, sizeBox: c._sizeInput.val(), sumBox: c._sumInput.val(), faded: list.filter((x) => !x.isEnabled).map((x) => x.values.join('')), first: list[0] && list[0].values.join(''),
        tab: DKS.idOfTabInFocus };
    });
    add('the Calculator is saved with a note and put back (size, sum, faded combination)', keep && d === 'D' && back.size === 2 && back.sum === 10 && back.sizeBox === '2' && back.sumBox === '10'
      && back.faded.length === 1 && back.faded[0] === back.first && (!touch || back.tab === 'puzzleCalculator'), JSON.stringify(back));
    await close();
  } else checks.push({ name: 'Calculator not available here; snapshot not tested', ok: true, info: true });

  step = '8';
  // 8. Export all, then import into a fresh store.
  await openList();
  await press('#dksm-notes .dksm-gn-storage');
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), press('#dksm-notes .dksm-gn-export')]);
  let exported = null;
  if (download) { try { exported = JSON.parse(fs.readFileSync(await download.path(), 'utf8')); } catch (e) { /* below */ } }
  const count = exported && exported.puzzles && exported.puzzles[pid] ? exported.puzzles[pid].notes.length : 0;
  add('Export all writes every note to a file', !!exported && exported.format === 'dks-scripts-notes' && count === (calcOk ? 3 : 2), `${count} notes for puzzle ${pid}` + (download ? ` (${download.suggestedFilename()}: ${exported ? Object.keys(exported.puzzles || {}).join(',') || 'no puzzles' : 'unreadable'})` : ' (no download; ' + (await page.evaluate(() => { const p = document.getElementById('dksm-notes'); return p ? (p.querySelector('.dksm-gn-status') || {}).textContent + ' @' + Math.round(p.getBoundingClientRect().top) + ' scrollY ' + scrollY : 'no panel'; })) + ' ' + lastPress + ')'));
  if (exported) {
    // Pretend the notes are gone, then import the file.
    await page.evaluate(([k, pid]) => { const s = window.__dksmStore[k]; delete s['dksm.notes.p.' + pid]; delete s['dksm.notes.index'][pid]; }, [STORE, pid]);
    const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null), press('#dksm-notes .dksm-gn-import')]);
    if (chooser) await chooser.setFiles({ name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(exported)) });
    await page.waitForTimeout(300);
    s = await store();
    const st = await page.locator('#dksm-notes .dksm-gn-status').textContent().catch(() => '');
    add('Import puts them back', !!chooser && s['dksm.notes.p.' + pid] && s['dksm.notes.p.' + pid].notes.length === count && /Imported/.test(st), st);
  }
  await close();

  step = '9';
  // 9. The puzzle limit: 200 other puzzles already have notes. A first note here asks before removing the oldest.
  await page.evaluate(([k, pid]) => {
    const s = window.__dksmStore[k];
    const ix = {};
    for (let i = 0; i < 200; i++) { const id = String(900000 + i); ix[id] = { count: 1, opened: 1e12 + i * 1000, solved: false }; s['dksm.notes.p.' + id] = { next: 1, last: null, notes: [{ id: 0, text: 'x', cells: [[0, 0]], calc: null, created: 1, updated: 1 }] }; }
    s['dksm.notes.index'] = ix;
    delete s['dksm.notes.p.' + pid];
  }, [STORE, pid]);
  // This page still holds its notes: Start Again empties them (and checks that too).
  await page.evaluate(() => DKS.puzzle.startAgain());
  await page.waitForTimeout(300);
  await sayYes();
  await page.waitForTimeout(300);
  const wiped = await page.evaluate(() => document.querySelectorAll('.dksm-gn-marks').length);
  add('Start Again (after the site\'s "Are you sure?") wipes the puzzle\'s notes', wiped === 0, `${wiped} marks left`);
  await select([[1, 1]]);
  await newNote('over the limit');
  await save();
  const ask = await page.locator('#dksm-notes .dksm-gn-confirm').textContent().catch(() => '');
  add('over the limit: it asks first, naming the oldest puzzle', /puzzle 900000/.test(ask) && /200 puzzles/.test(ask), ask.slice(0, 120));
  await press('#dksm-notes .dksm-gn-remove');
  s = await store();
  add('"Remove and save" removes the oldest puzzle\'s notes and saves this one', !s['dksm.notes.index']['900000'] && !s['dksm.notes.p.900000'] && !!s['dksm.notes.index'][pid] && Object.keys(s['dksm.notes.index']).length === 200,
    `${Object.keys(s['dksm.notes.index']).length} puzzles`);
  // Quietly: switched on through the bus; a new puzzle's note removes the next oldest with a message.
  await close();
  await page.evaluate(() => document.getElementById('dksm-bus').setAttribute('data-s-cell-notes', JSON.stringify({ id: 'cell-notes', values: { quietRemoval: true } })));
  await page.evaluate(() => DKS.puzzle.startAgain());
  await page.waitForTimeout(300);
  await sayYes();
  await page.waitForTimeout(300);
  // Back to 200 other puzzles (Start Again freed this one's place): a recent one fills the gap.
  await page.evaluate(([k]) => { const s = window.__dksmStore[k]; s['dksm.notes.index']['901000'] = { count: 1, opened: Date.now(), solved: false }; }, [STORE]);
  await select([[1, 1]]);
  await newNote('quietly');
  await save();
  const flash = await page.locator('#dksm-notes-flash').textContent().catch(() => '');
  s = await store();
  add('with "without asking" on: the oldest goes with a message', /puzzle 900001 removed/.test(flash) && !s['dksm.notes.index']['900001'] && !!s['dksm.notes.index'][pid], flash);
  await close();

  step = '9b';
  // 9b. Saved notes: totals and load time, the solved filter, archive, delete one, open link.
  await page.evaluate(([k]) => { const ix = window.__dksmStore[k]['dksm.notes.index']; ix['900002'].solved = true; ix['900003'].solved = true; }, [STORE]);
  await openList();
  await press('#dksm-notes .dksm-gn-storage');
  const sv = await page.evaluate(() => ({
    totals: (document.querySelector('#dksm-notes .dksm-gn-totals') || {}).textContent || '',
    timing: (document.querySelector('#dksm-notes .dksm-gn-timing') || {}).textContent || '',
    rows: document.querySelectorAll('#dksm-notes .dksm-gn-prow').length,
    here: (document.querySelector('#dksm-notes .dksm-gn-prow.dksm-gn-here') || {}).textContent || '',
    link: (document.querySelector('#dksm-notes .dksm-gn-prow[data-puzzle="900005"] a.dksm-gn-open') || {}).href || '',
  }));
  add('Saved notes shows the totals, the load time and a row per puzzle', /^200 puzzles of 200 · /.test(sv.totals) && /loaded in [\d.]+ ms.*took [\d.]+ ms/.test(sv.timing)
    && sv.rows === 200 && /this one/.test(sv.here) && new RegExp('/puzzle/900005$').test(sv.link), JSON.stringify(sv));
  await press('#dksm-notes .dksm-gn-filter-solved');
  const solvedRows = await page.evaluate(() => [...document.querySelectorAll('#dksm-notes .dksm-gn-prow')].map((e) => e.dataset.puzzle).join(','));
  add('the Solved filter lists only solved puzzles', solvedRows === '900003,900002', solvedRows);
  const [arch] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), press('#dksm-notes .dksm-gn-archive')]);
  let archived = null;
  if (arch) { try { archived = JSON.parse(fs.readFileSync(await arch.path(), 'utf8')); } catch (e) { /* below */ } }
  s = await store();
  add('Archive all solved saves them to a file and removes them', !!archived && Object.keys(archived.puzzles).sort().join(',') === '900002,900003'
    && !s['dksm.notes.index']['900002'] && !s['dksm.notes.p.900003'] && !(await page.locator('#dksm-notes .dksm-gn-prow').count()),
    archived ? Object.keys(archived.puzzles).join(',') : 'no file');
  await press('#dksm-notes .dksm-gn-filter-all');
  await press('#dksm-notes .dksm-gn-prow[data-puzzle="900004"] .dksm-gn-pdelete');
  await press('#dksm-notes .dksm-gn-prow[data-puzzle="900004"] .dksm-gn-pdelete-yes');
  s = await store();
  const rowsLeft = await page.locator('#dksm-notes .dksm-gn-prow').count();
  add('Delete (pressed twice) removes one puzzle\'s notes', !s['dksm.notes.index']['900004'] && !s['dksm.notes.p.900004'] && !!s['dksm.notes.index']['900005'] && rowsLeft === 197, `${rowsLeft} rows`);
  await press('#dksm-notes .dksm-gn-back');
  const backOk = await page.locator('#dksm-notes .dksm-gn-storage').count();
  add('Back returns to this puzzle\'s notes', backOk === 1);
  await close();

  step = '9k';
  // 9k. Phones: typing a note with the on-screen keyboard up. The browser shrinks the visible area
  // (visualViewport), not the page; the panel moves up so the box being typed in stays in view.
  if (touch) {
    await select([[6, 6]]);
    await page.keyboard.press('n');
    await page.waitForTimeout(300);
    const kb = await page.evaluate(async () => {
      const ta = document.querySelector('#dksm-notes textarea');
      if (!ta) return null;
      const real = window.visualViewport;
      const fake = new EventTarget();
      Object.assign(fake, { width: innerWidth, height: Math.round(innerHeight * 0.5), offsetTop: 0, offsetLeft: 0, scale: 1 });
      Object.defineProperty(window, 'visualViewport', { get: () => fake, configurable: true });
      ta.blur(); ta.focus();
      await new Promise((r) => setTimeout(r, 200));
      const b = ta.getBoundingClientRect();
      const out = { bottom: Math.round(b.bottom), top: Math.round(b.top), visible: Math.round(fake.height) };
      Object.defineProperty(window, 'visualViewport', { get: () => real, configurable: true });
      ta.blur();
      return out;
    });
    add('phone keyboard up: the note box moves above it', !!kb && kb.top >= 0 && kb.bottom <= kb.visible, kb ? `box ${kb.top}–${kb.bottom}, visible to ${kb.visible}` : 'no editor');
    if (await page.locator('#dksm-notes .dksm-gn-cancel').isVisible().catch(() => false)) await press('#dksm-notes .dksm-gn-cancel');
    await close();
  }

  step = '9kb';
  // 9kb. Laptop/Desktop keyboard (0.5.0): N opens the note with the keyboard in it; Esc goes back to the list and keeps
  // the half-written text for the next N on those cells; arrows and Enter open a note; Esc closes with the keyboard back
  // on the grid; Ctrl+Enter saves.
  if (!touch) {
    const g0 = await gridValues();
    await select([[7, 7]]);
    await page.keyboard.press('n');
    await page.waitForTimeout(200);
    const inBox = await page.evaluate(() => document.activeElement && document.activeElement.matches('#dksm-notes textarea'));
    await page.keyboard.type('half');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    const toList = await page.evaluate(() => !!document.getElementById('dksm-notes') && !document.querySelector('#dksm-notes textarea'));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    const shut = await page.evaluate(() => !document.getElementById('dksm-notes') && DKS.puzzle._isInFocus && document.activeElement === document.body);
    await page.keyboard.press('n');
    await page.waitForTimeout(200);
    const kept = await page.locator('#dksm-notes textarea').inputValue().catch(() => '');
    await page.keyboard.press('Control+Enter');
    await page.waitForTimeout(200);
    add('keyboard: N goes into the note, Esc steps back to the list then closes (keyboard back on the grid), the draft comes back, Ctrl+Enter saves',
      inBox && toList && shut && /half$/.test(kept) && (await marks(7, 7)) !== '' && (await gridValues()) === g0,
      `in box ${inBox}, to list ${toList}, closed ${shut}, kept "${kept}", mark "${await marks(7, 7)}"`);
    // The list: arrows move through the notes, Enter opens one, its D asks first and C cancels.
    if (!(await page.locator('#dksm-notes').count())) await press('#dksm-notes-pill');
    await page.evaluate(() => { const a = document.activeElement; if (a && a.closest && !a.closest('#dksm-notes')) a.blur(); const r = document.querySelector('#dksm-notes .dksm-gn-row[tabindex]'); if (r) r.focus(); });
    const dbg = async () => page.evaluate(() => { const a = document.activeElement; return (a ? a.tagName + '.' + a.className + '[' + (a.dataset.fk || '') + ']' : '-') + ' open:' + document.querySelectorAll('#dksm-notes .dksm-gn-item-open').length + ' rows:' + document.querySelectorAll('#dksm-notes .dksm-gn-row[tabindex]').length + ' panel:' + !!document.getElementById('dksm-notes'); });
    const d0 = await dbg();
    await page.keyboard.press('ArrowDown');
    const d1 = await dbg();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
    const d2 = await dbg();
    const opened = await page.evaluate(() => { const a = document.activeElement; return a && a.closest('.dksm-gn-item-open') ? 1 : 0; });
    await page.keyboard.press('d');
    await page.waitForTimeout(150);
    const ask = await page.locator('#dksm-notes .dksm-gn-delete-yes').count();
    await page.keyboard.press('c');
    await page.waitForTimeout(150);
    const still = await page.locator('#dksm-notes .dksm-gn-delete-yes').count();
    add('keyboard: arrows and Enter open a note; D asks first; C cancels', opened === 1 && ask === 1 && still === 0, `open ${opened}, ask ${ask}, after C ${still}; ${d0} | ${d1} | ${d2}`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    await close();
  }

  step = '9p';
  // 9p. 0.6.0: the see-through peek. Laptop/Desktop: the mouse resting on a cell's letters; Touchscreen: that cell selected.
  {
    const spot = await page.evaluate(() => {
      const m = [...document.querySelectorAll('.dksm-gn-marks')].find((x) => { const r = x.getBoundingClientRect(); return r.width && r.top > 0 && r.bottom < innerHeight; });
      if (!m) return null;
      const r = m.getBoundingClientRect();
      const b = DKS.puzzle.board;
      const cell = [].concat(...b._cells).find((c) => c.element && c.element[0] === m.parentElement);
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, rc: cell ? [cell.row, cell.column] : null, touch: document.documentElement.classList.contains('touchscreen-layout') };
    });
    if (!spot || !spot.rc) checks.push({ name: 'peek: no letters on screen to test', ok: true, info: true });
    else if (!spot.touch && t.vp.mobile) checks.push({ name: 'peek: Laptop/Desktop layout on a touch device has no hover; not tested', ok: true, info: true });
    else {
      const peek = () => page.evaluate(() => { const e = document.getElementById('dksm-gn-peek'); return e ? { rows: e.children.length, pe: getComputedStyle(e).pointerEvents, bg: getComputedStyle(e).backgroundColor } : null; });
      if (spot.touch) {
        await page.evaluate(([r, c]) => { const b = DKS.puzzle.board; b._removeHighlightFromHighlightedCells(); b.highlightedCells = [b._cells[r][c]]; b._currentCursor = b._cells[r][c]; b._drawHighlightedCells(); DKS.puzzle.updateControlsBasedOnHighlightedCells(); }, spot.rc);
        await page.waitForTimeout(200);
        const shown = await peek();
        await page.evaluate(() => { const b = DKS.puzzle.board; b._removeHighlightFromHighlightedCells(); b.highlightedCells = []; b._drawHighlightedCells(); DKS.puzzle.updateControlsBasedOnHighlightedCells(); });
        await page.waitForTimeout(200);
        const gone = !(await peek());
        add('Touchscreen: selecting a cell with letters shows a see-through peek that taps pass through; it goes with the selection',
          !!shown && shown.rows >= 1 && shown.pe === 'none' && /rgba/.test(shown.bg) && gone, JSON.stringify({ shown, gone }));
      } else {
        await page.mouse.move(spot.x, spot.y);
        await page.waitForTimeout(550);
        const shown = await peek();
        await page.mouse.move(spot.x + 200, spot.y + 200);
        await page.waitForTimeout(150);
        const gone = !(await peek());
        add('Laptop/Desktop: resting the mouse on a cell\'s letters shows a see-through peek that clicks pass through; it goes when the mouse moves on',
          !!shown && shown.rows >= 1 && shown.pe === 'none' && /rgba/.test(shown.bg) && gone, JSON.stringify({ shown, gone }));
      }
    }
  }

  step = '10';
  // 10. Off through the settings bus: no marks, no list, no button.
  await page.evaluate(() => document.getElementById('dksm-bus').setAttribute('data-s-cell-notes', JSON.stringify({ id: 'cell-notes', values: { enabled: false } })));
  await page.waitForTimeout(200);
  const left = await page.evaluate(() => ({
    marks: document.querySelectorAll('.dksm-gn-marks').length,
    panel: !!document.getElementById('dksm-notes'),
    button: [...document.querySelectorAll('.dksm-gn-button')].some((b) => b.style.display !== 'none'),
  }));
  add('switched off: no marks, no list, no button', !left.marks && !left.panel && !left.button, JSON.stringify(left));
  return checks;
}

// The site's touch layout on a phone held sideways squashes its panels: the Calculator's boxes and list end up a
// few pixels tall, so a player can't use them there either. Calculator checks are skipped in that case.
const SQUASHED = { name: "the site squashes the Calculator at this size (a player can't use it either); not tested", ok: true, info: true };
const calculatorSquashed = (page) => page.evaluate(() => {
  const e = document.getElementById('calculatorSumInput');
  return !!e && document.documentElement.classList.contains('touchscreen-layout') && e.getBoundingClientRect().height < 12;
});

// ---- advanced calculator: open it, read the board, compare with a brute-force count, fade, Fill, Undo ----
async function runAdvCalcScenario(page, t) {
  const checks = [];
  const add = (name, ok, detail = '') => checks.push({ name, ok, detail });
  // The engine block is copied unchanged from multicell-combos: its sha256 must match the line above it.
  {
    const src = fs.readFileSync(scriptFile, 'utf8');
    const want = (src.match(/ENGINE-SOURCE: commit \w+, sha256 (\w+)/) || [])[1];
    const m = src.match(/\/\/ ENGINE-BEGIN\n([\s\S]*?)\/\/ ENGINE-END/);
    const got = m ? crypto.createHash('sha256').update(m[1]).digest('hex') : null;
    add('engine block matches its recorded sha256', !!want && got === want, got ? got.slice(0, 12) : 'no block');
  }
  const touch = await page.evaluate(() => {
    if (DKS.puzzle.isSleeping()) DKS.puzzle.onDocumentVisible();
    return document.documentElement.classList.contains('touchscreen-layout');
  });
  // Phone layouts: the Calc tab holds the Calculator and its header.
  if (touch) await page.click('#puzzleCalculator > header', { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(200);
  const select = (cells) => page.evaluate((cells) => {
    const b = DKS.puzzle.board;
    const list = cells.map(([r, c]) => b._cells[r][c]);
    b._removeHighlightFromHighlightedCells();
    b._currentCursor = list[0];
    b.highlightedCells = list;
    b._drawHighlightedCells();
    DKS.puzzle.updateControlsBasedOnHighlightedCells();
  }, cells);
  // Every way to put digits in the cells and in the rest of the cages they partly cover: each cell from its
  // notes (or 1 to 9) less the digits placed in its row, column, box or cage; different where two cells see
  // each other; every cage adding to its sum; the selected cells adding to the total.
  let rules = { cageSets: true, noteSets: false };
  const brute = (total, faded = []) => page.evaluate(({ total, faded, rules }) => {
    const b = DKS.puzzle.board;
    const all = [].concat(...b._cells);
    const box = (c) => Math.floor(c.row / 3) * 3 + Math.floor(c.column / 3);
    const sees = (a, x) => a !== x && (a.row === x.row || a.column === x.column || box(a) === box(x) || a.cage === x.cage);
    const sel = b.highlightedCells.slice().sort((x, y) => x.row - y.row || x.column - y.column);
    const inSel = new Set(sel);
    const cages = [...new Set(sel.map((c) => c.cage))];
    // Cage by cage, so each cage's sum can be checked as soon as it is full.
    const list = [].concat(...cages.map((g) => g.cells));
    const idx = new Map(list.map((c, i) => [c, i]));
    // What the board settles: placed digits; digits that every combination of a cage lying in a house uses;
    // k noted cells of a house whose notes hold only k digits.
    const own = (c) => {
      if (c.value) return [c.value];
      const b0 = c.pencilMarks && c.pencilMarks.length ? c.pencilMarks.slice() : [1, 2, 3, 4, 5, 6, 7, 8, 9];
      const placed = new Set(all.filter((x) => x.value && sees(c, x)).map((x) => x.value));
      return b0.filter((d) => !placed.has(d));
    };
    const base = new Map(all.map((c) => [c, own(c)]));
    const out = new Map(all.map((c) => [c, new Set(base.get(c))]));
    const hs = [];
    for (let i = 0; i < 9; i++) hs.push(all.filter((c) => c.row === i), all.filter((c) => c.column === i), all.filter((c) => box(c) === i));
    const perms = (arr) => (arr.length <= 1 ? [arr] : [].concat(...arr.map((x, i) => perms(arr.slice(0, i).concat(arr.slice(i + 1))).map((p) => [x].concat(p)))));
    for (const h of hs) {
      for (const g of rules.cageSets ? new Set(h.map((c) => c.cage)) : []) {
        if (!g || !g.sum || g.cells.length < 2 || g.cells.length > 6 || !g.cells.every((c) => h.includes(c))) continue;
        const sets = [];
        const n = g.cells.length;
        for (let m = 0; m < 512; m++) {
          const ds = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => m & (1 << (d - 1)));
          if (ds.length !== n || ds.reduce((a, d) => a + d, 0) !== g.sum) continue;
          if (perms(ds).some((p) => p.every((d, i) => base.get(g.cells[i]).includes(d)))) sets.push(ds);
        }
        if (!sets.length) continue;
        // Only when the notes across the cage show exactly one combination that fits.
        if (!g.cells.every((c) => c.value || (c.pencilMarks && c.pencilMarks.length))) continue;
        const must = [...new Set([].concat(...g.cells.map((c) => (c.value ? [c.value] : c.pencilMarks))))].sort((a, x) => a - x);
        if (!sets.some((x) => x.join() === must.join())) continue;
        for (const c of h) if (c.cage !== g && !c.value) for (const d of must) out.get(c).delete(d);
      }
      const noted = h.filter((c) => !c.value && c.pencilMarks && c.pencilMarks.length && base.get(c).length <= 4);
      for (let m = 1; rules.noteSets && m < (1 << noted.length); m++) {
        const grp = noted.filter((_, i) => m & (1 << i));
        if (grp.length < 2 || grp.length > 4) continue;
        const u = new Set([].concat(...grp.map((c) => base.get(c))));
        if (u.size !== grp.length) continue;
        for (const c of h) if (!grp.includes(c) && !c.value) for (const d of u) out.get(c).delete(d);
      }
    }
    const cands = list.map((c) => [...out.get(c)]);
    const closes = new Map(cages.map((g) => [Math.max(...g.cells.map((c) => idx.get(c))), g]));
    const combos = new Set();
    const per = new Map(sel.map((c) => [c, new Set()]));
    const v = [];
    const go = (i, s) => {
      if (s > total) return;
      if (i === list.length) {
        if (s !== total) return;
        const key = sel.map((c) => v[idx.get(c)]).sort((a, x) => a - x).join('');
        combos.add(key);
        if (faded.includes(key)) return;
        for (const c of sel) per.get(c).add(v[idx.get(c)]);
        return;
      }
      const c = list[i];
      for (const d of cands[i]) {
        let ok = true;
        for (let k = 0; k < i; k++) if (v[k] === d && sees(c, list[k])) { ok = false; break; }
        if (!ok) continue;
        v[i] = d;
        const g = closes.get(i);
        if (g && g.sum && g.cells.reduce((t, x) => t + v[idx.get(x)], 0) !== g.sum) continue;
        go(i + 1, s + (inSel.has(c) ? d : 0));
      }
      v.length = i;
    };
    go(0, 0);
    const lbl = (c) => 'R' + (c.row + 1) + 'C' + (c.column + 1);
    return { combos: [...combos].sort(), digits: sel.map((c) => lbl(c) + ' ' + ([...per.get(c)].sort().join(' ') || 'none')) };
  }, { total, faded, rules });
  // A real click where the control shows; desktop-on-mobile scales the page so Playwright's click can miss,
  // and there the element's own click stands in.
  const press = async (sel) => {
    try { await page.click(sel, { timeout: 3000 }); } catch (e) { await page.evaluate((sel) => document.querySelector(sel).click(), sel); }
  };
  const type = async (sel, text) => {
    try { await page.fill(sel, text, { timeout: 3000 }); } catch (e) {
      await page.evaluate(({ sel, text }) => { const i = document.querySelector(sel); i.focus(); i.value = text; i.dispatchEvent(new Event('input', { bubbles: true })); }, { sel, text });
    }
  };
  const shown = async () => {
    // The engine answers from a worker: wait until it has.
    await page.waitForFunction(() => !document.querySelector('#dksm-advcalc .dksm-advcalc-working'), null, { timeout: 10000 }).catch(() => {});
    return shownNow();
  };
  const shownNow = () => page.evaluate(() => {
    const p = document.getElementById('dksm-advcalc');
    if (!p) return null;
    const r = p.getBoundingClientRect();
    return {
      visible: r.width > 0 && r.height > 0,
      total: (p.querySelector('.dksm-advcalc-total') || {}).value,
      error: (p.querySelector('.dksm-advcalc-error') || {}).textContent || '',
      combos: [...p.querySelectorAll('.dksm-advcalc-combo')].map((b) => b.dataset.combo).sort(),
      digits: [...p.querySelectorAll('.dksm-advcalc-cell')].map((e) => e.querySelector('.dksm-advcalc-cellname').textContent + ' ' + e.querySelector('.dksm-advcalc-celldigits').textContent),
      status: (p.querySelector('.dksm-advcalc-status') || {}).textContent || '',
    };
  });

  // 1. The button is in the Calculator's header.
  const btn = await page.evaluate(() => {
    const b = document.querySelector('#puzzleCalculator .dksm-advcalc-open');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { vis: getComputedStyle(b).display !== 'none' && r.width > 0, color: getComputedStyle(b).color, h: Math.round(r.height) };
  });
  add('Advanced tab inside the Calculator, white on green, 33px tall in the row of tabs', !!btn && btn.vis && btn.color === 'rgb(255, 255, 255)' && btn.h === 33, btn ? (btn.vis ? 'visible ' : 'hidden ') + btn.color + ' ' + btn.h + 'px' : 'missing');

  // 2. A whole cage: the total fills itself in and the combinations match a full count.
  const cageCells = await page.evaluate(() => {
    const b = DKS.puzzle.board;
    const g = b._cages.find((x) => x.sum && x.cells.length === 3 && x.cells.every((c) => !c.value)) || b._cages.find((x) => x.sum && x.cells.length > 1);
    return g.cells.map((c) => [c.row, c.column]);
  });
  await select(cageCells);
  const pageBox = () => page.evaluate(() => {
    const r = (q) => { const e = document.querySelector(q); if (!e) return ''; const b = e.getBoundingClientRect(); return [b.x, b.y, b.width].map(Math.round).join(','); };
    return [r('#puzzleBoard'), r('#puzzleCombinations'), r('#puzzleCalculator'), document.documentElement.scrollWidth, document.documentElement.scrollHeight].join(' | ');
  });
  const box0 = await pageBox();
  if (touch) {
    await press('#puzzleCalculator .dksm-advcalc-open');
  } else {
    await page.keyboard.press('Shift+K');
  }
  await page.waitForTimeout(300);
  let s = await shown();
  add(touch ? 'the button opens the panel' : 'Shift+K opens the panel', !!s && s.visible, s ? '' : 'no panel');
  const box1 = await pageBox();
  add('opening the panel moves nothing on the page', box0 === box1, box0 === box1 ? box1 : `${box0} → ${box1}`);
  if (!s) return checks;
  const cageSum = await page.evaluate(() => DKS.puzzle.board.highlightedCells[0].cage.sum);
  add('whole cage: total filled in', s.total === String(cageSum), `${s.total} (cage ${cageSum})`);
  let want = await brute(cageSum);
  add('whole cage: combinations match a full count', JSON.stringify(s.combos) === JSON.stringify(want.combos), `${s.combos.join(' ')} | want ${want.combos.join(' ')}`);
  add('whole cage: digits per cell match', JSON.stringify(s.digits) === JSON.stringify(want.digits), s.digits.join(', '));

  // 2b. Laptop/Desktop keys (0.2.0): the keyboard starts in the total box; Down goes to the combinations; Enter fades
  // one; U unfades all; Esc closes with the keyboard back on the grid; Shift's key-up reaches the site.
  if (!touch) {
    const inBox = await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('dksm-advcalc-total'));
    await page.keyboard.press('ArrowDown');
    const onCombo = await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('dksm-advcalc-combo'));
    await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
    const fadedOne = await page.locator('#dksm-advcalc .dksm-advcalc-faded').count();
    await page.keyboard.press('u');
    await page.waitForTimeout(150);
    const unfaded = await page.locator('#dksm-advcalc .dksm-advcalc-faded').count();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    const shut = await page.evaluate(() => !document.getElementById('dksm-advcalc') && DKS.puzzle._isInFocus);
    add('keys: starts in the total box, Down to the combinations, Enter fades, U unfades, Esc closes',
      inBox && onCombo && fadedOne === 1 && unfaded === 0 && shut, `box ${inBox}, combo ${onCombo}, faded ${fadedOne}, after U ${unfaded}, closed ${shut}`);
    await page.keyboard.press('Shift+K');
    await page.waitForTimeout(300);
  }

  // 3. Cells across cages, two of them seeing nothing in common with the third: digits may repeat there.
  const spread = [[0, 0], [0, 1], [4, 4]];
  await select(spread);
  await page.waitForTimeout(200);
  s = await shown();
  add('following the selection: total cleared for loose cells', s.total === '', `"${s.total}"`);
  await type('#dksm-advcalc .dksm-advcalc-total', '6');
  await page.waitForTimeout(200);
  s = await shown();
  want = await brute(6);
  add('typed total: combinations match a full count', JSON.stringify(s.combos) === JSON.stringify(want.combos), `${s.combos.join(' ')} | want ${want.combos.join(' ')}`);
  add('typed total: digits per cell match', JSON.stringify(s.digits) === JSON.stringify(want.digits), s.digits.join(', '));
  add('repeats allowed between cells that share nothing', s.combos.some((k) => /(\d)\1/.test(k)), s.combos.join(' '));

  // 3b. A whole cage plus a loose cell, one cage cell with notes: the cage keeps its own sum inside the total
  // and the notes limit that cell.
  {
    const mixed = cageCells.concat([[4, 4]]);
    await page.evaluate(([r, c]) => { const x = DKS.puzzle.board._cells[r][c]; x.__keep = x.pencilMarks; x.pencilMarks = [1, 6, 9]; }, cageCells[0]);
    // A 9 placed elsewhere in that cell's row, outside the selection and its cage.
    const placedAt = await page.evaluate(([r, c]) => {
      const b = DKS.puzzle.board; const own = b._cells[r][c];
      const x = b._cells[r].slice().reverse().find((y) => y.cage !== own.cage && !y.value && y.column !== 4);
      x.value = 9; return [x.row, x.column];
    }, cageCells[0]);
    await select(mixed);
    await page.waitForTimeout(200);
    const m0 = await shown();
    await type('#dksm-advcalc .dksm-advcalc-total', String(cageSum + 5));
    await page.waitForTimeout(200);
    const m = await shown();
    const w = await brute(cageSum + 5);
    add('cage plus a cell: no total filled in, cage noted', m0.total === '' && /Cages inside/.test(await page.evaluate(() => document.getElementById('dksm-advcalc').innerText)), `"${m0.total}"`);
    add('cage plus a cell, notes and placed digits read: combinations match a full count', JSON.stringify(m.combos) === JSON.stringify(w.combos), `${m.combos.join(' ')} | want ${w.combos.join(' ')}`);
    add('cage plus a cell, notes and placed digits read: digits per cell match', JSON.stringify(m.digits) === JSON.stringify(w.digits), m.digits.join(', '));
    await page.evaluate(([r, c]) => { const x = DKS.puzzle.board._cells[r][c]; x.pencilMarks = x.__keep || []; delete x.__keep; }, cageCells[0]);
    await page.evaluate(([r, c]) => { DKS.puzzle.board._cells[r][c].value = 0; }, placedAt);
    add('a digit placed in the row is left out', !m.digits[0].split(' ').slice(1).includes('9'), m.digits[0]);
    await select(spread);
    await type('#dksm-advcalc .dksm-advcalc-total', '6');
    await page.waitForTimeout(200);
    s = await shown();
  }

  const ruledTxt = () => page.evaluate(() => [...document.querySelectorAll('#dksm-advcalc .dksm-advcalc-why')].map((e) => e.textContent).join(' / '));
  // 3c. What the board settles: a 2-cell cage that can only be one pair, and a pair in the player's notes,
  // both rule their digits out of a selected cell in the same house; the panel says why.
  {
    const found = await page.evaluate(() => {
      const b = DKS.puzzle.board;
      const all = [].concat(...b._cells);
      const box = (c) => Math.floor(c.row / 3) * 3 + Math.floor(c.column / 3);
      const forced = { 3: [1, 2], 4: [1, 3], 16: [7, 9], 17: [8, 9] };
      for (const g of b._cages) {
        if (g.cells.length !== 2 || !forced[g.sum]) continue;
        const [a, x] = g.cells;
        const same = a.row === x.row ? (c) => c.row === a.row : a.column === x.column ? (c) => c.column === a.column : (c) => box(c) === box(a);
        const t = all.find((c) => same(c) && c.cage !== g && !c.value);
        if (t) return { cell: [t.row, t.column], digits: forced[g.sum], cage: g.cells.map((c) => [c.row, c.column]) };
      }
      return null;
    });
    if (found) {
      await select([found.cell]);
      await page.waitForTimeout(200);
      await type('#dksm-advcalc .dksm-advcalc-total', '5');
      await shown();
      const r00 = await ruledTxt();
      add('cage digits not used until noted in the cage', !r00.includes('no ' + found.digits.join(' ')), r00 || 'nothing ruled out');
      // Note the pair in both cage cells, as a player would.
      await page.evaluate(({ cage, digits }) => cage.forEach(([r, c]) => { const x = DKS.puzzle.board._cells[r][c]; x.__keep = x.pencilMarks; x.pencilMarks = digits.slice(); }), found);
      await select([found.cage[0]]);
      await select([found.cell]);
      await page.waitForTimeout(200);
      await type('#dksm-advcalc .dksm-advcalc-total', '5');
      const m = await shown();
      const txt = await page.evaluate(() => document.getElementById('dksm-advcalc').innerText);
      const ds = m.digits[0].split(' ').slice(1).map(Number);
      const r1 = await ruledTxt();
      add('a cage that must hold a pair, noted, rules it out of its house', !found.digits.some((d) => ds.includes(d)) && /Ruled out by the board/.test(txt) && r1.includes('no ' + found.digits.join(' ')), `${m.digits[0]}; ${r1}`);
    } else add('a cage that must hold a pair rules it out of its house (no such cage here)', true);
    // Off in Settings, the cage rule leaves those digits in.
    const bus = (values) => page.evaluate((values) => document.getElementById('dksm-bus').setAttribute('data-s-advanced-calculator', JSON.stringify({ id: 'advanced-calculator', values })), values);
    if (found) {
      await bus({ cageSets: false });
      rules = { cageSets: false, noteSets: false };
      await page.waitForTimeout(200);
      const off = await shown();
      const wOff = await brute(5);
      const r0 = await ruledTxt();
      add('cage rule off in Settings: that digit pair no longer ruled out', JSON.stringify(off.digits) === JSON.stringify(wOff.digits) && !r0.includes('no ' + found.digits.join(' ')), `${off.digits.join(', ')}; ${r0 || 'nothing ruled out'}`);
      await bus({ cageSets: true });
      rules = { cageSets: true, noteSets: false };
      await page.evaluate(({ cage }) => cage.forEach(([r, c]) => { const x = DKS.puzzle.board._cells[r][c]; x.pencilMarks = x.__keep || []; delete x.__keep; }), found);
    }
    // A 2-cell cage with more than one combination: noted with two of them, nothing is ruled out; noted
    // with one, that one is.
    {
      const two = await page.evaluate(() => {
        const b = DKS.puzzle.board;
        const all = [].concat(...b._cells);
        const box = (c) => Math.floor(c.row / 3) * 3 + Math.floor(c.column / 3);
        const pairs = { 10: [[1, 9], [2, 8]], 11: [[2, 9], [3, 8]], 12: [[3, 9], [4, 8]], 13: [[4, 9], [5, 8]], 14: [[5, 9], [6, 8]], 15: [[6, 9], [7, 8]], 9: [[1, 8], [2, 7]], 8: [[1, 7], [2, 6]] };
        for (const g of b._cages) {
          if (g.cells.length !== 2 || !pairs[g.sum] || g.cells.some((c) => c.value)) continue;
          const [a, x] = g.cells;
          const same = a.row === x.row ? (c) => c.row === a.row : a.column === x.column ? (c) => c.column === a.column : (c) => box(c) === box(a);
          const t = all.find((c) => same(c) && c.cage !== g && !c.value && !c.pencilMarks.length);
          if (t) return { cell: [t.row, t.column], cage: g.cells.map((c) => [c.row, c.column]), combos: pairs[g.sum] };
        }
        return null;
      });
      if (two) {
        const note = (digits) => page.evaluate(({ cage, digits }) => cage.forEach(([r, c]) => { const x = DKS.puzzle.board._cells[r][c]; if (!('__keep' in x)) x.__keep = x.pencilMarks; x.pencilMarks = digits.slice(); }), { cage: two.cage, digits });
        const reselect = async () => { await select([two.cage[0]]); await select([two.cell]); await page.waitForTimeout(200); await type('#dksm-advcalc .dksm-advcalc-total', '5'); await shown(); };
        await note([].concat(...two.combos).sort((a, x) => a - x));
        await reselect();
        const both = await ruledTxt();
        await note(two.combos[0]);
        await reselect();
        const one = await ruledTxt();
        add('cage noted with two combinations: nothing ruled out; with one: those digits', !/cage/.test(both) && one.includes('no ' + two.combos[0].join(' ')), `two: ${both || 'nothing'}; one: ${one}`);
        await page.evaluate(({ cage }) => cage.forEach(([r, c]) => { const x = DKS.puzzle.board._cells[r][c]; x.pencilMarks = x.__keep || []; delete x.__keep; }), two);
      } else add('cage noted with two combinations (no such cage here)', true);
    }
    // Notes 2 5 in two cells of row 9 outside the selection's cages: with the notes rule on (Settings),
    // 2 and 5 go from the rest of the row.
    const plan = await page.evaluate(() => {
      const row = DKS.puzzle.board._cells[8].filter((c) => !c.value);
      const sel = row.slice(0, 2);
      const pair = row.slice(2).filter((c) => !sel.some((x) => x.cage === c.cage)).slice(-2);
      pair.forEach((c) => { c.__keep = c.pencilMarks; c.pencilMarks = [2, 5]; });
      return { sel: sel.map((c) => [c.row, c.column]), pair: pair.map((c) => [c.row, c.column]) };
    });
    const pairCells = plan.pair;
    await bus({ noteSets: true });
    rules = { cageSets: true, noteSets: true };
    await select(plan.sel);
    await page.waitForTimeout(200);
    let m2 = null, w2 = null;
    for (const tot of [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]) {
      await type('#dksm-advcalc .dksm-advcalc-total', String(tot));
      m2 = await shown();
      w2 = await brute(tot);
      if (w2.combos.length) break;
    }
    const has25 = m2.digits.some((d) => / (2|5)( |$)/.test(d.replace(/^R\d+C\d+/, '')));
    add('notes rule on: a pair in the notes rules its digits out of the row', pairCells.length === 2 && !has25 && m2.digits.length > 0 && JSON.stringify(m2.digits) === JSON.stringify(w2.digits), `${m2.digits.join(', ')} | want ${w2.digits.join(', ')}`);
    await bus({ noteSets: false });
    rules = { cageSets: true, noteSets: false };
    await page.evaluate((cs) => cs.forEach(([r, c]) => { const x = DKS.puzzle.board._cells[r][c]; x.pencilMarks = x.__keep || []; delete x.__keep; }), pairCells);
    await select(spread);
    await type('#dksm-advcalc .dksm-advcalc-total', '6');
    await page.waitForTimeout(200);
    s = await shown();
  }

  // 4. Fading a combination takes its digits away (unless another combination still uses them).
  const fadeKey = s.combos[0];
  if (fadeKey) await press(`#dksm-advcalc .dksm-advcalc-combo[data-combo="${fadeKey}"]`);
  await page.waitForTimeout(150);
  s = await shown();
  want = await brute(6, [fadeKey]);
  add('fading a combination updates the digits', JSON.stringify(s.digits) === JSON.stringify(want.digits), `faded ${fadeKey}: ${s.digits.join(', ')}`);

  // 5. Fill writes them as notes, as one Undo step.
  const before = await page.evaluate(() => DKS.puzzle.board.highlightedCells.map((c) => [c.value, (c.pencilMarks || []).join('')]));
  await press('#dksm-advcalc .dksm-advcalc-fill');
  await page.waitForTimeout(200);
  const filled = await page.evaluate(() => DKS.puzzle.board.highlightedCells.slice().sort((x, y) => x.row - y.row || x.column - y.column)
    .map((c) => 'R' + (c.row + 1) + 'C' + (c.column + 1) + ' ' + (c.value ? String(c.value) : (c.pencilMarks || []).join(' '))));
  add('Fill writes each cell\'s digits as notes', JSON.stringify(filled) === JSON.stringify(s.digits), filled.join(', '));
  await page.evaluate(() => DKS.puzzle.undo());
  await page.waitForTimeout(200);
  const undone = await page.evaluate(() => DKS.puzzle.board.highlightedCells.map((c) => [c.value, (c.pencilMarks || []).join('')]));
  add('one Undo takes the whole Fill back', JSON.stringify(undone) === JSON.stringify(before), JSON.stringify(undone));

  // 5a. Typing the total with real keys, slowly: the site's timer tick must not take the focus back (the next
  // digit would land in the grid).
  {
    const grid0 = await page.evaluate(() => [].concat(...DKS.puzzle.board._cells).map((c) => c.value).join(''));
    await page.evaluate(() => { const i = document.querySelector('#dksm-advcalc .dksm-advcalc-total'); i.value = ''; i.focus(); });
    await page.keyboard.type('1');
    await page.waitForTimeout(2300);
    await page.keyboard.type('4');
    await page.waitForTimeout(200);
    const typed = await page.evaluate(() => document.querySelector('#dksm-advcalc .dksm-advcalc-total').value);
    const grid1 = await page.evaluate(() => [].concat(...DKS.puzzle.board._cells).map((c) => c.value).join(''));
    add('typing the total across timer ticks keeps the focus', typed === '14' && grid0 === grid1, `typed "${typed}", grid ${grid0 === grid1 ? 'unchanged' : 'changed'}`);
  }

  // 5b. A big selection is worked out off the page: the page answers at once, and the panel gives up after a
  // few seconds with advice rather than freezing.
  {
    await select([[0, 0], [1, 3], [2, 6], [3, 1], [4, 4], [5, 7], [6, 2], [7, 5], [8, 8], [0, 4]]);
    const t0 = Date.now();
    await type('#dksm-advcalc .dksm-advcalc-total', '50');
    const quick = await page.evaluate(() => !!document.querySelector('#dksm-advcalc .dksm-advcalc-working'));
    const ms = Date.now() - t0;
    add('big selection: the page stays responsive while it works', quick && ms < 1500, `${ms} ms, working shown: ${quick}`);
    await page.waitForFunction(() => !document.querySelector('#dksm-advcalc .dksm-advcalc-working'), null, { timeout: 15000 }).catch(() => {});
    const end = await shownNow();
    add('big selection: an answer or "too many" within the time limit', !!end && (end.combos.length > 0 || /Too many/.test(end.error)), end ? (end.error || end.combos.length + ' combinations') + ` after ${Date.now() - t0} ms` : 'no panel');
  }

  // 5c. Phones: the panel fills the space below the grid, full width, to the bottom of the screen; with the
  // on-screen keyboard up (the visible area shrinks), it sits above the keyboard with the total in view.
  if (touch) {
    const geo = await page.evaluate(() => {
      const p = document.getElementById('dksm-advcalc').getBoundingClientRect();
      const g = document.getElementById('puzzleBoard').getBoundingClientRect();
      return { top: Math.round(p.top), bottom: Math.round(p.bottom), left: Math.round(p.left), width: Math.round(p.width), gridBottom: Math.round(g.bottom), vw: innerWidth, vh: Math.round(window.visualViewport ? visualViewport.height : innerHeight) };
    });
    if (geo.vh - geo.gridBottom >= 180) add('phone: the panel fills the space below the grid', geo.top >= geo.gridBottom - 1 && geo.left === 0 && geo.width === geo.vw && Math.abs(geo.bottom - geo.vh) <= 1, JSON.stringify(geo));
    else add('controls beside the grid: the panel stays over them, not the grid', geo.top < geo.vh && Math.abs(geo.bottom - geo.vh) <= 1 && geo.left > 0, JSON.stringify(geo));
    const kb = await page.evaluate(async () => {
      const i = document.querySelector('#dksm-advcalc .dksm-advcalc-total');
      const real = window.visualViewport;
      const fake = new EventTarget();
      Object.assign(fake, { width: innerWidth, height: Math.round(innerHeight * 0.5), offsetTop: 0, offsetLeft: 0, scale: 1 });
      Object.defineProperty(window, 'visualViewport', { get: () => fake, configurable: true });
      i.blur(); i.focus();
      await new Promise((r) => setTimeout(r, 200));
      const b = i.getBoundingClientRect();
      const out = { top: Math.round(b.top), bottom: Math.round(b.bottom), visible: fake.height };
      Object.defineProperty(window, 'visualViewport', { get: () => real, configurable: true });
      i.blur();
      await new Promise((r) => setTimeout(r, 150));
      return out;
    });
    add('phone keyboard up: the total box moves above it', kb.top >= 0 && kb.bottom <= kb.visible, `box ${kb.top}–${kb.bottom}, visible to ${kb.visible}`);
  }

  // 6. Esc closes; switched off in Settings, the button goes.
  await page.focus('#dksm-advcalc .dksm-advcalc-total').catch(() => {});
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  add('Esc closes the panel', !(await shown()));
  await page.evaluate(() => document.getElementById('dksm-bus').setAttribute('data-s-advanced-calculator', JSON.stringify({ id: 'advanced-calculator', values: { enabled: false } })));
  await page.waitForTimeout(200);
  const gone = await page.evaluate(() => { const b = document.querySelector('.dksm-advcalc-open'); return !b || getComputedStyle(b).display === 'none'; });
  add('switched off in Settings: button hidden', gone);
  return checks;
}

async function runCalcScenario(page, t) {
  const checks = [];
  const add = (name, ok, detail = '') => checks.push({ name, ok, detail });
  const touch = await page.evaluate(() => {
    if (DKS.puzzle.isSleeping()) DKS.puzzle.onDocumentVisible();
    return document.documentElement.classList.contains('touchscreen-layout');
  });
  if (touch) await page.click('#puzzleCalculator > header', { timeout: 5000 });
  if (await calculatorSquashed(page)) { checks.push(SQUASHED); return checks; }
  const siteKeepsAnyway = await page.evaluate(() => /iPhone|iPad/.test(navigator.userAgent) && document.documentElement.classList.contains('keyboard-layout'));
  // Two or three empty cells of one cage.
  const cells = await page.evaluate(() => {
    const g = DKS.puzzle.board._cages.find((c) => c.cells.length >= 2 && c.cells.length <= 4
      && c.cells.every((x) => !x.value && !x.pencilMarks.length && !x.isValueFixed));
    return g ? g.cells.map((x) => [x.row, x.column]) : null;
  });
  if (!cells) { checks.push({ name: 'no empty cage on this page; not tested', ok: true, info: true }); return checks; }
  const select = (rc) => page.evaluate((rc) => {
    const b = DKS.puzzle.board;
    b._removeHighlightFromHighlightedCells();
    b.highlightedCells = rc.map(([r, c]) => b._cells[r][c]);
    b._drawHighlightedCells();
  }, rc);
  const selected = () => page.evaluate(() => DKS.puzzle.board.highlightedCells.map((x) => [x.row, x.column]));
  const tap = async (id) => {
    const l = page.locator('#' + id);
    if (touch) await l.tap({ timeout: 3000 }).catch(() => l.click({ timeout: 3000 }));
    else {
      // Desktop-on-mobile on a small phone can leave the box under another element; then send the
      // same events a tap would, so the script's and the site's handlers still run.
      await l.click({ timeout: 3000 }).catch(async () => {
        for (const type of ['mousedown', 'mouseup', 'click']) await l.dispatchEvent(type);
        await l.focus();
      });
    }
    await page.waitForTimeout(150);
  };
  const sizeBox = () => page.evaluate(() => ({ box: document.getElementById('calculatorSizeInput').value, calc: DKS.puzzle._calculator._size }));

  await select(cells);
  await tap('calculatorSumInput');
  let sel = await selected();
  add('selection kept when tapping the sum box', JSON.stringify(sel) === JSON.stringify(cells), `${sel.length} of ${cells.length} cells selected`);
  let size = await sizeBox();
  add('size box fills in with the number of selected cells', size.box === String(cells.length) && size.calc === cells.length, `box "${size.box}", Calculator size ${size.calc}`);

  // Type a sum the way a player does (keyboard into the focused box), then check the Calculator listed combinations.
  const n = cells.length;
  const sum = { 2: 10, 3: 9, 4: 12 }[n]; // sums where fading the first combination removes digits
  await page.keyboard.type(String(sum));
  await page.waitForTimeout(150);
  const combos = await page.evaluate(() => document.querySelectorAll('#puzzleCalculator .combination-container').length);
  add('typed sum shows combinations', combos > 1, `${sum} in ${n} cells: ${combos} combinations`);
  sel = await selected();
  add('selection still kept after typing', JSON.stringify(sel) === JSON.stringify(cells));

  // Tapping the size box: the site empties it for typing and the script leaves it empty.
  await tap('calculatorSizeInput');
  size = await sizeBox();
  // The site itself, in the keyboard layout on an iPhone or iPad, neither empties the box nor clears the selection
  // when a Calculator box is tapped (checked with no script loaded); the script must just leave that alone.
  if (siteKeepsAnyway) checks.push({ name: 'size box tapped: the site leaves it as it is here (iPhone/iPad, keyboard layout)', ok: true, info: true, detail: `box "${size.box}"` });
  else add('size box tapped: emptied for typing, not refilled', size.box === '' && size.calc === 0, `box "${size.box}"`);
  await page.keyboard.type(String(n));
  await page.waitForTimeout(100);
  sel = await selected();
  add('selection kept when tapping the size box', JSON.stringify(sel) === JSON.stringify(cells));

  // A size typed by the player is not overwritten by a later tap on the sum box.
  await select(cells.slice(0, n - 1));
  await tap('calculatorSumInput');
  size = await sizeBox();
  add('a typed size is left alone', size.box === String(n), `box "${size.box}" with ${n - 1} cells selected`);
  await page.keyboard.type(String(sum));
  await select(cells);

  // Together with combination-aware Fill: fade the first Calculator combination, press Fill, no reselecting.
  const want = await page.evaluate(() => {
    const list = DKS.puzzle._calculator._combinations._combinations.combinations;
    return [...new Set(list.slice(1).flatMap((c) => c.values))].sort((a, b) => a - b);
  });
  await page.locator('#puzzleCalculator .combination-container').first().click({ timeout: 3000 }).catch(() =>
    page.locator('#puzzleCalculator .combination-container').first().dispatchEvent('click'));
  sel = await selected();
  add('selection kept after fading a Calculator combination', JSON.stringify(sel) === JSON.stringify(cells));
  await page.evaluate(() => DKS.puzzle.handleButtonPress(DKS.Constants.NUMBER_PAD_BUTTON_FILL));
  const got = await page.evaluate((rc) => rc.map(([r, c]) => { const x = DKS.puzzle.board._cells[r][c]; return x.value ? [x.value] : x.pencilMarks.slice(); }), cells);
  add('Fill straight after uses the Calculator', got.every((g) => JSON.stringify([...g].sort((a, b) => a - b)) === JSON.stringify(want)),
    `want ${want.join('')}, got ${got.map((g) => g.join('')).join(' ')}`);
  await page.evaluate(() => DKS.puzzle.undo());

  // Switched off from the settings panel's route: the site clears the selection again.
  await page.evaluate(() => {
    const bus = document.getElementById('dksm-bus');
    bus.setAttribute('data-s-calculator-keeps-selection', JSON.stringify({ id: 'calculator-keeps-selection', values: { enabled: false }, n: 1 }));
  });
  await page.waitForTimeout(100);
  await select(cells);
  await tap('calculatorSumInput');
  sel = await selected();
  if (siteKeepsAnyway) checks.push({ name: 'switched off: the site keeps the selection here anyway (iPhone/iPad, keyboard layout)', ok: true, info: true, detail: `${sel.length} selected` });
  else add('switched off: the site clears the selection as before', sel.length === 0, `${sel.length} selected`);
  return checks;
}

function evaluate(t, before, after) {
  const checks = [];
  const add = (name, ok, detail = '') => checks.push({ name, ok, detail });
  const rotate = after.rotatePrompt && after.rotatePrompt.vis;
  // No bar where the site hides the board behind its "rotate to portrait" screen.
  const expectBar = TOUCH_LAYOUTS.has(t.layout) && !rotate;
  add('bar shown only on touch layouts', expectBar === !!(after.bar && after.bar.vis), after.bar ? `bar present${after.bar.vis ? '' : ' (hidden)'}, fit=${after.fitState}` : 'no bar');
  if (after.bar && after.bar.vis) {
    add('bar text fits on one line', after.barOverflow <= 1, after.barOverflow > 1 ? `clipped by ${after.barOverflow}px` : '');
    add('bar not covering the grid', overlap(after.bar, after.board) < 1, `${Math.round(overlap(after.bar, after.board))}px² overlap`);
    add('bar on screen', after.bar.y >= -1 && after.bar.right <= after.vw + 1);
  }
  if (!rotate && after.board && after.board.vis) {
    const newNumpadOverlap = overlap(after.board, after.numpad) - overlap(before.board, before.numpad);
    add('grid does not newly overlap number pad', newNumpadOverlap < 1, newNumpadOverlap >= 1 ? `${Math.round(newNumpadOverlap)}px² new overlap` : '');
    const wasOff = before.board && before.board.bottom > before.vh + 1;
    add('grid still fully on screen', !(after.board.bottom > after.vh + 1) || wasOff, `grid bottom ${Math.round(after.board.bottom)} / screen ${after.vh}`);
    if (after.numpad && after.numpad.vis && before.numpad && before.numpad.vis) {
      const wasOffPad = before.numpad.bottom > before.vh + 1;
      add('number pad still fully on screen', !(after.numpad.bottom > after.vh + 1) || wasOffPad, `pad bottom ${Math.round(after.numpad.bottom)} / screen ${after.vh}`);
    }
    if (before.board) {
      const shrink = before.board.w - after.board.w;
      checks.push({ name: 'grid size change', ok: true, info: true, detail: shrink ? `${Math.round(before.board.w)}→${Math.round(after.board.w)}px` : 'unchanged' });
    }
  }
  if (rotate) checks.push({ name: 'site shows "rotate to portrait"', ok: true, info: true, detail: '' });
  const expectedSignedIn = t.profile !== 'signed-out';
  add('profile signed-in state as expected', after.signedIn === expectedSignedIn, after.signedIn ? 'signed in' : 'signed out');
  return checks;
}

// Magnify: the close-up (Mag). Opens from Shortcuts' long-press menu (Touchscreen) or M; real taps and clicks
// find the right cell in the close-up (through the site's overlay); the pad or keys enter a digit there; the
// B, R/C and corner tabs move the view and grey at the edges; the map closes it; nothing outside the grid
// moves (ads included); the canvas is drawn sharper; Corner marks keep their size. Laptop/Desktop: M,
// Ctrl+arrows, Home/End/Page keys, arrow keys (the view follows), the wheel, and Escape one step at a time
// (Mag first, then Entry modes' corner mode).
async function runMagScenario(page, t) {
  const checks = [];
  const add = (name, ok, detail = '') => checks.push({ name, ok, detail });
  const touch = await page.evaluate(() => {
    if (DKS.puzzle.isSleeping()) DKS.puzzle.onDocumentVisible();
    return document.documentElement.classList.contains('touchscreen-layout');
  });
  const fingers = !!t.vp.mobile;
  const st = () => page.evaluate(() => {
    const el = DKS.puzzle.board._element[0];
    const lit = document.querySelectorAll('.dksm-mag-map .dksm-mag-lit').length;
    const m = /translate\(([-\d.]+)px, ([-\d.]+)px\) scale\(([\d.]+)\)/.exec(el.style.transform || '');
    if (!m || !document.documentElement.classList.contains('dksm-mag')) return { on: false, lit };
    const k = +m[3], cs = (el.clientWidth / DKS.Constants.PUZZLE_CANVAS_SIZE) * DKS.Constants.PUZZLE_BOARD_SIZE / DKS.puzzle.board.size;
    return { on: true, r0: Math.round(-m[2] / k / cs), c0: Math.round(-m[1] / k / cs), k: +k.toFixed(2), lit };
  });
  // Where a cell shows on screen now (its own element, zoomed or not), scrolled into view.
  const at = (r, c) => page.evaluate(([r, c]) => {
    const e = DKS.puzzle.board._cells[r][c].element[0];
    const rr = () => e.getBoundingClientRect();
    let q = rr();
    if (q.top < 0 || q.bottom > innerHeight) { window.scrollBy(0, q.top - innerHeight / 2); q = rr(); }
    return { x: q.left + q.width / 2, y: q.top + q.height / 2 };
  }, [r, c]);
  const tap = async (p) => { if (fingers) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y); await page.waitForTimeout(250); };
  const tapCell = async (r, c) => tap(await at(r, c));
  const sel = () => page.evaluate(() => DKS.puzzle.board.highlightedCells.map((x) => x.row + ',' + x.column).join(' '));
  const tapUi = async (cls) => {
    const p = await page.evaluate((cls) => { const e = document.querySelector('.' + cls); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, cls);
    if (p) await tap(p);
    return !!p;
  };
  const outside = () => page.evaluate(() => {
    const r = (e) => { if (!e) return null; const q = e.getBoundingClientRect(); return [q.left + scrollX, q.top + scrollY, q.width, q.height].map(Math.round).join(','); };
    const ads = [...document.querySelectorAll('[data-ads-enabled], [id*="BannerAd"], [id*="Advert"], .adsbygoogle')].map(r).join(' ');
    return { host: r(DKS.puzzle.board._element[0].parentElement), ads, pad: r(document.getElementById('numberPadButton5')), scroll: Math.round(scrollY) };
  });
  // A middle-box cell with no digit, to work in.
  const pick = await page.evaluate(() => {
    const b = DKS.puzzle.board;
    for (const [r, c] of [[4, 4], [4, 3], [3, 4], [5, 5], [3, 3], [5, 3], [3, 5], [4, 5], [5, 4]]) if (!b._cells[r][c].isValueFixed && !b._cells[r][c].value) return [r, c];
    return null;
  });
  if (!pick) { add('no empty cell in the middle box; not tested', true); return checks; }
  const [pr, pc] = pick;
  await tapCell(pr, pc);
  // A corner mark in the cell, to compare its size before and after.
  await page.evaluate(() => window.__dksmCornerMarks.toggle(2));
  const markSize = () => page.evaluate(([r, c]) => { const s = DKS.puzzle.board._cells[r][c].element[0].querySelector('.dksm-cm'); return s ? s.style.fontSize || getComputedStyle(s).fontSize : null; }, [pr, pc]);
  const mark0 = await markSize();
  const out0 = await outside();

  // ---- open ----
  let how = 'M';
  let tabSeen = null;
  if (fingers && touch) {
    const q = await at(pr, pc);
    await page.evaluate(async ({ x, y }) => {
      const canvas = DKS.puzzle.board._canvas;
      const t = () => [new Touch({ identifier: 7, target: canvas, clientX: x, clientY: y })];
      canvas.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: t(), targetTouches: t(), changedTouches: t() }));
      await new Promise((r) => setTimeout(r, 700));
      document.body.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: t() }));
      await new Promise((r) => setTimeout(r, 80));
    }, q);
    tabSeen = await page.evaluate(() => { const b = document.querySelector('#dksm-unit-popup [data-tab="mag"]'); return b ? b.textContent : null; });
    if (tabSeen) { how = 'long press, Mag'; await page.evaluate(() => document.querySelector('#dksm-unit-popup [data-tab="mag"]').click()); await page.waitForTimeout(250); }
    add('Touchscreen: the long-press menu has a Mag tab', tabSeen === 'Mag', String(tabSeen));
  }
  if (!tabSeen) { await page.keyboard.press('m'); await page.waitForTimeout(250); }
  const s1 = await st();
  const popGone = await page.evaluate(() => !document.getElementById('dksm-unit-popup'));
  add(`${how} opens Mag on the cell's box with a ring (rows and columns 3 to 7, about 1.8x), menu closed`, s1.on && s1.r0 === 2 && s1.c0 === 2 && s1.k > 1.6 && s1.k < 2 && popGone, JSON.stringify(s1));
  add('the map lights the 25 cells in view', s1.lit === 25, String(s1.lit));
  const sharp = await page.evaluate(() => DKS.puzzle.board._canvas.width / DKS.Constants.PUZZLE_CANVAS_SIZE);
  add('the grid is drawn 3x sharper', sharp === 3, String(sharp));
  const out1 = await outside();
  add('nothing outside the grid moves (its box, the ads, the number pad)', out1.host === out0.host && out1.ads === out0.ads && out1.pad === out0.pad, `${JSON.stringify(out0)} / ${JSON.stringify(out1)}`);
  const mark1 = await markSize();
  add('Corner marks keep their size in the close-up', !!mark0 && mark1 === mark0, `${mark0} / ${mark1}`);

  // ---- taps and entry ----
  await tapCell(5, 3);
  const a1 = await sel();
  await tapCell(6, 3);
  const a2 = await sel();
  add('real ' + (fingers ? 'taps' : 'clicks') + ' select the cell shown (one in the box, one in the ring)', a1 === '5,3' && a2 === '6,3', `${a1} | ${a2}`);
  await tapCell(pr, pc);
  // The number pad where it shows (Touchscreen), else the 4 key (Laptop/Desktop, and Touchscreen + keyboard).
  const padKey = await page.evaluate(() => { const e = document.getElementById('numberPadButton4'); if (!e) return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; });
  if (fingers && padKey) await tap(padKey);
  else { await page.keyboard.press('4'); await page.waitForTimeout(150); }
  const v = await page.evaluate(([r, c]) => DKS.puzzle.board._cells[r][c].value, [pr, pc]);
  add('a digit goes in the selected cell from the ' + (fingers && padKey ? 'number pad' : 'keyboard'), v === 4, String(v));
  await page.evaluate(() => DKS.puzzle.undo());

  // ---- tabs ----
  await tapUi('dksm-mag-b-right');
  const m1 = await st();
  const greyR = await page.evaluate(() => ['b-right', 'rc-right', 'b-ur', 'rc-dr'].map((k) => document.querySelector('.dksm-mag-' + k).classList.contains('dksm-mag-off')).join(''));
  await tapUi('dksm-mag-rc-left');
  const m2 = await st();
  await tapUi('dksm-mag-b-ul');
  const m3 = await st();
  await tapUi('dksm-mag-rc-dr');
  const m4 = await st();
  await tapUi('dksm-mag-rc-down');
  const m5 = await st();
  add('B > moves a box (stops at the edge, where the right-hand tabs grey); C < one column; B corner a box diagonally; RC corner one row and column; R v one row',
    m1.c0 === 4 && greyR === 'truetruetruetrue' && m2.c0 === 3 && m3.r0 === 0 && m3.c0 === 0 && m4.r0 === 1 && m4.c0 === 1 && m5.r0 === 2 && m5.c0 === 1,
    [m1, m2, m3, m4, m5].map((m) => m.r0 + ',' + m.c0).join(' ') + ' grey ' + greyR);
  // ---- the map closes ----
  await tapUi('dksm-mag-map');
  const m6 = await st();
  const out2 = await outside();
  const left = await page.evaluate(() => document.querySelectorAll('.dksm-mag-ui').length + (DKS.puzzle.board._element[0].style.transform ? 't' : ''));
  add('the map (✕) goes back to the whole grid, with nothing left over', !m6.on && left === '0' && out2.host === out0.host, `${JSON.stringify(m6)} ${left}`);
  await tapCell(5, 7);
  const a3 = await sel();
  add('after Mag, taps find cells on the whole grid again', a3 === '5,7', a3);

  // ---- Laptop/Desktop keys and wheel ----
  if (!fingers) {
    const key = async (k) => { await page.keyboard.press(k); await page.waitForTimeout(120); };
    await tapCell(1, 1);
    await key('m');
    const k1 = await st();
    await key('Control+ArrowRight');
    const k2 = await st();
    const cur2 = await page.evaluate(() => { const c = DKS.puzzle.board._currentCursor; return c.row + ',' + c.column; });
    await key('PageDown');
    const k3 = await st();
    await key('Control+Home');
    const k4 = await st();
    // 0.2.0: Ctrl+Shift+arrows move one row or column.
    await key('Control+Shift+ArrowLeft');
    const k4b = await st();
    await key('Control+Shift+ArrowRight');
    const k4c = await st();
    add('Ctrl+Shift+arrows move Mag one column (left, then back right)', k4b.c0 === k4.c0 - 1 && k4b.r0 === k4.r0 && k4c.c0 === k4.c0, `${k4.c0} → ${k4b.c0} → ${k4c.c0}`);
    add('M opens Mag at the cursor\'s box (top-left box: the view stops at the edge); Ctrl+→ a box (the cursor stays); Page Down a box down-right; Ctrl+Home one row and column up-left',
      k1.on && k1.r0 === 0 && k1.c0 === 0 && k2.c0 === 3 && cur2 === '1,1' && k3.r0 === 3 && k3.c0 === 4 && k4.r0 === 2 && k4.c0 === 3,
      [k1, k2, k3, k4].map((m) => m.r0 + ',' + m.c0).join(' ') + ' cursor ' + cur2);
    await tapCell(6, 4);
    await key('ArrowDown'); await key('ArrowDown');
    const k5 = await st();
    const cur5 = await page.evaluate(() => { const c = DKS.puzzle.board._currentCursor; return c.row + ',' + c.column; });
    add('arrow keys move the cursor as always, and the view slides to keep it in sight', cur5 === '8,4' && k5.r0 === 4 && k5.c0 === 3, `${cur5} view ${k5.r0},${k5.c0}`);
    const g = await at(6, 4);
    await page.mouse.move(g.x, g.y);
    await page.mouse.wheel(0, -120); await page.waitForTimeout(200);
    const w1 = await st();
    await page.keyboard.down('Shift'); await page.mouse.wheel(0, 120); await page.keyboard.up('Shift'); await page.waitForTimeout(200);
    const w2 = await st();
    add('the wheel moves a row; Shift+wheel a column', w1.r0 === 3 && w2.c0 === 4, `${w1.r0},${w1.c0} ${w2.r0},${w2.c0}`);
    const mode = () => page.evaluate(() => { const t = document.getElementById('dksm-cc-tab'); return t ? String(t.dataset.show).split('+')[0] : null; });
    await key('s');
    const md0 = await mode();
    await key('Escape');
    const e1 = await st(); const md1 = await mode();
    await key('Escape');
    const md2 = await mode();
    if (md0 === null) checks.push({ name: 'Escape order not tested: no Entry modes tab in this layout', ok: true, info: true });
    else add('Escape closes Mag and never changes the mode (corner mode stays; A goes back to numbers)',
      md0 === 'corners' && !e1.on && md1 === 'corners' && md2 === 'corners', `${md0} ${e1.on} ${md1} ${md2}`);
    if (md0 !== null) await key('a');
    await key('m'); await key('m');
    const e3 = await st();
    add('M again closes Mag', !e3.on, JSON.stringify(e3));
  }
  return checks;
}

// Cage clues, in puzzle 1832: R4C6-R4C7 (2 cells) and R4C3-R4C5 (3 cells) have no sum, R2C1-R3C1 has one.
async function runCluesScenario(page, t) {
  const checks = [];
  const add = (name, ok, detail = '') => checks.push({ name, ok: !!ok, detail: String(detail) });
  const wait = (ms = 120) => page.waitForTimeout(ms);
  const key = async (k) => { await page.keyboard.press(k); await wait(); };
  const info = await page.evaluate(() => {
    if (DKS.puzzle.isSleeping()) DKS.puzzle.onDocumentVisible();
    return { touch: document.documentElement.classList.contains('touchscreen-layout'), gt: DKS.puzzle.board._type === DKS.Constants.GREATER_THAN_KILLER_SUDOKU };
  });
  const sel = async (r, c) => { await page.evaluate(([r, c]) => { const b = DKS.puzzle.board; DKS.puzzle.focus(); b._moveCursor(b._cells[r - 1][c - 1]); }, [r, c]); await wait(60); };
  const at = (r, c) => page.evaluate(([r, c]) => { const o = __dksmCageClues.clueAt(DKS.puzzle.board._cells[r - 1][c - 1]); return o && o.text; }, [r, c]);
  const box = () => page.evaluate(() => !!document.getElementById('dksm-clue-box'));
  // The Combinations window as text: totals "9(4)", open ones with +, combinations, faded ones with -.
  const list = () => page.evaluate(() => [...DKS.puzzle._combinations._element[0].querySelectorAll('.dksm-clue-total, .combination-container')]
    .filter((x) => x.parentElement && !x.closest('[hidden]'))
    .map((x) => (x.classList.contains('dksm-clue-total') ? x.children[1].textContent + '(' + x.children[2].textContent + ')' + (x.classList.contains('dksm-clue-open') ? '+' : '')
      : x.textContent + (x.classList.contains('combination-disabled') ? '-' : ''))).join(' '));
  const focused = () => page.evaluate(() => { const a = document.activeElement; return a.classList.contains('dksm-clue-total') ? 'total ' + a.dataset.total : a.classList.contains('combination-container') ? a.textContent : a.tagName; });
  const outside = () => page.evaluate(() => {
    const r = (e) => { if (!e) return null; const q = e.getBoundingClientRect(); return [q.left + scrollX, q.top + scrollY, q.width, q.height].map(Math.round).join(','); };
    return [...document.querySelectorAll('[data-ads-enabled], [id*="BannerAd"], [id*="Advert"], .adsbygoogle, #numberPadButton5')].map(r).concat(r(DKS.puzzle.board._element[0])).join(' ');
  });
  const type = async (r, c, text) => { await sel(r, c); await key('='); await page.keyboard.type(text); await key('Enter'); };
  const sign = () => page.evaluate(() => { const a = document.getElementById('dksm-act-sign'); return a ? ['.dksm-sign-sym', '.dksm-sign-line'].map((q) => (a.querySelector(q) || {}).textContent).join(' / ') + (a.dataset.none ? ' (grey)' : '') : ''; });

  if (!info.gt) {
    await key('=');
    add('a killer puzzle: = does nothing and no clue shows', !(await box()) && !(await page.evaluate(() => document.getElementById('dksm-clue-tag'))));
    return checks;
  }
  const site0 = await page.evaluate(() => DKS.puzzle.board.getStateBase64());
  const out0 = await outside();

  // 1. = opens the box; a number.
  await sel(4, 4);
  await key('=');
  const where = await page.evaluate(() => {
    const e = document.getElementById('dksm-clue-box'), h = DKS.puzzle.board._element[0].parentElement.getBoundingClientRect(), r = e && e.getBoundingClientRect();
    return e && { text: e.textContent, field: document.activeElement.classList.contains('dksm-clue-field'), inside: r.left >= h.left - 1 && r.right <= h.right + 1 && r.top >= h.top - 1 };
  });
  add('= opens the clue box with the keyboard in it', where && where.field && !/guess/i.test(where.text), JSON.stringify(where));
  add('the box stays over the grid', where && where.inside, JSON.stringify(where));
  await page.keyboard.type('30'); await key('Enter');
  add('a total 3 cells can\'t have is refused, with the limits', (await box()) && /6\u201324/.test(await page.evaluate(() => document.querySelector('.dksm-clue-info').textContent)));
  await key('Escape');
  add('Esc closes the box and writes nothing', !(await box()) && (await at(4, 3)) === null);
  await type(4, 4, '16');
  add('saving a clue shows the green sign', (await sign()) === '= / Clue 16', await sign());
  add('a number shows in the cage\'s first cell', (await at(4, 3)) === '16' && !(await box()), await at(4, 3));
  add('a number lists its combinations with no totals', (await list()) === '169 178 259 268 349 358 367 457', await list());
  await key('ArrowLeft');
  add('the keyboard is back on the grid', (await page.evaluate(() => DKS.puzzle.board._currentCursor.column)) === 2);
  const drawn = (r, c) => page.evaluate(([r, c]) => {
    const b = DKS.puzzle.board, C = DKS.Constants, k = b._canvas.width / C.PUZZLE_CANVAS_SIZE;
    const d = b._ctx.getImageData(Math.round((C.PUZZLE_BORDER_SIZE + (c - 1) * b._cellSize + 4) * k), Math.round((C.PUZZLE_BORDER_SIZE + (r - 1) * b._cellSize + 4) * k), Math.round(55 * k), Math.round(22 * k)).data;
    let orange = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 150 && d[i] > 140 && d[i + 2] < 110 && d[i] - d[i + 2] > 60) orange++;
    return orange;
  }, [r, c]);
  add('the clue is drawn in orange on the grid, and nowhere else', (await drawn(4, 3)) > 15 && (await drawn(4, 6)) === 0 && (await drawn(2, 1)) === 0, `${await drawn(4, 3)} ${await drawn(4, 6)} ${await drawn(2, 1)}`);

  // 2. A cage with a sum takes none.
  await sel(2, 1); await key('=');
  add('a cage with a sum takes no clue', !(await box()));
  add('a sum\'s combinations are the site\'s own', (await list()) === '14 23', await list());

  // 3. A range, typed high to low.
  await type(4, 7, '11-7');
  add('a range shows, smallest first', (await at(4, 6)) === '7\u201311', await at(4, 6));
  const l0 = await list();
  add('Combinations: a row for each total', /^7\(3\)\+ 16 25 34 8\(3\).*9\(4\).*10\(4\).*11\(4\)/.test(l0), l0);

  // 4. Totals: click, Right and Left.
  const fits = await page.evaluate(() => document.querySelector('.dksm-clue-list').dataset.fits === '1');
  const press = (total) => page.evaluate((total) => document.querySelector(`.dksm-clue-total[data-total="${total}"]`).click(), total);
  if (!fits) {
    await press(9);
    add('opening a total folds the other', (await list()) === '7(3) 8(3) 9(4)+ 18 27 36 45 10(4) 11(4)', await list());
    await page.evaluate(() => { DKS.puzzle._isInFocus = false; document.querySelector('.dksm-clue-total[data-total="10"]').focus(); });
    await key('ArrowRight');
    add('Right opens a total', (await list()) === '7(3) 8(3) 9(4) 10(4)+ 19 28 37 46 11(4)', await list());
    await key('ArrowLeft');
    add('Left folds it', (await list()) === '7(3) 8(3) 9(4) 10(4) 11(4)' && (await focused()) === 'total 10', await list());
    await press(7);
  }
  // 5. From the grid by key: . then the arrows stop on totals and combinations; Enter fades; F fills.
  await sel(4, 7);
  await key('.');
  const f0 = await focused();
  await key('ArrowDown'); const f1 = await focused();
  await key('Enter'); await wait(150);
  const f2 = await list();
  add('. goes to the first total, Down to its first combination, Enter fades it', f0 === 'total 7' && f1 === '16' && /^7\(2 of 3\)\+ 16- 25 34/.test(f2), `${f0} / ${f1} / ${f2}`);
  await key('Escape');
  await key('Alt+6');
  const l6 = await list();
  add('Alt+6 fades in every total, folded ones too', /8\(2 of 3\)/.test(l6) && /9\(3 of 4\)/.test(l6) && /10\(3 of 4\)/.test(l6), l6);
  const combos = await page.evaluate(() => { const c = __dksmCageClues.combosFor(DKS.puzzle.board._cells[3][5].cage); return [c.length, c.filter((x) => x.isEnabled).length].join('/'); });
  add('the other scripts get every combination, with its fades', combos === '18/13', combos);
  const saved = await page.evaluate(() => JSON.stringify(Object.values(window.__dksmStore).find((s) => Object.keys(s).some((k) => k.startsWith('dksm.clues.puzzle.')))));
  add('the clue and its fades are saved', /"lo":7,"hi":11,"faded":\[[^\]]*"8:26"/.test(saved || ''), saved);

  // 6. The site's own saved game is as it was.
  add('the site\'s saved game is unchanged', (await page.evaluate(() => DKS.puzzle.board.getStateBase64())) === site0);

  // 7. Reset, Undo, Redo.
  await page.evaluate(() => DKS.puzzle.resetCombinations()); await wait();
  add('Reset brings every combination back', !/ of /.test(await list()), await list());
  await type(4, 7, '9');
  const c1 = await at(4, 6);
  await page.evaluate(() => DKS.puzzle.undo()); await wait();
  const c2 = await at(4, 6);
  await key('Shift+Backspace');
  const c3 = await at(4, 6);
  add('a change is one Undo step, and Redo puts it back', c1 === '9' && c2 === '7\u201311' && c3 === '9', `${c1} ${c2} ${c3}`);
  await page.evaluate(() => DKS.puzzle.undo()); await wait();

  // 7b. A note letter stays in the middle of the top edge beside a ?. It is the first noted cell of the grid, which
  // used to be placed beside the whole range.
  const letters = (r, c) => page.evaluate(([r, c]) => {
    const cell = DKS.puzzle.board._cells[r - 1][c - 1], el = cell.element[0], o = el.getBoundingClientRect();
    const box = (x) => { const q = x.getBoundingClientRect(); return [q.left - o.left, q.top - o.top, q.right - o.left, q.bottom - o.top]; };
    const ls = [...el.querySelectorAll('.dksm-gn-marks span')].map(box), ms = [...el.querySelectorAll('.dksm-cm')].map(box);
    const hit = ls.some((a) => ms.some((b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0.5 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1));
    const reach = (__dksmCageClues.clueAt(cell) || { reach: 0 }).reach * o.width;
    return { n: ls.length, marks: ms.length, off: ls.length ? Math.round(((ls[0][0] + ls[0][2]) / 2 - o.width / 2) * 10) / 10 : null, hit, onClue: ls.some((a) => a[0] < reach - 0.5) };
  }, [r, c]);
  const note = async (r, c) => { await sel(r, c); await key('n'); await wait(250); await page.keyboard.type('x'); await key('Control+Enter'); await wait(250); await key('Escape'); await wait(); };
  await note(4, 6);
  const t1 = await letters(4, 6);
  add('a note letter beside a ? stays in its usual spot', (await at(4, 6)) === '?' && t1.n === 1 && Math.abs(t1.off) < 0.6, JSON.stringify(t1));
  await note(4, 3);

  // 8. No room: a ? for a range, never for a number; the tag.
  const corner = async (r, c) => { await sel(r, c); for (const n of [1, 2, 4, 8]) await page.evaluate((n) => __dksmCornerMarks.toggle(n), n); await wait(200); };
  await corner(4, 3);
  add('a number stays a number beside corner marks', (await at(4, 3)) === '16', await at(4, 3));
  await corner(4, 6);
  add('a range with no room becomes ?', (await at(4, 6)) === '?', await at(4, 6));
  const t2 = await letters(4, 6), t3 = await letters(4, 3);
  add('with 4 corner marks the letter still doesn\'t move beside a ?, and beside 16 it moves clear of the clue and the marks',
    t2.marks === 4 && Math.abs(t2.off) < 0.6 && !t2.hit && !t2.onClue && t3.n === 1 && t3.marks === 4 && !t3.hit && !t3.onClue, JSON.stringify([t2, t3]));
  await sel(9, 9); await sel(4, 7);
  const tag = () => page.evaluate(() => {
    const e = document.getElementById('dksm-clue-tag'); if (!e) return null;
    const r = e.getBoundingClientRect(), h = DKS.puzzle.board._element[0].parentElement.getBoundingClientRect();
    return e.textContent + (r.left >= h.left && r.right <= h.right && r.top >= h.top && r.bottom <= h.bottom ? '' : ' outside');
  });
  const g1 = await tag();
  await wait(3200);
  const g2 = await tag();
  add('selecting a cell of the cage shows the range for 3 seconds, over the grid', g1 === '7\u201311' && g2 === null, `${g1} ${g2}`);
  if (!info.touch && !t.vp.mobile) {
    const p = await page.evaluate(() => { const r = DKS.puzzle.board._cells[3][5].element[0].getBoundingClientRect(); return [r.left + 12, r.top + 12]; });
    await page.mouse.move(p[0], p[1]); await wait();
    const h1 = await tag();
    await page.mouse.move(p[0], p[1] - 70); await wait();
    add('the mouse on the ? shows the range, and it goes with the mouse', h1 === '7\u201311' && (await tag()) === null, h1);
  }

  // 9. A long list scrolls inside the window, clear of the tabs, and the page stays.
  await type(4, 4, '15-21');
  const sc = await page.evaluate(() => {
    const e = document.querySelector('.dksm-clue-list'); if (!e || !e.clientHeight) return null;
    const y = scrollY; e.scrollTop = 9999;
    const last = [...e.querySelectorAll('.dksm-clue-total')].pop().getBoundingClientRect(), r = e.getBoundingClientRect();
    const tabs = [...document.querySelectorAll('#puzzleCombinations .controls-inner > *')].filter((x) => x !== e && x.getClientRects().length && getComputedStyle(x).position === 'absolute').map((x) => x.getBoundingClientRect().top);
    return { scrolls: e.scrollHeight > e.clientHeight, end: last.bottom <= r.bottom + 1, clear: tabs.every((t) => t >= r.bottom - 1), page: scrollY === y };
  });
  if (sc) add('a long list scrolls to its end, clear of the tabs', sc.scrolls && sc.end && sc.clear && sc.page, JSON.stringify(sc));
  else add('Combinations is folded away in this layout; scrolling not tested', true);

  // 10. The long-press menu's Clue tab (touch layouts).
  if (info.touch && t.vp.mobile) {
    const hold = async (r, c) => {
      await page.evaluate(([r, c]) => {
        const el = DKS.puzzle.board._cells[r - 1][c - 1].element[0], q = el.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2;
        const target = document.elementFromPoint(x, y) || el;
        const ev = (type) => { const e = new Event(type, { bubbles: true, cancelable: true }); const touch = { identifier: 1, clientX: x, clientY: y, pageX: x + scrollX, pageY: y + scrollY, target }; e.touches = type === 'touchend' ? [] : [touch]; e.changedTouches = [touch]; e.targetTouches = e.touches; target.dispatchEvent(e); };
        ev('touchstart'); setTimeout(() => ev('touchend'), 800);
      }, [r, c]);
      await wait(1100);
    };
    await hold(2, 1);
    const none = await page.evaluate(() => { const p = document.getElementById('dksm-unit-popup'); return [!!p, !!(p && p.querySelector('[data-tab="clue"]'))].join(); });
    add('no Clue tab on a cage with a sum', none === 'true,false', none);
    await key('Escape');
    await hold(4, 7);
    const ui = await page.evaluate(() => {
      const p = document.getElementById('dksm-unit-popup'), b = p && p.querySelector('[data-tab="clue"]');
      if (!b) return null;
      b.click();
      const tabs = [...p.querySelectorAll('.dksm-unit-tabs button')].map((x) => x.getBoundingClientRect()).sort((a, b) => a.left - b.left);
      return { overlap: tabs.some((r, i) => i && r.left < tabs[i - 1].right - 1), fit: p.getBoundingClientRect().right <= innerWidth && [...p.querySelectorAll('.dksm-unit-tab')].every((x) => x.scrollWidth <= x.clientWidth + 1) };
    });
    add('the Clue tab is in the long-press menu, and all the tabs fit', ui && !ui.overlap && ui.fit, JSON.stringify(ui));
    if (ui) {
      for (const k of ['8', '\u2013', '1', '0']) { await page.locator('.dksm-clue-entry button', { hasText: new RegExp('^' + k + '$') }).click(); }
      await page.locator('.dksm-clue-entry .dksm-pop-main').click(); await wait(250);
      const s = await page.evaluate(() => JSON.stringify(Object.values(window.__dksmStore)));
      add('the Clue tab shows the green sign too', (await sign()) === '= / Clue 8\u201310', await sign());
      add('its digits write the clue, and Save closes the menu', /"lo":8,"hi":10/.test(s) && !(await page.evaluate(() => document.getElementById('dksm-unit-popup'))));
    }
  }

  // 11. Settings: each checkbox, then off and on.
  const set = async (values) => { await page.evaluate((v) => document.dispatchEvent(new CustomEvent('dksm:set', { detail: JSON.stringify({ id: 'cage-clues', values: v }) })), values); await wait(); };
  await sel(4, 7);
  await set({ comboRange: false });
  const s1 = await list();
  await set({ comboRange: true, comboNumber: false });
  const s2 = await list();
  await type(4, 4, '16');
  const s3 = await list();
  await set({ comboNumber: true });
  const s4 = await list();
  add('each Combinations checkbox works on its own', s1 === '' && /^\d+\(/.test(s2) && s3 === '' && s4.startsWith('169'), [s1, s2, s3, s4].join(' | '));
  await set({ enabled: false });
  const o1 = [await at(4, 3), await list(), await drawn(4, 3)].join('|');
  await set({ enabled: true });
  add('off takes everything away, on brings it back', o1 === '||0' && (await at(4, 3)) === '16', o1);

  // 12. Signs: a clue removed, nothing to remove, a cage with a sum, and Shortcuts' signs switch.
  await sel(4, 4); await key('='); await key('c');
  const n1 = await sign(), gone = await at(4, 3);
  await key('='); await key('c');
  const n2 = await sign();
  await sel(2, 1); await key('=');
  const n3 = await sign(), n3box = await box();
  await page.evaluate(() => { document.getElementById('dksm-act-sign').remove(); document.documentElement.setAttribute('data-dksm-signs', 'off'); });
  await type(4, 4, '16');
  const n4 = await sign();
  await page.evaluate(() => document.documentElement.removeAttribute('data-dksm-signs'));
  add('signs: clue removed; grey for no clue and for a cage with a sum; none when signs are off',
    n1 === '= / Clue removed' && gone === null && n2 === '= / No clue (grey)' && n3 === '= / Has a sum (grey)' && !n3box && n4 === '' && (await at(4, 3)) === '16', [n1, gone, n2, n3, n3box, n4].join(' | '));

  // 13. House sums: a single-number clue counts in Innies and outies and in "Combined sum"; a range doesn't.
  // Row 4 is 21 (two cells, the third in R5C1), a 3-cell clue, a 2-cell clue and 3.
  const pick = async (cells) => {
    await page.evaluate((cells) => {
      const p = DKS.puzzle, b = p.board, l = cells.map(([r, c]) => b._cells[r - 1][c - 1]);
      b._removeHighlightFromHighlightedCells(); b._currentCursor = l[0]; b.highlightedCells = l; b._drawHighlightedCells();
      p.updateControlsBasedOnHighlightedCells(); p.focus();
    }, cells);
    await wait(150);
  };
  const row4 = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((c) => [4, c]), two = [3, 4, 5, 6, 7].map((c) => [4, c]);
  const sums = () => page.evaluate(() => {
    const e = DKS.puzzle._combinations._element[0], box = document.getElementById('dksm-innies'), site = e.querySelector('.combinations-sum-container');
    const orange = (x) => getComputedStyle(x).color === 'rgb(255, 179, 92)';
    const r = (x) => x.textContent.replace(/\s+/g, ' ').trim();
    return { innies: box ? r(box) : '', orange: box ? [...box.querySelectorAll('.dksm-innies-sum')].map(orange).join() : '', outlined: document.querySelectorAll('.dksm-innie, .dksm-outie').length,
      site: site ? r(site) : '', siteOrange: !!site && orange(site.firstElementChild.children[1]), warns: e.querySelectorAll('.dksm-clue-warn').length };
  });
  await type(4, 7, '7-11'); await pick(row4);
  const q1 = await sums();
  add('innies and outies: a range does not count, and the cage is named', /^The cage at R4C6 has no sum/.test(q1.innies) && !q1.outlined && !q1.warns, JSON.stringify(q1));
  await pick(two);
  const q2 = await sums();
  add('Combined sum: nothing with a range in it', q2.site === '', JSON.stringify(q2));
  await type(4, 7, '9'); await pick(row4);
  const q3 = await sums();
  add('innies and outies: single-number clues count (17, and R5C1 = 4), in orange, with one warning', /Innies \(2 cells\)17/.test(q3.innies) && /Outie R5C1= 4/.test(q3.innies) && q3.orange === 'true,true' && q3.outlined === 3 && q3.warns === 1 && /cage clues you entered/.test(q3.innies), JSON.stringify(q3));
  await pick(two);
  const q4 = await sums();
  add('Combined sum: 16 + 9 = 25 in orange, with the warning', /cages25This uses cage clues/.test(q4.site) && q4.siteOrange && q4.warns === 1, JSON.stringify(q4));
  await pick([[4, 1], [4, 2], [5, 1], [4, 8], [4, 9]]);
  const q5 = await sums();
  add('a sum with no clue in it is the site\'s own, unmarked', /cages24$/.test(q5.site) && !q5.siteOrange && !q5.warns, JSON.stringify(q5));
  await pick(two);
  await set({ houseSums: false });
  const q6 = await sums();
  await pick(row4);
  const q7 = await sums();
  await set({ houseSums: true });
  const q8 = await sums();
  add('the house sums checkbox turns both off and on', q6.site === '' && /^The cages at R4C3 and R4C6 have no sum/.test(q7.innies) && /17/.test(q8.innies), [q6.site, q7.innies, q8.innies].join(' | '));
  await page.evaluate(() => DKS.puzzle.undo()); await wait();
  const q9 = await sums();
  add('Undo of a clue updates the sums', /^The cage at R4C6 has no sum/.test(q9.innies), q9.innies);
  add('the site\'s own cage sums are untouched', (await page.evaluate(() => [3, 6].map((c) => DKS.puzzle.board._cells[3][c - 1].cage.sum).join())) === '0,0' && (await page.evaluate(() => DKS.puzzle.board.getStateBase64())).length === site0.length);

  // 14. Nothing else moved; Start Again clears the clues.
  add('the grid, the number pad and the adverts are where they were', (await outside()) === out0);
  await page.evaluate(() => DKS.puzzle.board.startAgain()); await wait();
  add('Start Again takes the clues off', (await at(4, 3)) === null && (await at(4, 6)) === null);
  return checks;
}

async function runTask(browser, t) {
  const id = [t.profile, t.engine, t.vp.name, t.layout, t.puzzle, t.dark ? 'dark' : 'light'].join('__');
  const ctxOpts = { viewport: { width: t.vp.w, height: t.vp.h }, hasTouch: t.vp.mobile };
  if (t.vp.mobile) {
    ctxOpts.userAgent = MOBILE_UA[t.engine];
    if (t.engine !== 'firefox') ctxOpts.isMobile = true; // Firefox in Playwright has no isMobile
  }
  if (t.profile !== 'signed-out' && !OFFLINE) ctxOpts.storageState = path.join(here, '.auth', t.profile + '.json');
  const ctx = await browser.newContext(ctxOpts);
  if (OFFLINE) {
    // Serve the site from the recording; anything else (ads, analytics, unrecorded calls) fails fast.
    // Phone sizes only: a tablet tells the site it is a tablet, not a phone, so it gets no rotate screen.
    const phoneHar = t.vp.mobile && t.vp.name.startsWith('phone') && fs.existsSync(harFile(t.profile, true));
    await ctx.routeFromHAR(harFile(t.profile, phoneHar), { url: KEEP_URL, notFound: 'abort' });
    await ctx.route((u) => !KEEP_URL.test(u.href), (r) => r.abort());
  }
  // Pretend the cookie banner was already accepted, so it doesn't cover the controls.
  await ctx.addInitScript(() => { try { document.cookie = 'cookieconsent_status=dismiss; path=/'; } catch (e) {} });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => { if (/dksm|DKS Scripts/i.test(String(e.stack || e))) errors.push(String(e.message)); });
  const result = { id, ...t, vp: t.vp.name, checks: [], errors };
  try {
    const url = `${BASE}${LAYOUTS[t.layout]}/puzzle/${PUZZLES[t.puzzle]}`;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => window.DKS && window.DKS.puzzle, null, { timeout: 30000, polling: 250 });
    await page.bringToFront().catch(() => {});
    await page.locator('#cookieConsentBanner button').click({ timeout: 1000 }).catch(() => {});
    if (t.dark) {
      // Dark mode only inside this test page: never saved to the account.
      await page.evaluate(() => {
        const get = DKS.preferences.get.bind(DKS.preferences);
        DKS.preferences.get = (k) => (k === 'DarkMode' ? true : get(k));
        DKS.applyDarkModeSetting();
      });
    }
    await page.waitForTimeout(2000);
    const before = await page.evaluate(measure);
    await page.evaluate(injected);
    let after;
    // The Fill and button tests type into the grid. Signed in on the live site that would change the account's
    // saved game (and a broken script could count a hint), so they run only offline or signed out.
    const touchesAccount = !OFFLINE && t.profile !== 'signed-out';
    // On a phone held sideways the site's touch layouts may hide the puzzle behind "Rotate your phone to
    // portrait to play" (a mark on newer pages). Nothing can be played there, so the grid tests stop.
    const rotateScreen = await page.evaluate(() => {
      const e = document.querySelector('.puzzle-portrait-prompt');
      return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0;
    });
    if ((IS_BUTTONS || IS_FILL || IS_CALC || IS_KEYS || IS_LPM || IS_SNAP || IS_PEERS || IS_INNIES || IS_NOTES || IS_ADVCALC || IS_PLOCK || IS_COLOURS || IS_CORNERS || IS_ENTRY || IS_MAG || IS_CLUES) && rotateScreen) {
      after = await page.evaluate(measure);
      result.checks = [{ name: 'site shows "rotate to portrait"; grid checks not run', ok: true, info: true },
        { name: 'profile signed-in state as expected', ok: after.signedIn === (t.profile !== 'signed-out'), detail: after.signedIn ? 'signed in' : 'signed out' }];
    } else if ((IS_BUTTONS || IS_FILL || IS_CALC || IS_KEYS || IS_LPM || IS_SNAP || IS_PEERS || IS_INNIES || IS_NOTES || IS_ADVCALC || IS_PLOCK || IS_COLOURS || IS_CORNERS || IS_ENTRY || IS_MAG || IS_CLUES) && touchesAccount) {
      after = await page.evaluate(measure);
      result.checks = [{ name: 'interactive checks skipped: live and signed in (would change the saved game)', ok: true, info: true },
        { name: 'profile signed-in state as expected', ok: after.signedIn, detail: after.signedIn ? 'signed in' : 'signed out' }];
    } else if (IS_MAG) {
      await page.waitForFunction(() => DKS.Board.prototype._getCellFromPosition.__dksmMag && window.__dksmCornerMarks && window.__dksmCornerMarks.ready(), null, { timeout: 10000 });
      result.checks = await runMagScenario(page, t);
      after = await page.evaluate(measure);
      result.checks.push({ name: 'profile signed-in state as expected', ok: after.signedIn === (t.profile !== 'signed-out'), detail: after.signedIn ? 'signed in' : 'signed out' });
    } else if (IS_CLUES) {
      await page.waitForFunction(() => window.__dksmCageClues && window.__dksmCornerMarks && window.__dksmCornerMarks.ready(), null, { timeout: 10000 });
      await page.waitForTimeout(400);
      result.checks = await runCluesScenario(page, t);
      after = await page.evaluate(measure);
      result.checks.push({ name: 'profile signed-in state as expected', ok: after.signedIn === (t.profile !== 'signed-out'), detail: after.signedIn ? 'signed in' : 'signed out' });
    } else if (IS_CORNERS || IS_ENTRY) {
      await page.waitForFunction((both) => window.__dksmCornerMarks && window.__dksmCornerMarks.ready() && (!both || (window.__dksmCellColours && window.__dksmCellColours.ready())) && window.__dksmEntryModes, IS_ENTRY, { timeout: 10000 });
      result.checks = await runCornersScenario(page, t);
      after = await page.evaluate(measure);
      result.checks.push({ name: 'profile signed-in state as expected', ok: after.signedIn === (t.profile !== 'signed-out'), detail: after.signedIn ? 'signed in' : 'signed out' });
    } else if (IS_COLOURS) {
      await page.waitForFunction(() => DKS.Cell.prototype.render.__dksmCellColours, null, { timeout: 10000 });
      result.checks = await runColoursScenario(page, t);
      after = await page.evaluate(measure);
      result.checks.push({ name: 'profile signed-in state as expected', ok: after.signedIn === (t.profile !== 'signed-out'), detail: after.signedIn ? 'signed in' : 'signed out' });
    } else if (IS_PLOCK) {
      await page.waitForFunction(() => DKS.Cell.prototype.toggleValue.__dksmPLock, null, { timeout: 10000 });
      result.checks = await runPLockScenario(page, t);
      after = await page.evaluate(measure);
      result.checks.push({ name: 'profile signed-in state as expected', ok: after.signedIn === (t.profile !== 'signed-out'), detail: after.signedIn ? 'signed in' : 'signed out' });
    } else if (IS_ADVCALC) {
      await page.waitForFunction(() => DKS.Puzzle.prototype.updateControlsBasedOnHighlightedCells.__dksmAdvCalc, null, { timeout: 10000 });
      result.checks = await runAdvCalcScenario(page, t);
      after = await page.evaluate(measure);
      result.checks.push({ name: 'profile signed-in state as expected', ok: after.signedIn === (t.profile !== 'signed-out'), detail: after.signedIn ? 'signed in' : 'signed out' });
    } else if (IS_NOTES) {
      await page.waitForFunction(() => DKS.Cell.prototype.render.__dksmNotes, null, { timeout: 10000 });
      result.checks = await runNotesScenario(page, t);
      after = await page.evaluate(measure);
      result.checks.push({ name: 'profile signed-in state as expected', ok: after.signedIn === (t.profile !== 'signed-out'), detail: after.signedIn ? 'signed in' : 'signed out' });
    } else if (IS_INNIES) {
      await page.waitForFunction(() => DKS.CombinationsList.prototype._render.__dksmInnies, null, { timeout: 10000 });
      result.checks = await runInniesScenario(page, t);
      after = await page.evaluate(measure);
      result.checks.push({ name: 'profile signed-in state as expected', ok: after.signedIn === (t.profile !== 'signed-out'), detail: after.signedIn ? 'signed in' : 'signed out' });
    } else if (IS_PEERS) {
      await page.waitForFunction(() => DKS.Cell.prototype.render.__dksmPeers, null, { timeout: 10000 });
      result.checks = await runPeersScenario(page, t);
      after = await page.evaluate(measure);
      result.checks.push({ name: 'profile signed-in state as expected', ok: after.signedIn === (t.profile !== 'signed-out'), detail: after.signedIn ? 'signed in' : 'signed out' });
    } else if (IS_SNAP) {
      await page.waitForFunction(() => document.querySelector('.dksm-snap-button, .dksm-snap-item') || (window.__dksmMenu || []).some((m) => m.label === 'Snapshots…'), null, { timeout: 10000 });
      await page.waitForTimeout(500);
      result.checks = await runSnapshotsScenario(page, t);
      after = await page.evaluate(measure);
      result.checks.push({ name: 'profile signed-in state as expected', ok: after.signedIn === (t.profile !== 'signed-out'), detail: after.signedIn ? 'signed in' : 'signed out' });
    } else if (IS_KEYS || IS_LPM) {
      await page.waitForFunction(() => DKS.Puzzle.prototype.undo.__dksmShortcuts, null, { timeout: 10000 });
      result.checks = await runShortcutsScenario(page, t);
      after = await page.evaluate(measure);
      result.checks.push({ name: 'profile signed-in state as expected', ok: after.signedIn === (t.profile !== 'signed-out'), detail: after.signedIn ? 'signed in' : 'signed out' });
    } else if (IS_CALC) {
      await page.waitForFunction(() => DKS.Board.prototype.clearHighlightedCells.__dksmCalcKeep, null, { timeout: 10000 });
      result.checks = await runCalcScenario(page, t);
      after = await page.evaluate(measure);
      result.checks.push({ name: 'profile signed-in state as expected', ok: after.signedIn === (t.profile !== 'signed-out'), detail: after.signedIn ? 'signed in' : 'signed out' });
    } else if (IS_SITEFIX) {
      // Site fixes 0.1.0: the Calculator's boxes step by 1 (the site sets 0.1); switched off, the site's step is back.
      await page.waitForTimeout(500);
      const steps = () => page.evaluate(() => ['calculatorSumInput', 'calculatorSizeInput'].map((i) => { const e = document.getElementById(i); return e ? e.getAttribute('step') : 'none'; }).join(','));
      const fixed = await steps();
      let bumped = null;
      if (!t.vp.mobile) {
        await page.evaluate(() => { const e = document.getElementById('calculatorSumInput'); e.value = '8'; e.focus(); });
        await page.keyboard.press('ArrowUp');
        bumped = await page.evaluate(() => document.getElementById('calculatorSumInput').value);
        await page.evaluate(() => { const e = document.getElementById('calculatorSumInput'); e.value = ''; e.blur(); });
      }
      await page.evaluate(() => document.getElementById('dksm-bus').setAttribute('data-s-site-fixes', JSON.stringify({ id: 'site-fixes', values: { calcStep: false }, n: 1 })));
      await page.waitForTimeout(200);
      const off = await steps();
      result.checks = [
        { name: 'Calculator boxes step by 1' + (bumped === null ? '' : ' (up arrow on 8 gives 9)'), ok: fixed === '1,1' && (bumped === null || bumped === '9'), detail: `steps ${fixed}, after up arrow ${bumped}` },
        { name: 'switched off, the site\'s own step is back', ok: off !== '1,1' && !/none/.test(off), detail: off },
      ];
      after = await page.evaluate(measure);
      result.checks.push({ name: 'profile signed-in state as expected', ok: after.signedIn === (t.profile !== 'signed-out'), detail: after.signedIn ? 'signed in' : 'signed out' });
    } else if (IS_HUB) {
      await page.waitForTimeout(1500);
      result.checks = await runHubScenario(page, t);
      after = await page.evaluate(measure);
      result.checks.push({ name: 'profile signed-in state as expected', ok: after.signedIn === (t.profile !== 'signed-out'), detail: after.signedIn ? 'signed in' : 'signed out' });
    } else if (IS_BUTTONS) {
      await page.waitForFunction(() => DKS.Puzzle.prototype.hint.__dksmButtons, null, { timeout: 10000 });
      result.checks = await runButtonsScenario(page, t);
      after = await page.evaluate(measure);
      if (before.board && after.board) result.checks.push({ name: 'grid not moved or resized', ok: Math.abs(before.board.y - after.board.y) < 1 && Math.abs(before.board.w - after.board.w) < 1 });
      result.checks.push({ name: 'profile signed-in state as expected', ok: after.signedIn === (t.profile !== 'signed-out'), detail: after.signedIn ? 'signed in' : 'signed out' });
    } else if (IS_FILL) {
      await page.waitForFunction(() => DKS.Cell.prototype.toggleValue.__dksmComboFill, null, { timeout: 10000 });
      result.checks = await runFillScenario(page, t);
      after = await page.evaluate(measure);
      result.checks.push({ name: 'profile signed-in state as expected', ok: after.signedIn === (t.profile !== 'signed-out'), detail: after.signedIn ? 'signed in' : 'signed out' });
    } else if (IS_BORDER) {
      await page.waitForTimeout(1500);
      after = await page.evaluate(measure);
      // Simulate leaving and returning to the tab: the border must be redrawn.
      const redrawn = await page.evaluate(async () => {
        const e = document.getElementById('dksm-signed-out-border');
        if (!e) return null;
        e.remove();
        document.dispatchEvent(new Event('visibilitychange'));
        await new Promise((r) => setTimeout(r, 100));
        return !!document.getElementById('dksm-signed-out-border');
      });
      result.checks = evaluateBorder(t, before, after, { redrawn });
      // Signed in: the green border goes when its setting is switched off (the orange one never does).
      if (after.signedIn) {
        await page.evaluate(() => document.getElementById('dksm-bus').setAttribute('data-s-signed-out-border', JSON.stringify({ id: 'signed-out-border', values: { signedIn: false } })));
        await page.waitForTimeout(150);
        const gone = await page.evaluate(() => !document.getElementById('dksm-signed-out-border'));
        result.checks.push({ name: 'green border switched off: no border while signed in', ok: gone });
      }
      // Every other page of the site too (here a page built from the puzzle page's own menu and Sign in / Sign out link, without DKS).
      // The site's menu and its Sign in / Sign out link, as every page of the site has them.
      const navHtml = await page.evaluate(() => {
        const n = document.querySelector('#nav');
        const a = document.querySelector('a[href$="/account/sign_in"], a[href$="/account/sign_out"]');
        return (n ? n.outerHTML : '') + (a && !(n && n.contains(a)) ? a.outerHTML : '');
      });
      const homeUrl = new URL('/dksm-test-home', page.url()).href;
      await page.route(homeUrl, (r) => r.fulfill({ contentType: 'text/html', body: `<!DOCTYPE html><html><head><title>Home</title></head><body>${navHtml}<p>Home page</p></body></html>` }));
      await page.goto(homeUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.evaluate(shim(userscript));
      await page.waitForTimeout(5600); // no DKS here: the script waits ~5s for it, then reads the menu's Sign in / Sign out link
      const home = await page.evaluate(() => { const e = document.getElementById('dksm-signed-out-border'); return e ? { color: getComputedStyle(e).borderTopColor, state: e.dataset.state } : { title: document.title, links: [...document.querySelectorAll('a[href*="account/sign"]')].map((a) => a.getAttribute('href')).join(' '), bus: !!document.getElementById('dksm-bus') }; });
      const homeWant = after.signedIn ? 'rgb(34, 120, 50)' : 'rgb(255, 79, 31)';
      result.checks.push({ name: 'other pages: the same border (' + (after.signedIn ? 'green, signed in' : 'orange, signed out') + ')', ok: !!home && home.color === homeWant, detail: JSON.stringify(home) });
    } else {
      // Wait for the script to finish fitting the bar (or a short grace period when no bar is expected).
      if (TOUCH_LAYOUTS.has(t.layout)) {
        await page.waitForSelector('#dksm-info-bar[data-fit]', { state: 'attached', timeout: 10000 }).catch(() => {});
      }
      await page.waitForTimeout(4000); // let late ads / site re-layouts land, and the script react
      await page.waitForSelector('#dksm-info-bar[data-fit]', { state: 'attached', timeout: 5000 }).catch(() => {});
      after = await page.evaluate(measure);
      result.checks = evaluate(t, before, after);
    }
    result.before = before;
    result.after = after;
    const shot = path.join(t.profile, t.engine, `${t.vp.name}__${t.layout}__${t.puzzle}${t.dark ? '__dark' : ''}.png`);
    fs.mkdirSync(path.join(outDir, path.dirname(shot)), { recursive: true });
    try {
      await page.screenshot({ path: path.join(outDir, shot), timeout: 30000, animations: 'disabled' });
      result.shot = shot.split(path.sep).join('/');
    } catch (e) {
      // A screenshot can stall (WebKit with live ads); the layout checks above still count.
      result.checks.push({ name: 'screenshot unavailable', ok: true, info: true, detail: String(e.message).split(/\r?\n/)[0] });
    }
  } catch (e) {
    result.checks.push({ name: 'page loaded and script ran', ok: false, detail: String(e.message).split('\n')[0] });
  }
  if (errors.length) result.checks.push({ name: 'no script errors', ok: false, detail: errors.join('; ') });
  result.ok = result.checks.every((c) => c.ok);
  await ctx.close();
  return result;
}

// ---- run: a small worker pool per engine (WebKit on Windows starves under heavy parallel load) ----
// A browser Playwright can't find is skipped with a warning (the cloud may not be able to download it).
const browsers = {};
const skipped = [];
const FALLBACK_CHROMIUM = '/opt/pw-browsers/chromium';
for (const e of [...engines]) {
  const tries = [{}];
  if (e === 'chromium') {
    if (process.env.DKS_CHROMIUM_PATH) tries.unshift({ executablePath: process.env.DKS_CHROMIUM_PATH });
    else if (fs.existsSync(FALLBACK_CHROMIUM)) tries.push({ executablePath: FALLBACK_CHROMIUM });
  }
  for (const o of tries) {
    try { browsers[e] = await ENGINES[e].launch(o); break; } catch (err) {
      if (o === tries[tries.length - 1]) console.error(`${e}: can't launch (${String(err.message).split('\n')[0]}); skipping it. Try: npx playwright install ${e}`);
    }
  }
  if (!browsers[e]) { skipped.push(e); engines.splice(engines.indexOf(e), 1); }
}
if (!engines.length) { console.error('No browser could be launched.'); process.exit(1); }
const tasksToRun = tasks.filter((t) => engines.includes(t.engine));
console.log(`${MODE} test, ${OFFLINE ? 'offline' : 'live'}: ${tasksToRun.length} runs on ${engines.join(', ')}${skipped.length ? ` (skipped: ${skipped.join(', ')})` : ''}`);
const results = [];
let done = 0;
const POOLS = { chromium: 3, firefox: 2, webkit: 1 }; // WebKit throttles timers in background pages
const started = Date.now();
// WebKit on Windows starves when the other engines load the CPU: its page timers drop to ~1/s and frames to
// ~1/s, so userscripts look stuck. Run Chromium and Firefox together, then WebKit on its own.
const waves = [engines.filter((e) => e !== 'webkit'), engines.filter((e) => e === 'webkit')].filter((w) => w.length);
for (const wave of waves) await Promise.all(wave.map(async (engine) => {
  const queue = tasksToRun.filter((t) => t.engine === engine);
  await Promise.all(Array.from({ length: Number(opt('workers') || POOLS[engine]) }, async () => {
    while (queue.length) {
      const t = queue.shift();
      const r = await runTask(browsers[engine], t);
      results.push(r);
      done++;
      if (!r.ok || done % 20 === 0) {
        process.stdout.write(`[${done}/${tasksToRun.length}] ${r.ok ? 'ok  ' : 'FAIL'} ${r.id}${r.ok ? '' : ' :: ' + r.checks.filter((c) => !c.ok).map((c) => c.name + (c.detail ? ' (' + c.detail + ')' : '')).join('; ')}
`);
      }
    }
  }));
}));
for (const b of Object.values(browsers)) await b.close();

results.sort((a, b) => a.id.localeCompare(b.id));
fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(results, null, 2));

// ---- HTML report ----
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fails = results.filter((r) => !r.ok);
const cards = results.map((r) => `
  <figure class="${r.ok ? 'ok' : 'fail'}" data-profile="${r.profile}" data-engine="${r.engine}" data-ok="${r.ok}">
    ${r.shot ? `<a href="${esc(r.shot)}" target="_blank"><img loading="lazy" src="${esc(r.shot)}"></a>` : '<div class="noshot">no screenshot</div>'}
    <figcaption>
      <b>${r.ok ? '✓' : '✗'} ${esc(r.engine)} · ${esc(r.vp)}</b><br>
      ${esc(r.layout)} · ${esc(r.puzzle)}${r.dark ? ' · dark' : ''} · ${esc(r.profile)}${r.after && r.after.adsEnabled != null ? ' · ads ' + esc(r.after.adsEnabled) : ''}
      <ul>${r.checks.map((c) => `<li class="${c.info ? 'info' : c.ok ? 'pass' : 'bad'}">${esc(c.name)}${c.detail ? ': ' + esc(c.detail) : ''}</li>`).join('')}</ul>
    </figcaption>
  </figure>`).join('');
fs.writeFileSync(path.join(outDir, 'report.html'), `<!DOCTYPE html><html><head><meta charset="utf-8"><title>DKS Scripts test report</title>
<style>
 body{font:14px system-ui,sans-serif;margin:16px;background:#f4f5f7;color:#222}
 h1{margin:0 0 4px} .sum{margin:0 0 12px}
 .bar{position:sticky;top:0;background:#f4f5f7;padding:8px 0;z-index:1}
 .bar button{margin-right:6px}
 .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}
 figure{margin:0;background:#fff;border-radius:8px;padding:8px;border:2px solid #cfd8dc}
 figure.fail{border-color:#e53935}
 img{width:100%;height:220px;object-fit:contain;background:#ddd;border-radius:4px}
 ul{margin:4px 0 0;padding-left:16px;font-size:12px} li.bad{color:#c62828;font-weight:600} li.pass{color:#2e7d32} li.info{color:#666}
 .noshot{height:220px;display:grid;place-items:center;background:#eee}
</style></head><body>
<div class="bar"><h1>DKS Scripts test report</h1>
<p class="sum">${esc(path.basename(scriptFile))} · ${MODE} test · ${OFFLINE ? 'offline (recorded pages, no ads)' : 'live site'} · ${results.length} runs · <b>${fails.length} failed</b>${skipped.length ? ` · <b>skipped: ${esc(skipped.join(', '))}</b>` : ''} · ${new Date().toLocaleString()} · ${Math.round((Date.now() - started) / 1000)}s</p>
<button onclick="f(r=>true)">All</button><button onclick="f(r=>r.dataset.ok==='false')">Failures only</button>
${profiles.map((p) => `<button onclick="f(r=>r.dataset.profile==='${p}')">${p}</button>`).join('')}
${engines.map((e) => `<button onclick="f(r=>r.dataset.engine==='${e}')">${e}</button>`).join('')}
</div>
<div class="grid">${cards}</div>
<script>function f(p){document.querySelectorAll('figure').forEach(x=>x.style.display=p(x)?'':'none')}</script>
</body></html>`);

console.log(`\n${MODE} test, ${OFFLINE ? 'offline' : 'live'}: ${results.length} runs, ${fails.length} failed, ${Math.round((Date.now() - started) / 1000)}s${skipped.length ? `; SKIPPED ${skipped.join(', ')} (not installed)` : ''}`);
console.log('Report: ' + path.join(outDir, 'report.html'));
process.exitCode = fails.length ? 1 : 0;
