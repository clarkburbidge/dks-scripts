// ==UserScript==
// @name         DKS Scripts: Apple check
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.1.1
// @description  One-off check for iPhone, iPad and Mac userscript apps (Stay, Userscripts): shows what the app gives DKS Scripts on a puzzle page. Not a feature; remove it when done.
// @copyright    2026, Clark Burbidge (KillerFun)
// @license      GPL-3.0-only; https://www.gnu.org/licenses/gpl-3.0.html
// @match        https://www.dailykillersudoku.com/puzzle/*
// @match        https://www.dailykillersudoku.com/m/puzzle/*
// @match        https://www.dailykillersudoku.com/k/puzzle/*
// @match        https://www.dailykillersudoku.com/d/puzzle/*
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM.getValue
// @grant        GM.setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==

// ============================================================================================
// WHAT THIS SCRIPT DOES
// A one-off check for testers on Apple devices (Safari and others), not one of the everyday scripts:
// it is not in the settings panel. On a puzzle page it shows a panel listing each thing the DKS Scripts
// need from Tampermonkey and the browser, with "yes" or "NO", so a tester can send a screenshot.
//
// WHAT IT TOUCHES (a summary for anyone checking the code before installing)
// - Network: none. It never sends or fetches anything; the tester shares the screenshot themselves.
// - Storage: one Tampermonkey value, 'dksm.appleCheck.loads', a count of page loads, to prove saving works.
// - The page: its own panel at the bottom, with a Close button. It reads the browser's name line
//   (user agent) and the layout, only to show them in the panel.
// - The site's code: it wraps one site routine that runs when the selection changes, only to count the
//   calls and show the count. The site's routine still runs as normal.
// ============================================================================================

// Each line of the panel is one thing the DKS Scripts need, with "yes" or "no".
// Reload the page once: the "storage survives a reload" count should go up.
// Tap a few cells: the "site calls our code" count should go up.
(async function () {
  'use strict';
  // The panel's rows ([label, value]), and small helpers: add a row, show yes/NO, and run a check
  // so that an error shows as text in its row instead of stopping the script.
  const lines = [];
  const add = (label, value) => lines.push([label, value]);
  const yes = (b) => (b ? 'yes' : 'NO');
  const safe = (f) => { try { return f(); } catch (e) { return 'error: ' + (e && e.message || e); } };

  // Who is running us.
  const info = safe(() => (typeof GM_info !== 'undefined' ? GM_info : (typeof GM !== 'undefined' && GM.info) || null));
  add('App', info && typeof info === 'object' ? `${info.scriptHandler || '?'} ${info.version || ''}` : 'unknown');
  add('Browser', navigator.userAgent.replace(/^Mozilla\/5\.0 /, '').slice(0, 90));
  add('Layout', document.documentElement.className.split(/\s+/).filter((c) => /layout|dark/.test(c)).join(' ') || 'desktop');

  // The site's own objects: every script needs DKS.
  const hasUW = typeof unsafeWindow !== 'undefined';
  add('unsafeWindow exists', yes(hasUW));
  add('unsafeWindow is not the plain window', hasUW ? yes(unsafeWindow !== window) : '-');
  add('DKS through window', yes(safe(() => !!(window.DKS && window.DKS.puzzle)) === true));
  add('DKS through unsafeWindow', hasUW ? yes(safe(() => !!(unsafeWindow.DKS && unsafeWindow.DKS.puzzle)) === true) : '-');
  const W = hasUW ? unsafeWindow : window;
  const D = safe(() => W.DKS);
  add('puzzle id', safe(() => String(D.puzzle.id())));
  add('exportFunction (Firefox only)', yes(typeof exportFunction === 'function'));

  // Can we wrap a site function and does the site then call our code? (Most scripts work this way.)
  let calls = 0;
  const wrapped = safe(() => {
    const proto = D.Puzzle.prototype;
    const orig = proto.updateControlsBasedOnHighlightedCells;
    if (typeof orig !== 'function') return false;
    proto.updateControlsBasedOnHighlightedCells = function () { calls++; render(); return orig.apply(this, arguments); };
    return true;
  });
  add('can wrap a site function', yes(wrapped === true));

  // Storage: synchronous (Tampermonkey style, what our scripts use) and the newer promise style.
  add('GM_getValue / GM_setValue', yes(typeof GM_getValue === 'function' && typeof GM_setValue === 'function'));
  let loads = '-';
  if (typeof GM_getValue === 'function') {
    loads = safe(() => {
      const v = GM_getValue('dksm.appleCheck.loads', 0);
      const n = (typeof v === 'number' ? v : parseInt(v, 10) || 0) + 1;
      GM_setValue('dksm.appleCheck.loads', n);
      const back = GM_getValue('dksm.appleCheck.loads', 0);
      return back && typeof back.then === 'function' ? 'returns a promise (not usable as is)' : String(back);
    });
  }
  add('storage survives a reload (count)', loads);
  add('GM.getValue (promise style)', yes(typeof GM !== 'undefined' && GM && typeof GM.getValue === 'function'));
  add('GM_registerMenuCommand', yes(typeof GM_registerMenuCommand === 'function'));

  // Other DKS Scripts on this page (they talk through #dksm-bus).
  const bus = document.getElementById('dksm-bus');
  const announced = bus ? [...bus.attributes].filter((a) => a.name.startsWith('data-a-')).map((a) => a.name.slice(7)) : [];
  add('other DKS Scripts seen', announced.length ? announced.join(', ') : 'none');

  // Panel.
  const box = document.createElement('div');
  box.id = 'dksm-apple-check';
  box.style.cssText = 'position:fixed;left:6px;right:6px;bottom:6px;z-index:2147483647;max-height:70vh;overflow:auto;'
    + 'background:#1f2633;color:#fff;font:13px/1.35 -apple-system,system-ui,sans-serif;border:2px solid #227832;'
    + 'border-radius:8px;padding:8px 10px;box-shadow:0 4px 16px rgba(0,0,0,.4)';
  // Build the panel's rows again (used again whenever the selection-change count goes up).
  function render() {
    const rows = lines.concat([['site calls our code (tap cells)', String(calls)]]);
    box.innerHTML = '';
    const h = document.createElement('div');
    h.style.cssText = 'font-weight:700;margin-bottom:4px;display:flex;justify-content:space-between;gap:8px';
    h.textContent = 'DKS Scripts: Apple check 0.1.0';
    const close = document.createElement('button');
    close.textContent = 'Close';
    close.style.cssText = 'font:inherit;padding:2px 8px';
    close.onclick = () => box.remove();
    h.appendChild(close);
    box.appendChild(h);
    for (const [k, v] of rows) {
      const r = document.createElement('div');
      r.style.cssText = 'display:flex;justify-content:space-between;gap:10px;border-top:1px solid rgba(255,255,255,.08);padding:2px 0';
      const a = document.createElement('span'); a.textContent = k;
      const b = document.createElement('span'); b.textContent = v; b.style.cssText = 'text-align:right;word-break:break-word;' + (v === 'NO' ? 'color:#ff6b6b;font-weight:700' : '');
      r.append(a, b);
      box.appendChild(r);
    }
  }
  // Show the panel, and add a Tampermonkey menu item to bring it back after Close.
  render();
  document.body.appendChild(box);
  if (typeof GM_registerMenuCommand === 'function') safe(() => GM_registerMenuCommand('DKS Scripts: show Apple check', () => { render(); document.body.appendChild(box); }));
})();
