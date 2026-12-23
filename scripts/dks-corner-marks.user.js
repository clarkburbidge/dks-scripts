// ==UserScript==
// @name         DKS Scripts: Corner marks
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.1.8
// @description  On Daily Killer Sudoku: corner pencil marks (Snyder notation), beside the site's centre marks. Put in through the Entry modes script: S switches the number keys to corner marks on Laptop/Desktop; on Touchscreen, hold a number key for its corner mark, or switch the number pad to a corner pad.
// @author       Clark Burbidge
// @copyright    2026, Clark Burbidge
// @license      GPL-3.0-only; https://www.gnu.org/licenses/gpl-3.0.html
// @match        https://www.dailykillersudoku.com/*
// @match        https://dailykillersudoku.com/*
// @updateURL    https://gist.github.com/clarkburbidge/6311cd09c98c0e142b5cdda6132ae7a7/raw/dks-corner-marks.user.js
// @downloadURL  https://gist.github.com/clarkburbidge/6311cd09c98c0e142b5cdda6132ae7a7/raw/dks-corner-marks.user.js
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==

// ============================================================================================
// WHAT THIS SCRIPT DOES
// Corner pencil marks, as in Snyder notation: small digits in the corners and edges of a cell, beside the site's
// own pencil marks in the middle. The way in is the Entry modes script's (S and its tab on Laptop/Desktop, its hold flag and
// corner pad on Touchscreen), so there is one mode switch for numbers, corner marks and colours. Each change is
// one step on the site's Undo.
//
// WHAT IT TOUCHES (a summary for anyone checking the code before installing)
// - Network: none. It never sends or fetches anything.
// - Storage: Tampermonkey values only: 'dksm.corners' (its on/off settings) and one value per puzzle you mark,
//   'dksm.corners.puzzle.<puzzle number>', holding which cells have which corner marks.
// - The page: small digit spans inside the grid's cells, and one style. The
//   only HTML it writes is its own fixed markup (a digit). It also uses the hidden #dksm-bus element that the
//   DKS Scripts settings panel shares.
// - Keys and taps: none of its own; Entry modes passes them on.
// - The site's code: it adds a step after the site draws a cell, to put that cell's corner marks back, and puts
//   its changes on the site's Undo list. It wraps the site's Clear so that Clear also takes the selected cells'
//   corner marks off, in the same Undo step; the site's Clear still runs as normal. After the site sets up
//   the number pad for the selected cells, it shows CLEAR instead of FILL when one of them has corner marks.
//   After the site's Start Again, it takes this puzzle's corner marks off too. It never changes your digits or
//   notes.
// - For Entry modes and Shortcuts, it offers small functions on the page: on, toggle (a corner mark for the
//   selected cells), has and clear (used by the long-press menu's Clear tab).
//
// HOW IT WORKS, in more detail
// ============================================================================================

// Small digits in the corners and edges of a cell, as in Snyder notation ("this digit can only go in these two
// cells of the box"), as well as the site's own pencil marks in the middle of the cell. The site's marks are untouched.
// - Laptop/Desktop (with Entry modes): S switches the number keys to corner marks (A numbers, D colours);
//   the tab in the Combinations window shows the corner icon then. A digit adds that corner mark to the selected
//   cells, or takes it off when they all have it already (as the site does with its marks).
// - Touchscreen (with Entry modes, which owns the number pad): holding a number key shows a flag with a corner
//   button (one mark) and a corner pad icon (the pad then puts corner marks).
// - The marks fill the cell in a set order, smallest digit first: 1 top right, 2 bottom right, 3 bottom left,
//   4 top left (right of the cage sum when the cell has one), 5 middle bottom, 6 middle right, 7 middle left.
//   The middle edges come last because the centre marks fill the middle; the middle top is Cell notes' letters.
//   Up to 7 marks a cell.
// - A cell with a digit in it hides its corner marks (they come back when the digit goes).
// - The site's Clear (CLEAR key, or C) also takes the corner marks off the selected cells, in the same Undo step.
//   On Touchscreen the number pad shows CLEAR, not FILL, while a selected cell has corner marks.
// - Start Again (after the site's "Are you sure?") takes every corner mark of the puzzle off.
// - Each change is one step on the site's Undo. Marks are saved in this browser for each puzzle.
// What it touches, in more detail:
// - Network: nothing. Storage: this script's own Tampermonkey storage (settings, and the marks per puzzle).
// - Page: small spans inside the site's cell elements, put back each time the site redraws a cell.
// - Site code: wraps Cell.render (to put the marks back), Board._toggleValueInHighlightedCells (so Clear takes
//   the marks off too), Board.startAgain (so Start Again does too) and Puzzle.updateControlsBasedOnHighlightedCells
//   (CLEAR instead of FILL on the number pad); adds stand-in entries to the site's Undo list. Offers W.__dksmCornerMarks to other scripts.

(function () {
  'use strict';

  // The site's own JS objects (DKS) live on the page window; Tampermonkey may sandbox `window`.
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  // Puzzle pages only. Elsewhere the script just answers the settings panel, so a new install shows there too.
  const ON_PUZZLE = /^\/(?:[mkd]\/)?puzzle\//.test(location.pathname);

  const SETTINGS_KEY = 'dksm.corners';
  const DATA_PREFIX = 'dksm.corners.puzzle.';
  const DEFAULTS = { enabled: true };
  const PATCH_FLAG = '__dksmCornerMarks';
  const STYLE_ID = 'dksm-cm-style';
  const MARK_CLASS = 'dksm-cm';
  const CLEAR_KEY = 20; // DKS.Constants.NUMBER_PAD_BUTTON_CLEAR
  const MAX_MARKS = 7;

  // ---- settings (Tampermonkey storage; falls back to defaults) ----
  const gmGet = (k, d) => { try { return typeof GM_getValue === 'function' ? GM_getValue(k, d) : d; } catch (e) { return d; } };
  const gmSet = (k, v) => { try { if (typeof GM_setValue === 'function') GM_setValue(k, v); } catch (e) { /* ignore */ } };
  let settings = Object.assign({}, DEFAULTS, gmGet(SETTINGS_KEY, {}) || {});
  const saveSettings = () => gmSet(SETTINGS_KEY, settings);
  const on = () => settings.enabled !== false;

  // Firefox: a function handed to the page must be exported to it, or the page can't call it.
  const forPage = (fn) => (typeof exportFunction === 'function' ? exportFunction(fn, W) : fn);

  const puzzle = () => W.DKS && W.DKS.puzzle;
  const board = () => { const p = puzzle(); return p && p.board; };
  const canPlay = () => {
    const p = puzzle();
    return !!(p && p._unpackedOkay && (typeof p.isUserInteractionEnabled !== 'function' || p.isUserInteractionEnabled()));
  };

  // ---- the marks of this puzzle: { "r,c": [1..9, ...] }, each list sorted ----
  let marks = {};
  let installed = false; // the site's puzzle was found and hooked
  let puzzleKey = null;
  function puzzleId() {
    try { const p = puzzle(); return p && typeof p.id === 'function' ? String(p.id()) : null; } catch (e) { return null; }
  }
  function toList(v) {
    const a = Array.isArray(v) ? v : [v];
    return [...new Set(a.map(Number).filter((n) => n >= 1 && n <= 9 && n === Math.floor(n)))].sort((x, y) => x - y).slice(0, MAX_MARKS);
  }
  function loadMarks() {
    const id = puzzleId();
    puzzleKey = id ? DATA_PREFIX + id : null;
    const saved = puzzleKey ? gmGet(puzzleKey, null) : null;
    marks = {};
    if (saved && typeof saved === 'object') {
      for (const k of Object.keys(saved)) {
        const list = toList(saved[k]);
        if (list.length) marks[k] = list;
      }
    }
  }
  function saveMarks() {
    if (!puzzleKey) return;
    gmSet(puzzleKey, Object.keys(marks).length ? Object.assign({}, marks) : null);
  }
  const keyOf = (c) => c.row + ',' + c.column;
  const has = (k, n) => !!marks[k] && marks[k].indexOf(n) >= 0;
  function allCells() {
    const b = board();
    return b && b._cells ? [].concat(...b._cells) : [];
  }
  // True when one of the selected cells (without a digit) shows corner marks: the number pad then offers CLEAR.
  function selectionHasMarks() {
    const b = board();
    if (!b || !on() || !Array.isArray(b.highlightedCells)) return false;
    return b.highlightedCells.some((c) => !c.value && !c.isValueFixed && !!marks[keyOf(c)]);
  }
  // Ask the site to set up its number pad again (FILL or CLEAR) once the marks have changed.
  function refreshPad() {
    try { const p = puzzle(); if (p && typeof p.updateControlsBasedOnHighlightedCells === 'function') p.updateControlsBasedOnHighlightedCells(); } catch (e) { /* ignore */ }
  }

  // ---- drawing ----
  // The cage sums are drawn on the canvas, top left of one cell of each cage: that cell's 4th mark goes to the
  // right of the sum.
  let clues = null;
  function clueOf(k) {
    if (!clues) {
      clues = {};
      try {
        const b = board();
        for (const cage of (b && b._cages) || []) {
          const h = cage && cage._cellThatWouldHoldSum;
          if (h && cage.sum) clues[keyOf(h)] = String(cage.sum);
        }
      } catch (e) { /* no sums known: plain spots */ }
    }
    return clues[k] || '';
  }
  // Where each mark goes, in % of the cell (x, y): Clark's order. Just inside the cage lines. The middle of the top
  // edge is left to Cell notes' letters (Clark), so there are 7 spots.
  function spotsFor(k) {
    const clue = clueOf(k);
    const tl = clue ? (clue.length === 1 ? 24 : 40) + 8 : 19;
    return [[81, 19], [81, 81], [19, 81], [tl, 19], [50, 81], [81, 50], [19, 50]];
  }
  // The site's pencil-mark colour, read from a hidden sample, once per theme.
  const markColour = {};
  function colourOf(el) {
    const theme = document.documentElement.classList.contains('dark-mode') ? 'dark' : 'light';
    if (markColour[theme]) return markColour[theme];
    let colour = theme === 'dark' ? '#a9b8ff' : 'rgb(54, 54, 134)';
    try {
      const s = document.createElement('span');
      s.className = 'cell-contents pencil-marks';
      s.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none';
      s.textContent = '1';
      el.appendChild(s);
      colour = getComputedStyle(s).color || colour;
      s.remove();
    } catch (e) { /* keep the fallback */ }
    markColour[theme] = colour;
    return colour;
  }
  function paintCell(c) {
    const el = c && c.element && c.element[0];
    if (!el) return;
    for (const old of el.querySelectorAll(':scope > .' + MARK_CLASS)) old.remove();
    const k = keyOf(c);
    const list = on() && !c.value ? marks[k] : null;
    if (!list || !list.length) return;
    // The cell's own width (offsetWidth), not its size on screen, so a zoomed grid (Magnify) doesn't size them twice.
    const w = el.offsetWidth || el.getBoundingClientRect().width || 0;
    if (!w) return;
    const spots = spotsFor(k);
    const colour = colourOf(el);
    const size = Math.max(7, Math.round(w * 0.2));
    list.forEach((d, i) => {
      const s = document.createElement('span');
      s.className = MARK_CLASS;
      s.textContent = String(d);
      s.style.left = spots[i][0] + '%';
      s.style.top = spots[i][1] + '%';
      s.style.fontSize = size + 'px';
      s.style.color = colour;
      el.appendChild(s);
    });
  }
  function paintAll() {
    for (const c of allCells()) { try { paintCell(c); } catch (e) { /* ignore */ } }
  }

  // ---- Undo: one site Undo step per change ----
  // The site's Undo restores a cell from what Cell.toUndoListEntry() recorded, through Cell.undo(entry), which
  // sets entry.cell.value and calls entry.cell.render(). A stand-in "cell" here records the marks of the changed
  // cells as its value and puts them back when the site renders it (as Cell colours does).
  function snapshotOf(keys) {
    const o = {};
    for (const k of keys) o[k] = marks[k] || 0;
    return JSON.stringify(o);
  }
  function restoreSnapshot(text) {
    let o = null;
    try { o = JSON.parse(String(text)); } catch (e) { return; }
    if (!o || typeof o !== 'object') return;
    for (const k of Object.keys(o)) {
      const list = toList(o[k] || []);
      if (list.length) marks[k] = list;
      else delete marks[k];
    }
    saveMarks();
    paintAll();
    refreshPad();
  }
  // A stand-in "cell" that holds the marks of these cells as they are now (taken once, here).
  function undoStand(keys) {
    const before = snapshotOf(keys);
    const stand = new W.Object();
    stand.value = before;
    stand.row = -1;
    stand.column = -1;
    stand.toUndoListEntry = forPage(() => {
      const e = new W.Object();
      e.cell = stand;
      e.value = before;
      e.pencilMarks = new W.Array();
      e.underlinePencilMarks = false;
      e.addQuestionMarkToPencilMarks = false;
      return e;
    });
    stand.removeErrorTint = forPage(() => {});
    stand.render = forPage(() => restoreSnapshot(stand.value));
    return stand;
  }
  function recordUndo(keys) {
    const p = puzzle();
    if (!p || typeof p.addCellsToUndoList !== 'function') return;
    try {
      const list = new W.Array();
      list.push(undoStand(keys));
      p.addCellsToUndoList(list);
    } catch (e) { /* the marks still change, without an Undo step */ }
  }

  // Add corner mark n (1-9) to the selected cells without a digit, or take it off when they all have it already;
  // n = 0 takes every corner mark off. A cell that already has 7 marks takes no new one.
  function markSelection(n) {
    const b = board();
    if (!b || !on() || !canPlay()) return false;
    const cells = (Array.isArray(b.highlightedCells) ? b.highlightedCells.slice() : []).filter((c) => !c.value);
    if (!cells.length) return false;
    const keys = cells.map(keyOf);
    if (!n && keys.every((k) => !marks[k])) return false;
    const off = !!n && keys.every((k) => has(k, n));
    if (n && !off && keys.every((k) => has(k, n) || (marks[k] || []).length >= MAX_MARKS)) return false;
    recordUndo(keys);
    for (const k of keys) {
      if (!n) { delete marks[k]; continue; }
      const list = (marks[k] || []).filter((c) => c !== n);
      if (!off && list.length < MAX_MARKS) list.push(n);
      if (list.length) marks[k] = toList(list);
      else delete marks[k];
    }
    saveMarks();
    paintAll();
    refreshPad();
    const p = puzzle();
    if (p) p._hasChangedSinceLastSave = true;
    return true;
  }

  // For other scripts. Entry modes: on() and toggle(n) (its flag, corner pad and mode tab); Shortcuts' long-press
  // Clear tab: has(keysJson) says whether any of those cells ("r,c") has a corner mark; clear(keysJson) takes them
  // off with no Undo step of its own and returns the stand-in cell from before, for the caller's own Undo list.
  function installApi() {
    const keysOf = (json) => { try { const a = JSON.parse(String(json)); return Array.isArray(a) ? a.map(String) : []; } catch (e) { return []; } };
    const api = {
      on: () => on(),
      ready: () => installed,
      toggle: (n) => markSelection(Math.max(0, Math.min(9, Math.floor(Number(n) || 0)))),
      has: (json) => on() && keysOf(json).some((k) => !!marks[k]),
      clear: (json) => {
        const keys = keysOf(json);
        if (!on() || !keys.some((k) => marks[k])) return null;
        const stand = undoStand(keys);
        for (const k of keys) delete marks[k];
        saveMarks();
        paintAll();
        refreshPad();
        return stand;
      },
    };
    try {
      if (typeof cloneInto === 'function') W.__dksmCornerMarks = cloneInto(api, W, { cloneFunctions: true });
      else W.__dksmCornerMarks = api;
    } catch (e) { /* ignore */ }
  }

  // ---- hooks into the site ----
  function install() {
    const dks = W.DKS;
    if (!dks || !dks.Cell || !dks.puzzle || !dks.puzzle.board || !dks.puzzle.board._cells) return false;
    const cp = dks.Cell.prototype;
    if (typeof cp.render === 'function' && !cp.render[PATCH_FLAG]) {
      const render = cp.render;
      cp.render = forPage(function () {
        const result = render.apply(this, arguments);
        try { paintCell(this); } catch (e) { /* never break the site */ }
        return result;
      });
      cp.render[PATCH_FLAG] = true;
    }
    // The site's Clear (Touchscreen CLEAR key, Laptop/Desktop C) also takes the corner marks off the selected cells,
    // in the same Undo step: the stand-in cell joins the site's own list, and a Clear that changed only corner marks
    // keeps its step. (Cell colours does the same for colours; the two wraps nest.)
    const bp = dks.Board && dks.Board.prototype;
    if (bp && typeof bp._toggleValueInHighlightedCells === 'function' && !bp._toggleValueInHighlightedCells[PATCH_FLAG]) {
      const toggle = bp._toggleValueInHighlightedCells;
      bp._toggleValueInHighlightedCells = forPage(function (c) {
        let keys = null;
        try {
          if (c === CLEAR_KEY && on() && this.highlightedCells && this.highlightedCells.length) {
            keys = [];
            for (let i = 0; i < this.highlightedCells.length; i++) { const k = keyOf(this.highlightedCells[i]); if (marks[k]) keys.push(k); }
            if (!keys.length) keys = null;
          }
        } catch (e) { keys = null; }
        const p = keys && (this._puzzle || puzzle());
        if (!p || typeof p.addCellsToUndoList !== 'function') return toggle.apply(this, arguments);
        const stand = undoStand(keys);
        const own = (name) => Object.prototype.hasOwnProperty.call(p, name);
        const saved = { add: [own('addCellsToUndoList'), p.addCellsToUndoList], remove: [own('removeLastUndoListEntry'), p.removeLastUndoListEntry] };
        const add = p.addCellsToUndoList;
        p.addCellsToUndoList = forPage(function (list) {
          const l = new W.Array();
          for (let i = 0; i < list.length; i++) l.push(list[i]);
          l.push(stand);
          return add.call(this, l);
        });
        p.removeLastUndoListEntry = forPage(function () { /* the marks change, so the step stays */ });
        let result;
        try { result = toggle.apply(this, arguments); }
        finally {
          if (saved.add[0]) p.addCellsToUndoList = saved.add[1]; else delete p.addCellsToUndoList;
          if (saved.remove[0]) p.removeLastUndoListEntry = saved.remove[1]; else delete p.removeLastUndoListEntry;
        }
        for (const k of keys) delete marks[k];
        saveMarks();
        paintAll();
        refreshPad();
        return result;
      });
      bp._toggleValueInHighlightedCells[PATCH_FLAG] = true;
    }
    // Start Again (the site's "Yes" after "Are you sure?") clears every cell and empties the Undo list: the
    // corner marks of this puzzle go too.
    if (bp && typeof bp.startAgain === 'function' && !bp.startAgain[PATCH_FLAG]) {
      const again = bp.startAgain;
      bp.startAgain = forPage(function () {
        const result = again.apply(this, arguments);
        try {
          if (this === board() && Object.keys(marks).length) {
            marks = {};
            saveMarks();
            paintAll();
            refreshPad();
          }
        } catch (e) { /* ignore */ }
        return result;
      });
      bp.startAgain[PATCH_FLAG] = true;
    }
    // The site shows FILL on the number pad when the selected cells hold no digit or pencil mark. Corner marks
    // count too: with one in the selection, the pad shows CLEAR (which takes them off).
    const pp = dks.Puzzle && dks.Puzzle.prototype;
    if (pp && typeof pp.updateControlsBasedOnHighlightedCells === 'function' && !pp.updateControlsBasedOnHighlightedCells[PATCH_FLAG]) {
      const update = pp.updateControlsBasedOnHighlightedCells;
      pp.updateControlsBasedOnHighlightedCells = forPage(function () {
        const result = update.apply(this, arguments);
        try {
          const pad = this._numberPad;
          if (pad && !this._isInCalculatorMode && typeof pad.showClearButton === 'function' && selectionHasMarks()) pad.showClearButton();
        } catch (e) { /* never break the site */ }
        return result;
      });
      pp.updateControlsBasedOnHighlightedCells[PATCH_FLAG] = true;
    }
    loadMarks();
    paintAll();
    installed = true;
    // The cells change size with the page: the font follows.
    let queued = 0;
    window.addEventListener('resize', () => { clearTimeout(queued); queued = setTimeout(paintAll, 120); });
    return true;
  }

  // ---- style ----
  function installStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .cell > .${MARK_CLASS} { position: absolute; transform: translate(-50%, -50%); font-family: Delius, "Comic Sans MS", sans-serif;
        font-weight: 700; line-height: 1; pointer-events: none; z-index: 3; white-space: nowrap; }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  // ---- menu ----
  if (ON_PUZZLE && typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('Corner marks: on / off', () => {
      settings = Object.assign({}, settings, { enabled: !settings.enabled });
      saveSettings();
      paintAll();
    });
  }

  // ---- DKS Scripts settings panel (scripts/dks-settings.user.js) ----
  // Scripts can't read each other's Tampermonkey storage, so they talk through the page, two ways at once:
  // attributes on a shared hidden element (#dksm-bus), which every script sees whatever sandbox it runs in,
  // and page events carrying JSON strings. This script announces itself and its settings; the settings
  // script sends back changes, which are saved here and applied at once.
  const HUB_ID = 'corner-marks';
  const HUB_SCHEMA = [
    { key: 'enabled', label: 'On' },
  ];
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
  function hubAnnounce() {
    const version = typeof GM_info !== 'undefined' && GM_info.script ? GM_info.script.version : '';
    const json = JSON.stringify({ id: HUB_ID, name: 'Corner marks', version, settings: HUB_SCHEMA, values: settings });
    try { hubBus().setAttribute('data-a-' + HUB_ID, json); } catch (err) { /* ignore */ }
    document.dispatchEvent(new CustomEvent('dksm:announce', { detail: json }));
  }
  function hubApply(text) {
    let msg = null;
    try { msg = JSON.parse(text); } catch (err) { return; }
    if (!msg || msg.id !== HUB_ID || !msg.values || typeof msg.values !== 'object') return;
    const next = Object.assign({}, settings);
    for (const { key } of HUB_SCHEMA) if (typeof msg.values[key] === 'boolean') next[key] = msg.values[key];
    settings = next;
    saveSettings();
    if (ON_PUZZLE) { try { paintAll(); } catch (err) { /* ignore */ } }
    hubAnnounce();
  }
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
  // Wait (up to ~10s) for the site's puzzle; if it never appears, do nothing.
  installStyle();
  installApi();
  let tries = 0;
  const wait = setInterval(() => {
    tries += 1;
    if (install() || tries > 40) clearInterval(wait);
  }, 250);
})();
