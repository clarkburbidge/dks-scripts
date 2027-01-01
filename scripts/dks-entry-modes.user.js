// ==UserScript==
// @name         DKS Scripts: Entry modes
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.3.0
// @description  On Daily Killer Sudoku: switch what the number keys give, for Cell colours and Corner marks. Touchscreen: hold a number key for a flag, or switch the number pad to a colour or corner pad. Laptop/Desktop: A numbers, S corner marks, D colours, with a tab in Combinations.
// @author       Clark Burbidge
// @copyright    2026, Clark Burbidge
// @license      GPL-3.0-only; https://www.gnu.org/licenses/gpl-3.0.html
// @match        https://www.dailykillersudoku.com/*
// @match        https://dailykillersudoku.com/*
// @updateURL    https://gist.github.com/clarkburbidge/e63edd6c4cdc7752190ccd6416d1a7c3/raw/dks-entry-modes.user.js
// @downloadURL  https://gist.github.com/clarkburbidge/e63edd6c4cdc7752190ccd6416d1a7c3/raw/dks-entry-modes.user.js
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==

// ============================================================================================
// WHAT THIS SCRIPT DOES
// One place to switch what the number keys give: digits (the site's own), colours (with the Cell colours script)
// or corner marks (with the Corner marks script). Cell colours and Corner marks each keep and draw their own
// marks; this script is their way in, so either works without the other. On its own it does nothing.
//
// WHAT IT TOUCHES (a summary for anyone checking the code before installing)
// - Network: none. It never sends or fetches anything.
// - Storage: one Tampermonkey value, 'dksm.entry', holding its on/off settings. Nothing else.
// - The page: dots, colour keys or corner keys laid over the number pad, the hold flag, the tab in the
//   Combinations window, the colour bar under the grid, a short sign over the grid, one style, and lines in
//   the site's list of keys. The only HTML it writes is its own fixed markup (a digit or "123"). It also uses
//   the hidden #dksm-bus element that the DKS Scripts settings panel shares.
// - Keys and taps: on Laptop/Desktop it listens for A, S and D, and while colour or corner mode is on for 1 to 9,
//   C (never while you type in a box or a site dialog is open), and Esc closes a flag; on Touchscreen, for holds on the
//   number pad, FILL and CLEAR included. Other keys and taps go to the site. No key is recorded or saved.
// - The site's code: one step after the site sets up its number pad for the selected cells: on the colour or
//   corner pad (Touchscreen) the FILL/CLEAR key always shows CLEAR. A digit from the hold flag, and a short tap
//   on FILL (or on the number pad's CLEAR), go through the site's own number pad. The clear flag's Digit and Pencil
//   change the selected cells as the site's own Clear does, and put them on the site's Undo first. Colours and corner marks are changed through the page functions Cell colours and Corner marks
//   offer (on, toggle, has, clear), which put each change on the site's Undo.
//
// HOW IT WORKS, in more detail
// ============================================================================================

// Modes: number (the site's own), colour (Cell colours installed and on), corner (Corner marks installed and on).
// Touchscreen:
//   - The number pad enters a digit when the finger lifts, so a key can be held. Holding a number key pops a flag
//     above it: the key's other ways in, then the other pads. Number mode: its colour, its corner mark, the colour
//     wheel (colour pad), the corner pad icon. Colour mode: its digit, its corner mark, the number pad icon, the
//     corner pad icon. Corner mode: its digit, its colour, the number pad icon, the colour wheel. A button shows
//     only when its script is there.
//   - Colour pad: every key its colour, its digit small in the corner. Corner pad: each digit small in the top
//     right corner (white, as the pad is dark in both themes). These pads always show CLEAR (never FILL), and it
//     takes only the colours, or only the corner marks, off the selected cells.
//   - With Cell colours, each number key carries a small dot of its colour.
//   - Switching pads shows a sign over the grid for a second: the colour ring, 1 2 3 4 in the corners, or "123".
//   - Number pad: the site's own FILL/CLEAR (CLEAR takes everything off; a tap on FILL still fills).
//   - A long press on FILL or CLEAR, on any pad, opens the clear flag over the number pad: Digit, Pencil, Corner
//     (with Corner marks), Colour (with Cell colours), and All on the colour and corner pads. Each button clears
//     that from the selected cells, as its own Undo step; one with nothing to clear is greyed. The flag stays open
//     for another, until a tap outside it, All, a key or a mode switch.
// Laptop/Desktop:
//   - A, S and D pick what the number keys 1 to 9 give, by the key's place on the keyboard: A numbers, S corner
//     marks, D colours (the mode keys sit together, as in SudokuPad). In colour or corner mode, C clears those
//     from the selected cells; A goes back to numbers. (Esc no longer does: it never changes the mode.)
//   - A tab in the Combinations window shows the mode ("123", the corner icon or the colour wheel); a click goes
//     to the next one.
//   - In colour mode, a colour bar under the grid shows each number's colour; a click colours the selected cells.
//   - The site's keyboard list gets "A - Number mode", "S - Corner mark mode", "D - Colour mode".
// The ids and class names (dksm-cc-...) are the ones Cell colours used before this script took the pads over.

(function () {
  'use strict';

  // The site's own JS objects (DKS) live on the page window; Tampermonkey may sandbox `window`.
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  // Puzzle pages only. Elsewhere the script just answers the settings panel, so a new install shows there too.
  const ON_PUZZLE = /^\/(?:[mkd]\/)?puzzle\//.test(location.pathname);

  const SETTINGS_KEY = 'dksm.entry';
  const DEFAULTS = { enabled: true, holdPad: true, keyboard: true };
  const STYLE_ID = 'dksm-em-style';
  const PAD_ID = 'dksm-cc-pad';
  const FLAG_ID = 'dksm-cc-flag';
  const LONG_PRESS_MS = 500;
  const CLEAR_KEY = 20; // DKS.Constants.NUMBER_PAD_BUTTON_CLEAR
  const FILL_KEY = 21; // DKS.Constants.NUMBER_PAD_BUTTON_FILL

  // ---- settings: saved in Tampermonkey's storage for this script only ----
  const gmGet = (k, d) => { try { return typeof GM_getValue === 'function' ? GM_getValue(k, d) : d; } catch (e) { return d; } };
  const gmSet = (k, v) => { try { if (typeof GM_setValue === 'function') GM_setValue(k, v); } catch (e) { /* ignore */ } };
  let settings = Object.assign({}, DEFAULTS, gmGet(SETTINGS_KEY, {}) || {});
  const saveSettings = () => gmSet(SETTINGS_KEY, settings);

  // Firefox: a function handed to the page must be exported to it, or the page can't call it.
  const forPage = (fn) => (typeof exportFunction === 'function' ? exportFunction(fn, W) : fn);

  const puzzle = () => W.DKS && W.DKS.puzzle;
  const board = () => { const p = puzzle(); return p && p.board; };
  const touch = () => document.documentElement.classList.contains('touchscreen-layout');
  const canPlay = () => {
    const p = puzzle();
    return !!(p && p._unpackedOkay && (typeof p.isUserInteractionEnabled !== 'function' || p.isUserInteractionEnabled()));
  };
  const keyOf = (c) => c.row + ',' + c.column;

  // ---- the scripts that own the marks: Cell colours and Corner marks, when installed and on ----
  const hook = (name) => {
    const h = W[name];
    try { return h && typeof h.toggle === 'function' && typeof h.on === 'function' && h.on() ? h : null; } catch (e) { return null; }
  };
  const colours = () => hook('__dksmCellColours');
  const corners = () => hook('__dksmCornerMarks');
  const colourSelection = (n) => { const h = colours(); try { return !!(h && h.toggle(n)); } catch (e) { return false; } };
  const cornerSelection = (n) => { const h = corners(); try { return !!(h && h.toggle(n)); } catch (e) { return false; } };
  // Something to switch to: without either script this one stays out of the way.
  const on = () => settings.enabled !== false && !!(colours() || corners());
  const holdOn = () => on() && settings.holdPad !== false;
  const keysOn = () => on() && settings.keyboard !== false;

  // ---- the clear flag (Touchscreen: a long press on FILL or CLEAR) ----
  // What each button clears from the selected cells: the digit, the pencil marks, the corner marks, the colours,
  // or all of them. Each tap is one step on the site's Undo (the corner marks and colours through their scripts'
  // stand-in cells, as Shortcuts' long-press Clear tab does).
  const CLEAR_KINDS = [['digit', 'Digit'], ['pencil', 'Pencil'], ['corner', 'Corner'], ['colour', 'Colour'], ['all', 'All']];
  const selected = () => { const b = board(); return b && Array.isArray(b.highlightedCells) ? b.highlightedCells.slice() : []; };
  const keysJson = (cells) => JSON.stringify(cells.map(keyOf));
  const hookHas = (h, cells) => { try { return !!(h && cells.length && h.has(keysJson(cells))); } catch (e) { return false; } };
  // True when the selected cells have something for button kind k to clear.
  function canClear(k, cells) {
    const open = cells.filter((c) => !c.isValueFixed);
    if (k === 'digit') return open.some((c) => c.value);
    if (k === 'pencil') return open.some((c) => c.pencilMarks && c.pencilMarks.length);
    if (k === 'corner') return hookHas(corners(), cells);
    if (k === 'colour') return hookHas(colours(), cells);
    return ['digit', 'pencil', 'corner', 'colour'].some((x) => canClear(x, cells));
  }
  function clearKind(k) {
    const p = puzzle();
    const cells = selected();
    if (!p || !canPlay() || !cells.length || typeof p.addCellsToUndoList !== 'function') return false;
    const values = k === 'digit' || k === 'all', marks = k === 'pencil' || k === 'all';
    const hit = cells.filter((c) => !c.isValueFixed && ((values && c.value) || (marks && c.pencilMarks && c.pencilMarks.length)));
    const list = new W.Array();
    for (const c of hit) list.push(c);
    for (const [kind, h] of [['corner', corners()], ['colour', colours()]]) {
      if ((k === kind || k === 'all') && hookHas(h, cells)) {
        try { const stand = h.clear(keysJson(cells)); if (stand) list.push(stand); } catch (e) { /* those stay */ }
      }
    }
    if (!list.length) return false;
    // One Undo step: the site records each cell as it is now (the stand-ins recorded their marks before clearing).
    p.addCellsToUndoList(list);
    for (const c of hit) {
      if (values) c.value = 0;
      if (marks) c.pencilMarks.splice(0);
      try { c.removeErrorTint(); } catch (e) { /* ignore */ }
      c.render();
    }
    p._hasChangedSinceLastSave = true;
    refreshPad();
    return true;
  }

  // ---- Touchscreen: the number pad ----
  // What the number keys give: numbers (the site's own), colours, or corner marks (with Corner marks).
  let colourMode = false;
  let cornerMode = false;
  const padEl = (d) => document.getElementById('numberPadButton' + d);
  // The site's own number pad key for digit d, if it is there.
  function padButton(d) {
    const p = puzzle();
    const btn = p && p._numberPad && p._numberPad._buttons && p._numberPad._buttons[d];
    return btn && typeof btn._onTouchStarted === 'function' && typeof btn._onTouchEnded === 'function' ? btn : null;
  }
  // Enter digit d through the site's number pad, as if the key were tapped.
  function enterDigit(d) {
    const btn = padButton(d);
    if (!btn) return;
    try { btn._onTouchStarted(); btn._onTouchEnded(); } catch (e) { /* ignore */ }
  }
  // Where an element is on screen, or null when it isn't showing.
  function visibleRect(el) {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' ? r : null;
  }
  // Colour keys (colour pad) or small dots (number pad) laid over the site's keys; taps go to the keys.
  function placePad() {
    let pad = document.getElementById(PAD_ID);
    const want = holdOn() && touch() && padButton(1) && !(puzzle() && puzzle()._isInCalculatorMode);
    if (!want) {
      if (pad) pad.remove();
      document.documentElement.removeAttribute('data-dksm-cc-mode');
      if ((colourMode || cornerMode) && (touch() ? true : !keysOn())) setColourMode(false);
      return;
    }
    if (!pad) {
      pad = document.createElement('div');
      pad.id = PAD_ID;
      for (let d = 1; d <= 9; d++) {
        const k = document.createElement('div');
        k.className = 'dksm-cc-key dksm-cc-c' + d;
        k.innerHTML = '<span class="dksm-cc-num">' + d + '</span>';
        pad.appendChild(k);
      }
      document.body.appendChild(pad);
    }
    if (cornerMode && !corners()) cornerMode = false;
    if (colourMode && !colours()) colourMode = false;
    pad.classList.toggle('dksm-cc-dots', !!colours());
    pad.classList.toggle('dksm-cc-colour-mode', colourMode);
    pad.classList.toggle('dksm-cc-corner-mode', cornerMode);
    for (let d = 1; d <= 9; d++) {
      const r = visibleRect(padEl(d));
      const k = pad.children[d - 1];
      if (!r) { k.hidden = true; continue; }
      k.hidden = false;
      Object.assign(k.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    }
    document.documentElement.toggleAttribute('data-dksm-cc-mode', colourMode || cornerMode);
  }
  // Switch the number keys between digits and colours.
  function setColourMode(onOff) { setMode(onOff ? 'colour' : 'number'); }
  // m: 'number', 'colour' or 'corner'
  function setMode(m) {
    colourMode = m === 'colour' && !!colours();
    cornerMode = m === 'corner' && !!corners();
    closeFlag();
    placePad();
    placeDesk();
    refreshPad();
  }
  // Ask the site to set up its number pad again, so the FILL/CLEAR key follows the mode.
  function refreshPad() {
    try { const p = puzzle(); if (p && typeof p.updateControlsBasedOnHighlightedCells === 'function') p.updateControlsBasedOnHighlightedCells(); } catch (e) { /* ignore */ }
  }
  // After the site picks FILL or CLEAR for the selected cells: on the colour or corner pad, always CLEAR (which
  // takes off only that pad's marks; the touch handler below sends it there).
  const PATCH_FLAG = '__dksmEntryModes';
  function hookControls() {
    const dks = W.DKS;
    const pp = dks && dks.Puzzle && dks.Puzzle.prototype;
    if (!pp || typeof pp.updateControlsBasedOnHighlightedCells !== 'function' || pp.updateControlsBasedOnHighlightedCells[PATCH_FLAG]) return;
    const update = pp.updateControlsBasedOnHighlightedCells;
    pp.updateControlsBasedOnHighlightedCells = forPage(function () {
      const result = update.apply(this, arguments);
      try {
        const pad = this._numberPad;
        if ((colourMode || cornerMode) && touch() && holdOn() && pad && !this._isInCalculatorMode && typeof pad.showClearButton === 'function') pad.showClearButton();
      } catch (e) { /* never break the site */ }
      return result;
    });
    pp.updateControlsBasedOnHighlightedCells[PATCH_FLAG] = true;
  }

  // ---- Laptop/Desktop: A, S, D, the tab in Combinations, the colour bar under the grid ----
  const TAB_ID = 'dksm-cc-tab';
  const BAR_ID = 'dksm-cc-bar';
  const SIGN_ID = 'dksm-cc-sign';
  const KEY_ITEM_CLASS = 'dksm-cc-key-item';
  // True when the Laptop/Desktop keys are on and this isn't the Touchscreen layout.
  const deskOn = () => keysOn() && !touch();
  // The mode keys, by their place on the keyboard (whatever letter a layout puts there).
  const MODE_KEYS = [
    { code: 'KeyA', label: 'A', mode: 'number', text: 'Number mode' },
    { code: 'KeyS', label: 'S', mode: 'corner', text: 'Corner mark mode' },
    { code: 'KeyD', label: 'D', mode: 'colour', text: 'Colour mode' },
  ];
  // The grid's drawing area, for placing the colour bar under it.
  function canvasEl() {
    const b = board();
    return (b && b._canvas) || document.querySelector('#puzzleBoard canvas');
  }
  // Stop a click here from reaching the site as well.
  const stopHere = (e) => { e.preventDefault(); e.stopPropagation(); };
  // The tab in the Combinations window that shows, and switches, what the number keys give.
  function placeTab() {
    const inner = document.querySelector('#puzzleCombinations .controls-inner');
    let tab = document.getElementById(TAB_ID);
    if (!deskOn() || !inner) {
      if (tab) {
        const row = tab.parentElement;
        tab.remove();
        if (row && row.classList.contains('dksm-tab-row') && !row.children.length) row.remove();
      }
      if (inner) inner.classList.remove('dksm-has-cc-tab');
      return;
    }
    if (!tab) {
      tab = document.createElement('a');
      tab.id = TAB_ID;
      tab.setAttribute('role', 'button');
      tab.setAttribute('tabindex', '0');
      tab.addEventListener('mousedown', stopHere); // keep the grid's focus and selection
      tab.addEventListener('click', (e) => { stopHere(e); cycleMode(); });
      tab.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { stopHere(e); cycleMode(); } });
    }
    // One row of tabs shared with Cell notes' ✎ and P-lock, 33px tall, as on Touchscreen.
    let row = inner.querySelector(':scope > .dksm-tab-row');
    if (!row) {
      row = document.createElement('div');
      row.className = 'dksm-tab-row';
      inner.appendChild(row);
    }
    if (tab.parentElement !== row) row.appendChild(tab);
    tab.style.order = '2';
    inner.classList.add('dksm-has-cc-tab');
    if ((cornerMode && !corners()) || (colourMode && !colours())) setMode('number');
    const withCorners = !!corners();
    const want = (colourMode ? 'wheel' : cornerMode ? 'corners' : 'numbers') + (withCorners ? '+' : '') + (colours() ? '' : '-');
    if (tab.dataset.show !== want) {
      tab.dataset.show = want;
      tab.innerHTML = colourMode ? '<span class="dksm-cc-tabwheel"></span>'
        : cornerMode ? '<span class="dksm-cc-tabcorner"><b>1</b></span>' : '<span class="dksm-cc-tab123">123</span>';
      const names = { number: 'numbers (A)', corner: 'corner marks (S)', colour: 'colours (D)' };
      const now = colourMode ? 'Colour mode: the number keys give colours.' : cornerMode ? 'Corner mode: the number keys give corner marks.' : 'The number keys give numbers.';
      tab.title = now + ' A click for ' + names[nextMode()] + '. A for numbers.';
      tab.setAttribute('aria-label', colourMode ? 'Colour mode' : cornerMode ? 'Corner mode' : 'Number mode');
    }
  }
  // The colour bar under the grid in colour mode; a click on a colour colours the selected cells.
  function placeBar() {
    let bar = document.getElementById(BAR_ID);
    const cv = canvasEl();
    if (!deskOn() || !cv || !colourMode || !colours()) { if (bar) bar.remove(); return; } // colour mode only (Clark)
    const r = cv.getBoundingClientRect();
    if (!r.width) return;
    if (!bar) {
      bar = document.createElement('div');
      bar.id = BAR_ID;
      for (let d = 1; d <= 9; d++) {
        const k = document.createElement('a');
        k.className = 'dksm-cc-barkey dksm-cc-c' + d;
        k.setAttribute('role', 'button');
        k.textContent = String(d);
        k.title = 'Colour ' + d;
        k.addEventListener('mousedown', stopHere); // keep the selection
        k.addEventListener('click', (e) => { stopHere(e); colourSelection(d); });
        bar.appendChild(k);
      }
    }
    // Just under the grid, in the page's flow: above the site's copyright line, which moves down.
    const copy = document.querySelector('.puzzle-copyright');
    const parent = copy ? copy.parentNode : cv.parentNode;
    if (copy) { if (bar.nextSibling !== copy || bar.parentNode !== parent) parent.insertBefore(bar, copy); }
    else if (bar.parentNode !== parent || bar.previousSibling !== cv) parent.insertBefore(bar, cv.nextSibling);
    const pr = parent.getBoundingClientRect();
    bar.style.width = Math.round(r.width) + 'px';
    bar.style.marginLeft = Math.round(r.left - pr.left) + 'px';
  }
  // The site's key list gets a line per mode key while the keys are on: "A - Number mode", "S - Corner mark mode"
  // (with Corner marks) and "D - Colour mode".
  function updateKeyList() {
    const list = document.querySelector('.intro-text ul');
    if (!list) return;
    const want = keysOn() ? MODE_KEYS.filter((m) => modes().indexOf(m.mode) >= 0) : [];
    const have = [...list.querySelectorAll('li.' + KEY_ITEM_CLASS)];
    if (have.map((li) => li.dataset.mode).join() === want.map((m) => m.mode).join()) return;
    for (const li of have) li.remove();
    for (const m of want) {
      const li = document.createElement('li');
      li.className = KEY_ITEM_CLASS;
      li.dataset.mode = m.mode;
      const b = document.createElement('b');
      b.textContent = m.label;
      li.appendChild(b);
      li.appendChild(document.createTextNode(' - ' + m.text));
      list.appendChild(li);
    }
  }
  // Show or hide the Laptop/Desktop tab, bar and key line together.
  function placeDesk() {
    try { placeTab(); placeBar(); updateKeyList(); } catch (e) { /* never break the site */ }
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
  // The mode's sign: 123, the corner numbers or the colour ring, with what it is under it. label: what C just did
  // in that mode (Corner clear, Colour clear); changed false: C found nothing to clear (grey).
  function flashSign(label, changed) {
    const mode = colourMode ? 'colour' : cornerMode ? 'corner' : 'number';
    let glyph = null;
    if (mode === 'corner') {
      glyph = document.createElement('span');
      glyph.style.cssText = 'position:relative;display:inline-block;width:1.3em;height:1.1em;font-size:1em';
      for (const [t, pos] of [['1', 'right:0;top:0'], ['2', 'right:0;bottom:0'], ['3', 'left:0;bottom:0'], ['4', 'left:0;top:0']]) {
        const n = document.createElement('span');
        n.textContent = t;
        n.style.cssText = 'position:absolute;' + pos + ';font-size:.5em;line-height:1';
        glyph.appendChild(n);
      }
    } else if (mode === 'colour') {
      glyph = document.createElement('span');
      glyph.style.cssText = 'display:inline-block;width:1.15em;height:1.15em;border-radius:50%;'
        + 'background:conic-gradient(var(--dksm-c1,#e74c3c),var(--dksm-c2,#e67e22),var(--dksm-c3,#f1c40f),var(--dksm-c4,#2ecc71),var(--dksm-c5,#1abc9c),var(--dksm-c6,#3498db),var(--dksm-c7,#9b59b6),var(--dksm-c8,#c8a27a),var(--dksm-c9,#95a5a6),var(--dksm-c1,#e74c3c));'
        + '-webkit-mask:radial-gradient(circle,transparent 38%,#000 39%);mask:radial-gradient(circle,transparent 38%,#000 39%)';
    }
    const words = label || { number: 'Numbers', corner: 'Corner marks', colour: 'Colours' }[mode];
    showSign(mode === 'number' ? '123' : '', words, changed === false, glyph, mode);
  }
  // A mode key: that mode, and the sign (shown again when it is the mode already, so you can check).
  function pickMode(m) {
    if (!keysOn() || modes().indexOf(m) < 0) return;
    setMode(m);
    flashSign();
  }
  // The modes there are now: numbers, then corner marks (with Corner marks), then colours (with Cell colours).
  const modes = () => ['number'].concat(corners() ? ['corner'] : [], colours() ? ['colour'] : []);
  const nextMode = () => { const m = modes(); const now = colourMode ? 'colour' : cornerMode ? 'corner' : 'number'; return m[(m.indexOf(now) + 1) % m.length]; };
  // The tab: the next mode, round and back to numbers.
  function cycleMode() {
    if (!keysOn()) return;
    setMode(nextMode());
    flashSign();
  }
  function toNumbers() {
    setMode('number');
    flashSign();
  }
  // Laptop/Desktop keys: A, S and D pick the mode (one row, by the key's place on the keyboard, as SudokuPad keeps
  // its mode keys together); in colour mode 1 to 9 colour, in corner mode 1 to 9 put corner marks; C clears and
  // A goes back to digits (Esc never changes the mode). A key it uses is held back from the site, including its release.
  function installKeys() {
    const swallowed = new Set();
    const typing = (t) => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    window.addEventListener('keydown', (e) => {
      if (e.target && e.target.closest && e.target.closest('[data-dksm-pop]')) return; // a pop-up's own keys
      // Esc closes a flag first (Touchscreen with a keyboard).
      if (e.key === 'Escape' && document.getElementById(FLAG_ID)) { e.preventDefault(); e.stopImmediatePropagation(); closeFlag(); return; }
      if (!keysOn() || e.ctrlKey || e.altKey || e.metaKey || typing(e.target)) return;
      if (W.DKS && W.DKS.modal && typeof W.DKS.modal.isVisible === 'function' && W.DKS.modal.isVisible()) return;
      const p = puzzle();
      if (!p || p._isInCalculatorMode) return;
      const k = e.key;
      let act = null;
      const mk = !e.shiftKey && MODE_KEYS.find((m) => m.code === e.code && modes().indexOf(m.mode) >= 0);
      if (mk) act = () => { if (!e.repeat) pickMode(mk.mode); };
      else if (colourMode && colours() && /^[1-9]$/.test(k)) act = () => colourSelection(+k);
      else if (colourMode && colours() && (k === 'c' || k === 'C') && !e.shiftKey) act = () => { flashSign('Colour clear', colourSelection(0)); };
      else if (cornerMode && corners() && /^[1-9]$/.test(k)) act = () => cornerSelection(+k);
      else if (cornerMode && corners() && (k === 'c' || k === 'C') && !e.shiftKey) act = () => { flashSign('Corner clear', cornerSelection(0)); };
      if (!act) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      swallowed.add(e.code || k);
      act();
    }, true);
    window.addEventListener('keyup', (e) => {
      if (!swallowed.delete(e.code || e.key)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    }, true);
    window.addEventListener('resize', () => setTimeout(placeDesk, 60));
    // The Combinations window is redrawn by the site and by other scripts: put the tab back when it goes.
    try {
      const combos = document.getElementById('puzzleCombinations');
      let queued = false;
      if (combos) new MutationObserver(() => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => { queued = false; placeTab(); });
      }).observe(combos, { childList: true, subtree: true });
    } catch (e) { /* ignore */ }
    setInterval(placeDesk, 1000);
  }

  // The flag above a held key: the key's other ways in, then the other pads. Number mode: its colour, a colour
  // wheel (colour pad). Colour mode: its digit, a number pad icon. With Corner marks: a corner button (that one
  // mark) and a corner pad icon join in; in corner mode the flag has the digit, the colour, and the other two pads.
  let flagTimer = 0;
  // Close the hold flag.
  function closeFlag() {
    clearTimeout(flagTimer);
    const f = document.getElementById(FLAG_ID);
    if (f) f.remove();
  }
  const NUMPAD_ICON = '<span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span>';
  function flagButton(kind, d) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.act = kind;
    if (kind === 'colour') { b.className = 'dksm-cc-swatch dksm-cc-c' + d; b.title = 'Colour ' + d + ' for the selected cells'; }
    else if (kind === 'colour-pad') { b.className = 'dksm-cc-wheel'; b.title = 'Switch to the colour pad'; }
    else if (kind === 'digit') { b.className = 'dksm-cc-digit'; b.textContent = String(d); b.title = 'Enter ' + d; }
    else if (kind === 'number-pad') { b.className = 'dksm-cc-numpad'; b.innerHTML = NUMPAD_ICON; b.title = 'Back to the number pad'; }
    else if (kind === 'corner') { b.className = 'dksm-cc-corner'; b.innerHTML = '<b>' + d + '</b>'; b.title = 'Corner mark ' + d + ' for the selected cells'; }
    else if (kind === 'corner-pad') { b.className = 'dksm-cc-cpad'; b.innerHTML = '<i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i>'; b.title = 'Switch to the corner pad'; }
    return b;
  }
  // The flag above a held number key (see above).
  function showFlag(d) {
    closeFlag();
    const r = visibleRect(padEl(d));
    if (!r) return;
    const f = document.createElement('div');
    f.id = FLAG_ID;
    // The key's other ways in, then the other pads; each only with its script.
    const C = !!colours(), K = !!corners();
    const kinds = (cornerMode ? ['digit'].concat(C ? ['colour', 'number-pad', 'colour-pad'] : ['number-pad'])
      : colourMode ? ['digit'].concat(K ? ['corner', 'number-pad', 'corner-pad'] : ['number-pad'])
        : [].concat(C ? ['colour'] : [], K ? ['corner'] : [], C ? ['colour-pad'] : [], K ? ['corner-pad'] : []));
    for (const k of kinds) f.appendChild(flagButton(k, d));
    flagClose(f);
    document.body.appendChild(f);
    const fw = f.offsetWidth;
    const fh = f.offsetHeight;
    const left = Math.max(4, Math.min(window.innerWidth - fw - 4, r.left + r.width / 2 - fw / 2));
    const top = Math.max(4, r.top - fh - 6);
    Object.assign(f.style, { left: left + 'px', top: top + 'px' });
    f.style.setProperty('--dksm-cc-arrow', Math.round(r.left + r.width / 2 - left) + 'px');
    const act = (e) => {
      const b = e.target.closest && e.target.closest('button[data-act]');
      e.preventDefault();
      e.stopPropagation();
      if (!b) return;
      const a = b.dataset.act;
      closeFlag();
      if (a === 'colour') colourSelection(d);
      else if (a === 'colour-pad') { setMode('colour'); flashSign(); }
      else if (a === 'digit') enterDigit(d);
      else if (a === 'number-pad') { setMode('number'); flashSign(); }
      else if (a === 'corner') cornerSelection(d);
      else if (a === 'corner-pad') { setMode('corner'); flashSign(); }
    };
    let lastTouch = 0;
    f.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    f.addEventListener('touchend', (e) => { lastTouch = Date.now(); act(e); });
    f.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); });
    f.addEventListener('click', (e) => { if (Date.now() - lastTouch > 600) act(e); else { e.preventDefault(); e.stopPropagation(); } });
  }
  // The flag's ✕ (top right). Not a button, so the flag's own buttons stay what they were.
  function flagClose(f) {
    const x = document.createElement('span');
    x.className = 'dksm-cc-x';
    x.setAttribute('role', 'button');
    x.setAttribute('aria-label', 'Close');
    x.textContent = '\u2715';
    const shut = (e) => { e.preventDefault(); e.stopPropagation(); closeFlag(); };
    x.addEventListener('touchend', shut);
    x.addEventListener('click', shut);
    f.appendChild(x);
  }

  // The clear flag drops just below the held FILL or CLEAR key, over the number pad (never over the grid). It stays
  // open after a tap, with the used button greyed, until a tap outside it, All, a key or a mode switch closes it.
  // All shows only on the colour and corner pads (on the number pad a tap on CLEAR already clears everything).
  function showClearFlag(d) {
    closeFlag();
    const r = visibleRect(padEl(d));
    if (!r) return;
    const f = document.createElement('div');
    f.id = FLAG_ID;
    f.className = 'dksm-cc-clear-flag';
    const kinds = CLEAR_KINDS.filter(([k]) => (k !== 'corner' || corners()) && (k !== 'colour' || colours()) && (k !== 'all' || colourMode || cornerMode));
    for (const [k, label] of kinds) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'dksm-cc-clr' + (k === 'all' ? ' dksm-cc-clr-all' : '');
      b.dataset.clear = k;
      b.textContent = label;
      f.appendChild(b);
    }
    flagClose(f);
    const update = () => {
      const cells = selected();
      let any = false;
      for (const b of f.querySelectorAll('button[data-clear]')) { b.disabled = !canClear(b.dataset.clear, cells); any = any || !b.disabled; }
      return any;
    };
    if (!update()) return;
    document.body.appendChild(f);
    const fw = f.offsetWidth;
    const left = Math.max(4, Math.min(window.innerWidth - fw - 4, r.left + r.width / 2 - fw / 2));
    Object.assign(f.style, { left: left + 'px', top: Math.round(r.bottom + 8) + 'px' });
    f.style.setProperty('--dksm-cc-arrow', Math.round(r.left + r.width / 2 - left) + 'px');
    const act = (e) => {
      const b = e.target.closest && e.target.closest('button[data-clear]');
      e.preventDefault();
      e.stopPropagation();
      if (!b || b.disabled) return;
      const k = b.dataset.clear;
      if (clearKind(k)) { try { if (navigator.vibrate) navigator.vibrate(15); } catch (err) { /* ignore */ } }
      if (k === 'all' || !update()) closeFlag();
    };
    let lastTouch = 0;
    f.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    f.addEventListener('touchend', (e) => { lastTouch = Date.now(); act(e); });
    f.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); });
    f.addEventListener('click', (e) => { if (Date.now() - lastTouch > 600) act(e); else { e.preventDefault(); e.stopPropagation(); } });
  }

  // Touchscreen holds on the number pad: a short tap still enters the digit when the finger lifts; a hold
  // opens the flag instead.
  function installPad() {
    let held = null;
    const keyAt = (t) => {
      const el = t && t.closest && t.closest('[id^="numberPadButton"]');
      const m = el && /^numberPadButton(\d+)$/.exec(el.id);
      return m ? +m[1] : -1;
    };
    document.addEventListener('touchstart', (e) => {
      const f = document.getElementById(FLAG_ID);
      if (f && !f.contains(e.target)) closeFlag();
      if (!holdOn() || !touch() || e.touches.length !== 1) return;
      const p = puzzle();
      if (!p || p._isInCalculatorMode) return;
      const d = keyAt(e.target);
      const digit = d >= 1 && d <= 9;
      // FILL and CLEAR: a long press opens the clear flag; a short tap does what it did.
      if (!digit && d !== FILL_KEY && d !== CLEAR_KEY) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      clearTimeout(held && held.timer);
      held = { d, long: false, timer: 0 };
      if (digit) {
        const h = held;
        h.timer = setTimeout(() => {
          if (held !== h) return;
          h.long = true;
          showFlag(d);
          try { if (navigator.vibrate) navigator.vibrate(20); } catch (err) { /* ignore */ }
        }, LONG_PRESS_MS);
      } else {
        const h = held;
        h.timer = setTimeout(() => {
          if (held !== h) return;
          h.long = true;
          showClearFlag(d);
          try { if (navigator.vibrate) navigator.vibrate(20); } catch (err) { /* ignore */ }
        }, LONG_PRESS_MS);
      }
    }, { capture: true, passive: false });
    const end = (e) => {
      if (!held) return;
      const h = held;
      held = null;
      clearTimeout(h.timer);
      e.preventDefault();
      e.stopImmediatePropagation();
      if (h.long || e.type === 'touchcancel') return;
      if (h.d === CLEAR_KEY) { if (cornerMode) { flashSign('Corner clear', cornerSelection(0)); } else if (colourMode) { flashSign('Colour clear', colourSelection(0)); } else enterDigit(CLEAR_KEY); return; }
      if (h.d === FILL_KEY) { enterDigit(FILL_KEY); return; }
      if (colourMode) colourSelection(h.d);
      else if (cornerMode) cornerSelection(h.d);
      else enterDigit(h.d);
    };
    document.addEventListener('touchend', end, { capture: true, passive: false });
    // A key closes the clear flag (Touchscreen with a keyboard).
    window.addEventListener('keydown', () => { if (document.getElementById(FLAG_ID)) closeFlag(); }, true);
    document.addEventListener('mousedown', (e) => { const f = document.getElementById(FLAG_ID); if (f && !f.contains(e.target)) closeFlag(); }, true);
    document.addEventListener('touchcancel', end, { capture: true, passive: false });
    window.addEventListener('resize', () => setTimeout(placePad, 60));
    window.addEventListener('scroll', () => placePad(), { passive: true });
    // The pad can move without a resize (late ads, panels opening): keep the overlay on it.
    setInterval(placePad, 500);
  }


  // ---- style ----
  function installStyle() {
    if (document.getElementById(STYLE_ID)) return;
    let css = '';
    for (let i = 1; i <= 9; i++) css += `.dksm-cc-c${i} { --dksm-cc: var(--dksm-c${i}); }\n`;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = css + `
      #${PAD_ID} { position: fixed; left: 0; top: 0; width: 0; height: 0; z-index: 2147482000; pointer-events: none; }
      #${PAD_ID} .dksm-cc-key { position: fixed; box-sizing: border-box; pointer-events: none; }
      #${PAD_ID} .dksm-cc-key[hidden] { display: none; }
      /* Number pad: a small dot of each key's colour in its top right corner. */
      #${PAD_ID}.dksm-cc-dots:not(.dksm-cc-colour-mode):not(.dksm-cc-corner-mode) .dksm-cc-key::after { content: ""; position: absolute; top: 5px; right: 5px; width: 9px; height: 9px;
        border-radius: 50%; background: var(--dksm-cc); box-shadow: 0 0 0 1px rgba(0,0,0,.35); }
      #${PAD_ID}:not(.dksm-cc-colour-mode):not(.dksm-cc-corner-mode) .dksm-cc-num { display: none; }
      /* Corner pad (with Corner marks): each key's digit small in its top right corner, in a faint dashed square.
         The pad is dark in both themes, so the digits are white. */
      #${PAD_ID}.dksm-cc-corner-mode .dksm-cc-key { color: #e8eaee; }
      #${PAD_ID}.dksm-cc-corner-mode .dksm-cc-key::after { content: ""; position: absolute; inset: 7px; border: 1.5px dashed currentColor; opacity: .35; border-radius: 4px; }
      #${PAD_ID}.dksm-cc-corner-mode .dksm-cc-num { position: absolute; top: 6px; right: 9px; font: 700 17px/1 Delius, system-ui, sans-serif; }
      /* Colour pad: each key its colour, its digit small in the corner. */
      #${PAD_ID}.dksm-cc-colour-mode .dksm-cc-key::before { content: ""; position: absolute; inset: 4px; border-radius: 4px; background: var(--dksm-cc); }
      #${PAD_ID}.dksm-cc-colour-mode .dksm-cc-num { position: absolute; top: 7px; right: 9px; font: 700 12px/1 system-ui, sans-serif; color: rgba(0,0,0,.6); }
      html.dark-mode #${PAD_ID}.dksm-cc-colour-mode .dksm-cc-num { color: rgba(255,255,255,.85); }
      #${FLAG_ID} { position: fixed; z-index: 2147483600; display: flex; gap: 6px; padding: 6px 30px 6px 6px; border-radius: 10px; background: #212632;
        border: 1px solid #3d4558; box-shadow: 0 4px 18px rgba(0,0,0,.3); }
      #${FLAG_ID}::after { content: ""; position: absolute; top: 100%; left: calc(var(--dksm-cc-arrow, 50%) - 7px); border: 7px solid transparent; border-top-color: #212632; }
      #${FLAG_ID} .dksm-cc-x { position: absolute; top: 2px; right: 2px; width: 26px; height: 26px; display: flex; align-items: center; justify-content: center;
        border-radius: 6px; color: #e8e8e8; font: 700 15px/1 system-ui, sans-serif; cursor: pointer; }
      #${FLAG_ID} button { width: 46px; height: 46px; border: 0; border-radius: 8px; padding: 0; margin: 0; cursor: pointer; }
      #${FLAG_ID} .dksm-cc-swatch { background: var(--dksm-cc); box-shadow: inset 0 0 0 2px rgba(255,255,255,.5); }
      #${FLAG_ID} .dksm-cc-wheel { background: conic-gradient(#f4a6a6, #ffcf99, #fff0a0, #c7e6a4, #a3e0d8, #a8c6f2, #d2bff0, #f4a6a6); border-radius: 50%; }
      #${FLAG_ID} .dksm-cc-digit { background: #3d4558; color: #fff; font: 600 28px/46px system-ui, sans-serif; }
      #${FLAG_ID} .dksm-cc-numpad { background: #3d4558; display: grid; grid-template-columns: repeat(3, 8px); grid-auto-rows: 8px; gap: 3px; place-content: center; }
      #${FLAG_ID} .dksm-cc-numpad span { background: #e8eaee; border-radius: 2px; }
      #${FLAG_ID} .dksm-cc-corner { background: #3d4558; position: relative; }
      #${FLAG_ID} .dksm-cc-corner b { position: absolute; top: 5px; right: 7px; color: #fff; font: 700 15px/1 system-ui, sans-serif; }
      #${FLAG_ID} .dksm-cc-corner::after { content: ""; position: absolute; inset: 6px; border: 1.5px dashed rgba(255,255,255,.35); border-radius: 3px; }
      #${FLAG_ID} .dksm-cc-cpad { background: #3d4558; display: grid; grid-template-columns: repeat(3, 10px); grid-auto-rows: 10px; gap: 2px; place-content: center; }
      #${FLAG_ID} .dksm-cc-cpad i { position: relative; background: rgba(232,234,238,.25); border-radius: 2px; }
      #${FLAG_ID} .dksm-cc-cpad i::after { content: ""; position: absolute; top: 1px; right: 1px; width: 3px; height: 3px; border-radius: 50%; background: #e8eaee; }
      #${FLAG_ID}.dksm-cc-clear-flag::after { top: auto; bottom: 100%; border-top-color: transparent; border-bottom-color: #212632; }
      #${FLAG_ID} button.dksm-cc-clr { width: auto; min-width: 58px; padding: 0 8px; background: #3d4558; color: #fff; font: 600 15px/46px system-ui, sans-serif; }
      #${FLAG_ID} button.dksm-cc-clr-all { background: #8a2f2f; }
      #${FLAG_ID} button.dksm-cc-clr[disabled] { opacity: .35; cursor: default; }
      #${TAB_ID} { display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; background: #2b313c;
        box-shadow: inset 0 0 0 2px #2fa046; color: #e8eaee !important; cursor: pointer; user-select: none; text-decoration: none !important; }
      #${TAB_ID}:hover { filter: brightness(1.2); }
      #${TAB_ID} .dksm-cc-tab123 { font: 700 16px/1 system-ui, sans-serif; letter-spacing: .5px; }
      #${TAB_ID} .dksm-cc-tabcorner { position: relative; width: 26px; height: 24px; box-sizing: border-box; border: 1.5px dashed rgba(232,234,238,.6); border-radius: 3px; }
      #${TAB_ID} .dksm-cc-tabcorner b { position: absolute; top: 2px; right: 3px; font: 700 12px/1 system-ui, sans-serif; color: #e8eaee; }
      #${TAB_ID} .dksm-cc-tabwheel { width: 22px; height: 22px; border-radius: 50%;
        background: conic-gradient(#f4a6a6, #ffcf99, #fff0a0, #c7e6a4, #a3e0d8, #a8c6f2, #d2bff0, #dcc6aa, #c9cdd4, #f4a6a6); }
      #puzzleCombinations .controls-inner.dksm-has-cc-tab { padding-bottom: 37px; }
      .dksm-tab-row { position: absolute; left: 0; right: 0; bottom: 0; z-index: 5; display: flex; justify-content: center; align-items: flex-end; gap: 3px; padding: 0 3px; pointer-events: none; }
      .dksm-tab-row > * { position: relative !important; left: auto !important; bottom: auto !important; transform: none !important; pointer-events: auto;
        flex: 1 1 0; max-width: 64px; min-width: 0 !important; height: 33px !important; padding: 0 !important; font-size: 19px !important; border-radius: 8px 8px 0 0 !important; }
      #${BAR_ID} { display: grid; grid-template-columns: repeat(9, 1fr); gap: 3px; height: 24px; margin-top: 6px; margin-bottom: 4px; box-sizing: border-box; }
      #${BAR_ID} .dksm-cc-barkey { display: flex; align-items: center; justify-content: center; border-radius: 4px; background: var(--dksm-cc);
        box-shadow: 0 0 0 1px rgba(0,0,0,.25); font: 700 14px/1 system-ui, sans-serif; color: #223 !important; cursor: pointer; user-select: none; text-decoration: none !important; }
      html.dark-mode #${BAR_ID} .dksm-cc-barkey { color: #fff !important; }
      #${BAR_ID} .dksm-cc-barkey:hover { filter: brightness(1.1); }
      /* Colour pad: hide the site's digits under the colour keys. */
      html[data-dksm-cc-mode] [id^="numberPadButton"]:is(#numberPadButton1, #numberPadButton2, #numberPadButton3, #numberPadButton4,
        #numberPadButton5, #numberPadButton6, #numberPadButton7, #numberPadButton8, #numberPadButton9) > * { visibility: hidden; }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  // ---- Tampermonkey menu ----
  if (ON_PUZZLE && typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('Entry modes: on / off', () => {
      settings = Object.assign({}, settings, { enabled: !settings.enabled });
      saveSettings();
      placePad();
      placeDesk();
    });
  }

  // ---- DKS Scripts settings panel (scripts/dks-settings.user.js) ----
  // Scripts can't read each other's Tampermonkey storage, so they talk through the page, two ways at once:
  // attributes on a shared hidden element (#dksm-bus), which every script sees whatever sandbox it runs in,
  // and page events carrying JSON strings. This script announces itself and its settings; the settings
  // script sends back changes, which are saved here and applied at once.
  const HUB_ID = 'entry-modes';
  const HUB_SCHEMA = [
    { key: 'enabled', label: 'On' },
    { key: 'holdPad', label: 'Touchscreen: hold a number key for a flag with its colour and corner mark, and the colour and corner pads (the keys enter digits when you lift your finger)' },
    { key: 'keyboard', label: 'Laptop/Desktop: A numbers, S corner marks, D colours, shown by a tab in Combinations (and a colour bar under the grid in colour mode)' },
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
    const json = JSON.stringify({ id: HUB_ID, name: 'Entry modes', version, settings: HUB_SCHEMA, values: settings });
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
    if (ON_PUZZLE) { try { placePad(); placeDesk(); } catch (err) { /* ignore */ } }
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
  installStyle();
  installPad();
  installKeys();
  // The other scripts may load after this one: the pad and tab follow them as they come and go.
  W.__dksmEntryModes = true;
  let tries = 0;
  const wait = setInterval(() => {
    tries += 1;
    if (puzzle() && puzzle().board) { hookControls(); placePad(); placeDesk(); }
    if (tries > 40) clearInterval(wait);
  }, 250);
})();
