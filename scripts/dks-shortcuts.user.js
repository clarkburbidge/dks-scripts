// ==UserScript==
// @name         DKS Scripts: Shortcuts
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.7.1
// @description  On Daily Killer Sudoku: Redo, select a row/column/box/cage, show every cell with a digit, fade combinations by key, and keys for Pause, Calculator and Start Again, listed with the site's own keyboard shortcuts. Touchscreen: Redo next to Undo, double-tap a digit.
// @author       Clark Burbidge
// @copyright    2026, Clark Burbidge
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
// Adds Redo, keys to select a row, column, box or cage, double-tap to show a digit, keys to fade combinations by digit, keys for the timer, Calculator and Start Again,
// Touchscreen tabs in the Combinations and Calculator windows, and a tidier key list on Laptop/Desktop.
// Each part is a setting. (The Touchscreen long-press menu, and select-on-lift, moved to the Long-press menu
// script in 0.5.0.)
//
// WHAT IT TOUCHES (a summary for anyone checking the code before installing)
// - Network: none. It never sends or fetches anything.
// - Storage: one Tampermonkey value, 'dksm.shortcuts', holding its on/off settings. Nothing else.
// - The page: the Redo buttons, the tabs, a short sign over the number pad or grid (and a green sign over the grid
//   for each shortcut, the site's own keys included; the Green signs switch in Settings turns them off; while
//   a Touchscreen − or ! tab is on, a green border round the number pad's 1 to 9 and labels on its keys),
//   highlight classes on the grid's cells, one style, and a fold on the site's key list. The only HTML it
//   writes is its own fixed markup and icons. It also uses the hidden #dksm-bus element that the DKS
//   Scripts settings panel shares.
// - Keys and taps: it listens for the keys listed below and for presses on the grid and its tabs (never
//   while you type in a box or a site dialog is open). Every other key and tap goes to the site. No key or
//   tap is recorded or saved.
// - The site's code: it wraps the site's Undo (to remember what Redo can put back), the routines that add
//   to the Undo list (a new change empties Redo), and the Combinations window's drawing (to put the tabs
//   back). Selecting and fading go through the site's own routines, so a fade is one step on the site's Undo.
//
// HOW IT WORKS, in more detail
// ============================================================================================

// Shortcuts (each part can be switched off in the DKS Scripts panel):
//   Redo            Shift+Backspace (Ctrl+Y and Ctrl+Shift+Z work too, unlisted). Touchscreen: "Redo" at the right of the Undo row in
//                   the Menu tab. Laptop/Desktop: "Redo" in the Puzzle Menu. Undo stays the site's own.
//   Select units    R row, I column (C is the site's Clear), B box, G cage, around the current cell.
//   Add units       Shift+R, Shift+I, Shift+B, Shift+G add the house at the cursor to the selection (on from
//                   0.6.0; it was off until switched on).
//   Pick with Space Space keeps the selection and outlines the cursor's cell; the arrows move the outline and
//                   Space adds that cell or takes it out. The next digit or command uses them all; Esc ends it.
//   Show a digit    Double-click or double-tap a placed digit: every cell with that digit placed gets a dashed
//                   magenta ring, every cell with it in its notes a dotted one. The selection doesn't change; the
//                   rings go at the next tap or key. W does the same for the digit under the cursor.
//   Fade by key     Alt plus any digit 1 to 9 fades every combination containing that digit; Shift+Alt plus
//                   the digit fades every combination without it. Works
//                   on the Calculator when it's active (its tab is open on Touchscreen; on Laptop/Desktop once you
//                   type in it or click it, until the selection changes, or while Fill outlines it green), else
//                   the Combinations panel. Fades go on the Undo list like a tap on a combination. Each fade
//                   flashes "−9" or "!9" in a green square over the number pad (or the grid without one) for a
//                   second, then it fades out; taps pass through it.
//   Button keys     T pause/start the timer, K or , open the Calculator, Alt+A Start Again (the site still asks;
//                   Enter there presses the button the keyboard is on, so Tab to No then Enter is safe), Alt+M the
//                   Puzzle Menu, Alt+, the site's Preferences.
//   Panel keys      . goes into Combinations. There, and in the Calculator's combinations (the down arrow from Sum
//                   or Size), the arrows move, Enter fades one, H shows or hides them, R resets, Esc goes back.
//                   Any arrow key starts the grid at R1C1 when nothing has the keyboard yet.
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
  const DEFAULTS = { enabled: true, redo: true, selectUnits: true, addUnits: true, showDigit: true, scanLines: true, fadeKeys: true, buttonKeys: true, panelKeys: true, pickKeys: true, signs: true /* old switch, now in Settings: kept so Settings can carry an off over */, foldIntro: true, fadeTabs: true, hideTab: true, resetTab: true };
  const PATCH_FLAG = '__dksmShortcuts';
  const STYLE_ID = 'dksm-shortcuts-style';
  const POPUP_ID = 'dksm-unit-popup'; // the Long-press menu script's popup (keys are left alone while typing a note in it)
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
      // 0.6.0: Add units is on from the start (it was off until switched on); once, for settings saved before.
      if (saved && !saved.v6) { out.addUnits = true; out.v6 = true; }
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

  // ---- Keyboard pop-ups: the rules every DKS Scripts pop-up shares (each script keeps its own copy) ----
  // A pop-up that takes the keyboard carries data-dksm-pop (when it opened) and data-dksm-keys (its keys, for the
  // / list). The keyboard goes inside on open; Tab and Shift+Tab go round inside it; arrows move between its
  // buttons; Enter or Space presses one; a button's underlined letter presses it. Esc closes the newest pop-up,
  // wherever the keyboard is. No key pressed inside reaches the grid. On close the keyboard goes back to the grid,
  // with the selection as it was.
  const POP_SEL = '[data-dksm-pop]';
  let popSeq = 0;
  const isTyping = (t) => !!(t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) && !/^(checkbox|radio|button)$/.test(t.type || ''));
  const inPop = (e) => !!(e && e.target && e.target.closest && e.target.closest(POP_SEL));
  // The newest open pop-up (any script's), or null.
  function newestPop() {
    let best = null, at = -1;
    for (const el of document.querySelectorAll(POP_SEL)) {
      const v = parseFloat(el.getAttribute('data-dksm-pop')) || 0;
      if (el.isConnected && v > at) { best = el; at = v; }
    }
    return best;
  }
  // A button's key: its letter underlined (the first one in its own word) and kept in data-dksm-key.
  function keyLabel(btn, text, letter) {
    btn.textContent = '';
    const i = letter ? text.toLowerCase().indexOf(letter.toLowerCase()) : -1;
    if (i < 0) { btn.textContent = text; return btn; }
    btn.dataset.dksmKey = letter.toLowerCase();
    const u = document.createElement('u');
    u.className = 'dksm-key';
    u.textContent = text[i];
    btn.append(text.slice(0, i), u, text.slice(i + 1));
    return btn;
  }
  const focusables = (el) => [...el.querySelectorAll('button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])')]
    .filter((x) => !x.disabled && !x.hidden && x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden');
  // The button nearest in an arrow's direction from the focused one.
  // stops: the places to move among (a panel's combinations and buttons), else the pop-up's buttons. With stops,
  // Up and Down go to the nearest row first (a full-width row, then the half-width ones under it).
  function arrowMove(el, from, dir, stops) {
    const list = stops || focusables(el).filter((x) => x.tagName === 'BUTTON' || x.getAttribute('role') === 'button' || x.tagName === 'A');
    if (!list.length) return;
    if (!from || list.indexOf(from) < 0) { list[0].focus(); return; }
    const a = from.getBoundingClientRect();
    const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, score = Infinity;
    for (const b of list) {
      if (b === from) continue;
      const r = b.getBoundingClientRect();
      const dx = r.left + r.width / 2 - ax, dy = r.top + r.height / 2 - ay;
      const main = dir === 'ArrowRight' ? dx : dir === 'ArrowLeft' ? -dx : dir === 'ArrowDown' ? dy : -dy;
      const side = dir === 'ArrowRight' || dir === 'ArrowLeft' ? Math.abs(dy) : Math.abs(dx);
      if (main < 4) continue;
      const s = stops && (dir === 'ArrowDown' || dir === 'ArrowUp') ? Math.round(main / 6) * 100000 + side : main + side * 2.5;
      if (s < score) { score = s; best = b; }
    }
    if (best) best.focus();
  }
  // Make a pop-up take the keyboard. o: { close(), keys: [[key, what]...], first: element to focus,
  // toggle: the letter that opened it (closes it too), name: the title for the / list, onKey(e, typing): its own
  // keys first (true: used), arrows(e): its own arrow keys (true: used) }.
  function kbdPop(el, o) {
    el.setAttribute('data-dksm-pop', String(Date.now() + (++popSeq) / 1000));
    if (o.keys) el.setAttribute('data-dksm-keys', JSON.stringify({ name: o.name || '', rows: o.keys }));
    if (!el.hasAttribute('tabindex')) el.tabIndex = -1;
    if (el.__dksmPopKeys) return;
    el.__dksmPopKeys = true;
    el.addEventListener('keydown', (e) => {
      const t = e.target;
      const typing = isTyping(t);
      e.stopPropagation(); // nothing pressed inside reaches the grid
      if (e.key === 'Escape' || e.key === '/' || e.key === '?') return; // handled on the window (see popEscape)
      if (e.key === 'Tab') {
        const list = focusables(el);
        if (!list.length) return;
        const i = list.indexOf(document.activeElement);
        const next = e.shiftKey ? (i <= 0 ? list[list.length - 1] : list[i - 1]) : (i < 0 || i === list.length - 1 ? list[0] : list[i + 1]);
        e.preventDefault();
        next.focus();
        return;
      }
      if (o.onKey && o.onKey(e, typing) === true) { e.preventDefault(); return; }
      if (typing) return;
      if (/^Arrow/.test(e.key) && !e.altKey && !e.ctrlKey && !e.metaKey) {
        if (o.arrows && o.arrows(e) === true) { e.preventDefault(); return; }
        e.preventDefault();
        arrowMove(el, document.activeElement, e.key);
        return;
      }
      if (e.key.length === 1 && /[a-z]/i.test(e.key) && !e.altKey && !e.ctrlKey && !e.metaKey) {
        const k = e.key.toLowerCase();
        const b = [...el.querySelectorAll('[data-dksm-key="' + k + '"]')].find((x) => !x.disabled && x.getClientRects().length);
        if (b) { e.preventDefault(); b.focus(); b.click(); return; }
        if (o.toggle && k === o.toggle.toLowerCase()) { e.preventDefault(); o.close(); return; }
      }
    });
    el.addEventListener('keyup', (e) => { if (e.key !== 'Shift') e.stopPropagation(); });
  }
  // On open: the keyboard goes inside. (After the element is on the page.)
  function popFocus(el, first) {
    const f = first || focusables(el)[0] || el;
    try { f.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }
  // On close: the keyboard goes back to the grid, with the selection as it was.
  function popClosed(el) {
    if (el) el.removeAttribute('data-dksm-pop');
    const a = document.activeElement;
    if (!a || a === document.body || !a.isConnected || (el && el.contains(a))) {
      try { if (a && a.blur) a.blur(); } catch (e) { /* ignore */ }
      const p = W.DKS && W.DKS.puzzle;
      if (p && typeof p.focus === 'function' && !newestPop()) { try { p.focus(); } catch (e) { /* ignore */ } }
    }
  }
  // Esc closes the newest pop-up, if it is this script's, wherever the keyboard is.
  function popEscape(isMine, close) {
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' && e.keyCode !== 27) return;
      const top = newestPop();
      if (!top || !isMine(top)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    }, true);
  }
  // The site takes focus away from any text box but its Calculator's every second; not from a pop-up.
  function popKeepFocus() {
    const pp = W.DKS && W.DKS.Puzzle && W.DKS.Puzzle.prototype;
    if (!pp || typeof pp.onTimerTick !== 'function' || pp.onTimerTick.__dksmPopFocus) return;
    const tick = pp.onTimerTick;
    pp.onTimerTick = forPage(function () {
      const a = document.activeElement;
      if (a && a.closest && a.closest(POP_SEL)) return undefined;
      return tick.apply(this, arguments);
    });
    pp.onTimerTick.__dksmPopFocus = true;
  }
  // Titles use the site's own condensed heading font.
  function popTitleFont() {
    const h = document.querySelector('#puzzleCombinations h2, .puzzle h2, h2');
    if (h) document.documentElement.style.setProperty('--dksm-title-font', getComputedStyle(h).fontFamily);
  }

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
    if (on('scanLines')) drawScan(b, d);
    const placed = document.querySelectorAll('.dksm-digit-placed').length, noted = document.querySelectorAll('.dksm-digit-note').length;
    showSign('W' + d, noted ? placed + ' + ' + noted + ' notes' : placed + ' placed');
    return true;
  }
  // The sign for R/I/B/G (and Shift with them): which unit, by its number.
  function unitSign(kind, cell, added) {
    if (!cell) return;
    const b = board();
    const n = (b && b.size) || 9;
    const bw = n === 6 ? 3 : Math.round(Math.sqrt(n)) || 3, bh = n === 6 ? 2 : bw;
    const num = kind === 'row' ? cell.row + 1 : kind === 'column' ? cell.column + 1
      : kind === 'box' ? Math.floor(cell.row / bh) * Math.floor(n / bw) + Math.floor(cell.column / bw) + 1 : '';
    const big = (added ? '+' : '') + { row: 'R', column: 'C', box: 'B', cage: 'G' }[kind] + num;
    const count = b && b.highlightedCells ? b.highlightedCells.length : 0;
    showSign(big, added ? count + ' cells' : (kind === 'cage' ? 'cage' : kind));
  }
  // Take the double-tap rings away.
  // With a digit shown (Clark, Jan 1): every row and column that has it placed gets a light pink tint and a
  // dotted line through its middle, out from the digit to the grid's edges; each box that has it a little more
  // tint. The cells left plain are where the digit can still go: the picture is the player's own cross-hatching.
  function drawScan(b, d) {
    const n = b.size || 9;
    const bw = n === 6 ? 3 : Math.round(Math.sqrt(n)) || 3, bh = n === 6 ? 2 : bw;
    const boxOf = (c) => Math.floor(c.row / bh) * 100 + Math.floor(c.column / bw);
    const all = [].concat(...b._cells);
    const placed = all.filter((c) => c.value === d);
    const rows = new Set(placed.map((c) => c.row)), cols = new Set(placed.map((c) => c.column)), boxes = new Set(placed.map(boxOf));
    for (const c of all) {
      const el = c.element && c.element[0];
      if (!el) continue;
      const inRow = rows.has(c.row), inCol = cols.has(c.column), inBox = boxes.has(boxOf(c));
      if (!inRow && !inCol && !inBox) continue;
      const x = document.createElement('div');
      x.className = 'dksm-scan' + (inRow || inCol ? ' dksm-scan-line' : '') + (inBox ? ' dksm-scan-box' : '');
      if (c.value !== d) {
        if (inRow) x.appendChild(Object.assign(document.createElement('span'), { className: 'dksm-scan-h' }));
        if (inCol) x.appendChild(Object.assign(document.createElement('span'), { className: 'dksm-scan-v' }));
      }
      el.appendChild(x);
    }
  }
  function clearShownDigit() {
    for (const el of document.querySelectorAll('.dksm-scan')) el.remove();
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

  // ---- green sign (shared by the scripts: copy this block as it is; the one standard, Clark, Jan 1) ----
  // showSign(big, line, none, glyph): a see-through square over the middle of the grid, half its width, for a
  // second, then a one-second fade. big: the symbol (one size and place for every sign); '@name' inside it draws an
  // icon (undo, redo, rollback, snap, pencil, square). line: the words under it, always in the same place, first
  // letter a capital. none: grey and struck through (the key changed nothing). glyph: an element to draw instead
  // of big (the A/S/D and P-lock pictures), sized in em of the symbol; mode: its data-mode. One sign at a time.
  // The Green signs switch in Settings turns them all off with <html data-dksm-signs="off">. Returns true when shown.
  const SIGN_INK = { dark: '#3fcf5a', light: '#227832' }; // light: the logo green, darker, to read over the grid lines
  const SIGN_LINE = { dark: '#2fa046', light: '#227832' };
  const SIGN_GREY = { ink: '#9aa3b2', line: '#8a93a3' };
  const SIGN_ICONS = {
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
    rollback: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    snap: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7l1.5-3h5L16 7"/><circle cx="12" cy="13.5" r="3.5"/>',
    pencil: '<path d="M17 3a2.8 2.8 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
    square: '<rect x="3.5" y="3.5" width="17" height="17" rx="2" stroke-dasharray="3 2.2"/>',
    arrow: '<path d="M7 17 17 7"/><path d="M8 7h9v9"/>',
  };
  function signIcon(name) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('fill', 'none');
    s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '2.6');
    s.setAttribute('stroke-linecap', 'round');
    s.setAttribute('stroke-linejoin', 'round');
    s.style.cssText = 'width:0.9em;height:0.9em;display:inline-block;vertical-align:-0.1em';
    s.innerHTML = SIGN_ICONS[name] || '';
    return s;
  }
  function showSign(big, line, none, glyph, mode) {
    try {
      if (document.documentElement.getAttribute('data-dksm-signs') === 'off') return false;
      const bd = W.DKS && W.DKS.puzzle && W.DKS.puzzle.board;
      const r = bd && bd._canvas && bd._canvas.getBoundingClientRect();
      if (!r || !r.width) return false;
      // One sign at a time: any other script's sign goes (a − or ! waiting over the Touchscreen pad stays).
      for (const id of ['dksm-cc-sign', 'dksm-plock-flash']) { const o = document.getElementById(id); if (o) o.hidden = true; }
      const fade = document.getElementById('dksm-fade-sign');
      if (fade && fade.dataset.flash) fade.remove();
      let f = document.getElementById('dksm-act-sign');
      if (f) f.remove();
      f = document.createElement('div');
      f.id = 'dksm-act-sign';
      f.setAttribute('aria-hidden', 'true');
      if (mode) f.setAttribute('data-mode', mode); // what the sign is for (A/S/D, P-lock), for other code and tests
      if (none) f.setAttribute('data-none', '1');
      const dark = document.documentElement.classList.contains('dark-mode');
      const size = Math.round(r.width / 2);
      const ink = none ? SIGN_GREY.ink : SIGN_INK[dark ? 'dark' : 'light'];
      const edge = none ? SIGN_GREY.line : SIGN_LINE[dark ? 'dark' : 'light'];
      const bw = Math.max(3, Math.round(size / 45));
      f.style.cssText = 'position:fixed;z-index:2147483000;pointer-events:none;box-sizing:border-box;border-radius:6%;'
        + 'left:' + Math.round(r.left + r.width / 2 - size / 2) + 'px;top:' + Math.round(r.top + r.height / 2 - size / 2) + 'px;'
        + 'width:' + size + 'px;height:' + size + 'px;box-shadow:inset 0 0 0 ' + bw + 'px ' + edge + ';color:' + ink + ';'
        + 'font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;line-height:1;opacity:.5;transition:none;text-align:center';
      const sym = document.createElement('div');
      sym.className = 'dksm-sign-sym';
      sym.style.cssText = 'position:absolute;left:4%;right:4%;top:16%;height:46%;display:flex;align-items:center;justify-content:center;'
        + 'font-size:' + Math.round(size * 0.36) + 'px;font-weight:800;white-space:nowrap';
      if (glyph) sym.appendChild(glyph);
      else {
        for (const part of String(big).split(/(@[a-z]+)/)) {
          if (!part) continue;
          if (part[0] === '@' && SIGN_ICONS[part.slice(1)]) sym.appendChild(signIcon(part.slice(1)));
          else sym.appendChild(document.createTextNode(part));
        }
      }
      if (none) {
        const cross = document.createElement('div');
        cross.style.cssText = 'position:absolute;left:14%;right:14%;top:calc(39% - ' + Math.round(bw / 2) + 'px);height:' + bw + 'px;background:currentColor;border-radius:' + bw + 'px';
        f.appendChild(cross);
      }
      f.appendChild(sym);
      if (line) {
        const s = document.createElement('div');
        s.className = 'dksm-sign-line';
        s.textContent = String(line).charAt(0).toUpperCase() + String(line).slice(1);
        s.style.cssText = 'position:absolute;left:5%;right:5%;top:68%;font-size:' + Math.round(size * 0.1) + 'px;font-weight:700;white-space:nowrap;overflow:hidden';
        f.appendChild(s);
      }
      document.body.appendChild(f);
      void f.offsetWidth;
      f.style.transition = 'opacity 1s ease-in 1s';
      f.style.opacity = '0';
      setTimeout(() => { if (f.isConnected) f.remove(); }, 2100);
      return true;
    } catch (e) { return false; }
  }
  // The site's own keys get a sign too: Backspace (Undo), F (Fill), C (Clear), P (Promote), Q and U. The grid and
  // the Undo list are compared from the key going down to it coming up, so the sign says what really happened;
  // nothing changed shows it grey and struck through (Q and U, which can be held, only show when they did something).
  const SITE_SIGNS = { 8: ['@undo', 'Undo', 'nothing'], 70: ['F', 'Fill', 'nothing'], 67: ['C', 'Clear', 'nothing'],
    80: ['P', 'Promote', 'nothing'], 81: ['?', 'question mark', ''], 85: ['U', 'underline', ''] };
  let siteKey = null;
  function siteState(withUndo) {
    const p = puzzle(), b = board();
    if (!p || !b || !b._cells) return '';
    let out = (withUndo && p._undoList ? p._undoList.length : 0) + '|';
    for (const row of b._cells) for (const c of row) out += c.value + ':' + (c.pencilMarks || []).join('') + (c._underlinePencilMarks ? 'u' : '') + (c._addQuestionMarkToPencilMarks ? 'q' : '') + ',';
    return out;
  }
  function siteKeyDown(e) {
    siteKey = null;
    const code = e.keyCode || e.which;
    if (!SITE_SIGNS[code] || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.repeat) return;
    const p = puzzle();
    if (!p || p._isInFocus === false || isTyping(e.target) || newestPop()) return;
    if (W.DKS.modal && W.DKS.modal.isVisible && W.DKS.modal.isVisible()) return;
    if (code === 67 && document.documentElement.hasAttribute('data-dksm-cc-mode')) return; // Corner or colour mode: Entry modes' own C sign
    siteKey = { code, before: siteState(code === 8) };
  }
  function siteKeyUp(e) {
    const k = siteKey;
    if (!k || (e.keyCode || e.which) !== k.code) return;
    siteKey = null;
    setTimeout(() => {
      const [big, label, none] = SITE_SIGNS[k.code];
      if (siteState(k.code === 8) !== k.before) showSign(big, label);
      else if (none) showSign(big, none, true);
    }, 0);
  }

  // ======================= Keys =======================
  const consumed = new Set(); // keys whose keydown this script used; their keyup is kept from the site too
  let shownBefore = false; // rings were showing when this key went down (W then clears them, rather than showing again)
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
    if (inPop(e)) return false; // a pop-up's own keys
    const code = e.keyCode || e.which;
    const ctrl = e.ctrlKey || e.metaKey;
    const plain = !ctrl && !e.altKey;

    if (on('redo')) {
      if ((ctrl && !e.altKey && !e.shiftKey && code === 89) // Ctrl+Y (works, not listed)
        || (ctrl && !e.altKey && e.shiftKey && code === 90) // Ctrl+Shift+Z
        || (!ctrl && !e.altKey && e.shiftKey && code === 8)) { // Shift+Backspace
        if (redo()) showSign('@redo', 'Redo');
        else showSign('@redo', 'Nothing', true);
        return true;
      }
    }
    if (armed && plain && !e.shiftKey && digitOf(code)) {
      armedFade(digitOf(code));
      return true;
    }
    if (on('fadeKeys') && e.altKey && !ctrl && digitOf(code)) {
      { const d = digitOf(code), ch = fadeByDigit(d, e.shiftKey), sym = (e.shiftKey ? '!' : '\u2212') + d;
        if (ch) showSign(sym, (e.shiftKey ? 'Faded without ' : 'Faded with ') + d);
        else showSign(sym, ch === null ? 'No combinations' : 'Nothing new', true); }
      return true;
    }
    if (on('selectUnits') && plain && !e.shiftKey) {
      const kind = { 82: 'row', 73: 'column', 66: 'box', 71: 'cage' }[code];
      if (kind) { if (selectUnit(kind)) unitSign(kind, currentCell(), false); return true; }
    }
    if (on('addUnits') && plain && e.shiftKey) {
      const kind = { 82: 'row', 73: 'column', 66: 'box', 71: 'cage' }[code];
      const b = board();
      if (kind && b) { if (addUnit(kind, currentCell(), (b.highlightedCells || []).slice()) !== false) unitSign(kind, currentCell(), true); return true; }
    }
    if (on('buttonKeys')) {
      if (plain && !e.shiftKey && code === 84) { p.toggleTimer(); return true; } // T
      if (plain && !e.shiftKey && (code === 75 || e.code === 'Comma' || code === 188)) { openCalculator(); return true; } // K or ,
      if (e.altKey && !ctrl && !e.shiftKey && code === 65) { p.startAgain(); return true; } // Alt+A
      // Alt+, the site's Preferences; Alt+M the Puzzle Menu. By the key's place (Option types a character on a Mac).
      if (e.altKey && !ctrl && !e.shiftKey && (e.code === 'Comma' || (!e.code && code === 188))) { openPreferences(); return true; }
      if (e.altKey && !ctrl && !e.shiftKey && (e.code === 'KeyM' || (!e.code && code === 77)) && document.querySelector('#puzzleMenu li')) { enterMenu(); return true; }
    }
    if (on('panelKeys') && plain && !e.shiftKey && (e.code === 'Period' || code === 190)) return enterPanel('combos'); // . into Combinations
    if (on('showDigit') && plain && !e.shiftKey && code === 87) { // W: every cell with the digit under the cursor (W again clears it)
      const c = currentCell();
      if (!shownBefore && c && c.value) showDigit(c.value);
      return true;
    }
    return false;
  }

  // ======================= Into Combinations, the Calculator and the Puzzle Menu =======================
  // . goes into Combinations, , (or K) into the Calculator's Sum, Alt+M into the Puzzle Menu. There the arrows move,
  // Enter or Space presses (a combination fades), H shows or hides the combinations, R resets them; in the
  // Calculator the down arrow goes from Sum or Size to its combinations. Esc goes back to the grid.
  const PANELS = { combos: '#puzzleCombinations', calc: '#puzzleCalculator' };
  const vis = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  function panelStops(which) {
    const root = document.querySelector(PANELS[which]);
    if (!root) return [];
    const list = [...root.querySelectorAll(which === 'combos' ? '.combination-container, .dksm-clue-total' : '.combination-container'), which === 'combos' ? root.querySelector('#combinationsHideButton') : null, root.querySelector('.reset-button')]
      .filter(vis);
    for (const x of list) if (!x.hasAttribute('tabindex')) x.setAttribute('tabindex', '-1');
    return list;
  }
  function panelOf(a) {
    if (!a || !a.closest || a === document.body) return null;
    if (a.closest('#puzzleCombinations')) return 'combos';
    if (a.closest('#puzzleCalculator') && !/^(INPUT)$/.test(a.tagName)) return 'calc';
    if (a.closest('#puzzleMenu')) return 'menu';
    return null;
  }
  // Keys go to the panel: the site's grid keys stop (and its timer no longer takes the focus back).
  function handOver(el) {
    const p = puzzle();
    if (p && '_isInFocus' in p) p._isInFocus = false;
    try { el.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  }
  function enterPanel(which) {
    const stops = panelStops(which);
    if (!stops.length) return false;
    handOver(stops[0]);
    return true;
  }
  let menuShown = false; // the site menu was slid in by Alt+M (it goes again on the way out)
  function menuItems() {
    const items = [...document.querySelectorAll('#puzzleMenu li')].filter(vis);
    for (const x of items) if (!x.hasAttribute('tabindex')) x.setAttribute('tabindex', '-1');
    return items;
  }
  function enterMenu() {
    const sb = document.getElementById('sidebar');
    const r = sb && sb.getBoundingClientRect();
    const hidden = !r || r.right <= 4 || r.left >= window.innerWidth - 4;
    const go = () => { const first = menuItems()[0]; if (first) handOver(first); };
    if (hidden) {
      const t = document.getElementById('sidebarToggle');
      if (t) { t.click(); menuShown = true; setTimeout(go, 320); return; }
    }
    go();
  }
  function openPreferences() {
    try { if (W.DKS.preferences && typeof W.DKS.preferences.display === 'function') W.DKS.preferences.display(); } catch (e) { /* ignore */ }
  }
  function leaveToGrid() {
    const a = document.activeElement;
    if (a && a.blur) a.blur();
    if (menuShown) {
      menuShown = false;
      try { if (W.DKS.sidebar && typeof W.DKS.sidebar.hide === 'function') W.DKS.sidebar.hide(); } catch (e) { /* ignore */ }
    }
    const p = puzzle();
    if (p && typeof p.focus === 'function' && !p.hasBeenSolved) { try { p.focus(); } catch (e) { /* ignore */ } }
  }
  // The keys while the keyboard is in one of them. True when the key was used.
  function panelKey(e) {
    const a = document.activeElement;
    const k = e.key;
    // The Calculator's Sum or Size: down goes to its combinations.
    if (a && a.closest && a.closest('#puzzleCalculator') && a.tagName === 'INPUT') {
      if (k === 'ArrowDown' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && on('panelKeys')) {
        const first = panelStops('calc')[0];
        if (first && first.classList.contains('combination-container')) { handOver(first); return true; }
      }
      // Tab from Size: the site draws the combinations again as the box is left, so the one Tab would land on is
      // gone and the keyboard ended up on the second. Go to the first, once they are drawn.
      if (k === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && on('panelKeys') && a.id === 'calculatorSizeInput') {
        try { a.dispatchEvent(new Event('change', { bubbles: true })); } catch (err) { /* ignore */ }
        setTimeout(() => {
          const first = panelStops('calc').find((x) => x.classList.contains('combination-container'));
          if (first) handOver(first);
        }, 0);
        return true;
      }
      return false;
    }
    const which = panelOf(a);
    if (!which) return false;
    if (e.ctrlKey || e.altKey || e.metaKey) return false;
    const stops = which === 'menu' ? menuItems() : panelStops(which);
    const at = stops.indexOf(a);
    if (k === 'Escape') { leaveToGrid(); return true; }
    if (k === 'Tab' && stops.length) { handOver(stops[(Math.max(0, at) + (e.shiftKey ? stops.length - 1 : 1)) % stops.length]); return true; }
    if (/^Arrow/.test(k)) {
      if (which === 'menu') {
        if (k === 'ArrowDown' || k === 'ArrowUp') handOver(stops[(Math.max(0, at) + (k === 'ArrowDown' ? 1 : stops.length - 1)) % stops.length]);
        return true;
      }
      const root = document.querySelector(PANELS[which]);
      const before = document.activeElement;
      arrowMove(root, a, k, stops);
      if (document.activeElement !== before) handOver(document.activeElement);
      return true;
    }
    if (k === 'Enter' || k === ' ' || k === 'Spacebar') {
      const i = at;
      a.click();
      // The combinations are drawn again after a fade: the keyboard stays on the same one.
      setTimeout(() => {
        if (which === 'menu') return;
        const p = puzzle();
        if (panelOf(document.activeElement) === which) { if (p && '_isInFocus' in p) p._isInFocus = false; return; }
        if (document.activeElement && document.activeElement !== document.body) return;
        const again = panelStops(which)[i];
        if (again) handOver(again);
      }, 0);
      return true;
    }
    if (which !== 'menu' && !e.shiftKey && (k === 'h' || k === 'H' || k === 'r' || k === 'R')) {
      const root = document.querySelector(PANELS[which]);
      const b = /h/i.test(k) ? (which === 'combos' ? root.querySelector('#combinationsHideButton') : null) : root.querySelector('.reset-button');
      if (b) {
        b.click();
        setTimeout(() => { const again = panelStops(which)[0]; if (again) handOver(again); }, 0);
      }
      return true;
    }
    return false;
  }

  // ======================= Space: keep the selection and pick more =======================
  // Space keeps the selection and puts a green outline on the cursor's cell; the arrows move the outline, Space
  // adds that cell to the selection or takes it out. The next digit or command uses them all; Esc or a click ends it.
  let pick = null; // the outlined cell while picking
  function drawPick() {
    for (const x of document.querySelectorAll('.dksm-pick')) x.classList.remove('dksm-pick');
    const el = pick && pick.element && pick.element[0];
    if (el) el.classList.add('dksm-pick');
    if (pick) document.documentElement.dataset.dksmPicking = '1'; else delete document.documentElement.dataset.dksmPicking;
  }
  function endPick() { pick = null; drawPick(); }
  function pickKey(e) {
    const b = board();
    const p = puzzle();
    if (!b || !p || !canPlay()) return false;
    const code = e.keyCode || e.which;
    const mods = e.ctrlKey || e.altKey || e.metaKey || e.shiftKey;
    if (code === 32 && !mods) {
      if (!pick) { pick = currentCell() || b._cells[0][0]; drawPick(); showSign('@square', 'Pick cells'); return true; }
      const sel = (b.highlightedCells || []).slice();
      const i = sel.indexOf(pick);
      if (i >= 0) sel.splice(i, 1); else sel.push(pick);
      b._removeHighlightFromHighlightedCells();
      b.highlightedCells = sel;
      b._currentCursor = pick;
      b._drawHighlightedCells();
      try { if (typeof p.updateControlsBasedOnHighlightedCells === 'function') p.updateControlsBasedOnHighlightedCells(); } catch (err) { /* ignore */ }
      drawPick();
      showSign(i >= 0 ? '\u2212' : '+', sel.length === 1 ? '1 cell' : sel.length + ' cells');
      return true;
    }
    if (!pick) return false;
    const move = { 37: [0, -1], 38: [-1, 0], 39: [0, 1], 40: [1, 0] }[code];
    if (move && !mods) {
      const n = b.size;
      const r = Math.max(0, Math.min(n - 1, pick.row + move[0]));
      const c = Math.max(0, Math.min(n - 1, pick.column + move[1]));
      pick = b._cells[r][c];
      drawPick();
      return true;
    }
    if (code === 27) { endPick(); return true; }
    if (code !== 16 && code !== 17 && code !== 18 && code !== 91) endPick(); // any other key: picking ends, the key goes on
    return false;
  }

  // Listen for keys, ahead of the site, only for the ones handled above.
  function installKeys() {
    ['input', 'mousedown', 'touchstart', 'focusin'].forEach((type) => document.addEventListener(type, noteCalculatorUse, true));
    // Capture on window runs before the site's own listeners (on document), so a key used here never
    // reaches them: Shift+Backspace doesn't also Undo, and Alt+7 doesn't also type 7.
    window.addEventListener('keydown', (e) => {
      if (settings.enabled === false) return;
      // Enter on a site question (Start Again, and the rest) presses the button the keyboard is on. The site's own
      // question treats Enter as Yes whichever button has it, so Tab to No then Enter wiped the grid.
      const m = W.DKS && W.DKS.modal;
      if (m && m.isVisible && m.isVisible() && (e.key === 'Enter' || e.keyCode === 13)) {
        const a = document.activeElement;
        const modalEl = document.getElementById('modal');
        if (a && a.tagName === 'BUTTON' && modalEl && modalEl.contains(a)) { e.preventDefault(); e.stopImmediatePropagation(); a.click(); return; }
      }
      try { siteKeyDown(e); } catch (err) { /* ignore */ }
      shownBefore = !!document.documentElement.dataset.dksmDigit;
      if (shownBefore && !(e.key === 'Escape' && newestPop())) clearShownDigit();
      lastTap = { cell: null, time: 0 };
      if (e.target && e.target.closest && e.target.closest('#' + POPUP_ID)) return; // typing in the long-press menu (a note)
      const code = e.keyCode || e.which;
      if (inPop(e) || newestPop() && e.key === 'Escape') return; // a pop-up's own keys, and its Esc
      if (!(m && m.isVisible && m.isVisible()) && !isTyping(e.target) || (e.target && e.target.closest && e.target.closest('#puzzleCalculator'))) {
        let used = panelKey(e);
        if (!used && on('pickKeys') && !panelOf(document.activeElement) && !isTyping(e.target) && puzzle() && puzzle()._isInFocus) used = pickKey(e);
        // Esc, one step at a time: the rings around a shown digit go (they did, above).
        if (!used && (e.key === 'Escape') && shownBefore) used = true;
        // Any arrow starts on the grid when nothing has the keyboard yet: at R1C1 with no cursor.
        if (!used && /^Arrow/.test(e.key) && !isTyping(e.target) && (!document.activeElement || document.activeElement === document.body)) {
          const p = puzzle(), b = board();
          if (p && b && !p._isInFocus && canPlay()) {
            p.focus();
            if (!b._currentCursor && b._cells && b._cells[0]) { b._moveCursor(b._cells[0][0]); used = true; }
          }
        }
        if (used) { consumed.add(code); e.preventDefault(); e.stopImmediatePropagation(); return; }
      }
      if (handleKey(e)) {
        consumed.add(code);
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);
    window.addEventListener('keyup', (e) => {
      const code = e.keyCode || e.which;
      if (siteKey) { if (consumed.has(code)) siteKey = null; else try { siteKeyUp(e); } catch (err) { /* ignore */ } }
      if (consumed.has(code) && code !== 16) { // Shift's own key-up always reaches the site, or it thinks Shift is still down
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


  // Double tap or double click (show a digit) on the grid. (The long-press menu is its own script now.)
  function installBoardGestures() {
    const b = board();
    const canvas = b && b._canvas;
    if (!canvas) return false;
    const onDown = (x, y) => {
      clearShownDigit();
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
    canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      onDown(t.clientX, t.clientY);
    }, { passive: true });
    // Mouse (desktop): double-click. Touch devices also send mousedown after a tap; skip those.
    let lastTouch = 0;
    canvas.addEventListener('touchstart', () => { lastTouch = Date.now(); }, { passive: true });
    canvas.addEventListener('mousedown', (e) => { if (Date.now() - lastTouch > 800) onDown(e.clientX, e.clientY); });
    // A click ends picking with Space.
    document.addEventListener('mousedown', () => { if (pick) endPick(); }, true);
    // Any tap elsewhere clears the rings.
    document.addEventListener('mousedown', (e) => {
      if (e.target === canvas) return;
      if (Date.now() - lastTouch > 800) lastTap = { cell: null, time: 0 };
      clearShownDigit();
    }, true);
    document.addEventListener('touchstart', (e) => {
      if (e.target === canvas) return;
      lastTap = { cell: null, time: 0 };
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
    const ch = fadeByDigit(d, without), sym = (without ? '!' : '\u2212') + d;
    if (ch) showSign(sym, (without ? 'Faded without ' : 'Faded with ') + d);
    else showSign(sym, ch === null ? 'No combinations' : 'Nothing new', true);
  }
  // While − or ! is on (Clark, Jan 1): no sign over the number pad. The 1 to 9 area gets a green border and its
  // keys read −1 to −9 or !1 to !9 (the pad is dark in both themes, so the bright green), so you can see the pad is taken and what each key does; the lock stays on
  // the tab. Without a number pad on screen the old sign shows over the grid instead.
  const PAD_EDGE_ID = 'dksm-pad-arm-edge';
  function drawPadArm(sym) {
    const pad = padRect();
    if (!pad) return false;
    document.documentElement.classList.add('dksm-pad-armed');
    for (let d = 1; d <= 9; d++) {
      const b = document.getElementById('numberPadButton' + d);
      if (!b) continue;
      let l = b.querySelector(':scope > .dksm-pad-arm');
      if (!l) { l = document.createElement('span'); l.className = 'dksm-pad-arm'; b.appendChild(l); }
      b.classList.add('dksm-pad-armed-key');
      l.textContent = sym + d;
      if (getComputedStyle(b).position === 'static') { b.style.position = 'relative'; b.dataset.dksmArmPos = '1'; }
      l.style.fontSize = Math.round(Math.min(b.getBoundingClientRect().height * 0.5, b.getBoundingClientRect().width * 0.42)) + 'px';
    }
    let e = document.getElementById(PAD_EDGE_ID);
    if (!e) { e = document.createElement('div'); e.id = PAD_EDGE_ID; e.setAttribute('aria-hidden', 'true'); document.body.appendChild(e); }
    Object.assign(e.style, { left: pad.left + 'px', top: pad.top + 'px', width: pad.width + 'px', height: pad.height + 'px' });
    e.dataset.sym = sym;
    return true;
  }
  function clearPadArm() {
    document.documentElement.classList.remove('dksm-pad-armed');
    for (const l of document.querySelectorAll('.dksm-pad-arm')) l.remove();
    for (const b of document.querySelectorAll('.dksm-pad-armed-key')) b.classList.remove('dksm-pad-armed-key');
    for (const x of document.querySelectorAll('[data-dksm-arm-pos]')) { x.style.position = ''; delete x.dataset.dksmArmPos; }
    const e = document.getElementById(PAD_EDGE_ID);
    if (e) e.remove();
  }
  window.addEventListener('resize', () => { if (armed) updateSign(); });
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
    if (armed && drawPadArm(armed.without ? '!' : '\u2212')) {
      const old = document.getElementById(SIGN_ID);
      if (old) old.remove();
      return;
    }
    clearPadArm();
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
    if (document.documentElement.getAttribute('data-dksm-signs') === 'off') return; // the signs switch (the sign of an armed − or ! tab stays: it shows a mode you are in)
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
      .dksm-digit-placed { outline: 4px dashed #d0189c !important; outline-offset: -6px; } /* Clark, Jan 1: 4px, same as the dotted */
      .dksm-digit-note { outline: 4px dotted #d0189c !important; outline-offset: -6px; }
      html.dark-mode .dksm-digit-placed, html.dark-mode .dksm-digit-note { outline-color: #ff5fd2 !important; }
      .dksm-pad-armed-key > :not(.dksm-pad-arm):not([class*="dksm"]) { visibility: hidden !important; }
      .dksm-pad-arm { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none;
        font-weight: 800; line-height: 1; font-family: system-ui, sans-serif; color: #3fcf5a; z-index: 2; }
      #dksm-pad-arm-edge { position: fixed; z-index: 2147483000; pointer-events: none; box-sizing: border-box; border: 3px solid #2fa046; border-radius: 6px; }
      .dksm-scan { position: absolute; inset: 0; pointer-events: none; z-index: 1; }
      .dksm-scan-line { background: rgba(208, 24, 156, .10); }
      .dksm-scan-box { background: rgba(208, 24, 156, .12); }
      .dksm-scan-line.dksm-scan-box { background: rgba(208, 24, 156, .21); }
      html.dark-mode .dksm-scan-line { background: rgba(255, 95, 210, .14); }
      html.dark-mode .dksm-scan-box { background: rgba(255, 95, 210, .24); }
      html.dark-mode .dksm-scan-line.dksm-scan-box { background: rgba(255, 95, 210, .34); }
      .dksm-scan-h { position: absolute; left: 0; right: 0; top: calc(50% - 1.5px); border-top: 3px dotted #d0189c; }
      .dksm-scan-v { position: absolute; top: 0; bottom: 0; left: calc(50% - 1.5px); border-left: 3px dotted #d0189c; }
      html.dark-mode :is(.dksm-scan-h, .dksm-scan-v) { border-color: #ff5fd2; }
      /* Picking with Space: the cell the arrows are on. */
      .dksm-pick { box-shadow: inset 0 0 0 3px #227832 !important; }
      html.dark-mode .dksm-pick { box-shadow: inset 0 0 0 3px #6fdc84 !important; }
      /* The keyboard on a combination, the Puzzle Menu or a header button (. , Alt+M). */
      #puzzleCombinations [tabindex]:focus, #puzzleCalculator [tabindex]:focus, #puzzleMenu li:focus { outline: 3px solid #5b8def; outline-offset: -2px; }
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
    ['pickKeys', 'Space', 'Keep cells, pick more'],
    ['showDigit', 'W', 'Show this digit'],
    ['fadeKeys', 'Alt+1–9', 'Fade combos with #'],
    ['fadeKeys', 'Shift+Alt+1–9', 'Fade without #'],
    ['buttonKeys', 'T', 'Pause/start timer'],
    ['buttonKeys', 'K or ,', 'Calculator'],
    ['panelKeys', '.', 'Into Combinations'],
    ['buttonKeys', 'Alt+A', 'Start Again'],
    ['buttonKeys', 'Alt+M', 'Puzzle Menu'],
    ['buttonKeys', 'Alt+,', 'Preferences'],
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
    { key: 'selectUnits', label: 'Select R row, I column, B box, G cage' },
    { key: 'addUnits', label: 'Add to the selection: Shift+R/I/B/G' },
    { key: 'showDigit', label: 'Double-tap a digit, or W at the cursor, to show every cell with it' },
    { key: 'scanLines', label: 'With a digit shown: tint its rows, columns and boxes, with a dotted line through its rows and columns' },
    { key: 'pickKeys', label: 'Space keeps the selection: arrows move an outline, Space adds or takes out a cell' },
    { key: 'fadeKeys', label: 'Alt+1 to 9 fades combinations with that digit; Shift+Alt+digit those without' },
    { key: 'buttonKeys', label: 'T pause timer, K or , Calculator, Alt+A Start Again, Alt+M Puzzle Menu, Alt+, Preferences' },
    { key: 'panelKeys', label: '. into Combinations; there and in the Calculator: arrows, Enter fades, H show/hide, R reset, Esc back' },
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
      installBoardGestures();
      try { updateShortcutList(); } catch (err) { /* ignore */ }
      try { updateIntroFold(); } catch (err) { /* ignore */ }
      try { installComboTabs(); } catch (err) { /* ignore */ }
    } else if (tries > 40) {
      clearInterval(wait);
    }
  }, 250);
})();
