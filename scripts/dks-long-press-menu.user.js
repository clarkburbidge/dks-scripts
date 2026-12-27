// ==UserScript==
// @name         DKS Scripts: Long-press menu
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.2.0
// @description  On Daily Killer Sudoku, Touchscreen: long-press a cell for a menu to select a row, column, box, cage, band or stack (with + to add the next ones), or clear values, pencil marks, corner marks or colours from them. Cell notes and Magnify add their tabs to it. A tap selects when you lift your finger, so a long press keeps the selection. On Laptop/Desktop, right-click a cell or press L for the same menu.
// @author       Clark Burbidge
// @copyright    2026, Clark Burbidge
// @license      GPL-3.0-only; https://www.gnu.org/licenses/gpl-3.0.html
// @match        https://www.dailykillersudoku.com/*
// @match        https://dailykillersudoku.com/*
// @updateURL    https://gist.github.com/clarkburbidge/291d9b529766b4dc8ff853be4db4f611/raw/dks-long-press-menu.user.js
// @downloadURL  https://gist.github.com/clarkburbidge/291d9b529766b4dc8ff853be4db4f611/raw/dks-long-press-menu.user.js
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==

// ============================================================================================
// WHAT THIS SCRIPT DOES
// The Touchscreen long-press menu: long-press a cell for a popup with Select and Clear tabs (and the tabs other
// scripts add to it: Notes from Cell notes, Mag from Magnify). A tap on the grid selects the cell when the finger
// lifts, so a long press keeps the selection as it was. Moved out of Shortcuts (0.5.0), so the menu and the tabs
// other scripts add need only this script.
//
// WHAT IT TOUCHES (a summary for anyone checking the code before installing)
// - Network: none. It never sends or fetches anything.
// - Storage: one Tampermonkey value, 'dksm.longpress', holding its on/off settings. Nothing else.
// - The page: the popup (#dksm-unit-popup), highlight classes on the grid's cells, and one style. The only HTML
//   it writes is its own fixed markup. It also uses the hidden #dksm-bus element that the DKS Scripts settings
//   panel shares.
// - Keys and taps: long presses and taps on the grid and the popup (Touchscreen); right-clicks on the grid
//   (and Ctrl+click on a Mac), which it keeps from the site and the browser's own menu; L opens the menu at
//   the cursor cell; any key closes the popup. Every other key, click and tap goes to the site. No key or tap is recorded or saved.
// - The site's code: it wraps the grid's touch handling (select when the finger lifts). Selecting and clearing
//   go through the site's own routines, and a clear is one step on the site's Undo.
// - It uses Cell colours' two small page functions, when that script is installed, to clear colours, and the
//   same two from Corner marks, when that is installed, to clear corner marks.
// - For other scripts: they add a tab by watching for #dksm-unit-popup and putting a button with
//   class "dksm-unit-tab" and data-tab="<id>" before .dksm-unit-close in .dksm-unit-tabs, and (for a pane) a
//   .dksm-unit-pane with data-pane="<id>" in the popup; this script shows the pane when its tab is tapped.
//   The long-pressed cell has the class dksm-add-pressed while the popup is open.
//
// HOW IT WORKS, in more detail
// ============================================================================================

// Long-press menu (Touchscreen: phones and tablets; each part can be switched off in the DKS Scripts panel):
//   Menu            Long-press a cell for a popup with tabs. Select: Row, Column, Box, Cage, Band, Stack, with
//                   + buttons that add the next row or column out (press again for more) and the 8 boxes around;
//                   a + off the grid is greyed. Clear: Row, Column, Box, Cage, Band, Stack, Selection or Grid,
//                   then Values, Pencil marks, Corner marks (with Corner marks), Colours (with Cell colours) or
//                   All (one Undo step). Notes (from Cell notes), Mag (from Magnify). ✕, a tap outside or a key
//                   closes it.
//   Hold keeps      A tap on the grid selects the cell when the finger lifts, not when it lands, so a long press
//                   leaves the selection as it was. The cell under the finger has a light highlight meanwhile,
//                   which goes if the press becomes a long press. A drag passes to the site as soon as the finger
//                   reaches another cell, starting from the first cell, so it selects as before.
//   Right-click     (Laptop/Desktop) Right-click a cell, Ctrl+click on a Mac, or press L for the cursor cell: the
//                   same menu. The site would select the right-clicked cell, so the right button never reaches it
//                   and the selection stays as it was; the browser's own menu is kept off the grid only.
//   Add units       (off until switched on) With cells selected, the popup's Row, Column, Box and Cage add to the
//                   selection. Holding one tints the cells it would add; one that adds nothing is greyed; one that
//                   would overlap a selected row, column or box has an amber dot and tints the shared cells.

(function () {
  'use strict';

  // The site's own JS objects (DKS) live on the page window; Tampermonkey may sandbox `window`.
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  // Puzzle pages only. Elsewhere the script just answers the settings panel, so a new install shows there too.
  const ON_PUZZLE = /^\/(?:[mkd]\/)?puzzle\//.test(location.pathname);

  // The one storage key, the settings when nothing is saved yet (Add units starts off, as it did in Shortcuts),
  // a marker so site routines are never wrapped twice, ids, and how long a press counts as long (ms).
  const SETTINGS_KEY = 'dksm.longpress';
  const DEFAULTS = { enabled: true, holdKeeps: true, rightClick: true, addUnits: false };
  const PATCH_FLAG = '__dksmLongPress';
  const STYLE_ID = 'dksm-longpress-style';
  const POPUP_ID = 'dksm-unit-popup';
  const LONG_PRESS_MS = 550;

  // ---- settings: saved in Tampermonkey's storage for this script only ----
  function loadSettings() {
    try {
      const saved = typeof GM_getValue === 'function' ? GM_getValue(SETTINGS_KEY, {}) : {};
      return Object.assign({}, DEFAULTS, saved || {});
    } catch (e) {
      return Object.assign({}, DEFAULTS);
    }
  }
  function saveSettings(s) {
    try { if (typeof GM_setValue === 'function') GM_setValue(SETTINGS_KEY, s); } catch (e) { /* ignore */ }
  }
  let settings = loadSettings();
  // True when the script is on (key: 'enabled') and this part of it is switched on.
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

  // ======================= Units =======================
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
  //   Notes:  added by Cell notes, when it runs: a note for the selected cells. Mag: added by Magnify.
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

  // ======================= Taps on the board =======================
  function cellAt(x, y) {
    const b = board();
    if (!b || typeof b._getCellFromPosition !== 'function') return null;
    try { return b._getCellFromPosition({ x, y }); } catch (e) { return null; }
  }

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
        else if (isTouch && on('holdKeeps') && !this._puzzle.hasBeenSolved && e.touches && e.touches.length === 1) {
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

  // ======================= The long press =======================
  // A long press on a grid cell opens the menu; the selection stays as it was (see select on release). A second
  // finger, or a move off the cell, is not a long press. A tap anywhere outside the popup, or a key, closes it.
  function installLongPress() {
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
    const cancelPress = () => { if (press) { clearTimeout(press.timer); press = null; } };
    document.addEventListener('touchstart', (e) => { if (e.touches.length > 1) cancelPress(); }, { capture: true, passive: true });
    canvas.addEventListener('touchstart', (e) => {
      closeUnitPopup();
      if (e.touches.length !== 1) { cancelPress(); return; }
      const t = e.touches[0];
      const cell = cellAt(t.clientX, t.clientY);
      if (!cell || settings.enabled === false) return;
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
      if (Math.abs(t.clientX - press.start.x) > 10 || Math.abs(t.clientY - press.start.y) > 10) cancelPress();
    }, { passive: true });
    canvas.addEventListener('touchend', cancelPress, { passive: true });
    canvas.addEventListener('touchcancel', cancelPress, { passive: true });
    // Any tap elsewhere closes the popup.
    const outside = (e) => { if (e.target !== canvas && !(e.target.closest && e.target.closest('#' + POPUP_ID))) closeUnitPopup(); };
    document.addEventListener('mousedown', outside, true);
    document.addEventListener('touchstart', outside, { capture: true, passive: true });
    // Any key closes it, except while typing in it (a note).
    window.addEventListener('keydown', (e) => {
      if (e.target && e.target.closest && e.target.closest('#' + POPUP_ID)) return;
      closeUnitPopup();
    }, true);
    return true;
  }

  // ======================= Right-click and L (Laptop/Desktop) =======================
  // The site selects the cell under any mouse button, so a right-click would drop the selection. The right button
  // (and Ctrl+click on a Mac, which the Mac turns into a right-click) is stopped in the capture phase, before the
  // grid's own listener; then the browser's context menu event opens this menu instead of its own, on the grid only.
  // L opens it at the cursor cell. A left click on the grid closes it; so do ✕, a click elsewhere and any other key.
  const isMac = /Mac|iPhone|iPad/.test((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '');
  function installRightClick() {
    const b = board();
    const canvas = b && b._canvas;
    if (!canvas) return false;
    const menuButton = (e) => e.button === 2 || (isMac && e.button === 0 && e.ctrlKey);
    document.addEventListener('mousedown', (e) => {
      if (e.target !== canvas || !on('rightClick')) return;
      if (!menuButton(e)) { closeUnitPopup(); return; } // a left click on the grid: the site selects as usual
      e.stopImmediatePropagation();
      e.preventDefault();
    }, true);
    document.addEventListener('contextmenu', (e) => {
      if (e.target !== canvas || !on('rightClick')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!canPlay()) return;
      const cell = cellAt(e.clientX, e.clientY);
      if (!cell) return;
      showUnitPopup(cell, e.clientX, e.clientY);
    }, true);
    window.addEventListener('keydown', (e) => {
      if (!on('rightClick') || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
      if (e.key !== 'l' && e.key !== 'L') return;
      const t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const hb = board();
      const cell = hb && (hb._currentCursor || (Array.isArray(hb.highlightedCells) && hb.highlightedCells[0]));
      if (!cell || !canPlay()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const el = cell.element && cell.element[0];
      const r = el ? el.getBoundingClientRect() : canvas.getBoundingClientRect();
      // After the "any key closes it" listener, so a second L reopens it at the cursor.
      setTimeout(() => showUnitPopup(cell, r.left + r.width / 2, r.top + r.height / 2), 0);
    }, true);
    return true;
  }

  // ======================= Style =======================
  function installStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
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
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  // ---- Tampermonkey menu: one on/off item, on puzzle pages ----
  if (ON_PUZZLE && typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('Long-press menu: on / off', () => {
      settings = Object.assign({}, settings, { enabled: !settings.enabled });
      saveSettings(settings);
      if (settings.enabled === false) closeUnitPopup();
    });
  }

  // ---- DKS Scripts settings panel (scripts/dks-settings.user.js) ----
  // Scripts can't read each other's Tampermonkey storage, so they talk through the page, two ways at once:
  // attributes on a shared hidden element (#dksm-bus), which every script sees whatever sandbox it runs in,
  // and page events carrying JSON strings. This script announces itself and its settings; the settings
  // script sends back changes, which are saved here and applied at once.
  const HUB_ID = 'long-press-menu';
  const HUB_SCHEMA = [
    { key: 'enabled', label: 'On' },
    { key: 'holdKeeps', label: 'A tap selects when you lift your finger, so a long press keeps the selection' },
    { key: 'rightClick', label: 'Laptop/Desktop: right-click a cell, or press L, for this menu' },
    { key: 'addUnits', label: 'With cells selected, the menu\'s Row, Column, Box and Cage add to the selection' },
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
    const json = JSON.stringify({ id: HUB_ID, name: 'Long-press menu', version, settings: HUB_SCHEMA, values: settings });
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
    saveSettings(settings);
    if (ON_PUZZLE && settings.enabled === false) { try { closeUnitPopup(); } catch (err) { /* ignore */ } }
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
  // Wait (up to ~10s) for the site's puzzle and board; if they never appear, do nothing. Shortcuts before 0.5.0
  // has its own copy of this menu: then this script stays out of the way, so there is one menu, not two.
  let tries = 0;
  const wait = setInterval(() => {
    tries += 1;
    const dks = W.DKS;
    const ready = dks && dks.puzzle && dks.puzzle.board && dks.puzzle.board._canvas && dks.UndoListEntry && dks.Board;
    if (ready) {
      clearInterval(wait);
      if (oldShortcutsMenu()) return;
      installStyle();
      installReleaseSelect();
      installLongPress();
      installRightClick();
      W.__dksmLongPressMenu = true;
    } else if (tries > 40) {
      clearInterval(wait);
    }
  }, 250);
  // Shortcuts announces its version on the shared element; before 0.5.0 it had the menu.
  function oldShortcutsMenu() {
    try {
      const a = JSON.parse(hubBus().getAttribute('data-a-shortcuts') || 'null');
      if (!a || !a.version) return false;
      const [x, y] = String(a.version).split('.').map(Number);
      return x === 0 && y < 5;
    } catch (e) { return false; }
  }
})();
