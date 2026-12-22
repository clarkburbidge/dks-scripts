// ==UserScript==
// @name         DKS Scripts: Calculator keeps selection
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.1.6
// @description  On Daily Killer Sudoku, tapping into the Calculator no longer clears your selected cells, and its size box fills in with the number of selected cells.
// @author       KillerFun
// @copyright    2026, Clark Burbidge (KillerFun)
// @license      GPL-3.0-only; https://www.gnu.org/licenses/gpl-3.0.html
// @match        https://www.dailykillersudoku.com/*
// @match        https://dailykillersudoku.com/*
// @updateURL    https://gist.github.com/clarkburbidge/c81ec8b2b1933cef27ff1677e227179d/raw/dks-calculator-keeps-selection.user.js
// @downloadURL  https://gist.github.com/clarkburbidge/c81ec8b2b1933cef27ff1677e227179d/raw/dks-calculator-keeps-selection.user.js
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==

// ============================================================================================
// WHAT THIS SCRIPT DOES
// On the site, tapping into the Calculator's Sum or Size box clears your selected cells. With this script
// the cells stay selected, and tapping the Sum box fills in the Size box with how many cells you selected
// (a setting). A size you typed yourself is never changed.
//
// WHAT IT TOUCHES (a summary for anyone checking the code before installing)
// - Network: none. It never sends or fetches anything.
// - Storage: one Tampermonkey value, 'dksm.calcKeep', holding its two on/off settings.
// - The page: nothing is added. It listens for taps on the Calculator's two boxes, and for keys pressed
//   inside the Size box only, to tell when you type a size yourself. No key is recorded or saved.
// - The site's code: during a tap on a Calculator box it tells the site's "clear the selection" routine to
//   do nothing; every other way of clearing the selection works as before. It sets the Size box through
//   the site's own Calculator, so the site sees the change.
//
// HOW IT WORKS, in more detail
// ============================================================================================

// The site's Calculator binds its sum and size boxes so that tapping one calls
// board.clearHighlightedCells(). This script listens to the same taps first (capture phase) and, during
// that one event, makes clearHighlightedCells do nothing. Every other way of clearing the selection works
// as before. While a Calculator box has focus the site already sends keys and the number pad to the
// Calculator, so the kept selection gets no stray digits.
//
// Size auto-fill: tapping the sum box with cells selected puts the number of selected cells in the size
// box, if that box is empty or was filled in by this script. A size you typed yourself is left alone.
// Tapping the size box lets the site empty it for typing, as usual.

(function () {
  'use strict';

  // The site's own JS objects (DKS) live on the page window; Tampermonkey may sandbox `window`.
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  // Puzzle pages only. Elsewhere the script just answers the settings panel, so a new install shows there too.
  const ON_PUZZLE = /^\/(?:[mkd]\/)?puzzle\//.test(location.pathname);

  // The one storage key this script uses, and its settings when nothing is saved yet:
  // enabled = the script's on/off switch; autoSize = fill in the Size box. Then a marker so the site's
  // routine is never wrapped twice, and the ids of the Calculator's two boxes.
  const SETTINGS_KEY = 'dksm.calcKeep';
  const DEFAULTS = { enabled: true, autoSize: true };
  const PATCH_FLAG = '__dksmCalcKeep';
  const SUM_ID = 'calculatorSumInput';
  const SIZE_ID = 'calculatorSizeInput';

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

  // ---- keeping the selection ----
  let keeping = false; // true only while the site handles a tap on a Calculator box
  let autoSized = null; // the size this script last put in the size box

  // Wrap the site's "clear the selection" routine and start listening to the Calculator's boxes. Returns true
  // once done, or false if the site isn't ready yet or doesn't have what the script expects (then it does nothing).
  function install() {
    const dks = W.DKS;
    const proto = dks && dks.Board && dks.Board.prototype;
    const sum = document.getElementById(SUM_ID);
    const size = document.getElementById(SIZE_ID);
    if (!proto || typeof proto.clearHighlightedCells !== 'function' || !sum || !size) return false;
    if (!proto.clearHighlightedCells[PATCH_FLAG]) {
      const original = proto.clearHighlightedCells;
      // Our version: while `keeping` is true it does nothing; otherwise the site's own routine runs, unchanged.
      const patched = function () {
        if (keeping) return undefined;
        return original.apply(this, arguments);
      };
      // Firefox: a function handed to the page must be exported to it, or the page can't call it.
      const forPage = typeof exportFunction === 'function' ? exportFunction(patched, W) : patched;
      forPage[PATCH_FLAG] = true;
      proto.clearHighlightedCells = forPage;
    }
    // The site listens for mousedown/touchstart on touch layouts and click elsewhere; cover them all.
    for (const box of [sum, size]) {
      for (const type of ['mousedown', 'touchstart', 'click']) {
        box.addEventListener(type, () => onTap(box === sum), true);
      }
    }
    // Anything the player types in the size box is theirs; auto-fill never overwrites it. On an iPhone or iPad
    // the site handles the keys itself and the browser fires no input event, so watch the keys as well.
    size.addEventListener('input', () => { autoSized = null; }, true);
    size.addEventListener('keydown', (e) => { if (/^(\d|Backspace|Delete)$/.test(e.key)) autoSized = null; }, true);
    return true;
  }

  // How many cells are selected (read only).
  function selectedCount() {
    const board = W.DKS && W.DKS.puzzle && W.DKS.puzzle.board;
    return board && Array.isArray(board.highlightedCells) ? board.highlightedCells.length : 0;
  }

  // A tap on a Calculator box: keep the selection for the site's handling of this one tap.
  function onTap(isSum) {
    if (!settings.enabled || selectedCount() === 0) return;
    keeping = true;
    // The site's own handler runs right after this one, in the same event; stop keeping once it has.
    setTimeout(() => {
      keeping = false;
      if (isSum && settings.autoSize) fillSize();
    }, 0);
  }

  // Put the number of selected cells in the Size box, unless the player typed a size there.
  function fillSize() {
    const dks = W.DKS;
    const calc = dks && dks.puzzle && dks.puzzle._calculator;
    const input = calc && calc._sizeInput; // the site's own (jQuery) handle, so the page sees the change
    const box = input && input[0];
    const n = selectedCount();
    const max = dks && dks.puzzle && dks.puzzle.board ? dks.puzzle.board.size : 9;
    if (!calc || !box || typeof calc._onSizeChanged !== 'function' || n < 1 || n > max) return;
    const current = parseInt(box.value, 10) || 0;
    if (current && current !== autoSized) return; // a size typed by the player stays
    if (current === n) return;
    input.val(String(n));
    box.prevValue = n; // the site's input filter compares against this
    calc._onSizeChanged(n);
    autoSized = n;
  }

  // ---- Tampermonkey menu: one on/off item, on puzzle pages ----
  if (ON_PUZZLE && typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('Calculator keeps selection: on / off', () => {
      settings = Object.assign({}, settings, { enabled: !settings.enabled });
      saveSettings(settings);
    });
  }

  // ---- DKS Scripts settings panel (scripts/dks-settings.user.js) ----
  // Scripts can't read each other's Tampermonkey storage, so they talk through the page, two ways at once:
  // attributes on a shared hidden element (#dksm-bus), which every script sees whatever sandbox it runs in,
  // and page events carrying JSON strings. This script announces itself and its settings; the settings
  // script sends back changes, which are saved here and applied at once.
  const HUB_ID = 'calculator-keeps-selection';
  const HUB_SCHEMA = [
    { key: 'enabled', label: 'On' },
    { key: 'autoSize', label: 'Fill in the size from the selected cells' },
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
    const json = JSON.stringify({ id: HUB_ID, name: 'Calculator keeps selection', version, settings: HUB_SCHEMA, values: settings });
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
  // Wait (up to ~10s) for the site's Calculator; if it never appears, do nothing.
  let tries = 0;
  const wait = setInterval(() => {
    tries += 1;
    if (install() || tries > 40) clearInterval(wait);
  }, 250);
})();
