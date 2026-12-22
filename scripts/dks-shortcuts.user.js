// ==UserScript==
// @name         DKS Scripts: Shortcuts
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.4.6
// @description  On Daily Killer Sudoku: Redo, select a row/column/box/cage, show every cell with a digit, fade combinations by key, and keys for Pause, Calculator and Start Again, listed with the site's own keyboard shortcuts. Phone: Redo next to Undo, long-press a cell, double-tap a digit.
// @author       KillerFun
// @copyright    2026, Clark Burbidge (KillerFun)
// @license      GPL-3.0-only; https://www.gnu.org/licenses/gpl-3.0.html
// @match        https://www.dailykillersudoku.com/*
// @match        https://dailykillersudoku.com/*
// @updateURL    https://gist.github.com/clarkburbidge/d014744fcc30b0a8cd69f2b28c352f1e/raw/dks-shortcuts.user.js
// @downloadURL  https://gist.github.com/clarkburbidge/d014744fcc30b0a8cd69f2b28c352f1e/raw/dks-shortcuts.user.js
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==

// ============================================================================================
// WHAT THIS SCRIPT DOES
// Adds Redo, quick ways to select (or clear) a row, column, box or cage, a long-press menu and double-tap
// on Touchscreen, keys to fade combinations by digit, keys for the timer, Calculator and Start Again,
// Touchscreen tabs in the Combinations and Calculator windows, and a tidier key list on Laptop/Desktop.
// Each part is a setting.
//
// WHAT IT TOUCHES (a summary for anyone checking the code before installing)
// - Network: none. It never sends or fetches anything.
// - Storage: one Tampermonkey value, 'dksm.shortcuts', holding its on/off settings. Nothing else.
// - The page: the Redo buttons, the long-press menu, the tabs, a short sign over the number pad or grid,
//   highlight classes on the grid's cells, one style, and a fold on the site's key list. The only HTML it
//   writes is its own fixed markup and icons. It also uses the hidden #dksm-bus element that the DKS
//   Scripts settings panel shares.
// - Keys and taps: it listens for the keys listed below and for presses on the grid and its tabs (never
//   while you type in a box or a site dialog is open). Every other key and tap goes to the site. No key or
//   tap is recorded or saved.
// - The site's code: it wraps the site's Undo (to remember what Redo can put back), the routines that add
//   to the Undo list (a new change empties Redo), the grid's touch handling (select when the finger lifts),
//   and the Combinations window's drawing (to put the tabs back). Selecting, clearing and fading go through
//   the site's own routines, so each is one step on the site's Undo.
// - It uses Cell colours' two small page functions, when that script is installed, to clear colours, and the
//   same two from Corner marks, when that is installed, to clear corner marks.
//
// HOW IT WORKS, in more detail
// ============================================================================================

// Shortcuts (each part can be switched off in the DKS Scripts panel):
//   Redo            Shift+Backspace (Ctrl+Y and Ctrl+Shift+Z work too, unlisted). Touchscreen: "Redo" at the right of the Undo row in
//                   the Menu tab. Laptop/Desktop: "Redo" in the Puzzle Menu. Undo stays the site's own.
//   Select units    R row, I column (C is the site's Clear), B box, G cage, around the current cell.
//                   Touchscreen: long-press a cell for a popup with tabs. Select: Row, Column, Box, Cage, Band,
//                   Stack, with + buttons that add the next row or column out (press again for more) and the 8
//                   boxes around; a + off the grid is greyed. Clear: Row, Column, Box, Cage, Band, Stack, Selection or
//                   Grid, then Values, Pencil marks, Corner marks (with Corner marks), Colours (with Cell colours) or All (one Undo step). Notes (from Cell notes). ✕ or a tap outside closes it.
//   Hold keeps      Touchscreen: a tap on the grid selects the cell when the finger lifts, not when it lands, so a
//                   long press leaves the selection as it was. The cell under the finger has a light highlight
//                   meanwhile, which goes if the press becomes a long press. A drag passes to the site as soon as
//                   the finger reaches another cell, starting from the first cell, so it selects as before.
//   Add units       (off until switched on) With cells selected, the popup's Row, Column, Box and Cage add to the
//                   selection. Holding one tints the cells it would add; one that adds nothing is greyed; one that
//                   would overlap a selected row, column or box has an amber dot and tints the shared cells.
//                   Laptop/Desktop: Shift+R, Shift+I, Shift+B, Shift+G add the house at the cursor.
//   Show a digit    Double-click or double-tap a placed digit: every cell with that digit placed gets a dashed
//                   magenta ring, every cell with it in its notes a dotted one. The selection doesn't change; the
//                   rings go at the next tap or key.
//   Fade by key     Alt plus any digit 1 to 9 fades every combination containing that digit; Shift+Alt plus
//                   the digit fades every combination without it. Works
//                   on the Calculator when it's active (its tab is open on Touchscreen; on Laptop/Desktop once you
//                   type in it or click it, until the selection changes, or while Fill outlines it green), else
//                   the Combinations panel. Fades go on the Undo list like a tap on a combination. Each fade
//                   flashes "−9" or "!9" in a green square over the number pad (or the grid without one) for a
//                   second, then it fades out; taps pass through it.
//   Button keys     T pause/start the timer, K open the Calculator, Alt+A Start Again (the site still asks).
//   Touchscreen tabs  Touchscreen (phones and tablets): tabs on the bottom edge of the Combinations window, beside Cell notes' ✎.
//                   − or ! tapped: the next number-pad digit fades the combinations with it (−) or without it (!)
//                   instead of going into the cells; held: stays on (a lock shows) until tapped again. A
//                   see-through sign over the number pad shows while one is on. Eye: Show/Hide combinations
//                   (the site's own setting). Arrows: Reset, every combination back. The Calculator
//                   window gets − ! and Reset too (they act on its combinations). Each
//                   (− and ! together, Show/Hide, Reset) has its own setting; the tabs share the window's width.
// Keys never act while typing in a box, while a site dialog is open, or with Ctrl/Alt where not listed.

(function () {
  'use strict';

  // The site's own JS objects (DKS) live on the page window; Tampermonkey may sandbox `window`.
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  // Puzzle pages only. Elsewhere the script just answers the settings panel, so a new install shows there too.
  const ON_PUZZLE = /^\/(?:[mkd]\/)?puzzle\//.test(location.pathname);

  // The one storage key this script uses, its settings when nothing is saved yet (enabled = on/off, then
  // one switch per part; Add units starts off), a marker so site routines are never wrapped twice, ids, and
  // how long a press counts as long and two taps count as a double tap (ms).
  const SETTINGS_KEY = 'dksm.shortcuts';
  const DEFAULTS = { enabled: true, redo: true, selectUnits: true, addUnits: false, holdKeeps: true, showDigit: true, fadeKeys: true, buttonKeys: true, foldIntro: true, fadeTabs: true, hideTab: true, resetTab: true };
  const PATCH_FLAG = '__dksmShortcuts';
  const STYLE_ID = 'dksm-shortcuts-style';
  const POPUP_ID = 'dksm-unit-popup';
  const LONG_PRESS_MS = 550;
  const DOUBLE_TAP_MS = 350;

  // ---- settings: saved in Tampermonkey's storage for this script only ----
  function loadSettings() {
    try {
      const saved = typeof GM_getValue === 'function' ? GM_getValue(SETTINGS_KEY, {}) : {};
      const out = Object.assign({}, DEFAULTS, saved || {});
      // 0.2.7 test builds had one comboTabs switch for all four tabs.
      if (saved && saved.comboTabs === false) out.fadeTabs = out.hideTab = out.resetTab = false;
      delete out.comboTabs;
      return out;
    } catch (e) {
      return Object.assign({}, DEFAULTS);
    }
  }
  // Save the settings. A failure is ignored: the script keeps working with what it has.
  function saveSettings(s) {
    try { if (typeof GM_setValue === 'function') GM_setValue(SETTINGS_KEY, s); } catch (e) { /* ignore */ }
  }
  let settings = loadSettings();
  // True when the script is on and this part of it is switched on.
  const on = (key) => settings.enabled !== false && !!settings[key];

  // Firefox: a function handed to the page must be exported to it, or the page can't call it.
  const forPage = (fn) => (typeof exportFunction === 'function' ? exportFunction(fn, W) : fn);

  // Read-only helpers: the site's puzzle and grid, and whether you can play it now.
  const puzzle = () => W.DKS && W.DKS.puzzle;
  const board = () => { const p = puzzle(); return p && p.board; };
  const canPlay = () => {
    const p = puzzle();
    return !!(p && p._unpackedOkay && (typeof p.isUserInteractionEnabled !== 'function' || p.isUserInteractionEnabled()));
  };

  // ======================= Redo =======================
  // The site's undo list holds entries that restore the state *before* a change. When Undo runs, this
  // script notes which entries it took off and the state they replaced; Redo puts that state back and
  // returns the entries to the undo list, so Undo works again. Any new change empties the redo list.
  let redoStack = [];
  let redoListRef = null; // the undo list the redo stack belongs to (Start Again replaces it)
  let redoing = false;

  // What a cell or combination looks like now, in the form the site's Undo uses.
  function snapshot(entry) {
    const e = entry._entry;
    if (entry.type === W.DKS.UndoListEntry.CELL) return { type: entry.type, data: e.cell.toUndoListEntry() };
    return { type: entry.type, data: e.combination.toUndoListEntry() };
  }
  // Put a cell or combination back to a snapshot, through the site's own Undo routines.
  function restore(snap) {
    if (snap.type === W.DKS.UndoListEntry.CELL) W.DKS.Cell.undo(snap.data);
    else W.DKS.Combination.undo(snap.data);
  }
  // True when there is something to redo (Start Again empties it).
  function redoAvailable() {
    const p = puzzle();
    if (!p || p._undoList !== redoListRef) redoStack = [];
    return on('redo') && redoStack.length > 0;
  }
  // Redo the last Undo, and put it back on the Undo list so Undo works again.
  function redo() {
    const p = puzzle();
    if (!p || !canPlay() || !redoAvailable()) return false;
    const rec = redoStack.pop();
    redoing = true;
    try {
      for (const s of rec.after) restore(s);
      for (const entry of rec.removed) p._undoList.push(entry);
      p._hasChangedSinceLastSave = true;
      p.updateControlsBasedOnHighlightedCells();
      p.board.checkIfSolved(true);
    } finally {
      redoing = false;
    }
    updateRedoButtons();
    return true;
  }

  // Wrap the site's Undo to remember what it took away, and its Undo list routines so a new change
  // empties Redo. The site's routines still run, unchanged.
  function installRedo() {
    const proto = W.DKS.Puzzle.prototype;
    if (proto.undo[PATCH_FLAG]) return;
    const undo = proto.undo;
    proto.undo = forPage(function () {
      const list = this._undoList;
      const before = list ? list.slice() : [];
      const after = before.map(snapshot); // current state of everything an entry could restore
      const result = undo.apply(this, arguments);
      if (list && this._undoList === list && list.length < before.length) {
        const n = list.length;
        if (redoListRef !== list) { redoStack = []; redoListRef = list; }
        redoStack.push({ removed: before.slice(n), after: after.slice(n) });
      }
      updateRedoButtons();
      return result;
    });
    proto.undo[PATCH_FLAG] = true;
    // A new change makes the redo list stale.
    for (const name of ['addCellsToUndoList', 'addCombinationToUndoList']) {
      const original = proto[name];
      if (typeof original !== 'function') continue;
      proto[name] = forPage(function () {
        if (!redoing) { redoStack = []; updateRedoButtons(); }
        return original.apply(this, arguments);
      });
      proto[name][PATCH_FLAG] = true;
    }
  }

  // The site's own Undo icon (Font Awesome <i>, or the <svg> it may become), mirrored. Falls back to a plain arrow.
  function flippedUndoIcon(undoItem) {
    const src = undoItem.querySelector('i, svg');
    let icon;
    if (src) {
      icon = src.cloneNode(true);
      icon.removeAttribute('id');
    } else {
      icon = document.createElement('span');
      icon.textContent = '↷';
    }
    icon.classList.add('dksm-redo-icon');
    return icon;
  }

  // Redo buttons: phone (right half of the Undo row) and desktop (Puzzle Menu item after Undo).
  function installRedoButtons() {
    const phoneUndo = document.querySelector('#puzzleSmallMenu li.sm-menu-undo');
    if (phoneUndo && !phoneUndo.querySelector('.dksm-redo')) {
      const b = document.createElement('span');
      b.className = 'dksm-redo';
      b.setAttribute('role', 'button');
      b.appendChild(flippedUndoIcon(phoneUndo));
      const t = document.createElement('span');
      t.textContent = 'Redo';
      b.appendChild(t);
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); redo(); });
      phoneUndo.appendChild(b);
    }
    const deskUndo = [...document.querySelectorAll('#puzzleMenu li')].find((li) => /undo\(/.test(li.getAttribute('onclick') || ''));
    if (deskUndo && !document.querySelector('#puzzleMenu li.dksm-redo-item')) {
      const li = document.createElement('li');
      li.className = 'dksm-redo-item';
      const icon = flippedUndoIcon(deskUndo);
      const label = document.createElement('span');
      label.textContent = 'Redo';
      li.appendChild(icon);
      li.appendChild(label);
      li.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); redo(); });
      deskUndo.after(li);
    }
    updateRedoButtons();
  }
  // Show or hide the Redo buttons, and grey them when there is nothing to redo.
  function updateRedoButtons() {
    const show = on('redo');
    const can = redoAvailable();
    for (const el of document.querySelectorAll('.dksm-redo, .dksm-redo-item')) {
      el.style.display = show ? '' : 'none';
      el.classList.toggle('dksm-redo-none', !can);
    }
  }

  // ======================= Selecting units =======================
  function boxDims(n) {
    const rows = Math.floor(Math.sqrt(n));
    return { rows, cols: n / rows };
  }
  // The cells of a row, column, box or cage around a cell.
  function unitCells(kind, cell) {
    const b = board();
    const n = b.size;
    const all = [].concat(...b._cells);
    if (kind === 'row') return all.filter((c) => c.row === cell.row);
    if (kind === 'column') return all.filter((c) => c.column === cell.column);
    if (kind === 'box') {
      const { rows, cols } = boxDims(n);
      const r0 = Math.floor(cell.row / rows) * rows;
      const c0 = Math.floor(cell.column / cols) * cols;
      return all.filter((c) => c.row >= r0 && c.row < r0 + rows && c.column >= c0 && c.column < c0 + cols);
    }
    if (kind === 'cage') return cell.cage ? cell.cage.cells.slice() : [cell];
    return [];
  }
  // The cell at the cursor, or the first selected cell.
  function currentCell() {
    const b = board();
    if (!b) return null;
    return b._currentCursor || (b.highlightedCells && b.highlightedCells[b.highlightedCells.length - 1]) || null;
  }
  // Select a whole row, column, box or cage.
  function selectUnit(kind, cell) {
    const b = board();
    cell = cell || currentCell();
    if (!b || !cell || !canPlay()) return false;
    const cells = unitCells(kind, cell);
    if (!cells.length) return false;
    b._removeHighlightFromHighlightedCells();
    b._currentCursor = cell;
    b.highlightedCells = cells;
    b._drawHighlightedCells();
    if (typeof puzzle().focus === 'function') puzzle().focus();
    return true;
  }

  // Add a unit through `cell` to `base` (the selection to keep); the cursor goes to `cell`.
  function addUnit(kind, cell, base) {
    const b = board();
    if (!b || !cell || !canPlay()) return false;
    const have = new Set(base);
    const cells = base.concat(unitCells(kind, cell).filter((c) => !have.has(c)));
    b._removeHighlightFromHighlightedCells();
    b._currentCursor = cell;
    b.highlightedCells = cells;
    b._drawHighlightedCells();
    if (typeof puzzle().focus === 'function') puzzle().focus();
    return true;
  }
  // What adding a unit would do: the new cells, and the cells it shares with a selected row, column or box.
  function addPlan(kind, cell, base) {
    const have = new Set(base);
    const cells = unitCells(kind, cell);
    const adds = cells.filter((c) => !have.has(c));
    let shared = [];
    if (kind !== 'cage' && adds.length) {
      const all = [].concat(...board()._cells);
      const houses = [];
      for (const c of all) for (const k of ['row', 'column', 'box']) houses.push(unitCells(k, c));
      const whole = houses.filter((h) => h.every((c) => have.has(c)));
      const inUnit = new Set(cells);
      shared = cells.filter((c) => have.has(c) && whole.some((h) => h.indexOf(c) !== -1 && h.some((x) => inUnit.has(x))));
    }
    return { adds, shared };
  }
  // Tint the cells an Add button would add, and the shared cells of an overlap.
  function setPreview(plan) {
    for (const el of document.querySelectorAll('.dksm-add-preview, .dksm-add-overlap')) el.classList.remove('dksm-add-preview', 'dksm-add-overlap');
    if (!plan) return;
    for (const c of plan.adds) { const el = c.element && c.element[0]; if (el) el.classList.add('dksm-add-preview'); }
    for (const c of plan.shared) { const el = c.element && c.element[0]; if (el) el.classList.add('dksm-add-overlap'); }
  }
  // The light highlight on the cell under the finger, before it is selected.
  function setPressed(cell) {
    for (const el of document.querySelectorAll('.dksm-add-pressed')) el.classList.remove('dksm-add-pressed');
    const el = cell && cell.element && cell.element[0];
    if (el) el.classList.add('dksm-add-pressed');
  }

  // Touchscreen: long-press a cell for a popup with tabs. The selection stays as it was (see select on release).
  //   Select: Row, Column, Box, Cage, Band, Stack through the pressed cell (with "add units" on and cells already
  //           selected, they add to the selection). The + buttons beside Row and Column add the next row or column
  //           out (press again for more); the 8 round Box add the box on that side. A + off the grid is greyed.
  //           Holding a button tints what it would add. The popup stays open, so the + buttons can keep going.
  //   Clear:  where (Row, Column, Box, Cage of the pressed cell, the Selection, or the whole Grid), then Values,
  //           Pencil marks or All. One Undo step brings them back.
  //   Notes:  added by Cell notes, when it runs: a note for the selected cells.
  // ✕, a tap outside it or any key closes it.
  const allCells = () => [].concat(...board()._cells);
  // The cells of the band (three rows) or stack (three columns) around a cell.
  function bandCells(cell, which) {
    const b = board();
    const { rows, cols } = boxDims(b.size);
    if (which === 'band') { const r0 = Math.floor(cell.row / rows) * rows; return allCells().filter((c) => c.row >= r0 && c.row < r0 + rows); }
    const c0 = Math.floor(cell.column / cols) * cols;
    return allCells().filter((c) => c.column >= c0 && c.column < c0 + cols);
  }
  // Select exactly these cells, through the site's own selection routines.
  function setSelection(cells, cursor) {
    const b = board();
    if (!b || !canPlay()) return false;
    b._removeHighlightFromHighlightedCells();
    b._currentCursor = cursor;
    b.highlightedCells = cells;
    b._drawHighlightedCells();
    const p = puzzle();
    if (typeof p.updateControlsBasedOnHighlightedCells === 'function') p.updateControlsBasedOnHighlightedCells();
    return true;
  }
  // Two lists of cells joined without repeats, and one list without repeats.
  const union = (a, b) => { const have = new Set(a); return a.concat(b.filter((c) => !have.has(c))); };
  const unique = (list) => [...new Set(list)];

  // Cell colours (0.3.1 and later) offers a page-level hook to clear colours without an Undo step of its own; it hands
  // back a stand-in cell that puts them back, which goes into the same Undo step as the values and marks.
  const colourHook = () => {
    const h = W.__dksmCellColours;
    return h && typeof h.has === 'function' && typeof h.clear === 'function' ? h : null;
  };
  // Corner marks offers the same hook for its corner marks.
  const cornerHook = () => {
    const h = W.__dksmCornerMarks;
    return h && typeof h.has === 'function' && typeof h.clear === 'function' ? h : null;
  };
  // Cells as "row,column" text for Cell colours, and whether any of them has a colour.
  const keysOf = (cells) => JSON.stringify(cells.map((c) => c.row + ',' + c.column));
  const hasColours = (cells) => { const h = colourHook(); try { return !!(h && h.has(keysOf(cells))); } catch (e) { return false; } };
  const hasCorners = (cells) => { const h = cornerHook(); try { return !!(h && h.has(keysOf(cells))); } catch (e) { return false; } };
  // What a Clear button would clear in a cell: values, marks, all (values and marks; colours separately).
  const clearsIn = (c, what) => !c.isValueFixed && (((what === 'values' || what === 'all') && c.value)
    || ((what === 'marks' || what === 'all') && c.pencilMarks && c.pencilMarks.length));
  // Clearing values, pencil marks, colours or all of them from cells, as one Undo step (as Snapshots' roll back does).
  function clearCells(cells, what) {
    const p = puzzle();
    if (!p || !canPlay() || !W.DKS.UndoListEntry) return 0;
    const hit = what === 'colours' || what === 'corners' ? [] : cells.filter((c) => clearsIn(c, what));
    const list = new W.Array();
    for (const c of hit) list.push(c);
    if ((what === 'colours' || what === 'all') && hasColours(cells)) {
      try { const stand = colourHook().clear(keysOf(cells)); if (stand) list.push(stand); } catch (e) { /* colours stay */ }
    }
    if ((what === 'corners' || what === 'all') && hasCorners(cells)) {
      try { const stand = cornerHook().clear(keysOf(cells)); if (stand) list.push(stand); } catch (e) { /* corner marks stay */ }
    }
    if (!list.length) return 0;
    // One Undo step: the site records each cell as it is now (the stand-in recorded the colours before it cleared them).
    p.addCellsToUndoList(list);
    for (const c of hit) {
      if (what !== 'marks') c.value = 0;
      if (what !== 'values') c.pencilMarks.splice(0);
      // (what is values, marks or all here: colours or corner marks alone clear no cells)
      c.removeErrorTint();
      c.render();
    }
    p._hasChangedSinceLastSave = true;
    if (typeof p.updateControlsBasedOnHighlightedCells === 'function') p.updateControlsBasedOnHighlightedCells();
    return hit.length;
  }
  // Tint the cells a Clear button would clear.
  function setClearPreview(cells) {
    for (const el of document.querySelectorAll('.dksm-clear-preview')) el.classList.remove('dksm-clear-preview');
    for (const c of cells || []) { const el = c.element && c.element[0]; if (el) el.classList.add('dksm-clear-preview'); }
  }

  let popState = null;
  // The Touchscreen long-press menu, with its Select, Clear and Notes tabs, next to the pressed cell.
  function showUnitPopup(cell, x, y, base) {
    closeUnitPopup();
    const b = board();
    if (!b) return;
    const n = b.size;
    const { rows: bh, cols: bw } = boxDims(n);
    const start = Array.isArray(b.highlightedCells) ? b.highlightedCells.slice() : (base || []);
    const st = popState = {
      cell,
      add: on('addUnits') && start.length > 0 && !(start.length === 1 && start[0] === cell),
      top: cell.row, bottom: cell.row, left: cell.column, right: cell.column,
      where: start.length > 1 ? 'selection' : 'row',
    };
    setPressed(cell);
    const pop = document.createElement('div');
    pop.id = POPUP_ID;
    const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
    const mk = (tag, cls, text) => { const el = document.createElement(tag); if (cls) el.className = cls; if (text != null) el.textContent = text; return el; };
    const btn = (cls, text) => { const el = mk('button', cls, text); el.type = 'button'; return el; };
    const press = (el, act, preview) => {
      el.addEventListener('click', (e) => { stop(e); if (!el.disabled) act(); });
      if (preview) {
        const show = () => { if (!el.disabled) setPreview(preview()); };
        const hide = () => setPreview(null);
        el.addEventListener('touchstart', show, { passive: true });
        el.addEventListener('mouseenter', show);
        for (const t of ['touchend', 'touchcancel']) el.addEventListener(t, hide, { passive: true });
        el.addEventListener('mouseleave', hide);
      }
    };

    // ---- tabs ----
    const tabs = mk('div', 'dksm-unit-tabs');
    const close = btn('dksm-unit-close', '✕');
    close.setAttribute('aria-label', 'Close');
    close.addEventListener('click', (e) => { stop(e); closeUnitPopup(); });
    for (const [id, label] of [['select', 'Select'], ['clear', 'Clear']]) {
      const t = btn('dksm-unit-tab', label);
      t.dataset.tab = id;
      tabs.appendChild(t);
    }
    tabs.appendChild(close);
    pop.appendChild(tabs);
    const paneSel = mk('div', 'dksm-unit-pane'); paneSel.dataset.pane = 'select';
    const paneClr = mk('div', 'dksm-unit-pane'); paneClr.dataset.pane = 'clear';
    pop.appendChild(paneSel);
    pop.appendChild(paneClr);
    const showTab = (id) => {
      for (const t of pop.querySelectorAll('.dksm-unit-tabs [data-tab]')) t.classList.toggle('dksm-on', t.dataset.tab === id);
      for (const p of pop.querySelectorAll('.dksm-unit-pane')) p.hidden = p.dataset.pane !== id;
      st.tab = id;
      setPreview(null);
      if (id === 'clear') renderClear(); else setClearPreview(null);
      place();
    };
    tabs.addEventListener('click', (e) => {
      const t = e.target.closest && e.target.closest('[data-tab]');
      if (!t) return;
      stop(e);
      showTab(t.dataset.tab);
    });

    // ---- Select ----
    const sel = () => (Array.isArray(board().highlightedCells) ? board().highlightedCells.slice() : []);
    const rowsBetween = (a, z) => allCells().filter((c) => c.row >= a && c.row <= z);
    const colsBetween = (a, z) => allCells().filter((c) => c.column >= a && c.column <= z);
    const boxAt = (br, bc) => allCells().filter((c) => Math.floor(c.row / bh) === br && Math.floor(c.column / bw) === bc);
    const myBr = Math.floor(cell.row / bh), myBc = Math.floor(cell.column / bw);
    const boxRows = n / bh, boxCols = n / bw;
    // What each button would select: { cells, adds, shared } (shared: overlaps a selected row, column or box).
    const unitPlan = (kind) => {
      const unit = kind === 'band' || kind === 'stack' ? bandCells(cell, kind) : unitCells(kind, cell);
      if (!st.add) return { cells: unit, adds: unit, shared: [] };
      const p = kind === 'band' || kind === 'stack' ? { adds: unit.filter((c) => sel().indexOf(c) === -1), shared: [] } : addPlan(kind, cell, sel());
      return { cells: union(sel(), unit), adds: p.adds, shared: p.shared };
    };
    const plusPlan = (dir) => {
      let extra = null, next = null;
      // Each + adds only the row, column or box it names, never the pressed cell's own unit.
      if (dir === 'up' && st.top > 0) { next = { top: st.top - 1 }; extra = rowsBetween(st.top - 1, st.top - 1); }
      if (dir === 'down' && st.bottom < n - 1) { next = { bottom: st.bottom + 1 }; extra = rowsBetween(st.bottom + 1, st.bottom + 1); }
      if (dir === 'left' && st.left > 0) { next = { left: st.left - 1 }; extra = colsBetween(st.left - 1, st.left - 1); }
      if (dir === 'right' && st.right < n - 1) { next = { right: st.right + 1 }; extra = colsBetween(st.right + 1, st.right + 1); }
      if (Array.isArray(dir)) {
        const br = myBr + dir[0], bc = myBc + dir[1];
        if (br >= 0 && br < boxRows && bc >= 0 && bc < boxCols) extra = boxAt(br, bc);
      }
      if (!extra) return null;
      const now = sel();
      return { cells: union(now, extra), adds: extra.filter((c) => now.indexOf(c) === -1), shared: [], next };
    };
    const renderSelect = () => {
      paneSel.textContent = '';
      const unitBtn = (kind, label) => {
        const el = btn('dksm-unit-b', label);
        el.dataset.unit = kind;
        const plan = unitPlan(kind);
        if (st.add && !plan.adds.length) el.disabled = true;
        if (st.add && plan.shared.length) el.classList.add('dksm-unit-overlap');
        press(el, () => {
          const p = unitPlan(kind);
          setSelection(p.cells, cell);
          st.top = st.bottom = cell.row;
          st.left = st.right = cell.column;
          renderSelect();
        }, () => unitPlan(kind));
        return el;
      };
      const plusBtn = (dir, key) => {
        const el = btn('dksm-unit-b dksm-unit-plus', '+');
        el.dataset.plus = key;
        const plan = plusPlan(dir);
        if (!plan || !plan.adds.length) el.disabled = true;
        press(el, () => {
          const p = plusPlan(dir);
          if (!p) return;
          setSelection(p.cells, cell);
          if (p.next) Object.assign(st, p.next);
          renderSelect();
        }, () => plusPlan(dir));
        return el;
      };
      const grid = mk('div', 'dksm-unit-grid');
      const left = mk('div', 'dksm-unit-col');
      const rowG = mk('div', 'dksm-unit-stackv');
      rowG.append(plusBtn('up', 'row-up'), unitBtn('row', 'Row'), plusBtn('down', 'row-down'));
      const colG = mk('div', 'dksm-unit-stackh');
      colG.append(plusBtn('left', 'col-left'), unitBtn('column', 'Column'), plusBtn('right', 'col-right'));
      left.append(rowG, colG);
      const boxG = mk('div', 'dksm-unit-box');
      for (const dr of [-1, 0, 1]) for (const dc of [-1, 0, 1]) {
        boxG.appendChild(dr === 0 && dc === 0 ? unitBtn('box', 'Box') : plusBtn([dr, dc], 'box' + (dr + 1) + (dc + 1)));
      }
      grid.append(left, boxG);
      const bottom = mk('div', 'dksm-unit-three');
      bottom.append(unitBtn('band', 'Band'), unitBtn('stack', 'Stack'), unitBtn('cage', 'Cage'));
      paneSel.append(grid, bottom);
    };

    // ---- Clear ----
    const clearTargets = () => ({
      row: unitCells('row', cell), column: unitCells('column', cell), box: unitCells('box', cell), cage: unitCells('cage', cell),
      band: bandCells(cell, 'band'), stack: bandCells(cell, 'stack'), selection: unique(sel().length ? sel() : [cell]), grid: allCells(),
    });
    const renderClear = () => {
      paneClr.textContent = '';
      paneClr.appendChild(mk('div', 'dksm-unit-label', 'Clear in'));
      const where = mk('div', 'dksm-unit-four');
      for (const [id, label] of [['row', 'Row'], ['column', 'Column'], ['box', 'Box'], ['cage', 'Cage'], ['band', 'Band'], ['stack', 'Stack'], ['selection', 'Selection'], ['grid', 'Grid']]) {
        const el = btn('dksm-unit-b' + (st.where === id ? ' dksm-on' : ''), label);
        el.dataset.where = id;
        press(el, () => { st.where = id; renderClear(); });
        where.appendChild(el);
      }
      paneClr.appendChild(where);
      paneClr.appendChild(mk('div', 'dksm-unit-label', 'Clear what'));
      const what = mk('div', 'dksm-unit-four');
      const cells = clearTargets()[st.where];
      const kinds = [['values', 'Values'], ['marks', 'Pencil marks']].concat(cornerHook() ? [['corners', 'Corner marks']] : [],
        colourHook() ? [['colours', 'Colours']] : [], [['all', 'All']]);
      const coloured = hasColours(cells);
      const cornered = hasCorners(cells);
      for (const [id, label] of kinds) {
        const el = btn('dksm-unit-b dksm-unit-clear dksm-unit-wrap', label);
        el.dataset.clear = id;
        const any = (id !== 'colours' && id !== 'corners' && cells.some((c) => clearsIn(c, id)))
          || ((id === 'colours' || id === 'all') && coloured) || ((id === 'corners' || id === 'all') && cornered);
        if (!any) el.disabled = true;
        press(el, () => { clearCells(clearTargets()[st.where], id); closeUnitPopup(); });
        what.appendChild(el);
      }
      paneClr.appendChild(what);
      paneClr.appendChild(mk('div', 'dksm-unit-hint', 'Undo brings them back.'));
      setClearPreview(cells);
    };

    // Taps on the popup must not reach the site, which would take focus away from the puzzle.
    for (const type of ['mousedown', 'touchstart', 'touchend', 'mouseup']) pop.addEventListener(type, (e) => e.stopPropagation());
    renderSelect();
    document.body.appendChild(pop);
    // Keep it inside the part of the page that is on screen: when the page is zoomed or panned (a desktop page
    // on a phone), that is the visual viewport, smaller than the layout one. Below the pressed cell when it is in
    // the top half of the grid, above it otherwise, so the cells around it stay in view.
    const place = () => {
      const r = pop.getBoundingClientRect();
      const vv = window.visualViewport;
      const vx = vv ? vv.offsetLeft : 0, vy = vv ? vv.offsetTop : 0;
      const vw = vv ? vv.width : window.innerWidth, vh = vv ? vv.height : window.innerHeight;
      const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
      const el = cell.element && cell.element[0];
      const c = el ? el.getBoundingClientRect() : { top: y, bottom: y, left: x, width: 0 };
      const below = cell.row < n / 2;
      const left = clamp(c.left + c.width / 2 - r.width / 2, vx + 6, vx + vw - r.width - 6);
      const top = clamp(below ? c.bottom + 10 : c.top - r.height - 10, vy + 6, vy + vh - r.height - 6);
      pop.style.left = left + 'px';
      pop.style.top = top + 'px';
    };
    st.place = place;
    showTab('select');
  }
  // Close the long-press menu and take its tints away.
  function closeUnitPopup() {
    const p = document.getElementById(POPUP_ID);
    if (p) p.remove();
    popState = null;
    setPreview(null);
    setClearPreview(null);
    setPressed(null);
  }

  // ======================= Showing every cell with a digit =======================
  function showDigit(d) {
    const b = board();
    if (!b || !d) return false;
    clearShownDigit();
    for (const c of [].concat(...b._cells)) {
      const el = c.element && c.element[0];
      if (!el) continue;
      if (c.value === d) el.classList.add('dksm-digit-placed');
      else if (!c.value && c.pencilMarks && c.pencilMarks.indexOf(d) !== -1) el.classList.add('dksm-digit-note');
    }
    document.documentElement.dataset.dksmDigit = String(d);
    return true;
  }
  // Take the double-tap rings away.
  function clearShownDigit() {
    for (const el of document.querySelectorAll('.dksm-digit-placed, .dksm-digit-note')) el.classList.remove('dksm-digit-placed', 'dksm-digit-note');
    delete document.documentElement.dataset.dksmDigit;
  }

  // ======================= Fading combinations by key =======================
  // Touch layouts show one panel at a time, so the keys work on the one showing. The desktop layout shows both:
  // there the Calculator is active once you type in it or click it, until the selected cells change, and
  // whenever Combination-aware Fill outlines it green (Fill would use it for these cells).
  const selKey = () => { const b = board(); return b && Array.isArray(b.highlightedCells) ? b.highlightedCells.map((c) => c.row + ',' + c.column).sort().join(';') : ''; };
  let calcUsedFor = null; // the selection when the Calculator was last typed in or clicked
  // Note that the Calculator was clicked or typed in, for this selection.
  function noteCalculatorUse(e) {
    const el = document.getElementById('puzzleCalculator');
    if (el && e && e.target && el.contains(e.target)) calcUsedFor = selKey();
  }
  // True when the fade keys should act on the Calculator rather than the Combinations panel.
  function calculatorActive(p) {
    const calc = p._calculator;
    const list = calc && calc._combinations;
    const combos = list && list._combinations && list._combinations.combinations;
    if (!combos || !combos.length) return false;
    if (document.documentElement.classList.contains('touchscreen-layout')) return W.DKS.idOfTabInFocus === 'puzzleCalculator';
    const el = document.getElementById('puzzleCalculator');
    if (el && el.classList.contains('dksm-calc-ready')) return true;
    return calcUsedFor !== null && calcUsedFor === selKey();
  }
  // The combination list the fade keys act on: the Calculator's or the Combinations panel's.
  function visibleCombinationList() {
    const p = puzzle();
    if (!p) return null;
    if (calculatorActive(p)) return p._calculator._combinations;
    return p._combinations || null;
  }
  // without=false: fade combinations containing d; without=true: fade those not containing d.
  function fadeByDigit(d, without) {
    const p = puzzle();
    const list = visibleCombinationList();
    const combos = list && list._combinations && list._combinations.combinations;
    if (!p || !combos || !canPlay()) return null; // nothing to fade: no flash either
    let changed = false;
    for (const c of combos) {
      const has = c.values.indexOf(d) !== -1;
      if (c.isEnabled && has !== without) {
        if (list._canAddToUndoList) p.addCombinationToUndoList(c);
        c.isEnabled = false;
        changed = true;
      }
    }
    if (changed) list._render();
    return changed;
  }

  // ======================= Button keys =======================
  function openCalculator() {
    const p = puzzle();
    const calc = document.getElementById('puzzleCalculator');
    if (!p || !calc) return false;
    const header = calc.querySelector(':scope > header');
    if (header && W.DKS.idOfTabInFocus !== 'puzzleCalculator') {
      header.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
    const sum = document.getElementById('calculatorSumInput');
    if (sum && !p.hasBeenSolved) sum.focus();
    return true;
  }

  // ======================= Keys =======================
  const consumed = new Set(); // keys whose keydown this script used; their keyup is kept from the site too
  // The digit of a number key (top row or keypad), or 0.
  const digitOf = (code) => (code >= 49 && code <= 57 ? code - 48 : code >= 97 && code <= 105 ? code - 96 : 0);

  // Every key this script uses: Redo, unit selection, fade keys and button keys. A key it doesn't use is
  // left for the site.
  function handleKey(e) {
    const p = puzzle();
    if (!p || settings.enabled === false) return false;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return false;
    if (W.DKS.modal && W.DKS.modal.isVisible && W.DKS.modal.isVisible()) return false;
    if (document.getElementById('dksm-settings-panel') || document.getElementById('dksm-buttons-panel')) return false;
    const code = e.keyCode || e.which;
    const ctrl = e.ctrlKey || e.metaKey;
    const plain = !ctrl && !e.altKey;

    if (on('redo')) {
      if ((ctrl && !e.altKey && !e.shiftKey && code === 89) // Ctrl+Y (works, not listed)
        || (ctrl && !e.altKey && e.shiftKey && code === 90) // Ctrl+Shift+Z
        || (!ctrl && !e.altKey && e.shiftKey && code === 8)) { // Shift+Backspace
        redo();
        return true;
      }
    }
    if (armed && plain && !e.shiftKey && digitOf(code)) {
      armedFade(digitOf(code));
      return true;
    }
    if (on('fadeKeys') && e.altKey && !ctrl && digitOf(code)) {
      if (fadeByDigit(digitOf(code), e.shiftKey) !== null) flashSign(e.shiftKey, digitOf(code));
      return true;
    }
    if (on('selectUnits') && plain && !e.shiftKey) {
      const kind = { 82: 'row', 73: 'column', 66: 'box', 71: 'cage' }[code];
      if (kind) { selectUnit(kind); return true; }
    }
    if (on('addUnits') && plain && e.shiftKey) {
      const kind = { 82: 'row', 73: 'column', 66: 'box', 71: 'cage' }[code];
      const b = board();
      if (kind && b) { addUnit(kind, currentCell(), (b.highlightedCells || []).slice()); return true; }
    }
    if (on('buttonKeys')) {
      if (plain && !e.shiftKey && code === 84) { p.toggleTimer(); return true; } // T
      if (plain && !e.shiftKey && code === 75) { openCalculator(); return true; } // K
      if (e.altKey && !ctrl && !e.shiftKey && code === 65) { p.startAgain(); return true; } // Alt+A
    }
    return false;
  }

  // Listen for keys, ahead of the site, only for the ones handled above.
  function installKeys() {
    ['input', 'mousedown', 'touchstart', 'focusin'].forEach((type) => document.addEventListener(type, noteCalculatorUse, true));
    // Capture on window runs before the site's own listeners (on document), so a key used here never
    // reaches them: Shift+Backspace doesn't also Undo, and Alt+7 doesn't also type 7.
    window.addEventListener('keydown', (e) => {
      if (document.documentElement.dataset.dksmDigit) clearShownDigit();
      lastTap = { cell: null, time: 0 };
      if (e.target && e.target.closest && e.target.closest('#' + POPUP_ID)) return; // typing in the popup (a note)
      closeUnitPopup();
      const code = e.keyCode || e.which;
      if (handleKey(e)) {
        consumed.add(code);
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);
    window.addEventListener('keyup', (e) => {
      const code = e.keyCode || e.which;
      if (consumed.has(code)) {
        consumed.delete(code);
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);
  }

  // ======================= Taps on the board =======================
  function cellAt(x, y) {
    const b = board();
    if (!b || typeof b._getCellFromPosition !== 'function') return null;
    try { return b._getCellFromPosition({ x, y }); } catch (e) { return null; }
  }

  // The last tap on the grid; a tap anywhere else resets it, so two grid taps either side of a number-pad
  // tap are not a double tap.
  let lastTap = { cell: null, time: 0 };

  // Touchscreen: select on release. The site moves the cursor (and so the selection) as the finger lands; while
  // this is on, a one-finger touch on the grid is held back until the finger lifts, reaches another cell or a
  // second finger lands, and then handed to the site exactly as it arrived. A long press (the popup) never hands
  // it over, so the selection stays as it was.
  let held = null; // { event, getPos, cell, longPressed }
  // While a touch is held back, the cell under the finger gets a light, temporary highlight.
  function setPending(cell) {
    for (const el of document.querySelectorAll('.dksm-hold-pending')) el.classList.remove('dksm-hold-pending');
    const el = cell && cell.element && cell.element[0];
    if (el) el.classList.add('dksm-hold-pending');
  }
  // Touchscreen: select a tapped cell when the finger lifts, so a long press leaves the selection as it was.
  // The site's own touch routines still do the selecting.
  function installReleaseSelect() {
    const bp = W.DKS.Board && W.DKS.Board.prototype;
    if (!bp || typeof bp._onTouchStarted !== 'function' || typeof bp._onTouchMoved !== 'function' || typeof bp._onTouchEnded !== 'function') return;
    if (bp._onTouchStarted[PATCH_FLAG]) return;
    const start0 = bp._onTouchStarted, move0 = bp._onTouchMoved, end0 = bp._onTouchEnded;
    const release = (b) => {
      const h = held;
      held = null;
      setPending(null);
      if (h && !h.longPressed) start0.call(b, h.event, h.getPos, true);
    };
    bp._onTouchStarted = forPage(function (e, getPos, isTouch) {
      try {
        if (held) release(this); // a second finger: the first one goes in first
        else if (isTouch && on('holdKeeps') && on('selectUnits') && !this._puzzle.hasBeenSolved && e.touches && e.touches.length === 1) {
          const t = e.touches[0];
          const cell = this._getCellFromPosition({ x: t.clientX, y: t.clientY });
          if (cell) {
            e.preventDefault(); // as the site does: no scrolling, no mouse events after the touch
            held = { event: e, getPos, cell, longPressed: false };
            setPending(cell);
            return;
          }
        }
      } catch (err) { held = null; }
      return start0.apply(this, arguments);
    });
    bp._onTouchMoved = forPage(function (e, getPos, isTouch) {
      if (held && isTouch) {
        try {
          const t = e.touches && e.touches[0];
          const cell = t ? this._getCellFromPosition({ x: t.clientX, y: t.clientY }) : null;
          if (held.longPressed || !cell || cell === held.cell) { e.preventDefault(); return; }
        } catch (err) { /* hand it over */ }
        release(this); // reached another cell: a drag, which the site handles from the first cell
      }
      return move0.apply(this, arguments);
    });
    bp._onTouchEnded = forPage(function (e, isTouch) {
      if (held && isTouch) release(this); // a tap: select now
      return end0.apply(this, arguments);
    });
    bp._onTouchStarted[PATCH_FLAG] = true;
  }

  // Long press (the menu) and double tap (show a digit) on the grid.
  function installBoardGestures() {
    const b = board();
    const canvas = b && b._canvas;
    if (!canvas) return false;
    let press = null;
    // The selection before a press: the site replaces it with the pressed cell as the finger lands, so it is
    // read here, in the capture phase, before the site's own listener runs.
    let before = null;
    document.addEventListener('touchstart', (e) => {
      if (e.target !== canvas) return;
      const hb = board();
      before = hb && Array.isArray(hb.highlightedCells) ? hb.highlightedCells.slice() : null;
    }, { capture: true, passive: true });

    const onDown = (x, y) => {
      clearShownDigit();
      closeUnitPopup();
      const cell = cellAt(x, y);
      // Double tap / double click on a placed digit.
      const now = Date.now();
      if (cell && on('showDigit') && lastTap.cell === cell && now - lastTap.time < DOUBLE_TAP_MS && cell.value) {
        showDigit(cell.value);
        lastTap = { cell: null, time: 0 };
      } else {
        lastTap = { cell, time: now };
      }
      return cell;
    };

    // A second finger anywhere (the site's two-finger select) means this is not a long press.
    const cancelPress = () => { if (press) { clearTimeout(press.timer); press = null; } };
    document.addEventListener('touchstart', (e) => { if (e.touches.length > 1) cancelPress(); }, { capture: true, passive: true });
    canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) { cancelPress(); return; }
      const t = e.touches[0];
      const cell = onDown(t.clientX, t.clientY);
      if (!cell || !on('selectUnits')) return;
      const start = { x: t.clientX, y: t.clientY };
      const base = before;
      press = { start, timer: setTimeout(() => {
        press = null;
        if (held) { held.longPressed = true; setPending(null); } // the selection stays as it was
        showUnitPopup(cell, start.x, start.y, base);
      }, LONG_PRESS_MS) };
    }, { passive: true });
    canvas.addEventListener('touchmove', (e) => {
      if (!press) return;
      const t = e.touches[0];
      if (Math.abs(t.clientX - press.start.x) > 10 || Math.abs(t.clientY - press.start.y) > 10) {
        clearTimeout(press.timer);
        press = null;
      }
    }, { passive: true });
    const endPress = () => { if (press) { clearTimeout(press.timer); press = null; } };
    canvas.addEventListener('touchend', endPress, { passive: true });
    canvas.addEventListener('touchcancel', endPress, { passive: true });
    // Mouse (desktop): double-click. Touch devices also send mousedown after a tap; skip those.
    let lastTouch = 0;
    canvas.addEventListener('touchstart', () => { lastTouch = Date.now(); }, { passive: true });
    canvas.addEventListener('mousedown', (e) => { if (Date.now() - lastTouch > 800) onDown(e.clientX, e.clientY); });
    // Any tap elsewhere clears the rings and the popup.
    document.addEventListener('mousedown', (e) => {
      if (e.target === canvas) return;
      if (Date.now() - lastTouch > 800) lastTap = { cell: null, time: 0 };
      if (!(e.target.closest && e.target.closest('#' + POPUP_ID))) closeUnitPopup();
      clearShownDigit();
    }, true);
    document.addEventListener('touchstart', (e) => {
      if (e.target === canvas) return;
      lastTap = { cell: null, time: 0 };
      if (!(e.target.closest && e.target.closest('#' + POPUP_ID))) closeUnitPopup();
      clearShownDigit();
    }, { capture: true, passive: true });
    return true;
  }

  // ======================= Phone: tabs in the Combinations window =======================
  // Touch layouts: − ! Show/Hide Reset tabs on the inside bottom edge of the Combinations window, in one row with
  // Cell notes' ✎ tab. − or ! tapped: the next number-pad digit fades the combinations with that digit (−) or
  // without it (!), as Alt+digit and Shift+Alt+digit do, instead of going into the cells. Held: it stays on, with a
  // lock, until tapped again. A see-through sign over the number pad shows while one is on.
  // Show/Hide and Reset do what the site's own header buttons do (only the desktop layout shows those).
  const ICONS = {
    'eye': [576, 512, 'M288 80C222.8 80 169.2 109.6 128.1 147.7 89.6 183.5 63 226 49.4 256 63 286 89.6 328.5 128.1 364.3 169.2 402.4 222.8 432 288 432s118.8-29.6 159.9-67.7C486.4 328.5 513 286 526.6 256 513 226 486.4 183.5 447.9 147.7 406.8 109.6 353.2 80 288 80zM95.4 112.6C142.5 68.8 207.2 32 288 32s145.5 36.8 192.6 80.6c46.8 43.5 78.1 95.4 93 131.1 3.3 7.9 3.3 16.7 0 24.6-14.9 35.7-46.2 87.7-93 131.1-47.1 43.7-111.8 80.6-192.6 80.6S142.5 443.2 95.4 399.4c-46.8-43.5-78.1-95.4-93-131.1-3.3-7.9-3.3-16.7 0-24.6 14.9-35.7 46.2-87.7 93-131.1zM288 336c44.2 0 80-35.8 80-80 0-29.6-16.1-55.5-40-69.3-1.4 59.7-49.6 107.9-109.3 109.3 13.8 23.9 39.7 40 69.3 40zm-79.6-88.4c2.5 .3 5 .4 7.6 .4 35.3 0 64-28.7 64-64 0-2.6-.2-5.1-.4-7.6-37.4 3.9-67.2 33.7-71.1 71.1zm45.6-115c10.8-3 22.2-4.5 33.9-4.5 8.8 0 17.5 .9 25.8 2.6 .3 .1 .5 .1 .8 .2 57.9 12.2 101.4 63.7 101.4 125.2 0 70.7-57.3 128-128 128-61.6 0-113-43.5-125.2-101.4-1.8-8.6-2.8-17.5-2.8-26.6 0-11 1.4-21.8 4-32 .2-.7 .3-1.3 .5-1.9 11.9-43.4 46.1-77.6 89.5-89.5z'],
    'eye-slash': [576, 512, 'M41-24.9c-9.4-9.4-24.6-9.4-33.9 0S-2.3-.3 7 9.1l528 528c9.4 9.4 24.6 9.4 33.9 0s9.4-24.6 0-33.9l-96.4-96.4c2.7-2.4 5.4-4.8 8-7.2 46.8-43.5 78.1-95.4 93-131.1 3.3-7.9 3.3-16.7 0-24.6-14.9-35.7-46.2-87.7-93-131.1-47.1-43.7-111.8-80.6-192.6-80.6-56.8 0-105.6 18.2-146 44.2L41-24.9zM176.9 111.1c32.1-18.9 69.2-31.1 111.1-31.1 65.2 0 118.8 29.6 159.9 67.7 38.5 35.7 65.1 78.3 78.6 108.3-13.6 30-40.2 72.5-78.6 108.3-3.1 2.8-6.2 5.6-9.4 8.4L393.8 328c14-20.5 22.2-45.3 22.2-72 0-70.7-57.3-128-128-128-26.7 0-51.5 8.2-72 22.2l-39.1-39.1zm182 182l-108-108c11.1-5.8 23.7-9.1 37.1-9.1 44.2 0 80 35.8 80 80 0 13.4-3.3 26-9.1 37.1zM103.4 173.2l-34-34c-32.6 36.8-55 75.8-66.9 104.5-3.3 7.9-3.3 16.7 0 24.6 14.9 35.7 46.2 87.7 93 131.1 47.1 43.7 111.8 80.6 192.6 80.6 37.3 0 71.2-7.9 101.5-20.6L352.2 422c-20 6.4-41.4 10-64.2 10-65.2 0-118.8-29.6-159.9-67.7-38.5-35.7-65.1-78.3-78.6-108.3 10.4-23.1 28.6-53.6 54-82.8z'],
    'rotate': [512, 512, 'M480.1 192l7.9 0c13.3 0 24-10.7 24-24l0-144c0-9.7-5.8-18.5-14.8-22.2S477.9 .2 471 7L419.3 58.8C375 22.1 318 0 256 0 127 0 20.3 95.4 2.6 219.5 .1 237 12.2 253.2 29.7 255.7s33.7-9.7 36.2-27.1C79.2 135.5 159.3 64 256 64 300.4 64 341.2 79 373.7 104.3L327 151c-6.9 6.9-8.9 17.2-5.2 26.2S334.3 192 344 192l136.1 0zm29.4 100.5c2.5-17.5-9.7-33.7-27.1-36.2s-33.7 9.7-36.2 27.1c-13.3 93-93.4 164.5-190.1 164.5-44.4 0-85.2-15-117.7-40.3L185 361c6.9-6.9 8.9-17.2 5.2-26.2S177.7 320 168 320L24 320c-13.3 0-24 10.7-24 24L0 488c0 9.7 5.8 18.5 14.8 22.2S34.1 511.8 41 505l51.8-51.8C137 489.9 194 512 256 512 385 512 491.7 416.6 509.4 292.5z'],
    'lock': [384, 512, 'M128 96l0 64 128 0 0-64c0-35.3-28.7-64-64-64s-64 28.7-64 64zM64 160l0-64C64 25.3 121.3-32 192-32S320 25.3 320 96l0 64c35.3 0 64 28.7 64 64l0 224c0 35.3-28.7 64-64 64L64 512c-35.3 0-64-28.7-64-64L0 224c0-35.3 28.7-64 64-64z']
  };
  // The script's own small icons (eye, arrows, lock), drawn as fixed SVG.
  const svgIcon = (name) => {
    const [w, h, d] = ICONS[name];
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" fill="currentColor" aria-hidden="true"><path d="' + d + '"/></svg>';
  };
  const TAB_ROW = 'dksm-tab-row';
  const SIGN_ID = 'dksm-fade-sign';
  // True on the Touchscreen layout.
  const touchLayout = () => document.documentElement.classList.contains('touchscreen-layout');
  let armed = null; // { without, locked } while − or ! is on
  const tabs = {};

  // Whether the site is set to show combinations (its own Show/Hide setting).
  function combosShown() {
    const prefs = W.DKS && W.DKS.preferences;
    try { return !prefs || prefs.get('DisplayCombinations') !== false; } catch (e) { return true; }
  }
  // Give a tab its tap and hold actions.
  function bindTab(t, onTap, onHold) {
    let timer = null;
    let held = false;
    let lastTouch = 0;
    // A tap here must not reach the site (it would switch panels or clear the selection).
    t.addEventListener('touchstart', (e) => {
      e.stopPropagation();
      held = false;
      if (onHold) timer = setTimeout(() => { timer = null; held = true; onHold(); }, LONG_PRESS_MS);
    }, { passive: true });
    const stop = () => { if (timer) { clearTimeout(timer); timer = null; } };
    t.addEventListener('touchcancel', stop, { passive: true });
    t.addEventListener('touchend', (e) => {
      e.preventDefault();
      e.stopPropagation();
      lastTouch = Date.now();
      stop();
      if (!held) onTap();
    });
    t.addEventListener('contextmenu', (e) => e.preventDefault());
    t.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); });
    t.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (Date.now() - lastTouch > 600) onTap(); });
  }
  // Make one tab with its fixed label and actions.
  function makeTab(kind, order, html, onTap, onHold) {
    const t = document.createElement('a');
    t.className = 'dksm-sc-tab dksm-sc-' + kind;
    t.setAttribute('role', 'button');
    t.style.order = String(order);
    t.innerHTML = html;
    bindTab(t, onTap, onHold);
    return t;
  }
  // Make the −, !, Show/Hide and Reset tabs the first time they are needed.
  function ensureTabs() {
    if (tabs.minus) return;
    tabs.minus = makeTab('minus', 1, '<span class="dksm-sc-sym">\u2212</span>', () => armTap(false), () => armHold(false));
    tabs.minus.title = 'Tap: the next digit fades combinations with it. Hold: stays on';
    tabs.bang = makeTab('bang', 2, '<span class="dksm-sc-sym">!</span>', () => armTap(true), () => armHold(true));
    tabs.bang.title = 'Tap: the next digit fades combinations without it. Hold: stays on';
    tabs.cminus = makeTab('cminus', 1, '<span class="dksm-sc-sym">\u2212</span>', () => armTap(false), () => armHold(false));
    tabs.cminus.title = tabs.minus.title;
    tabs.cbang = makeTab('cbang', 2, '<span class="dksm-sc-sym">!</span>', () => armTap(true), () => armHold(true));
    tabs.cbang.title = tabs.bang.title;
    tabs.eye = makeTab('eye', 3, '', () => {
      try { W.DKS.preferences.toggle('DisplayCombinations'); } catch (e) { /* ignore */ }
      updateTabs();
    });
    tabs.reset = makeTab('reset', 4, '<span class="dksm-sc-ico">' + svgIcon('rotate') + '</span>', () => {
      const p = puzzle();
      if (p && typeof p.resetCombinations === 'function' && canPlay()) p.resetCombinations();
    });
    tabs.reset.title = 'Reset: show every combination again';
    tabs.creset = makeTab('creset', 3, '<span class="dksm-sc-ico">' + svgIcon('rotate') + '</span>', () => {
      const p = puzzle();
      if (p && typeof p.resetCalculator === 'function' && canPlay()) p.resetCalculator();
    });
    tabs.creset.title = 'Reset: show every Calculator combination again';
  }
  // Which tabs are switched on (each has its own setting). The Calculator window gets its own − and ! (cminus,
  // cbang): the fades go to whichever window is showing, as Alt plus a digit does.
  const wantedTabs = () => [].concat(on('fadeTabs') ? ['minus', 'bang', 'cminus', 'cbang'] : [], on('hideTab') ? ['eye'] : [], on('resetTab') ? ['reset', 'creset'] : []);
  const CALC_TABS = ['cminus', 'cbang', 'creset'];
  // Put a row of tabs on the inside bottom edge of a window, shared with the other scripts' tabs.
  function placeRow(inner, keys) {
    if (!inner) return;
    let row = inner.querySelector(':scope > .' + TAB_ROW);
    if (!keys.length) {
      inner.classList.remove('dksm-has-sc-tabs');
      if (row && !row.children.length) row.remove();
      return;
    }
    if (!row) {
      row = document.createElement('div');
      row.className = TAB_ROW;
      inner.appendChild(row);
    }
    for (const k of keys) if (tabs[k].parentNode !== row) row.appendChild(tabs[k]);
    inner.classList.add('dksm-has-sc-tabs');
  }
  // Put the tabs that are switched on in the Combinations and Calculator windows.
  function placeComboTabs() {
    const want = touchLayout() ? wantedTabs() : [];
    if (!on('fadeTabs')) disarm();
    if (want.length) ensureTabs();
    for (const [k, t] of Object.entries(tabs)) if (!want.includes(k)) t.remove();
    placeRow(document.querySelector('#puzzleCombinations .controls-inner'), want.filter((k) => !CALC_TABS.includes(k)));
    placeRow(document.querySelector('#puzzleCalculator .controls-inner'), want.filter((k) => CALC_TABS.includes(k)));
    if (!want.length) disarm();
    updateTabs();
  }
  // Show which tab is on, and with the lock while held.
  function updateTabs() {
    if (!tabs.minus) return;
    for (const [k, without] of [['minus', false], ['bang', true], ['cminus', false], ['cbang', true]]) {
      const t = tabs[k];
      const lit = !!armed && armed.without === without;
      t.classList.toggle('dksm-sc-lit', lit);
      let lock = t.querySelector('.dksm-sc-lock');
      if (lit && armed.locked && !lock) {
        lock = document.createElement('span');
        lock.className = 'dksm-sc-lock';
        lock.innerHTML = svgIcon('lock');
        t.appendChild(lock);
      } else if (!(lit && armed.locked) && lock) lock.remove();
    }
    const shown = combosShown();
    const want = shown ? 'eye-slash' : 'eye';
    if (tabs.eye.dataset.icon !== want) {
      tabs.eye.dataset.icon = want;
      tabs.eye.innerHTML = '<span class="dksm-sc-ico">' + svgIcon(want) + '</span>';
    }
    tabs.eye.title = shown ? 'Hide combinations' : 'Show combinations';
  }
  // A tap on − or !: the next digit fades instead of going into the cells. A second tap turns it off.
  function armTap(without) {
    if (armed && armed.without === without) disarm(); // a second tap, or a tap on a locked one, turns it off
    else { armed = { without, locked: false }; updateTabs(); updateSign(); }
  }
  // A hold on − or !: stays on until tapped again.
  function armHold(without) {
    armed = { without, locked: true };
    updateTabs();
    updateSign();
  }
  // Turn − or ! off.
  function disarm() {
    if (!armed) return;
    armed = null;
    updateTabs();
    updateSign();
  }
  // Fade by a digit while − or ! is on; a one-shot then turns off.
  function armedFade(d) {
    const without = armed.without;
    if (!armed.locked) disarm();
    if (fadeByDigit(d, without) !== null && !armed) flashSign(without, d);
  }
  // Where the number pad is on screen, for the sign.
  function padRect() {
    let L = Infinity, T = Infinity, R = -Infinity, B = -Infinity;
    for (let d = 1; d <= 9; d++) {
      const b = document.getElementById('numberPadButton' + d);
      const r = b && b.getBoundingClientRect();
      if (!r || !r.width) continue;
      L = Math.min(L, r.left); T = Math.min(T, r.top); R = Math.max(R, r.right); B = Math.max(B, r.bottom);
    }
    return R > L ? { left: L, top: T, width: R - L, height: B - T } : null;
  }
  // Where the grid is on screen, for the sign when there is no number pad.
  function boardRect() {
    const b = board();
    const r = b && b._canvas && b._canvas.getBoundingClientRect();
    return r && r.width ? r : null;
  }
  // The sign: over the number pad (62% of it) when one shows, else over the grid (half of it).
  function placeSign(sym, locked) {
    const pad = padRect();
    const r = pad || boardRect();
    let sign = document.getElementById(SIGN_ID);
    if (!r) { if (sign) sign.remove(); return null; }
    if (!sign) {
      sign = document.createElement('div');
      sign.id = SIGN_ID;
      sign.innerHTML = '<div class="dksm-fs-c"><span class="dksm-fs-sym"></span><span class="dksm-fs-lock">' + svgIcon('lock') + '</span></div>';
      document.body.appendChild(sign);
    }
    Object.assign(sign.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    const size = Math.round(Math.min(r.width, r.height) * (pad ? 0.62 : 0.5));
    const c = sign.firstChild;
    c.style.width = c.style.height = size + 'px';
    c.style.fontSize = Math.round(size * (sym.length > 1 ? 0.42 : 0.6)) + 'px';
    sign.querySelector('.dksm-fs-sym').textContent = sym;
    sign.querySelector('.dksm-fs-lock').hidden = !locked; // upper right corner while held
    c.style.setProperty('--dksm-fs-line', Math.max(2, Math.round(size / 25)) + 'px');
    return sign;
  }
  let flashTimer = 0;
  // Show the see-through sign over the number pad while − or ! is on.
  function updateSign() {
    if (armed) {
      clearTimeout(flashTimer);
      flashTimer = 0;
      const sign = placeSign(armed.without ? '!' : '\u2212', armed.locked);
      if (sign) { delete sign.dataset.flash; sign.style.transition = 'none'; sign.style.opacity = '1'; }
      return;
    }
    if (flashTimer) return; // a flash is fading out on its own
    const sign = document.getElementById(SIGN_ID);
    if (sign) sign.remove();
  }
  // After a fade by key or by a one-shot tab: "−9" or "!9" shows for a second, then fades over a second, like
  // P-lock's flash. Taps go straight through it.
  function flashSign(without, d) {
    if (armed) return; // the held sign stays
    const sign = placeSign((without ? '!' : '\u2212') + d, false);
    if (!sign) return;
    sign.dataset.flash = '1';
    sign.style.transition = 'none';
    sign.style.opacity = '1';
    void sign.offsetWidth;
    sign.style.transition = 'opacity 1s ease-in 1s';
    sign.style.opacity = '0';
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => { flashTimer = 0; if (!armed) { const el = document.getElementById(SIGN_ID); if (el) el.remove(); } }, 2100);
  }
  // Put the tabs back each time the site redraws a window, and let a number-pad digit fade while − or ! is on.
  function installComboTabs() {
    const lp = W.DKS.CombinationsList && W.DKS.CombinationsList.prototype;
    // The site empties the Combinations window each time it redraws it: put the tabs back every time.
    if (lp && typeof lp._render === 'function' && !lp._render[PATCH_FLAG]) {
      const render1 = lp._render;
      lp._render = forPage(function () {
        const result = render1.apply(this, arguments);
        try { if (W.DKS.puzzle && this === W.DKS.puzzle._combinations) placeComboTabs(); } catch (e) { /* never break the site */ }
        return result;
      });
      lp._render[PATCH_FLAG] = true;
    }
    // The number pad acts as a finger lands: catch a digit first (capture on window runs before the site).
    const padDigit = (t) => {
      const b = t && t.closest && t.closest('[id^="numberPadButton"]');
      const m = b && /^numberPadButton([1-9])$/.exec(b.id);
      return m ? +m[1] : 0;
    };
    let swallowUntil = 0;
    const onDown = (e) => {
      if (!armed) return;
      const d = padDigit(e.target);
      if (!d) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      swallowUntil = Date.now() + 1500;
      armedFade(d);
    };
    window.addEventListener('touchstart', onDown, { capture: true, passive: false });
    window.addEventListener('mousedown', onDown, true);
    const block = (e) => {
      if (Date.now() < swallowUntil && padDigit(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); }
    };
    for (const type of ['touchend', 'mouseup', 'click']) window.addEventListener(type, block, { capture: true, passive: false });
    window.addEventListener('resize', () => { if (armed) setTimeout(updateSign, 50); });
    placeComboTabs();
  }

  // ======================= Style =======================
  function installStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #puzzleSmallMenu li.sm-menu-undo { position: relative; }
      #puzzleSmallMenu li.sm-menu-undo .dksm-redo { position: absolute; top: 0; right: 0; bottom: 0; width: 40%;
        display: flex; align-items: center; justify-content: center; border-left: 1px solid rgba(255,255,255,.18); }
      #puzzleSmallMenu li.sm-menu-undo .dksm-redo .dksm-redo-icon { margin-right: .35em; }
      .dksm-redo-icon.fa, .dksm-redo-icon.fas, svg.dksm-redo-icon { transform: scaleX(-1); }
      .dksm-redo.dksm-redo-none, .dksm-redo-item.dksm-redo-none { opacity: .4; }
      #puzzleMenu li.dksm-redo-item { cursor: pointer; }
      #puzzleMenu li.dksm-redo-item span.dksm-redo-icon { display: inline-block; width: 1.25em; text-align: center; margin-right: 1em; }
      /* Magenta: stands out from the green peer tint (Peers and conflicts) and the blue and orange innie/outie
         outlines. Outlines, so the tints underneath stay. */
      .dksm-digit-placed { outline: 3px dashed #d0189c !important; outline-offset: -4px; }
      .dksm-digit-note { outline: 2px dotted #d0189c !important; outline-offset: -4px; }
      html.dark-mode .dksm-digit-placed, html.dark-mode .dksm-digit-note { outline-color: #ff5fd2 !important; }
      /* Long-press popup: follows the site's light or dark mode. */
      #${POPUP_ID} { position: fixed; z-index: 2147483645; box-sizing: border-box; width: 330px; max-width: calc(100vw - 12px); padding: 6px 8px 8px; border-radius: 10px;
        background: #fff; color: #222; border: 1px solid #cfd3dc; box-shadow: 0 4px 18px rgba(0,0,0,.28); font: 15px/1 system-ui, sans-serif; text-align: left; }
      #${POPUP_ID} button { box-sizing: border-box; border: 0 !important; outline: none !important; -webkit-appearance: none; appearance: none; border-radius: 5px; font: inherit; color: inherit; margin: 0; cursor: pointer; touch-action: manipulation; }
      #${POPUP_ID} .dksm-unit-tabs { display: flex; gap: 4px; margin: 0 0 8px; border-bottom: 2px solid #dfe3ea; }
      #${POPUP_ID} .dksm-unit-tab { flex: 1; padding: 9px 0 8px; border-radius: 6px 6px 0 0; background: transparent !important; box-shadow: none !important; color: #667; }
      #${POPUP_ID} .dksm-unit-tab.dksm-on { background: #e6e9f0 !important; color: #222; font-weight: 600; }
      #${POPUP_ID} .dksm-unit-close { flex: 0 0 40px; background: transparent !important; box-shadow: none !important; color: #667; font-size: 18px; }
      #${POPUP_ID} .dksm-unit-b { height: 38px; padding: 0 4px; background: #e6e9f0; position: relative; white-space: nowrap; overflow: hidden; }
      #${POPUP_ID} .dksm-unit-b:active { filter: brightness(.92); }
      #${POPUP_ID} .dksm-unit-plus { background: #d6ecd9; color: #1f5a2c; font-size: 20px; font-weight: 600; }
      #${POPUP_ID} .dksm-unit-b:disabled { opacity: .35; cursor: default; }
      #${POPUP_ID} .dksm-unit-b.dksm-on { background: #c9d0de; box-shadow: inset 0 0 0 2px #445; font-weight: 600; }
      #${POPUP_ID} .dksm-unit-clear { background: #f3d4d4; color: #7a1d1d; }
      #${POPUP_ID} .dksm-unit-overlap::after { content: ""; position: absolute; top: 3px; right: 3px; width: 7px; height: 7px; border-radius: 50%; background: #ffb020; }
      #${POPUP_ID} .dksm-unit-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
      #${POPUP_ID} .dksm-unit-stackv { display: grid; gap: 4px; }
      #${POPUP_ID} .dksm-unit-stackh { display: grid; grid-template-columns: 40px 1fr 40px; gap: 4px; margin-top: 10px; }
      #${POPUP_ID} .dksm-unit-box { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 4px; align-content: start; }
      #${POPUP_ID} .dksm-unit-three { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 4px; margin-top: 10px; }
      #${POPUP_ID} .dksm-unit-pane[data-pane="clear"] .dksm-unit-three { margin-top: 0; }
      #${POPUP_ID} .dksm-unit-four { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
      #${POPUP_ID} .dksm-unit-four .dksm-unit-b { font-size: 14px; }
      #${POPUP_ID} .dksm-unit-b.dksm-unit-wrap { height: 44px; white-space: normal; line-height: 1.1; }
      #${POPUP_ID} .dksm-unit-label { font-size: 12px; color: #667; margin: 6px 0 4px; }
      #${POPUP_ID} .dksm-unit-label:first-child { margin-top: 0; }
      #${POPUP_ID} .dksm-unit-hint { font-size: 12px; color: #667; margin-top: 6px; line-height: 1.3; }
      #${POPUP_ID} [hidden] { display: none !important; }
      html.dark-mode #${POPUP_ID} { background: #2a3040; color: #fff; border-color: #2a3040; box-shadow: 0 4px 16px rgba(0,0,0,.4); }
      html.dark-mode #${POPUP_ID} .dksm-unit-tabs { border-color: #3d4558; }
      html.dark-mode #${POPUP_ID} .dksm-unit-tab, html.dark-mode #${POPUP_ID} .dksm-unit-close { color: #b8c0d4; }
      html.dark-mode #${POPUP_ID} .dksm-unit-tab.dksm-on { background: #3d4558 !important; color: #fff; }
      html.dark-mode #${POPUP_ID} .dksm-unit-b { background: #3d4558; }
      html.dark-mode #${POPUP_ID} .dksm-unit-plus { background: #2f5f3a; color: #fff; }
      html.dark-mode #${POPUP_ID} .dksm-unit-b.dksm-on { background: #57627c; box-shadow: inset 0 0 0 2px #fff; }
      html.dark-mode #${POPUP_ID} .dksm-unit-clear { background: #8a2f2f; color: #fff; }
      html.dark-mode #${POPUP_ID} .dksm-unit-label, html.dark-mode #${POPUP_ID} .dksm-unit-hint { color: #b8c0d4; }
      .dksm-clear-preview { box-shadow: inset 0 0 0 999px rgba(200,40,40,.22) !important; }
      .dksm-add-preview { box-shadow: inset 0 0 0 999px rgba(34,120,50,.28) !important; }
      .dksm-add-overlap { box-shadow: inset 0 0 0 999px rgba(255,176,32,.45) !important; }
      .dksm-hold-pending { box-shadow: inset 0 0 0 999px rgba(222,110,210,.32) !important; }
      html.dark-mode .dksm-hold-pending { box-shadow: inset 0 0 0 999px rgba(150,20,150,.45) !important; }
      .dksm-add-pressed { outline: 3px solid #227832 !important; outline-offset: -4px; }
      /* The tabs share the window's width (it is narrow on a small phone), each up to 64px, and are 33px tall. */
      #puzzleCombinations .controls-inner.dksm-has-sc-tabs, #puzzleCalculator .controls-inner.dksm-has-sc-tabs { padding-bottom: 37px !important; }
      .dksm-tab-row { position: absolute; left: 0; right: 0; bottom: 0; z-index: 5; display: flex; justify-content: center; align-items: flex-end; gap: 3px; padding: 0 3px; pointer-events: none; }
      .dksm-tab-row > * { position: relative !important; left: auto !important; bottom: auto !important; transform: none !important; pointer-events: auto;
        flex: 1 1 0; max-width: 64px; min-width: 0 !important; height: 33px !important; padding: 0 !important; font-size: 19px !important; border-radius: 8px 8px 0 0 !important; }
      .dksm-sc-tab { display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; background: #2b313c; box-shadow: inset 0 0 0 2px #2fa046; color: #e8eaee !important;
        font: 700 15px/1 system-ui, sans-serif; cursor: pointer; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
        touch-action: manipulation; text-decoration: none !important; }
      .dksm-sc-tab.dksm-sc-lit { background: #2fa046; color: #fff !important; }
      .dksm-sc-ico { display: flex; }
      .dksm-sc-ico svg { display: block; width: 18px; height: 18px; }
      .dksm-sc-lock { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: rgba(255,255,255,.3); pointer-events: none; }
      .dksm-sc-lock svg { display: block; width: 20px; height: 20px; }
      #${SIGN_ID} { position: fixed; z-index: 2147483000; pointer-events: none; display: flex; align-items: center; justify-content: center; }
      /* Same look as P-lock's flash: a green rounded square, no fill, the sign in green, half see-through. */
      #${SIGN_ID} .dksm-fs-c { position: relative; border-radius: 6%; background: transparent; box-shadow: inset 0 0 0 var(--dksm-fs-line, 3px) #2fa046;
        display: flex; align-items: center; justify-content: center; color: #3fcf5a; opacity: .5; font-weight: 800; font-family: system-ui, sans-serif; line-height: 1; }
      #${SIGN_ID} .dksm-fs-lock { position: absolute; top: 6%; right: 6%; width: 24%; height: 24%; display: flex; color: #3fcf5a; }
      #${SIGN_ID} .dksm-fs-lock[hidden] { display: none; }
      #${SIGN_ID} .dksm-fs-lock svg { display: block; width: 100%; height: 100%; }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  // ======================= The site's list of keyboard shortcuts =======================
  // The desktop puzzle page lists its keys above the puzzle ("Other keyboard shortcuts:"). Add this script's
  // keys that are switched on, and take them away again when they're switched off.
  const LIST_CLASS = 'dksm-shortcut-item';
  // Each line fits the site's 200px column: longer ones wrap and break its grid.
  const LIST_ITEMS = [
    ['redo', 'Shift+Backspace', 'Redo'],
    ['selectUnits', 'R', 'Select the row'],
    ['selectUnits', 'I', 'Select the column'],
    ['selectUnits', 'B', 'Select the box'],
    ['selectUnits', 'G', 'Select the cage'],
    ['addUnits', 'Shift+R/I/B/G', 'Add row/col/box/cage'],
    ['fadeKeys', 'Alt+1–9', 'Fade combos with #'],
    ['fadeKeys', 'Shift+Alt+1–9', 'Fade without #'],
    ['buttonKeys', 'T', 'Pause/start timer'],
    ['buttonKeys', 'K', 'Calculator'],
    ['buttonKeys', 'Alt+A', 'Start Again'],
  ];
  // Our keys join the site's keyboard list, which is laid out in three columns (desktop only) so no line
  // wraps or overlaps. The list must not widen the page: the instructions sit in a flex box whose width follows
  // its content, and extra floated items there pushed the grid and its panels right (signed in, no ads, at
  // some window widths). contain: inline-size makes the list take the width it is given.
  function updateShortcutList() {
    const list = document.querySelector('.intro-text ul');
    if (!list) return;
    if (!document.getElementById('dksm-shortcut-list-style')) {
      const s = document.createElement('style');
      s.id = 'dksm-shortcut-list-style';
      // The touchscreen + keyboard layout fits exactly the site's ten lines in its box: ours on desktop only.
      s.textContent = 'html:not(.desktop-layout) li.' + LIST_CLASS + ' { display: none !important; }'
        + ' html.desktop-layout .intro-text ul.' + LIST_CLASS + '-grid { display: grid; grid-template-columns: repeat(3, auto);'
        + ' justify-content: start; column-gap: 2.5em; contain: inline-size; }'
        + ' html.desktop-layout .intro-text ul.' + LIST_CLASS + '-grid > li { float: none; width: auto; white-space: nowrap; }';
      (document.head || document.documentElement).appendChild(s);
    }
    // A list of our own from 0.2.3.
    const old = document.querySelector('.intro-text ul.' + LIST_CLASS + '-list');
    if (old) old.remove();
    const want = LIST_ITEMS.filter(([key]) => on(key));
    list.classList.toggle(LIST_CLASS + '-grid', want.length > 0);
    const have = Array.from(list.querySelectorAll('li.' + LIST_CLASS));
    if (have.length === want.length && have.every((li, i) => li.dataset.key === want[i][1] + want[i][2])) return;
    have.forEach((li) => li.remove());
    for (const [, keys, what] of want) {
      const li = document.createElement('li');
      li.className = LIST_CLASS;
      li.dataset.key = keys + what;
      const b = document.createElement('b');
      b.textContent = keys;
      li.appendChild(b);
      li.appendChild(document.createTextNode(' - ' + what));
      list.appendChild(li);
    }
  }

  // Desktop: the site's instructions (with the keyboard list) fold under an "Intro & Shortcuts" heading,
  // closed on each load. Folded, they keep their width (only their height goes), so nothing moves sideways.
  const FOLD_ID = 'dksm-intro-fold';
  // Laptop/Desktop: fold the site's introduction and key list into one "Intro & Shortcuts" line that opens.
  function updateIntroFold() {
    const intro = document.querySelector('.intro-text');
    if (!intro) return;
    let head = document.getElementById(FOLD_ID);
    const want = on('foldIntro') && document.documentElement.classList.contains('desktop-layout');
    if (!want) {
      if (head) head.remove();
      intro.classList.remove('dksm-intro-folded');
      return;
    }
    if (!document.getElementById('dksm-intro-fold-style')) {
      const s = document.createElement('style');
      s.id = 'dksm-intro-fold-style';
      s.textContent = '#' + FOLD_ID + ' { display: flex; align-items: center; gap: .5em; margin: 0 0 .6em; padding: 0; border: 0; background: none;'
        + ' color: inherit; font: inherit; font-weight: 700; cursor: pointer; }'
        + ' #' + FOLD_ID + '::before { content: "\\25B8"; display: inline-block; transition: transform .15s; }'
        + ' #' + FOLD_ID + '[aria-expanded="true"]::before { transform: rotate(90deg); }'
        + ' .intro-text.dksm-intro-folded { height: 0 !important; overflow: hidden !important; visibility: hidden; margin-top: 0 !important; margin-bottom: 0 !important; padding-top: 0 !important; padding-bottom: 0 !important; }';
      (document.head || document.documentElement).appendChild(s);
    }
    if (!head) {
      head = document.createElement('button');
      head.type = 'button';
      head.id = FOLD_ID;
      head.textContent = 'Intro & Shortcuts';
      head.addEventListener('mousedown', (e) => e.preventDefault()); // keep the puzzle's focus
      head.addEventListener('click', (e) => {
        e.preventDefault();
        const folded = intro.classList.toggle('dksm-intro-folded');
        head.setAttribute('aria-expanded', String(!folded));
      });
      intro.parentNode.insertBefore(head, intro);
      intro.classList.add('dksm-intro-folded');
    }
    head.setAttribute('aria-expanded', String(!intro.classList.contains('dksm-intro-folded')));
  }

  // ---- Tampermonkey menu: one on/off item, on puzzle pages ----
  if (ON_PUZZLE && typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('Shortcuts: on / off', () => {
      settings = Object.assign({}, settings, { enabled: !settings.enabled });
      saveSettings(settings);
      updateRedoButtons();
    });
  }

  // ---- DKS Scripts settings panel (scripts/dks-settings.user.js) ----
  // Scripts can't read each other's Tampermonkey storage, so they talk through the page, two ways at once:
  // attributes on a shared hidden element (#dksm-bus), which every script sees whatever sandbox it runs in,
  // and page events carrying JSON strings. This script announces itself and its settings; the settings
  // script sends back changes, which are saved here and applied at once.
  const HUB_ID = 'shortcuts';
  const HUB_SCHEMA = [
    { key: 'enabled', label: 'On' },
    { key: 'redo', label: 'Redo: Shift+Backspace; Touchscreen: Redo beside Undo' },
    { key: 'selectUnits', label: 'Select R row, I column, B box, G cage; Touchscreen: long-press a cell for the Select, Clear and Notes menu' },
    { key: 'holdKeeps', label: 'Touchscreen: a tap selects when you lift your finger, so a long press keeps the selection' },
    { key: 'addUnits', label: 'Add to the selection: Shift+R/I/B/G; Touchscreen: the long-press menu\'s Row, Column, Box and Cage add to it' },
    { key: 'showDigit', label: 'Double-tap a digit to show every cell with it' },
    { key: 'fadeKeys', label: 'Alt+1 to 9 fades combinations with that digit; Shift+Alt+digit those without' },
    { key: 'buttonKeys', label: 'T pause timer, K Calculator, Alt+A Start Again' },
    { key: 'fadeTabs', label: 'Touchscreen: − and ! tabs in Combinations and the Calculator: the next digit fades combinations with it (−) or without it (!); hold to keep on' },
    { key: 'hideTab', label: 'Touchscreen: Show/Hide tab in Combinations' },
    { key: 'resetTab', label: 'Touchscreen: Reset tab in Combinations and the Calculator' },
    { key: 'foldIntro', label: 'Laptop/Desktop: fold the instructions above the puzzle into "Intro & Shortcuts", closed until clicked' },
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
    const json = JSON.stringify({ id: HUB_ID, name: 'Shortcuts', version, settings: HUB_SCHEMA, values: settings });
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
    if (ON_PUZZLE) { updateRedoButtons(); try { updateShortcutList(); updateIntroFold(); placeComboTabs(); } catch (err) { /* ignore */ } }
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
  // Wait (up to ~10s) for the site's puzzle and board; if they never appear, do nothing.
  let tries = 0;
  const wait = setInterval(() => {
    tries += 1;
    const dks = W.DKS;
    const ready = dks && dks.Puzzle && dks.puzzle && dks.puzzle.board && dks.puzzle.board._canvas && dks.UndoListEntry && dks.Cell;
    if (ready) {
      clearInterval(wait);
      installStyle();
      installRedo();
      installRedoButtons();
      installKeys();
      installReleaseSelect();
      installBoardGestures();
      try { updateShortcutList(); } catch (err) { /* ignore */ }
      try { updateIntroFold(); } catch (err) { /* ignore */ }
      try { installComboTabs(); } catch (err) { /* ignore */ }
    } else if (tries > 40) {
      clearInterval(wait);
    }
  }, 250);
})();
