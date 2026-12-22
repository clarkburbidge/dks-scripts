// ==UserScript==
// @name         DKS Scripts: Cell colours
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.5.1
// @description  On Daily Killer Sudoku: colour cells, up to all 9 colours in a cell, under the digits, marks and cage lines, with tuned light and dark palettes. Colours are put in through the Entry modes script (Touchscreen: hold a number key or the colour pad; Laptop/Desktop: D).
// @author       KillerFun
// @copyright    2026, Clark Burbidge (KillerFun)
// @license      GPL-3.0-only; https://www.gnu.org/licenses/gpl-3.0.html
// @match        https://www.dailykillersudoku.com/*
// @match        https://dailykillersudoku.com/*
// @updateURL    https://gist.github.com/clarkburbidge/d3e98f3016eab38bc47284351d3d818d/raw/dks-cell-colours.user.js
// @downloadURL  https://gist.github.com/clarkburbidge/d3e98f3016eab38bc47284351d3d818d/raw/dks-cell-colours.user.js
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==

// ============================================================================================
// WHAT THIS SCRIPT DOES
// Colours any cells, several colours to a cell, drawn under the digits and cage lines. Each colour change is one
// step on the site's Undo. The way in (the hold flag and colour pad on Touchscreen, D and the tab on
// Laptop/Desktop) is the Entry modes script's, which Corner marks shares, so the two work apart.
//
// WHAT IT TOUCHES (a summary for anyone checking the code before installing)
// - Network: none. It never sends or fetches anything.
// - Storage: Tampermonkey values only: 'dksm.colours' (its on/off setting) and one value per puzzle you
//   colour, 'dksm.colours.puzzle.<puzzle number>', holding which cells have which colours.
// - The page: colour marks on the grid's cells and one style (with the palette, which Entry modes uses for its
//   pads and bar). It also uses the hidden #dksm-bus element that the DKS Scripts settings panel shares.
// - Keys and taps: none of its own.
// - The site's code: it adds a step after the site draws a cell, to paint that cell's colours, and puts
//   colour changes on the site's Undo list. It wraps the site's Clear so that Clear also takes the selected
//   cells' colours off, in the same Undo step; the site's Clear still runs as normal. It never changes your
//   digits or notes.
// - For Entry modes and Shortcuts, it offers small functions on the page: on, ready, toggle (a colour for the
//   selected cells), has and clear (used by the long-press menu's Clear tab and FILL's long press).
//
// HOW IT WORKS, in more detail
// ============================================================================================

// Each number key has a colour (1 red, 2 orange, 3 yellow, 4 green, 5 teal, 6 blue, 7 purple, 8 tan, 9 grey).
// The site's Clear (CLEAR key, or C on Laptop/Desktop) also takes the colours off the selected cells, in the same
// Undo step.
// A cell can hold several colours: a colour is added, or taken off when the selected cells all have it already,
// as the site does with notes. Clearing takes every colour off. Several colours split the cell from its centre
// into equal slices, in colour order: 2 a slash from the top-left corner, 4 an X, the others a line straight up.
// The colour is drawn under the digits, pencil marks, cage sums and cage lines. A selected coloured cell
// shows its colour at 75% over the site's pink highlight, and an outline runs round the whole selection.
// Colours are saved in this browser for each puzzle.

(function () {
  'use strict';

  // The site's own JS objects (DKS) live on the page window; Tampermonkey may sandbox `window`.
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  // Puzzle pages only. Elsewhere the script just answers the settings panel, so a new install shows there too.
  const ON_PUZZLE = /^\/(?:[mkd]\/)?puzzle\//.test(location.pathname);

  // The storage keys this script uses (settings, and the start of each puzzle's colours key), its settings
  // when nothing is saved yet (enabled = on/off), a marker so site routines are never wrapped twice, and the id
  // of its style.
  const SETTINGS_KEY = 'dksm.colours';
  const DATA_PREFIX = 'dksm.colours.puzzle.';
  const DEFAULTS = { enabled: true };
  const PATCH_FLAG = '__dksmCellColours';
  const STYLE_ID = 'dksm-cc-style';
  const CLEAR_KEY = 20; // DKS.Constants.NUMBER_PAD_BUTTON_CLEAR
  // Tuned for the site's white (light) and dark-blue (dark) cells: light pastels, deeper muted shades.
  const LIGHT = ['#f4a6a6', '#ffcf99', '#fff0a0', '#c7e6a4', '#a3e0d8', '#a8c6f2', '#d2bff0', '#dcc6aa', '#c9cdd4'];
  const DARK = ['#7d3a3a', '#7d5730', '#6f6628', '#46672e', '#2a6964', '#33517f', '#5a4585', '#6a5540', '#4e545e'];

  // ---- settings: saved in Tampermonkey's storage for this script only ----
  const gmGet = (k, d) => { try { return typeof GM_getValue === 'function' ? GM_getValue(k, d) : d; } catch (e) { return d; } };
  const gmSet = (k, v) => { try { if (typeof GM_setValue === 'function') GM_setValue(k, v); } catch (e) { /* ignore */ } };
  let settings = Object.assign({}, DEFAULTS, gmGet(SETTINGS_KEY, {}) || {});
  // Save the settings, and helpers: the script is on; the Touchscreen hold is on; the Laptop/Desktop keys are on.
  const saveSettings = () => gmSet(SETTINGS_KEY, settings);
  const on = () => settings.enabled !== false;

  // Firefox: a function handed to the page must be exported to it, or the page can't call it.
  const forPage = (fn) => (typeof exportFunction === 'function' ? exportFunction(fn, W) : fn);

  // Read-only helpers: the site's puzzle and grid, whether this is the Touchscreen layout, whether you can play.
  const puzzle = () => W.DKS && W.DKS.puzzle;
  const board = () => { const p = puzzle(); return p && p.board; };
  const canPlay = () => {
    const p = puzzle();
    return !!(p && p._unpackedOkay && (typeof p.isUserInteractionEnabled !== 'function' || p.isUserInteractionEnabled()));
  };

  // ---- the colours of this puzzle: { "r,c": [1..9, ...] }, each list sorted (0.1 saved one number) ----
  let colours = {};
  let installed = false; // the site's puzzle was found and hooked
  let puzzleKey = null;
  // This puzzle's number, which names where its colours are saved.
  function puzzleId() {
    try { const p = puzzle(); return p && typeof p.id === 'function' ? String(p.id()) : null; } catch (e) { return null; }
  }
  // Read this puzzle's saved colours.
  function loadColours() {
    const id = puzzleId();
    puzzleKey = id ? DATA_PREFIX + id : null;
    const saved = puzzleKey ? gmGet(puzzleKey, null) : null;
    colours = {};
    if (saved && typeof saved === 'object') {
      for (const k of Object.keys(saved)) {
        const list = toList(saved[k]);
        if (list.length) colours[k] = list;
      }
    }
  }
  // Tidy a saved value into a sorted list of colours 1 to 9 (older versions saved a single number).
  function toList(v) {
    const a = Array.isArray(v) ? v : [v];
    return [...new Set(a.map(Number).filter((n) => n >= 1 && n <= 9 && n === Math.floor(n)))].sort((x, y) => x - y);
  }
  // True when cell k has colour n.
  const has = (k, n) => !!colours[k] && colours[k].indexOf(n) >= 0;
  // A cell with several colours is cut from its centre into equal slices, in colour order, clockwise.
  // 2 colours: a slash from the top-left corner; 4: an X. Every other count starts with a line straight up.
  function fillOf(list) {
    if (list.length === 1) return `var(--dksm-c${list[0]})`;
    const n = list.length;
    const from = n === 2 || n === 4 ? -45 : 0;
    const step = 360 / n;
    const stops = list.map((c, i) => `var(--dksm-c${c}) 0 ${+(step * (i + 1)).toFixed(3)}deg`).join(', ');
    return `conic-gradient(from ${from}deg at 50% 50%, ${stops})`;
  }
  // Save this puzzle's colours (an empty puzzle is removed from storage).
  function saveColours() {
    if (!puzzleKey) return;
    gmSet(puzzleKey, Object.keys(colours).length ? Object.assign({}, colours) : null);
  }
  // A cell's name in storage, "row,column", and every cell of the grid.
  const keyOf = (c) => c.row + ',' + c.column;
  function allCells() {
    const b = board();
    return b && b._cells ? [].concat(...b._cells) : [];
  }
  // Show one cell's colours (or none) on the grid.
  function paintCell(c) {
    const el = c && c.element && c.element[0];
    if (!el) return;
    const list = on() ? colours[keyOf(c)] : null;
    if (list && list.length) {
      el.setAttribute('data-dksm-colour', list.join(','));
      el.style.setProperty('--dksm-cc', fillOf(list));
    } else {
      el.removeAttribute('data-dksm-colour');
      el.style.removeProperty('--dksm-cc');
    }
    if (c._highlight && c._highlight !== 'none') el.setAttribute('data-dksm-sel', '');
    else el.removeAttribute('data-dksm-sel');
  }
  // The outline round the whole selection, while it holds a coloured cell: each selected cell gets the
  // edges that don't touch another selected cell.
  let outlineQueued = false;
  // Redraw the outline round the selection once the site has finished drawing.
  function queueOutline() {
    if (outlineQueued) return;
    outlineQueued = true;
    Promise.resolve().then(() => { outlineQueued = false; drawOutline(); });
  }
  // Draw the outline round the whole selection, over coloured cells.
  function drawOutline() {
    const cells = allCells();
    const sel = new Set(cells.filter((c) => c._highlight && c._highlight !== 'none').map(keyOf));
    const show = on() && [...sel].some((k) => colours[k]);
    for (const c of cells) {
      const el = c.element && c.element[0];
      if (!el) continue;
      paintCell(c);
      if (!show || !sel.has(keyOf(c))) { el.removeAttribute('data-dksm-edge'); continue; }
      const edges = [];
      if (!sel.has((c.row - 1) + ',' + c.column)) edges.push('t');
      if (!sel.has((c.row + 1) + ',' + c.column)) edges.push('b');
      if (!sel.has(c.row + ',' + (c.column - 1))) edges.push('l');
      if (!sel.has(c.row + ',' + (c.column + 1))) edges.push('r');
      if (edges.length) el.setAttribute('data-dksm-edge', edges.join(' '));
      else el.removeAttribute('data-dksm-edge');
    }
  }
  const paintAll = () => drawOutline();

  // ---- Undo: one site Undo step per colour change ----
  // The site's Undo restores a cell from what Cell.toUndoListEntry() recorded, through Cell.undo(entry), which
  // sets entry.cell.value and calls entry.cell.render(). A stand-in "cell" here records the colours of the
  // changed cells as its value and puts them back when the site renders it. Shortcuts' Redo works the same way.
  function snapshotOf(keys) {
    const o = {};
    for (const k of keys) o[k] = colours[k] || 0;
    return JSON.stringify(o);
  }
  function restoreSnapshot(text) {
    let o = null;
    try { o = JSON.parse(String(text)); } catch (e) { return; }
    if (!o || typeof o !== 'object') return;
    for (const k of Object.keys(o)) {
      const list = toList(o[k] || []);
      if (list.length) colours[k] = list;
      else delete colours[k];
    }
    saveColours();
    paintAll();
  }
  // A stand-in "cell" that holds the colours of these cells as they are now (taken once, here).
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
  // Put these cells' colours, as they are now, on the site's Undo list as one step.
  function recordUndo(keys) {
    const p = puzzle();
    if (!p || typeof p.addCellsToUndoList !== 'function') return;
    try {
      const list = new W.Array();
      list.push(undoStand(keys));
      p.addCellsToUndoList(list);
    } catch (e) { /* the colour still changes, without an Undo step */ }
  }
  // For other scripts. Entry modes: on() and toggle(n) (n = 0 clears). Shortcuts' long-press Clear tab and Entry
  // modes' FILL long press: W.__dksmCellColours.has(keysJson) says whether any of
  // those cells ("r,c") has a colour; clear(keysJson) takes their colours off with no Undo step of its own and
  // returns the stand-in cell from before, for the caller's own addCellsToUndoList list (one Undo step).
  function installApi() {
    const keysOf = (json) => { try { const a = JSON.parse(String(json)); return Array.isArray(a) ? a.map(String) : []; } catch (e) { return []; } };
    const api = {
      on: () => on(),
      ready: () => installed,
      toggle: (n) => colourSelection(Math.max(0, Math.min(9, Math.floor(Number(n) || 0)))),
      has: (json) => on() && keysOf(json).some((k) => !!colours[k]),
      clear: (json) => {
        const keys = keysOf(json);
        if (!on() || !keys.some((k) => colours[k])) return null;
        const stand = undoStand(keys);
        for (const k of keys) delete colours[k];
        saveColours();
        paintAll();
        return stand;
      },
    };
    try {
      if (typeof cloneInto === 'function') W.__dksmCellColours = cloneInto(api, W, { cloneFunctions: true });
      else W.__dksmCellColours = api;
    } catch (e) { /* ignore */ }
  }

  // Add colour n (1-9) to the selected cells, or take it off when they all have it already, as the site
  // does with notes; n = 0 takes every colour off.
  function colourSelection(n) {
    const b = board();
    if (!b || !on() || !canPlay()) return false;
    const cells = Array.isArray(b.highlightedCells) ? b.highlightedCells.slice() : [];
    if (!cells.length) return false;
    const keys = cells.map(keyOf);
    if (!n && keys.every((k) => !colours[k])) return false;
    const off = !!n && keys.every((k) => has(k, n));
    recordUndo(keys);
    for (const k of keys) {
      if (!n) { delete colours[k]; continue; }
      const list = (colours[k] || []).filter((c) => c !== n);
      if (!off) list.push(n);
      if (list.length) colours[k] = toList(list);
      else delete colours[k];
    }
    saveColours();
    paintAll();
    return true;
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
        try { paintCell(this); queueOutline(); } catch (e) { /* never break the site */ }
        return result;
      });
      cp.render[PATCH_FLAG] = true;
    }
    // The site's Clear (Touchscreen CLEAR key, Laptop/Desktop C) also takes the colours off the selected cells,
    // in the same Undo step: the stand-in cell joins the site's own list, and a Clear that changed only colours
    // keeps its step.
    const bp = dks.Board && dks.Board.prototype;
    if (bp && typeof bp._toggleValueInHighlightedCells === 'function' && !bp._toggleValueInHighlightedCells[PATCH_FLAG]) {
      const toggle = bp._toggleValueInHighlightedCells;
      bp._toggleValueInHighlightedCells = forPage(function (c) {
        let keys = null;
        try {
          if (c === CLEAR_KEY && on() && this.highlightedCells && this.highlightedCells.length) {
            keys = [];
            for (let i = 0; i < this.highlightedCells.length; i++) { const k = keyOf(this.highlightedCells[i]); if (colours[k]) keys.push(k); }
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
        p.removeLastUndoListEntry = forPage(function () { /* the colours change, so the step stays */ });
        let result;
        try { result = toggle.apply(this, arguments); }
        finally {
          if (saved.add[0]) p.addCellsToUndoList = saved.add[1]; else delete p.addCellsToUndoList;
          if (saved.remove[0]) p.removeLastUndoListEntry = saved.remove[1]; else delete p.removeLastUndoListEntry;
        }
        for (const k of keys) delete colours[k];
        saveColours();
        paintAll();
        return result;
      });
      bp._toggleValueInHighlightedCells[PATCH_FLAG] = true;
    }
    loadColours();
    paintAll();
    installed = true;
    return true;
  }

  // ---- style ----
  function installStyle() {
    if (document.getElementById(STYLE_ID)) return;
    let css = 'html { ' + LIGHT.map((c, i) => `--dksm-c${i + 1}: ${c};`).join(' ') + ' }\n' +
      'html.dark-mode { ' + DARK.map((c, i) => `--dksm-c${i + 1}: ${c};`).join(' ') + ' }\n';
    for (let i = 1; i <= 9; i++) css += `.dksm-cc-c${i} { --dksm-cc: var(--dksm-c${i}); }\n`;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = css + `
      /* Under the cell's digits and marks (and the canvas with the cage lines), over its background. */
      .cell[data-dksm-colour]::before { content: ""; position: absolute; inset: 0; z-index: -1; background: var(--dksm-cc); pointer-events: none; }
      .cell[data-dksm-colour][data-dksm-sel]::before { opacity: .75; }
      .cell[data-dksm-edge]::after { content: ""; position: absolute; inset: 0; z-index: 1; pointer-events: none; box-sizing: border-box;
        border: 0 solid #b02fb0; }
      html.dark-mode .cell[data-dksm-edge]::after { border-color: #ff7bff; }
      .cell[data-dksm-edge~="t"]::after { border-top-width: 3px; }
      .cell[data-dksm-edge~="b"]::after { border-bottom-width: 3px; }
      .cell[data-dksm-edge~="l"]::after { border-left-width: 3px; }
      .cell[data-dksm-edge~="r"]::after { border-right-width: 3px; }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  // ---- Tampermonkey menu: on/off ----
  if (ON_PUZZLE && typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('Cell colours: on / off', () => {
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
  const HUB_ID = 'cell-colours';
  const HUB_SCHEMA = [
    { key: 'enabled', label: 'On' },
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
    const json = JSON.stringify({ id: HUB_ID, name: 'Cell colours', version, settings: HUB_SCHEMA, values: settings });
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
    saveSettings();
    if (ON_PUZZLE) { try { paintAll(); } catch (err) { /* ignore */ } }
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
  // Wait (up to ~10s) for the site's puzzle; if it never appears, do nothing.
  installStyle();
  installApi();
  let tries = 0;
  const wait = setInterval(() => {
    tries += 1;
    if (install() || tries > 40) clearInterval(wait);
  }, 250);
})();
