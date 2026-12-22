// ==UserScript==
// @name         DKS Scripts: Mobile puzzle info bar
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.4.6
// @description  On the touchscreen layout of Daily Killer Sudoku, show the puzzle number, date, difficulty, average solving time and play stats in a slim bar above the grid.
// @author       KillerFun
// @copyright    2026, Clark Burbidge (KillerFun)
// @license      GPL-3.0-only; https://www.gnu.org/licenses/gpl-3.0.html
// @match        https://www.dailykillersudoku.com/*
// @match        https://dailykillersudoku.com/*
// @updateURL    https://gist.github.com/clarkburbidge/2df6ec73fdebf04153574560f85188d7/raw/dks-mobile-info-bar.user.js
// @downloadURL  https://gist.github.com/clarkburbidge/2df6ec73fdebf04153574560f85188d7/raw/dks-mobile-info-bar.user.js
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==

// ============================================================================================
// WHAT THIS SCRIPT DOES
// On the Touchscreen layout, adds a slim bar above the grid with the puzzle number, difficulty, date,
// average solving time and the puzzle's play counts (attempted, solved, solved without hints). The site
// already has this information on the page but hides it on Touchscreen. The date and the counts are
// settings. The script makes room for the bar by moving the grid down a little, or shrinking it slightly
// on small screens; it never hides or covers the site's ads.
//
// WHAT IT TOUCHES (a summary for anyone checking the code before installing)
// - Network: none. It never sends or fetches anything.
// - Storage: one Tampermonkey value, 'dksm.infoBar', holding its three on/off settings.
// - The page: the bar itself, one style, and a few classes and sizes that move or shrink the grid to
//   fit it. It also uses the hidden #dksm-bus element that the DKS Scripts settings panel shares.
// - The site: it reads the puzzle's details from the page (the hidden info block and the page's
//   description) and asks the site to redraw the grid after a change. It watches the size of the grid,
//   the buttons and the ad area only to keep the bar fitting; it never changes the ad.
// - It never touches the puzzle or your account.
// ============================================================================================

(function () {
  'use strict';

  // The site's own JS objects (DKS) live on the page window; Tampermonkey may sandbox `window`.
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  // Puzzle pages only. Elsewhere the script just answers the settings panel, so a new install shows there too.
  const ON_PUZZLE = /^\/(?:[mkd]\/)?puzzle\//.test(location.pathname);

  // The bar's id, the one storage key this script uses, and its settings when nothing is saved yet:
  // enabled = the bar on/off; showDate and showStats = show the date and the play counts.
  const BAR_ID = 'dksm-info-bar';
  const SETTINGS_KEY = 'dksm.infoBar';
  const DEFAULTS = { enabled: true, showDate: true, showStats: true };

  // ---- settings: saved in Tampermonkey's storage for this script only ----
  function loadSettings() {
    try {
      const saved = typeof GM_getValue === 'function' ? GM_getValue(SETTINGS_KEY, {}) : {};
      return Object.assign({}, DEFAULTS, saved || {});
    } catch (e) {
      return Object.assign({}, DEFAULTS);
    }
  }
  // Save the settings. A failure is ignored: the script keeps working with what it has.
  function saveSettings(s) {
    try { if (typeof GM_setValue === 'function') GM_setValue(SETTINGS_KEY, s); } catch (e) { /* ignore */ }
  }
  let settings = loadSettings();

  // Only the touchscreen layout hides the info; the desktop layout already shows it.
  const isTouchLayout = () => document.documentElement.classList.contains('touchscreen-layout');

  // ---- data: read only, from the page ----
  // ---- data ----
  const text = (sel) => {
    const el = document.querySelector(sel);
    return el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
  };
  // A number written the local way, e.g. 5,795.
  const fmt = (n) => (Number.isFinite(n) ? n.toLocaleString() : '');

  // Collect the puzzle number, difficulty, date, average time and play counts the page already has.
  function readInfo() {
    const dks = W.DKS && W.DKS.puzzle;
    let id = '';
    let difficulty = '';
    try { if (dks && typeof dks.id === 'function') id = String(dks.id()); } catch (e) { /* ignore */ }
    try { if (dks && typeof dks.difficulty === 'function') difficulty = String(dks.difficulty()); } catch (e) { /* ignore */ }
    if (!id) id = text('.puzzle .info .puzzle-number');
    if (!difficulty) difficulty = text('.puzzle .info .puzzle-info-difficulty');

    const date = [text('.puzzle .info .date .day'), text('.puzzle .info .date .short-month'), text('.puzzle .info .date .year')]
      .filter(Boolean).join(' ');

    // "Difficulty 1/10, average solving time 19 minutes."
    let avg = '';
    let m = null;
    for (const meta of document.querySelectorAll('meta[property="og:description"], meta[name="description"]')) {
      m = /average solving time\s+([^.,]+)/i.exec(meta.getAttribute('content') || '');
      if (m) break;
    }
    // "19 minutes" -> "19m", "1 hour 5 minutes" -> "1h 5m"
    if (m) avg = m[1].trim().replace(/\s*hours?\b/gi, 'h').replace(/\s*minutes?\b/gi, 'm').replace(/\s*and\s*/gi, ' ').replace(/\s+/g, ' ');

    // Play stats: each <li> has a title like "Solved 5795 times".
    const stats = [];
    document.querySelectorAll('.puzzle .info .puzzle-stats li').forEach((li) => {
      const title = li.getAttribute('title') || li.getAttribute('data-original-title') || '';
      const num = parseInt((title.match(/[\d,]+/) || [''])[0].replace(/,/g, ''), 10);
      if (!Number.isFinite(num)) return;
      let icon = '•';
      if (/without using hints/i.test(title)) icon = '★';
      else if (/^solved/i.test(title)) icon = '✓';
      else if (/^attempted/i.test(title)) icon = '◎';
      stats.push({ icon, num, title });
    });

    return { id, difficulty, date, avg, stats };
  }

  // ---- UI ----
  const BAR_H = 22;

  // Add the bar's style once, in the site's light or dark look.
  function injectStyle() {
    if (document.getElementById(BAR_ID + '-style')) return;
    const style = document.createElement('style');
    style.id = BAR_ID + '-style';
    style.textContent = `
      #${BAR_ID} {
        position: absolute; z-index: 5; box-sizing: border-box; height: ${BAR_H}px;
        top: -${BAR_H}px; left: 0; right: 0; /* lives inside the board container, so it follows the grid */
        display: flex; align-items: center; justify-content: center; gap: .6em;
        padding: 0 .4em; overflow: hidden; white-space: nowrap;
        font: 600 12px/${BAR_H}px 'Source Sans Pro', system-ui, sans-serif;
        color: #e8ecf2; background: rgba(46, 54, 68, .92); border-radius: 6px 6px 0 0;
        pointer-events: none; /* never block taps on the grid */
      }
      #${BAR_ID}.dksm-small { font-size: 11px; gap: .45em; }
      #${BAR_ID} .dksm-sep { opacity: .4; }
      #${BAR_ID} .dksm-dim { opacity: .75; font-weight: 400; }
      #${BAR_ID} .dksm-stat { font-variant-numeric: tabular-nums; }
      #${BAR_ID} .dksm-dropped, #${BAR_ID} .dksm-sep.dksm-off { display: none; }
      /* Board moves (absolute boards: via top; in-flow boards: via margin). */
      html.dksm-shift-abs .content .puzzle-board-and-info .puzzle-board-container {
        top: calc(var(--phone-board-top-offset, 0px) + var(--dksm-shift, 0px)) !important;
      }
      html.dksm-shift-flow .content .puzzle-board-and-info .puzzle-board-container {
        margin-top: var(--dksm-shift, 0px) !important;
      }
      /* Shrinks the board: the site sizes it to min(width, height) of this box. */
      html.dksm-shrink .content .puzzle-board-and-info {
        box-sizing: border-box !important;
        padding-left: calc(var(--dksm-shrink, 0px) / 2) !important;
        padding-right: calc(var(--dksm-shrink, 0px) / 2) !important;
      }
      /* Sideways screens: the box is wider than tall, so its height sets the board size. */
      html.dksm-shrink.dksm-shrink-tall .content .puzzle-board-and-info {
        padding-bottom: var(--dksm-shrink, 0px) !important;
      }
    `;
    document.head.appendChild(style);
  }

  // Make one element with a class, text and tooltip (text only: nothing is read as HTML).
  function el(tag, cls, txt, title) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    if (title) e.title = title;
    return e;
  }

  // Drop order when space is short (owner's ranking, lowest first): date, stats (attempted, solved, no-hints),
  // difficulty, AST. The puzzle number (0) is never dropped.
  function buildBar(info) {
    const bar = el('div');
    bar.id = BAR_ID;
    bar.setAttribute('role', 'status');
    const parts = [];
    const add = (node, drop) => { node.dataset.drop = String(drop); parts.push(node); };
    if (info.id) add(el('span', '', '#' + info.id, 'Puzzle number'), 0);
    if (settings.showDate && info.date) add(el('span', 'dksm-dim', info.date, 'Puzzle date'), 50);
    if (info.difficulty) add(el('span', '', 'D ' + info.difficulty + '/10', 'Difficulty'), 30);
    if (info.avg) add(el('span', '', 'AST ' + info.avg, 'Average solving time'), 20);
    if (settings.showStats && info.stats.length) {
      const order = { '◎': 43, '✓': 42, '★': 41 };
      const group = el('span', 'dksm-stat');
      group.title = info.stats.map((x) => x.title).join('\n');
      info.stats.forEach((x, i) => {
        const s = el('span', '', (i ? ' ' : '') + x.icon + fmt(x.num), x.title);
        s.dataset.drop = String(order[x.icon] || 44);
        group.appendChild(s);
      });
      add(group, 40);
    }
    parts.forEach((p, i) => {
      if (i) bar.appendChild(el('span', 'dksm-sep', '·'));
      bar.appendChild(p);
    });
    return parts.length ? bar : null;
  }

  // Hide the lowest-priority parts until the text fits the bar.
  function fitText(bar) {
    const overflows = () => bar.scrollWidth > bar.clientWidth + 1;
    bar.classList.remove('dksm-small');
    bar.querySelectorAll('.dksm-dropped').forEach((n) => n.classList.remove('dksm-dropped'));
    fixSeparators(bar);
    if (!overflows()) return;
    bar.classList.add('dksm-small');
    const droppable = [...bar.querySelectorAll('[data-drop]')]
      .filter((n) => n.dataset.drop !== '0')
      .sort((a, b) => b.dataset.drop - a.dataset.drop);
    for (const n of droppable) {
      if (!overflows()) break;
      n.classList.add('dksm-dropped');
      fixSeparators(bar);
    }
  }

  // Show a separator only between two visible items.
  function fixSeparators(bar) {
    let seenItem = false;
    let pending = null;
    for (const k of bar.children) {
      if (k.classList.contains('dksm-sep')) {
        k.classList.add('dksm-off');
        if (seenItem) pending = k;
      } else if (!k.classList.contains('dksm-dropped')) {
        if (pending) pending.classList.remove('dksm-off');
        seenItem = true;
        pending = null;
      }
    }
  }

  const html = document.documentElement;
  // Small helpers: where an element is on screen, and whether it is showing.
  const rect = (n) => n.getBoundingClientRect();
  const visible = (n) => n && n.offsetParent !== null && rect(n).width > 0 && rect(n).height > 0;

  // Ask the site to redraw the grid and lay out the Touchscreen page again.
  function siteRedraw() {
    try { if (W.DKS && W.DKS.puzzle && typeof W.DKS.puzzle.redraw === 'function') W.DKS.puzzle.redraw(); } catch (e) { /* ignore */ }
    try { if (W.DKS && typeof W.DKS.updatePhonePlayLayout === 'function') W.DKS.updatePhonePlayLayout(); } catch (e) { /* ignore */ }
  }

  // Undo every move and shrink this script made, back to the site's own layout.
  function clearAdjustments() {
    html.classList.remove('dksm-shift-abs', 'dksm-shift-flow', 'dksm-shrink', 'dksm-shrink-tall');
    html.style.removeProperty('--dksm-shift');
    html.style.removeProperty('--dksm-shrink');
  }

  // Highest point the bar may reach: the top of the board's area, or lower where the site's fixed title bar
  // covers it (a desktop-mode phone held sideways puts the grid right under the title bar).
  function ceilingAbove(host) {
    let top = Math.max(0, host ? rect(host).top : 0);
    const t = document.getElementById('titleBar');
    // (visible() can't be used: a fixed element has no offsetParent.)
    if (t && rect(t).height > 0 && /fixed|sticky/.test(getComputedStyle(t).position)
      && getComputedStyle(t).visibility !== 'hidden') top = Math.max(top, rect(t).bottom);
    return top;
  }

  // Lowest point the board may reach: top of whatever sits below it (controls, number pad, ad), else the screen bottom.
  function floorBelow(board) {
    const b = rect(board);
    let floor = window.innerHeight;
    document.querySelectorAll('.controls-container, .number-pad-container, #puzzleBottomPhoneBannerAd').forEach((n) => {
      if (!visible(n)) return;
      const r = rect(n);
      const sideBySide = r.right <= b.left + 1 || r.left >= b.right - 1;
      if (!sideBySide && r.top >= b.top + b.height / 2) floor = Math.min(floor, r.top);
    });
    return floor;
  }


  // Wait for the next paint, but never stall: animation frames pause in background tabs and some engines.
  const frame = () => new Promise((r) => {
    let done = false;
    const finish = () => { if (!done) { done = true; r(); } };
    requestAnimationFrame(() => requestAnimationFrame(finish));
    setTimeout(finish, 60);
  });
  // Wait for the page to settle after a change: two paints with a short pause between.
  const settle = async () => { await frame(); await new Promise((r) => setTimeout(r, 120)); await frame(); };

  // Move the grid down by `shift` pixels and shrink it by `shrink` pixels, through classes and sizes on the page.
  function applyAdjustments(shift, shrink, abs) {
    html.style.setProperty('--dksm-shift', shift + 'px');
    html.style.setProperty('--dksm-shrink', shrink + 'px');
    html.classList.toggle('dksm-shift-abs', shift > 0 && abs);
    html.classList.toggle('dksm-shift-flow', shift > 0 && !abs);
    html.classList.toggle('dksm-shrink', shrink > 0);
    const host = document.querySelector('.puzzle .puzzle-board-and-info');
    if (shrink > 0 && !html.classList.contains('dksm-shrink-tall') && host && rect(host).width > rect(host).height) html.classList.add('dksm-shrink-tall');
  }

  // Make room for the bar above the board. The site re-lays out after every change (e.g. it gives freed space
  // back to the number pad), so measure and adjust repeatedly until nothing overlaps.
  let fitting = false;
  let fitAgain = false;
  let lastBaseOver = 0;
  let fitStarted = 0;
  let fitGen = 0; // a newer fit supersedes a stalled one that wakes up late
  async function fit() {
    const bar = document.getElementById(BAR_ID);
    const host = document.querySelector('.puzzle .puzzle-board-and-info');
    const board = document.getElementById('puzzleBoard');
    if (!bar || !host || !board) return;
    if (fitting && Date.now() - fitStarted < 8000) { fitAgain = true; return; }
    fitting = true;
    fitStarted = Date.now();
    const gen = ++fitGen;
    const stale = () => gen !== fitGen;
    try {
      clearAdjustments();
      siteRedraw();
      await settle();
      if (stale()) return;
      if (!visible(board)) { bar.style.display = 'none'; bar.dataset.fit = 'hidden'; return; } // e.g. the "rotate to portrait" screen
      bar.style.display = '';
      if (getComputedStyle(board).position === 'static') board.style.position = 'relative';
      const abs = getComputedStyle(board).position === 'absolute';
      // Overlap that already exists without the bar is the site's, not ours: don't chase it.
      const baseOver = Math.max(0, rect(board).bottom - floorBelow(board));
      lastBaseOver = baseOver;
      const maxShrink = Math.round(rect(board).width * 0.2);
      let shift = 0;
      let shrink = 0;
      for (let i = 0; i < 8; i++) {
        const b = rect(board);
        const top = b.top - ceilingAbove(host);
        const floor = floorBelow(board);
        const needDown = BAR_H - top;                 // > 0: not enough room above
        const over = b.bottom - floor - baseOver;     // > 0: board runs into what's below
        if (needDown <= 0.5 && over <= 0.5) break;
        if (needDown > 0.5) {
          const room = Math.max(0, floor - baseOver - b.bottom);
          const move = Math.min(Math.ceil(needDown), Math.floor(room));
          shift += move;
          if (move < needDown) shrink += Math.ceil(needDown - move);
        } else {
          const spare = Math.floor(top - BAR_H);
          if (shift > 0 && spare > 0) shift = Math.max(0, shift - Math.min(spare, Math.ceil(over)));
          else shrink += Math.ceil(over);
        }
        if (shrink > maxShrink) { shrink = maxShrink; applyAdjustments(shift, shrink, abs); siteRedraw(); await settle(); if (stale()) return; break; }
        applyAdjustments(shift, shrink, abs);
        siteRedraw();
        await settle();
        if (stale()) return;
      }
      fitText(bar);
      bar.dataset.fit = 'done';
    } catch (e) {
      bar.dataset.fit = 'error';
      bar.dataset.err = String(e && e.message || e);
      try { fitText(bar); } catch (e2) { /* ignore */ }
    } finally {
      if (!stale()) fitting = false;
    }
    if (stale()) return;
    if (fitAgain) { fitAgain = false; fit(); }
  }

  // Take the bar away and give the grid back its own place.
  function removeBar() {
    const old = document.getElementById(BAR_ID);
    if (old) old.remove();
    clearAdjustments();
  }

  let watching = false;
  // Show the bar (or take it away) to match the settings, then fit it.
  function render() {
    removeBar();
    if (!settings.enabled || !isTouchLayout()) { siteRedraw(); return; }
    const host = document.querySelector('.puzzle .puzzle-board-and-info');
    const board = document.getElementById('puzzleBoard');
    if (!host || !board) return; // page structure changed: do nothing
    const bar = buildBar(readInfo());
    if (!bar) return;
    injectStyle();
    board.appendChild(bar);
    fitText(bar); // fit the text right away; the layout work below may take a moment
    fit();
    // Safety net: re-check once things settle; the later check also replaces a fit that stalled (seen in WebKit).
    [3000, 10000].forEach((ms) => setTimeout(() => scheduleCheck(false), ms));
    if (!watching) { watching = true; watchLayout(); }
  }

  // Is the current layout still good? (bar sits on the board, nothing new overlaps below)
  function layoutBroken() {
    const bar = document.getElementById(BAR_ID);
    const board = document.getElementById('puzzleBoard');
    if (!bar || !board || bar.dataset.fit !== 'done') return false;
    if (!visible(board)) return true;
    const host = document.querySelector('.puzzle .puzzle-board-and-info');
    const top = rect(board).top - ceilingAbove(host);
    return top < BAR_H - 1.5 || rect(board).bottom > floorBelow(board) + 1.5 + lastBaseOver;
  }

  // Re-fit after the site re-lays out on its own: resize/rotate, ads loading, controls resizing.
  let checkTimer = 0;
  const scheduleCheck = (force) => {
    clearTimeout(checkTimer);
    checkTimer = setTimeout(() => {
      if (fitting && Date.now() - fitStarted < 8000) return; // a stalled fit is retried after 8s
      const bar = document.getElementById(BAR_ID);
      if (!bar) return;
      if (force || bar.dataset.fit !== 'done' || layoutBroken()) fit(); // also retries a fit that never finished
      else fitText(bar); // the grid may have changed width
    }, 300);
  };
  // Fit again when the screen turns or changes size, and once the page has finished loading.
  if (ON_PUZZLE) {
    window.addEventListener('resize', () => scheduleCheck(true));
    window.addEventListener('orientationchange', () => scheduleCheck(true));
    window.addEventListener('load', () => scheduleCheck(false));
  }
  // Watch the grid, buttons, page and ad area for size changes, and fit the bar again when they move.
  function watchLayout() {
    const targets = ['#puzzleBoard', '.controls-container', '.number-pad-container', '#puzzleBottomPhoneBannerAd', '.puzzle .puzzle-board-and-info']
      .map((sel) => document.querySelector(sel)).filter(Boolean);
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => scheduleCheck(false));
      targets.forEach((t) => ro.observe(t));
    }
    // The site moves the board by changing CSS variables on this container.
    const container = document.querySelector('.puzzle-page-container');
    if (container) new MutationObserver(() => scheduleCheck(false)).observe(container, { attributes: true, attributeFilter: ['style'] });
    const ad = document.getElementById('puzzleBottomPhoneBannerAd');
    if (ad) new MutationObserver(() => scheduleCheck(false)).observe(ad, { attributes: true, childList: true });
  }

  // ---- Tampermonkey menu ----
  function toggle(key, label) {
    if (!ON_PUZZLE || typeof GM_registerMenuCommand !== 'function') return;
    GM_registerMenuCommand(label, () => {
      settings = Object.assign({}, settings, { [key]: !settings[key] });
      saveSettings(settings);
      render();
    });
  }
  toggle('enabled', 'Info bar: show / hide');
  toggle('showDate', 'Info bar: toggle date');
  toggle('showStats', 'Info bar: toggle play stats');

  // ---- DKS Scripts settings panel (scripts/dks-settings.user.js) ----
  // Scripts can't read each other's Tampermonkey storage, so they talk through the page, two ways at once:
  // attributes on a shared hidden element (#dksm-bus), which every script sees whatever sandbox it runs in,
  // and page events carrying JSON strings. This script announces itself and its settings; the settings
  // script sends back changes, which are saved here and applied at once.
  const HUB_ID = 'info-bar';
  const HUB_SCHEMA = [
    { key: 'enabled', label: 'On' },
    { key: 'showDate', label: 'Show the date' },
    { key: 'showStats', label: 'Show play stats' },
  ];
  // The shared hidden element, made if no other script has made it yet.
  function hubBus() {
    let bus = document.getElementById('dksm-bus');
    if (!bus) {
      bus = document.createElement('div');
      bus.id = 'dksm-bus';
      bus.hidden = true;
      (document.body || document.documentElement).appendChild(bus);
    }
    return bus;
  }
  // Tell the settings panel this script's name, version, settings and their values.
  function hubAnnounce() {
    const version = typeof GM_info !== 'undefined' && GM_info.script ? GM_info.script.version : '';
    const json = JSON.stringify({ id: HUB_ID, name: 'Mobile info bar', version, settings: HUB_SCHEMA, values: settings });
    try { hubBus().setAttribute('data-a-' + HUB_ID, json); } catch (err) { /* ignore */ }
    document.dispatchEvent(new CustomEvent('dksm:announce', { detail: json }));
  }
  // A change from the settings panel: take only this script's own values, save them and apply them.
  function hubApply(text) {
    let msg = null;
    try { msg = JSON.parse(text); } catch (err) { return; }
    if (!msg || msg.id !== HUB_ID || !msg.values || typeof msg.values !== 'object') return;
    const next = Object.assign({}, settings);
    for (const { key } of HUB_SCHEMA) if (typeof msg.values[key] === 'boolean') next[key] = msg.values[key];
    settings = next;
    saveSettings(settings);
    if (ON_PUZZLE) render();
    hubAnnounce();
  }
  // Listen both ways: page events, and changes to the shared element's attributes.
  document.addEventListener('dksm:hello', hubAnnounce);
  document.addEventListener('dksm:set', (e) => hubApply(e.detail));
  try {
    new MutationObserver((records) => {
      for (const r of records) {
        if (r.attributeName === 'data-hello') hubAnnounce();
        else if (r.attributeName === 'data-s-' + HUB_ID) hubApply(hubBus().getAttribute(r.attributeName));
      }
    }).observe(hubBus(), { attributes: true });
  } catch (err) { /* ignore */ }
  hubAnnounce();
  if (!ON_PUZZLE) return; // the rest is the puzzle feature itself

  // ---- start ----
  // Wait (up to ~5s) for the site's puzzle object, then draw.
  let tries = 0;
  const wait = setInterval(() => {
    tries += 1;
    if ((W.DKS && W.DKS.puzzle) || tries > 20) {
      clearInterval(wait);
      render();
    }
  }, 250);
})();
