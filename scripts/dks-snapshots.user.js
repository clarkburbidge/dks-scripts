// ==UserScript==
// @name         DKS Scripts: Snapshots
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.2.2
// @description  On Daily Killer Sudoku, save the grid before a guess and roll back to it in one tap. Rolling back is one step on the Undo list. Saved per puzzle in this browser.
// @author       Clark Burbidge
// @copyright    2026, Clark Burbidge
// @license      GPL-3.0-only; https://www.gnu.org/licenses/gpl-3.0.html
// @match        https://www.dailykillersudoku.com/*
// @match        https://dailykillersudoku.com/*
// @updateURL    https://gist.github.com/clarkburbidge/3afdce4f92ea278ede985279c70c89f2/raw/dks-snapshots.user.js
// @downloadURL  https://gist.github.com/clarkburbidge/3afdce4f92ea278ede985279c70c89f2/raw/dks-snapshots.user.js
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==

// ============================================================================================
// WHAT THIS SCRIPT DOES
// Saves the grid as it is now (a snapshot) before you try a guess, and rolls back to it in one tap.
// Undo reverses a rollback. Z opens the list, Alt+N takes a snapshot and Alt+Backspace rolls back to the
// newest (a setting).
//
// WHAT IT TOUCHES (a summary for anyone checking the code before installing)
// - Network: none. It never sends or fetches anything.
// - Storage: two Tampermonkey values: 'dksm.snapshots.settings' (its on/off settings) and
//   'dksm.snapshots' (the snapshots: up to 10 per puzzle, for the 30 puzzles used most recently).
//   A snapshot holds the grid in the site's own saved-game form, the time it was taken, and how many
//   digits and notes it had. Nothing about you or your account.
// - The page: a Snapshots button or menu item, its panel, a short green sign (or message) over the grid, and one style.
//   It also uses the hidden #dksm-bus element that the DKS Scripts settings panel shares.
// - Keys: it listens for Z, Alt+N and Alt+Backspace (and not while you type in a box), and, while its
//   list is open, for the list's own keys (arrows, T, R, D, Y, C, Esc); every other key goes to the site.
//   No key is recorded or saved.
// - The site's code: it uses the site's own routines to read the grid and load it back, and adds the
//   rollback to the site's Undo list. The timer and the hint count are never touched.
//
// HOW IT WORKS, in more detail
// ============================================================================================

// A snapshot is the site's own saved-game code for the grid (DKS.puzzle.board.getStateBase64): every
// digit, note, underline and question mark, and every cage's faded combinations. Rolling back loads it with
// the site's own loader (setStateBase64), after noting each cell and combination it changes, and puts those
// notes on the Undo list as one step, so Undo reverses a rollback. The timer and hint count are not touched.
//
// Where: Touchscreen, the right of the "More..." row in the Menu tab; Laptop/Desktop, "Snapshots..." in the Puzzle Menu;
// the Tampermonkey menu. Keys: Z opens the list, Alt+N takes a snapshot, Alt+Backspace rolls back to the newest one.
// Kept: 10 per puzzle, for the 30 puzzles used most recently, in this browser only (export/import in the
// DKS Scripts panel moves settings, not snapshots).

(function () {
  'use strict';

  // The site's own JS objects (DKS) live on the page window; Tampermonkey may sandbox `window`.
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  // Puzzle pages only. Elsewhere the script just answers the settings panel, so a new install shows there too.
  const ON_PUZZLE = /^\/(?:[mkd]\/)?puzzle\//.test(location.pathname);

  // The two storage keys this script uses, its settings when nothing is saved yet (enabled = on/off,
  // keys = Alt+N and Alt+Backspace), how many snapshots are kept, and the ids of its panel and style.
  const SETTINGS_KEY = 'dksm.snapshots.settings';
  const STORE_KEY = 'dksm.snapshots';
  const DEFAULTS = { enabled: true, keys: true };
  const PER_PUZZLE = 10;
  const PUZZLES_KEPT = 30;
  const PANEL_ID = 'dksm-snapshots-panel';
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
  function arrowMove(el, from, dir) {
    const list = focusables(el).filter((x) => x.tagName === 'BUTTON' || x.getAttribute('role') === 'button' || x.tagName === 'A');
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
      const s = main + side * 2.5;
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

  // Each button's key (its underlined letter), kept in one table so it can be translated later.
  const KEYS = { take: 't', rollBack: 'r', del: 'd', yes: 'y', cancel: 'c' };
  // The keys the / list shows while the list is open.
  const PANEL_KEYS = [['Up, Down', 'Move through the snapshots'], ['T', 'Take a snapshot'], ['R', 'Roll back to the one picked'],
    ['D', 'Delete it (asks first: Y yes, C cancel)'], ['Esc or Z', 'Close']];
  let confirmSnap = null; // a snapshot's id, waiting for "Yes, delete"

  const STYLE_ID = 'dksm-snapshots-style';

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

  // ---- snapshot storage: { [puzzleId]: { used: ms, list: [{ id, at, state, digits, notes }] } } ----
  function loadStore() {
    try {
      const s = typeof GM_getValue === 'function' ? GM_getValue(STORE_KEY, {}) : {};
      return s && typeof s === 'object' ? s : {};
    } catch (e) {
      return {};
    }
  }
  // Save the snapshots, keeping only the 30 puzzles used most recently.
  function saveStore(store) {
    // Keep only the most recently used puzzles.
    const ids = Object.keys(store).sort((a, b) => (store[b].used || 0) - (store[a].used || 0));
    for (const id of ids.slice(PUZZLES_KEPT)) delete store[id];
    try { if (typeof GM_setValue === 'function') GM_setValue(STORE_KEY, store); } catch (e) { /* ignore */ }
  }

  // The site's puzzle, and its number (read only).
  const puzzle = () => W.DKS && W.DKS.puzzle;
  const puzzleId = () => { try { return String(puzzle().id()); } catch (e) { return null; } };
  // This puzzle's snapshots, newest first.
  function snapshots() {
    const id = puzzleId();
    const entry = id && loadStore()[id];
    return entry && Array.isArray(entry.list) ? entry.list : [];
  }
  // True while the site lets you play the grid (the puzzle is loaded and open for entries).
  function playable() {
    const p = puzzle();
    return !!(p && p._unpackedOkay && p.board && (typeof p.isUserInteractionEnabled !== 'function' || p.isUserInteractionEnabled()));
  }
  // How many digits and noted cells you have entered (givens don't count), shown beside each snapshot.
  function countCells() {
    let digits = 0;
    let notes = 0;
    for (const c of [].concat(...puzzle().board._cells)) {
      if (c.isValueFixed) continue;
      if (c.value) digits += 1;
      else if (c.pencilMarks.length) notes += 1;
    }
    return { digits, notes };
  }

  // ---- take / roll back / delete ----
  let status = '';

  // Save the grid as it is now as this puzzle's newest snapshot.
  function takeSnapshot() {
    const p = puzzle();
    const id = puzzleId();
    if (!p || !id || !p.board || typeof p.board.getStateBase64 !== 'function') return false;
    const state = p.board.getStateBase64();
    const store = loadStore();
    const entry = store[id] || { list: [] };
    const list = Array.isArray(entry.list) ? entry.list : [];
    if (list.length && list[0].state === state) {
      status = 'Nothing has changed since snapshot ' + list[0].id + '.';
      renderPanel();
      showSign('@snap' + list[0].id, 'Nothing new', true);
      return false;
    }
    const n = list.reduce((m, s) => Math.max(m, s.id || 0), 0) + 1;
    list.unshift(Object.assign({ id: n, at: Date.now(), state }, countCells()));
    entry.list = list.slice(0, PER_PUZZLE);
    entry.used = Date.now();
    store[id] = entry;
    saveStore(store);
    status = 'Saved snapshot ' + n + '.';
    renderPanel();
    updateButtons();
    if (!showSign('@snap' + n, 'Saved')) flash('Snapshot ' + n + ' saved');
    return true;
  }

  // Load a snapshot back onto the grid, as one step that Undo can reverse.
  function rollBack(snapId) {
    const p = puzzle();
    const id = puzzleId();
    const snap = snapshots().find((s) => s.id === snapId);
    if (!p || !snap || !playable()) return false;
    const DKS = W.DKS;
    const b = p.board;
    const cells = [].concat(...b._cells).filter((c) => !c.isValueFixed);
    const combos = [];
    for (const cage of b._cages || []) {
      if (cage.combinations && cage.combinations.combinations) combos.push(...cage.combinations.combinations);
    }
    const cellsBefore = cells.map((c) => c.toUndoListEntry());
    const combosBefore = combos.map((c) => c.toUndoListEntry());
    if (!b.setStateBase64(snap.state)) {
      status = 'That snapshot could not be loaded.';
      renderPanel();
      return false;
    }
    const same = (a, c) => a.value === c.value && a.underlinePencilMarks === c._underlinePencilMarks
      && a.addQuestionMarkToPencilMarks === c._addQuestionMarkToPencilMarks
      && a.pencilMarks.join() === c.pencilMarks.join();
    const changedCells = [];
    cells.forEach((c, i) => {
      if (!same(cellsBefore[i], c)) changedCells.push(i);
    });
    const changedCombos = [];
    combos.forEach((c, i) => {
      if (combosBefore[i].isEnabled !== c.isEnabled) changedCombos.push(i);
    });
    // One Undo step: combination changes first, then the cells as one group (the site's Undo takes a cell
    // group and the combination entries next to it). addCellsToUndoList([]) adds nothing, but tells other
    // scripts (Shortcuts' Redo) that the grid changed.
    p.addCellsToUndoList([]);
    for (const i of changedCombos) p._undoList.push(new DKS.UndoListEntry(DKS.UndoListEntry.COMBINATION, 1, combosBefore[i]));
    for (const i of changedCells) p._undoList.push(new DKS.UndoListEntry(DKS.UndoListEntry.CELL, changedCells.length, cellsBefore[i]));
    if (typeof p._keepUndoListWithinMaxSize === 'function') p._keepUndoListWithinMaxSize();
    p._hasChangedSinceLastSave = true;
    for (const i of changedCells) { cells[i].removeErrorTint(); cells[i].render(); }
    p.updateControlsBasedOnHighlightedCells();
    if (typeof b.checkIfSolved === 'function') b.checkIfSolved(true);
    const store = loadStore();
    if (store[id]) { store[id].used = Date.now(); saveStore(store); }
    status = changedCells.length || changedCombos.length
      ? 'Rolled back to snapshot ' + snap.id + ' (' + changedCells.length + ' cells). Undo reverses it.'
      : 'The grid already matches snapshot ' + snap.id + '.';
    renderPanel();
    if (!(changedCells.length || changedCombos.length ? showSign('@rollback' + snap.id, 'Rolled back') : showSign('@rollback' + snap.id, 'Already matches', true))) flash('Rolled back to snapshot ' + snap.id);
    return true;
  }

  // Remove one snapshot.
  function deleteSnapshot(snapId) {
    const id = puzzleId();
    const store = loadStore();
    if (!id || !store[id]) return;
    store[id].list = (store[id].list || []).filter((s) => s.id !== snapId);
    if (!store[id].list.length) delete store[id];
    saveStore(store);
    status = 'Deleted snapshot ' + snapId + '.';
    renderPanel();
    updateButtons();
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

  // ---- a short message over the grid ----
  function flash(text) {
    const old = document.getElementById('dksm-snapshots-flash');
    if (old) old.remove();
    const el = document.createElement('div');
    el.id = 'dksm-snapshots-flash';
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1600);
  }

  // ---- panel ----
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  // Make a button with its text and what it does when pressed.
  function button(text, cls, onClick, key) {
    const b = el('button', cls, text);
    b.type = 'button';
    if (key) keyLabel(b, text, key);
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); onClick(); });
    return b;
  }
  // When a snapshot was taken: the time of day, with the date in front if it was not today.
  function timeText(ms) {
    const d = new Date(ms);
    const sameDay = d.toDateString() === new Date().toDateString();
    const hm = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return sameDay ? hm : d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + hm;
  }

  // Open the Snapshots panel.
  function openPanel() {
    if (document.getElementById(PANEL_ID)) { closePanel(); return; }
    const panel = el('div');
    panel.id = PANEL_ID;
    panel.className = 'dksm-pop';
    panel.setAttribute('role', 'dialog');
    // Taps in the panel must not reach the site, which would take focus away from the puzzle.
    for (const type of ['mousedown', 'touchstart']) panel.addEventListener(type, (e) => e.stopPropagation());
    document.body.appendChild(panel);
    status = '';
    confirmSnap = null;
    kbdPop(panel, { close: closePanel, toggle: 'z', name: 'Snapshots', keys: PANEL_KEYS, arrows: rowArrows, onKey: panelKey });
    renderPanel();
    popFocus(panel, panel.querySelector('.dksm-snap') || panel.querySelector('.dksm-take'));
  }
  // Close the Snapshots panel; the keyboard goes back to the grid.
  function closePanel() {
    const panel = document.getElementById(PANEL_ID);
    if (panel) { panel.remove(); popClosed(panel); }
  }
  // Up and down move through the snapshots.
  function rowArrows(e) {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return false;
    const panel = document.getElementById(PANEL_ID);
    const rows = [...panel.querySelectorAll('.dksm-snap')];
    if (!rows.length) return false;
    const at = rows.indexOf(document.activeElement && document.activeElement.closest ? document.activeElement.closest('.dksm-snap') : null);
    const to = at < 0 ? (e.key === 'ArrowDown' ? 0 : rows.length - 1) : Math.max(0, Math.min(rows.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)));
    rows[to].focus();
    rows[to].scrollIntoView({ block: 'nearest' });
    return true;
  }
  // R and D act on the snapshot picked (or the newest).
  function panelKey(e, typing) {
    if (typing || e.altKey || e.ctrlKey || e.metaKey) return false;
    const k = e.key.toLowerCase();
    if (k !== KEYS.rollBack && k !== KEYS.del) return false;
    const panel = document.getElementById(PANEL_ID);
    const row = (document.activeElement && document.activeElement.closest && document.activeElement.closest('.dksm-snap')) || panel.querySelector('.dksm-snap');
    const b = row && row.querySelector('[data-dksm-key="' + k + '"]');
    if (b) b.click();
    return true;
  }
  // Fill the panel: Take snapshot, then each snapshot with Roll back and Delete.
  function renderPanel() {
    const panel = document.getElementById(PANEL_ID);
    if (!panel) return;
    // The keyboard keeps its place when the list is drawn again.
    const a = document.activeElement;
    const had = a && panel.contains(a) ? ((a.closest('.dksm-snap') || {}).dataset || {}).snap || a.className : null;
    panel.textContent = '';
    panel.appendChild(el('h3', 'dksm-pop-title', 'Snapshots'));
    const x = button('\u2715', 'dksm-done dksm-pop-x', closePanel);
    x.setAttribute('aria-label', 'Close');
    panel.appendChild(x);
    panel.appendChild(button('Take snapshot', 'dksm-take dksm-pop-main', takeSnapshot, KEYS.take));
    const list = snapshots();
    if (!list.length) panel.appendChild(el('p', 'dksm-empty', 'No snapshots for this puzzle yet. Take one before a guess; roll back if it goes wrong.'));
    for (const s of list) {
      const row = el('div', 'dksm-snap');
      row.dataset.snap = String(s.id);
      row.tabIndex = 0;
      const text = el('div', 'dksm-snap-text');
      text.appendChild(el('b', null, 'Snapshot ' + s.id));
      text.appendChild(el('span', null, ' · ' + timeText(s.at) + ' · ' + s.digits + ' digits, ' + s.notes + ' notes'));
      row.appendChild(text);
      const acts = el('div', 'dksm-snap-acts');
      if (confirmSnap === s.id) {
        // Deleting asks first.
        acts.appendChild(button('Yes, delete', 'dksm-delete-yes dksm-pop-final', () => { confirmSnap = null; deleteSnapshot(s.id); }, KEYS.yes));
        acts.appendChild(button('Cancel', 'dksm-delete-no', () => { confirmSnap = null; renderPanel(); }, KEYS.cancel));
      } else {
        acts.appendChild(button('Roll back', 'dksm-rollback', () => rollBack(s.id), KEYS.rollBack));
        const del = button('Delete', 'dksm-delete dksm-pop-red', () => { confirmSnap = s.id; renderPanel(); }, KEYS.del);
        del.setAttribute('aria-label', 'Delete snapshot ' + s.id);
        acts.appendChild(del);
      }
      row.appendChild(acts);
      panel.appendChild(row);
    }
    if (settings.keys) panel.appendChild(el('p', 'dksm-keys', 'Keys: Z this list, Alt+N take a snapshot, Alt+Backspace roll back to the newest.'));
    panel.appendChild(el('div', 'dksm-status', status));
    if (had != null) {
      const back = panel.querySelector(confirmSnap != null ? '.dksm-delete-yes' : '[data-snap="' + had + '"]') || panel.querySelector('.dksm-snap') || panel.querySelector('.dksm-take');
      if (back) { try { back.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    }
  }

  // ---- menu entries ----
  function installButtons() {
    // Phone: the right part of the "More..." row on the first page of the Menu tab.
    const more = document.querySelector('#puzzleSmallMenu li.sm-menu-more');
    if (more && !more.querySelector('.dksm-snap-button')) {
      const b = el('span', 'dksm-snap-button');
      b.setAttribute('role', 'button');
      b.appendChild(el('span', 'dksm-snap-label', 'Snapshots'));
      b.appendChild(el('span', 'dksm-snap-count'));
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); openPanel(); });
      more.appendChild(b);
    }
    // Desktop: an item in the Puzzle Menu, after Undo (and Redo, if the Shortcuts script added it).
    const menu = document.querySelector('#puzzleMenu ul');
    if (menu && !menu.querySelector('li.dksm-snap-item')) {
      const li = el('li', 'dksm-snap-item');
      li.appendChild(el('span', 'dksm-snap-icon', '⎘'));
      li.appendChild(el('span', null, 'Snapshots…'));
      li.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); openPanel(); });
      const items = [...menu.children];
      const after = items.find((x) => x.classList.contains('dksm-redo-item'))
        || items.find((x) => /undo\(/.test(x.getAttribute('onclick') || ''));
      if (after) after.after(li);
      else menu.appendChild(li);
    }
    updateButtons();
  }
  // Show or hide the Snapshots buttons with the on/off switch, and show how many snapshots there are.
  function updateButtons() {
    const show = settings.enabled !== false;
    const n = show ? snapshots().length : 0;
    for (const e of document.querySelectorAll('.dksm-snap-button, .dksm-snap-item')) e.style.display = show ? '' : 'none';
    for (const e of document.querySelectorAll('.dksm-snap-count')) e.textContent = n ? String(n) : '';
    if (!show) closePanel();
  }

  // ---- keys ----
  function installKeys() {
    let swallowUp = 0;
    // Z opens the list (and closes it again); never while typing, or while another pop-up has the keyboard.
    window.addEventListener('keydown', (e) => {
      if (settings.enabled === false || !settings.keys || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.key || '').toLowerCase() !== 'z') return;
      if (isTyping(e.target) || inPop(e) || newestPop()) return;
      if (W.DKS.modal && W.DKS.modal.isVisible && W.DKS.modal.isVisible()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      openPanel();
    }, true);
    // A click away from the list closes it.
    document.addEventListener('mousedown', (e) => {
      const p = document.getElementById(PANEL_ID);
      if (p && !p.contains(e.target) && !(e.target.closest && e.target.closest('.dksm-snap-button, .dksm-snap-item'))) closePanel();
    }, true);
    popEscape((top) => top.id === PANEL_ID, () => { if (confirmSnap != null) { confirmSnap = null; renderPanel(); } else closePanel(); });
    popKeepFocus();
    popTitleFont();
    window.addEventListener('keydown', (e) => {
      if (settings.enabled === false || !settings.keys || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (W.DKS.modal && W.DKS.modal.isVisible && W.DKS.modal.isVisible()) return;
      if (inPop(e) && !(t && t.closest && t.closest('#' + PANEL_ID))) return;
      const code = e.keyCode || e.which;
      if (code === 78) takeSnapshot(); // Alt+N
      else if (code === 8) { const s = snapshots()[0]; if (s) rollBack(s.id); else showSign('@rollback', 'No snapshot', true); } // Alt+Backspace
      else return;
      swallowUp = code;
      e.preventDefault();
      e.stopImmediatePropagation(); // the site would treat Backspace as Undo
    }, true);
    window.addEventListener('keyup', (e) => {
      if (swallowUp && (e.keyCode || e.which) === swallowUp) {
        swallowUp = 0;
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);
  }

  // ---- style ----
  function installStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #puzzleSmallMenu li.sm-menu-more { position: relative; }
      #puzzleSmallMenu li.sm-menu-more .dksm-snap-button { position: absolute; top: 0; right: 0; bottom: 0; width: 46%;
        display: flex; align-items: center; justify-content: center; gap: .3em; font-size: .9em;
        border-left: 1px solid rgba(255,255,255,.18); }
      #puzzleSmallMenu li.sm-menu-more .dksm-snap-count:not(:empty) { min-width: 1.4em; padding: 0 .3em; border-radius: .7em;
        background: #227832; color: #fff; font-size: .8em; line-height: 1.4em; text-align: center; }
      #puzzleSmallMenu ul.second-page li.sm-menu-more .dksm-snap-button { display: none !important; }
      #puzzleMenu li.dksm-snap-item { cursor: pointer; }
      #puzzleMenu li.dksm-snap-item .dksm-snap-icon { display: inline-block; width: 1.25em; text-align: center; margin-right: 1em; }
      /* The look every DKS Scripts pop-up shares. */
      .dksm-pop { --p-bg: #fff; --p-ink: #222; --p-mut: #667; --p-btn: #e6e9f0; --p-line: #cfd3dc; --p-red-bg: #f3d4d4; --p-red: #7a1d1d; }
      html.dark-mode .dksm-pop { --p-bg: #212632; --p-ink: #e8e8e8; --p-mut: #b8c0d4; --p-btn: #3d4558; --p-line: #3d4558; --p-red-bg: #5c2a2e; --p-red: #ffd9d9; }
      .dksm-pop { box-sizing: border-box; background: var(--p-bg); color: var(--p-ink); border: 1px solid var(--p-line); border-radius: 10px;
        box-shadow: 0 4px 18px rgba(0,0,0,.3); font: 15px/1.4 system-ui, sans-serif; padding: 12px 14px 14px; -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
      .dksm-pop .dksm-pop-title { font: 700 18px/36px var(--dksm-title-font, system-ui), sans-serif; margin: 0 0 8px; padding: 0 44px 0 0; color: var(--p-ink); white-space: nowrap; }
      .dksm-pop button { box-sizing: border-box; background: var(--p-btn); color: var(--p-ink); border: 0; border-radius: 6px; min-height: 34px; padding: 4px 12px;
        font: 500 15px/1.2 system-ui, sans-serif; text-shadow: none; box-shadow: none; cursor: pointer; }
      html.touchscreen-layout .dksm-pop button { min-height: 40px; }
      .dksm-pop button.dksm-pop-main, .dksm-pop button.dksm-pop-on { background: #227832; color: #fff; font-weight: 600; }
      .dksm-pop button.dksm-pop-red { background: var(--p-red-bg); color: var(--p-red); }
      .dksm-pop button.dksm-pop-final { background: #b3261e; color: #fff; font-weight: 600; }
      .dksm-pop button:disabled { opacity: .4; cursor: default; }
      .dksm-pop .dksm-pop-x { position: absolute; top: 10px; right: 10px; width: 36px; height: 36px; min-height: 0; padding: 0; background: transparent; color: var(--p-mut); font-size: 18px; line-height: 1; z-index: 2; }
      html.touchscreen-layout .dksm-pop .dksm-pop-x { width: 40px; height: 40px; }
      .dksm-pop input[type=checkbox] { accent-color: #227832; }
      .dksm-pop u.dksm-key { text-decoration: underline 2px; text-underline-offset: 2px; text-decoration-skip-ink: none; }
      .dksm-pop :focus-visible { outline: 3px solid #5b8def; outline-offset: 1px; }
      #${PANEL_ID} { position: fixed; z-index: 2147483646; left: 50%; top: 50%; transform: translate(-50%, -50%);
        width: min(380px, 92vw); max-height: 86vh; overflow: auto; }
      #${PANEL_ID} h3 { margin: 0 44px 12px 0; }
      #${PANEL_ID} button.dksm-take { width: 100%; margin-bottom: 8px; }
      #${PANEL_ID} .dksm-snap { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 8px; padding: 8px 4px; border-top: 1px solid var(--p-line); border-radius: 6px; }
      #${PANEL_ID} .dksm-snap:focus-visible { outline: 3px solid #5b8def; outline-offset: -1px; }
      #${PANEL_ID} .dksm-snap-text { flex: 1 1 140px; font-size: 14px; }
      #${PANEL_ID} .dksm-snap-text span { color: var(--p-mut); }
      #${PANEL_ID} .dksm-snap-acts { display: flex; gap: 6px; }
      #${PANEL_ID} .dksm-empty, #${PANEL_ID} .dksm-keys { font-size: 13px; opacity: .75; margin: 8px 0; }
      #${PANEL_ID} .dksm-status { font-size: 13px; min-height: 1.4em; margin-top: 6px; }
      #dksm-snapshots-flash { position: fixed; z-index: 2147483645; left: 50%; top: 18%; transform: translateX(-50%);
        padding: 8px 14px; border-radius: 6px; background: rgba(34,120,50,.95); color: #fff;
        font: 600 15px/1.3 system-ui, sans-serif; pointer-events: none; box-shadow: 0 3px 12px rgba(0,0,0,.3); }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  // ---- Tampermonkey menu ----
  if (ON_PUZZLE && typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('Snapshots…', openPanel);
    GM_registerMenuCommand('Take a snapshot', takeSnapshot);
  }

  // ---- DKS Scripts settings panel (scripts/dks-settings.user.js) ----
  // Scripts can't read each other's Tampermonkey storage, so they talk through the page, two ways at once:
  // attributes on a shared hidden element (#dksm-bus), which every script sees whatever sandbox it runs in,
  // and page events carrying JSON strings. This script announces itself and its settings; the settings
  // script sends back changes, which are saved here and applied at once.
  const HUB_ID = 'snapshots';
  const HUB_SCHEMA = [
    { key: 'enabled', label: 'On' },
    { key: 'keys', label: 'Keys: Z the list, Alt+N take a snapshot, Alt+Backspace roll back' },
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
    const json = JSON.stringify({ id: HUB_ID, name: 'Snapshots', version, settings: HUB_SCHEMA, values: settings });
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
    if (ON_PUZZLE) updateButtons();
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
  // Wait (up to ~10s) for the site's puzzle; if it never appears, do nothing. Menus are added a little later
  // too, so another script's Redo item is already in place.
  let tries = 0;
  const wait = setInterval(() => {
    tries += 1;
    const dks = W.DKS;
    const ready = dks && dks.puzzle && dks.puzzle.board && typeof dks.puzzle.board.getStateBase64 === 'function' && dks.UndoListEntry;
    if (ready) {
      clearInterval(wait);
      installStyle();
      installKeys();
      setTimeout(installButtons, 300);
    } else if (tries > 40) {
      clearInterval(wait);
    }
  }, 250);
})();
