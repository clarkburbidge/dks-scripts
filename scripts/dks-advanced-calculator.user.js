// ==UserScript==
// @name         DKS Scripts: Advanced calculator
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.2.0
// @description  On Daily Killer Sudoku: a calculator for any selected cells, not just one cage. Digits may repeat between cells that share no row, column, box or cage. Shows the combinations (tap to fade) and each cell's possible digits, and Fill writes them into the cells as notes.
// @author       Clark Burbidge
// @copyright    2026, Clark Burbidge
// @license      GPL-3.0-only; https://www.gnu.org/licenses/gpl-3.0.html
// @match        https://www.dailykillersudoku.com/*
// @match        https://dailykillersudoku.com/*
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// @updateURL    https://gist.github.com/clarkburbidge/a29909f58558e4881f704f7d187d892d/raw/dks-advanced-calculator.user.js
// @downloadURL  https://gist.github.com/clarkburbidge/a29909f58558e4881f704f7d187d892d/raw/dks-advanced-calculator.user.js
// ==/UserScript==

// ============================================================================================
// WHAT THIS SCRIPT DOES
// The site's Calculator for any group of cells, even across cages: the possible digits for each cell and
// the combinations that fit, worked out from your own notes and the digits on the board (never from the
// solution). Fill writes the digits back into the cells as notes. Open it with the ∑+ tab or Shift+K.
//
// WHAT IT TOUCHES (a summary for anyone checking the code before installing)
// - Network: none. It never sends or fetches anything.
// - Storage: one Tampermonkey value, 'dksm.advcalc', holding its on/off settings. Nothing else.
// - The page: the ∑+ tab, the panel, and one style. The working-out runs in a background worker that the
//   script makes from its own engine code (below), so a long sum doesn't freeze the page; nothing is
//   downloaded. It also uses the hidden #dksm-bus element that the DKS Scripts settings panel shares.
// - Keys: it listens for Shift+K (never while you type in a box), and, while its panel is open, for the
//   panel's own keys (arrows, Enter, F, U, Esc). No key is recorded or saved.
// - The site's code: it reads the grid (digits, notes, cages) and adds a step after two site routines
//   (updating the controls, the timer) to follow your selection and keep the tab in place. Fill goes through the site's own routines, as one Undo step.
// - The engine at the end of this file (multicell-combos, by the same author) is copied unchanged; the
//   automated tests check it against its fingerprint (sha256), so it can't be changed by accident.
//
// HOW IT WORKS, in more detail
// ============================================================================================

// The site's Calculator, for any group of cells.
//   Open:     select cells, then the ∑+ tab at the bottom of the Calculator (Touchscreen: in the Calc tab), or Shift+K.
//   Reads:    each cell's notes as the digits it can hold (no notes: 1 to 9; a placed digit: just that), less
//             what the board settles in its row, column, box or cage: digits placed there; the digits of a
//             cage lying in that house whose notes leave it one combination (a 2-cell 17 noted 8 9; setting
//             cageSets, on); and pairs, triples and quads in the player's notes (setting noteSets, off).
//             "Ruled out by the board" lists each. Also the cages wholly inside the selection, and those
//             partly inside it, with their other cells.
//   Total:    filled in when the selection is whole cages; otherwise type it (an innie sum, say).
//   Shows:    each cell's possible digits, in board order, and the combinations, each with how many ways it
//             fits the cells. Tap a combination to fade it, as in the site's panel; the digits follow.
//   Fill:     writes each cell's digits into it as notes (a single digit is placed, as the site's Fill does),
//             as one Undo step.
// The arithmetic is the multicell-combos engine, copied unchanged at the end of this file.

(function () {
  'use strict';

  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  const ON_PUZZLE = /^\/(?:[mkd]\/)?puzzle\//.test(location.pathname);

  // The one storage key this script uses, its settings when nothing is saved yet (enabled = on/off,
  // cageSets and noteSets = what the board settles, see above), a marker so site routines are never wrapped
  // twice, ids and classes of what it adds, and the most cells it works on at once.
  const SETTINGS_KEY = 'dksm.advcalc';
  const DEFAULTS = { enabled: true, cageSets: true, noteSets: false };
  const PATCH_FLAG = '__dksmAdvCalc';
  const STYLE_ID = 'dksm-advcalc-style';
  const PANEL_ID = 'dksm-advcalc';
  const BUTTON_CLASS = 'dksm-advcalc-open';
  const MAX_CELLS = 12;

  // Read the saved settings, filling any missing ones from DEFAULTS. If storage fails, use DEFAULTS.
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
  // True when the script is switched on.
  const on = () => settings.enabled !== false;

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
  const KEYS = { fill: 'f', unfade: 'u' };
  // The keys the / list shows while the panel is open.
  const PANEL_KEYS = [['Type', 'The total, in its box (the keyboard starts there)'], ['Down', 'From the box to the combinations'],
    ['Arrows, Enter', 'Move through the combinations, fade one'], ['F', 'Fill notes'], ['U', 'Unfade all'], ['Esc or Shift+K', 'Close']];
  // Read-only helpers: the site's puzzle and grid, and whether this is the Touchscreen layout.
  const puzzle = () => W.DKS && W.DKS.puzzle;
  const board = () => { const p = puzzle(); return p && p.board; };
  const touch = () => document.documentElement.classList.contains('touchscreen-layout');
  // The engine block at the end sets Multicell on `self` (the script's own window in Tampermonkey's sandbox).
  const engine = () => {
    if (typeof Multicell !== 'undefined') return Multicell; // eslint-disable-line no-undef
    for (const g of [typeof self !== 'undefined' && self, typeof globalThis !== 'undefined' && globalThis, typeof window !== 'undefined' && window]) {
      if (g && g.Multicell && g.Multicell.analyze) return g.Multicell;
    }
    return null;
  };

  // A cell's name for the engine (r9c6) and for players (R9C6), and board order.
  const name = (c) => 'r' + (c.row + 1) + 'c' + (c.column + 1);
  const label = (c) => 'R' + (c.row + 1) + 'C' + (c.column + 1);
  const byPlace = (a, b) => a.row - b.row || a.column - b.column;

  // ---- state ----
  let open = false;
  let cells = [];        // the cells being worked on, in board order
  let cellsKey = '';
  let total = '';        // as typed (or filled in)
  let autoTotal = null;  // the whole-cage total, when there is one
  let faded = new Set(); // combination keys ("159") the player faded
  let result = null;     // { error } or { combos, digits }
  let status = '';

  // The cells as one text, to tell when the selection changed.
  const keyOf = (list) => list.map(name).join(' ');

  // ---- reading the board ----
  function readSelection() {
    const b = board();
    const sel = b && Array.isArray(b.highlightedCells) ? b.highlightedCells.slice() : [];
    return sel.filter((c) => c && typeof c.row === 'number').sort(byPlace);
  }
  // A cell's digits: a placed digit, else its notes (no notes: 1 to 9), less what the board already settles for
  // its row, column, box and cage: digits placed there; the digits of a cage lying in that house whose notes
  // leave it one combination (a 2-cell 17 noted 8 9; cageSets); and digits the player's own notes lock into
  // fewer cells (a pair, triple or quad: two cells noted only 2 5; noteSets). One pass, nothing guessed.
  const boxOf = (c) => Math.floor(c.row / 3) * 3 + Math.floor(c.column / 3);
  const sees = (a, x) => a !== x && (a.row === x.row || a.column === x.column || boxOf(a) === boxOf(x) || (a.cage && a.cage === x.cage));
  let ctxCache = null; // { key, map: Map(cell -> { cands, why: [[digits, text]] }) }
  // Every row, column, box and cage of the grid, as lists of cells.
  function houses() {
    const all = [].concat(...board()._cells);
    const out = [];
    for (let i = 0; i < 9; i++) {
      out.push({ name: 'row ' + (i + 1), cells: all.filter((c) => c.row === i) });
      out.push({ name: 'column ' + (i + 1), cells: all.filter((c) => c.column === i) });
      out.push({ name: 'box ' + (i + 1), cells: all.filter((c) => boxOf(c) === i) });
    }
    return out;
  }
  // Every cell's digit and notes as one text, to tell when the board changed.
  function boardKey() {
    return [].concat(...board()._cells).map((c) => (c.value || '') + ':' + (Array.isArray(c.pencilMarks) ? c.pencilMarks.join('') : '')).join(',');
  }
  // Each cell's notes (or 1 to 9) less the digits placed in its row, column, box or cage.
  function baseCands(c, all, n) {
    if (c.value) return [c.value];
    const marks = Array.isArray(c.pencilMarks) ? c.pencilMarks.filter((d) => d >= 1 && d <= n) : [];
    const list = marks.length ? marks.slice().sort((a, b) => a - b) : Array.from({ length: n }, (_, i) => i + 1);
    const placed = new Set(all.filter((x) => x.value && sees(c, x)).map((x) => x.value));
    return list.filter((d) => !placed.has(d));
  }
  // The digit sets a cage can hold: n different digits adding to its sum, each going into a cell that allows it.
  function cageCombos(g, base) {
    const cells = g.cells;
    const n = cells.length;
    const out = [];
    const pick = (from, left, sum, acc) => {
      if (left === 0) { if (sum === 0) out.push(acc.slice()); return; }
      for (let d = from; d <= 9 && d <= sum; d++) { acc.push(d); pick(d + 1, left - 1, sum - d, acc); acc.pop(); }
    };
    pick(1, n, g.sum, []);
    const fits = (digits) => {
      const used = new Array(n).fill(false);
      const place = (i) => {
        if (i === n) return true;
        for (let k = 0; k < n; k++) if (!used[k] && base.get(cells[i]).includes(digits[k])) { used[k] = true; if (place(i + 1)) return true; used[k] = false; }
        return false;
      };
      return place(0);
    };
    return out.filter(fits);
  }
  // For every cell: the digits it can hold, and why the others are ruled out by the board.
  function context() {
    const key = boardKey() + '|' + (settings.cageSets !== false) + (settings.noteSets === true);
    if (ctxCache && ctxCache.key === key) return ctxCache.map;
    const all = [].concat(...board()._cells);
    const n = board().size;
    const base = new Map(all.map((c) => [c, baseCands(c, all, n)]));
    const map = new Map(all.map((c) => [c, { cands: base.get(c).slice(), why: [] }]));
    const placedWhy = (c) => {
      const out = new Map();
      for (const x of all) if (x.value && sees(c, x) && (!Array.isArray(c.pencilMarks) || !c.pencilMarks.length || c.pencilMarks.includes(x.value))) out.set(x.value, true);
      return [...out.keys()].sort((a, b) => a - b);
    };
    for (const c of all) if (!c.value) { const p = placedWhy(c); if (p.length) map.get(c).why.push([p, 'placed in its row, column, box or cage']); }
    const lockedOut = (cell, digits, text) => {
      const m = map.get(cell);
      if (cell.value) return;
      const hit = digits.filter((d) => m.cands.includes(d));
      if (!hit.length) return;
      m.cands = m.cands.filter((d) => !hit.includes(d));
      m.why.push([hit, text]);
    };
    const lbl = (c) => 'R' + (c.row + 1) + 'C' + (c.column + 1);
    for (const h of houses()) {
      // Cages lying in this house: the digits every one of their combinations uses.
      if (settings.cageSets !== false) for (const g of new Set(h.cells.map((c) => c.cage).filter(Boolean))) {
        if (!g.sum || !g.cells || g.cells.length < 2 || g.cells.length > 6 || !g.cells.every((c) => h.cells.includes(c))) continue;
        // Only when the player's notes leave the cage one combination: every cell noted (or placed), and all
        // the digits noted across the cage are exactly one combination that fits (a 2-cell 17 noted 8 9; a
        // 2-cell 15 noted 6 9 only, not 6 9 and 7 8). Any doubt: nothing is ruled out.
        const noted = new Set();
        let allNoted = true;
        for (const c of g.cells) {
          if (c.value) noted.add(c.value);
          else if (Array.isArray(c.pencilMarks) && c.pencilMarks.length) c.pencilMarks.forEach((d) => noted.add(d));
          else allNoted = false;
        }
        if (!allNoted) continue;
        const only = [...noted].sort((a, b) => a - b);
        const combos = cageCombos(g, base);
        if (!combos.some((cb) => cb.join() === only.join())) continue;
        const must = only;
        const text = 'cage ' + g.sum + ' (' + g.cells.map(lbl).join(' ') + ') in ' + h.name + ' holds ' + must.join(' ');
        for (const c of h.cells) if (c.cage !== g) lockedOut(c, must, text);
      }
      // The player's notes: k cells of this house noted with only k digits between them.
      const noted = h.cells.filter((c) => !c.value && Array.isArray(c.pencilMarks) && c.pencilMarks.length && base.get(c).length <= 4);
      const seen = new Set();
      const tryGroup = (group) => {
        const u = [...new Set([].concat(...group.map((c) => base.get(c))))].sort((a, b) => a - b);
        if (u.length !== group.length) return;
        const k = u.join('') + '@' + group.map(lbl).join(' ');
        if (seen.has(k)) return;
        seen.add(k);
        const text = (group.length === 2 ? 'pair' : group.length === 3 ? 'triple' : 'quad') + ' ' + u.join(' ') + ' in ' + group.map(lbl).join(' ') + ' (' + h.name + ')';
        for (const c of h.cells) if (!group.includes(c)) lockedOut(c, u, text);
      };
      const rec = (from, group) => {
        if (group.length >= 2) tryGroup(group);
        if (group.length === 4) return;
        for (let i = from; i < noted.length; i++) rec(i + 1, group.concat([noted[i]]));
      };
      if (settings.noteSets === true) rec(0, []);
    }
    ctxCache = { key, map };
    return map;
  }
  // The digits cell c can hold.
  function candidates(c) {
    const m = context().get(c);
    return m ? m.cands.slice() : [];
  }
  // The cages that touch the selection: those lying wholly inside it, and the rest.
  function cagesOf(list) {
    const set = new Set(list);
    const whole = [];
    const partial = [];
    for (const g of new Set(list.map((c) => c.cage).filter(Boolean))) {
      const inside = (g.cells || []).filter((c) => set.has(c));
      if (inside.length === (g.cells || []).length) whole.push(g); else partial.push({ cage: g, inside });
    }
    return { whole, partial };
  }
  // The total of the selected cells when they are whole cages, else null.
  function wholeCageTotal(list) {
    const { whole, partial } = cagesOf(list);
    if (partial.length || !whole.length || whole.some((g) => !g.sum)) return null;
    return whole.reduce((t, g) => t + g.sum, 0);
  }

  // The engine's input: the selected cells, and also the rest of every cage they only partly cover (that cage's
  // sum limits them too), each with its digits; every cage; and the total.
  function engineText(list, sum) {
    const n = board().size;
    const { whole, partial } = cagesOf(list);
    const set = new Set(list);
    const extra = [];
    for (const p of partial) for (const c of p.cage.cells || []) if (!set.has(c) && extra.indexOf(c) < 0) extra.push(c);
    const lines = list.concat(extra.sort(byPlace)).map((c) => name(c) + ': ' + candidates(c).join(''));
    const cages = whole.concat(partial.map((p) => p.cage));
    for (const g of cages) {
      if ((g.cells || []).length < 2) continue;
      const names = g.cells.slice().sort(byPlace).map(name).join(' ');
      lines.push(g.sum ? 'cage ' + g.sum + ': ' + names : 'distinct: ' + names);
    }
    // One whole cage that is the whole selection: its own line is the total.
    const single = whole.length === 1 && !partial.length && whole[0].sum === sum && whole[0].cells.length > 1;
    if (!single) lines.push('sum ' + sum + ': ' + list.map(name).join(' '));
    return lines.join('\n');
  }

  // The engine's answer, cut down to what the panel shows and sent as plain data (from the worker too).
  // No closures: the worker gets this function's text.
  function packResult(res) {
    if (res.contradiction) return { error: 'No digits fit: ' + String(res.contradiction.t).replace(/[:.]$/, '') + '.' };
    // The group shown: the total (or the one cage that is the whole selection).
    const shown = res.finalAnalyses.find((a) => a.group.kind === 'sum') || res.finalAnalyses[res.finalAnalyses.length - 1];
    if (!shown) return { error: 'Nothing to work out.' };
    const combos = shown.combos.filter((cb) => cb.ok).map((cb) => {
      const possible = cb.possible || (cb.search && cb.search.possible) || new Map();
      return {
        key: cb.digits.join(''),
        digits: cb.digits,
        count: cb.search ? cb.search.count : 0,
        more: !!(cb.search && cb.search.aborted),
        possible: [...possible].map(([cell, set]) => [cell, [...set]]),
      };
    });
    return { combos, final: [...res.final].map(([cell, set]) => [cell, [...set]]), aborted: !!shown.aborted };
  }
  // Turn the worker's answer back into what the panel shows.
  function unpack(out) {
    if (!out || out.error) return out || { error: 'Nothing to work out.' };
    return {
      combos: out.combos.map((cb) => Object.assign({}, cb, { possible: new Map(cb.possible.map(([c, l]) => [c, new Set(l)])) })),
      final: new Map(out.final.map(([c, l]) => [c, new Set(l)])),
      aborted: out.aborted,
    };
  }

  // The engine runs in a worker, so a big selection never freezes the page; it gets WORK_MS, then gives up.
  const WORK_MS = 8000;
  let worker = null;
  let workerFailed = false;
  let job = 0;
  let jobTimer = null;
  // Stop the background worker (when the panel closes, or a newer sum replaces this one).
  function stopWorker() {
    if (jobTimer) { clearTimeout(jobTimer); jobTimer = null; }
    if (worker) { try { worker.terminate(); } catch (e) { /* ignore */ } worker = null; }
  }
  // Make the background worker from this script's own engine code (a file made in the browser, never
  // downloaded). If the browser won't run it, the sums are worked out on the page instead.
  function startWorker() {
    if (worker || workerFailed) return worker;
    try {
      const src = '(' + dksmEngine.toString() + ')();\n'
        + 'var packResult = ' + packResult.toString() + ';\n'
        + 'onmessage = function (e) { var d = e.data; var out;'
        + ' try { out = packResult(self.Multicell.analyze(d.text, d.opts)); } catch (err) { out = { error: String(err && err.message || err) }; }'
        + ' postMessage({ id: d.id, out: out }); };';
      const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      worker = new Worker(url);
      URL.revokeObjectURL(url);
      worker.onmessage = (e) => {
        if (!e.data || e.data.id !== job) return;
        if (jobTimer) { clearTimeout(jobTimer); jobTimer = null; }
        result = unpack(e.data.out);
        render();
      };
      worker.onerror = () => { workerFailed = true; stopWorker(); compute(); };
    } catch (e) {
      workerFailed = true;
      worker = null;
    }
    return worker;
  }

  // Work out the selected cells' combinations and digits again.
  function compute() {
    result = null;
    job++;
    if (jobTimer) stopWorker(); // still busy with an older question: start afresh
    if (!cells.length) return;
    const n = board().size;
    if (n !== 9) { result = { error: 'This calculator works on 9×9 puzzles only.' }; return; }
    if (cells.length > MAX_CELLS) { result = { error: 'Select at most ' + MAX_CELLS + ' cells.' }; return; }
    const sum = Number(total);
    if (!total || !Number.isInteger(sum) || sum < 1) { result = { error: 'Type the total these cells add up to.' }; return; }
    // More than one group (cages inside, or cells sharing a cage): the engine has to weigh them together,
    // or the total's combinations ignore the cages' own sums.
    const empty = cells.find((c) => !candidates(c).length);
    if (empty) { result = { error: label(empty) + ' has no digit left: see "Ruled out by the board".' }; return; }
    const text = engineText(cells, sum);
    const joint = (text.match(/^(?:cage|distinct|sum)\b/gm) || []).length > 1;
    const opts = { joint, jointNodeLimit: 200000, maxTreeNodes: 0, maxOrderingsListed: 0, searchLimit: 400000, maxReportLines: 0 };
    const w = startWorker();
    if (w) {
      const id = job;
      result = { pending: true };
      w.postMessage({ id, text, opts });
      jobTimer = setTimeout(() => {
        if (id !== job) return;
        stopWorker(); // the only way to stop it
        result = { error: 'Too many possibilities to work out here. Add notes to the cells, or select fewer cells.' };
        render();
      }, WORK_MS);
      return;
    }
    // No worker (a browser that refuses one): work it out here.
    const M = engine();
    if (!M) { result = { error: 'The calculator engine did not load.' }; return; }
    try { result = unpack(packResult(M.analyze(text, opts))); } catch (e) { result = { error: String(e && e.message || e) }; }
  }

  // Each cell's digits from the combinations left unfaded (and what the engine still allows there).
  function digitsNow() {
    if (!result || result.error || result.pending) return null;
    const out = new Map(cells.map((c) => [name(c), new Set()]));
    for (const cb of result.combos) {
      if (faded.has(cb.key)) continue;
      for (const [cell, set] of cb.possible) if (out.has(cell)) for (const d of set) out.get(cell).add(d);
    }
    for (const [cell, set] of out) {
      const allowed = result.final.get(cell);
      if (allowed) for (const d of [...set]) if (!allowed.has(d)) set.delete(d);
    }
    return out;
  }

  // ---- Fill: the digits into the cells, as one Undo step ----
  function fill() {
    const p = puzzle();
    const b = board();
    const digits = digitsNow();
    if (!p || !b || !digits || p.hasBeenSolved) return;
    const targets = cells.filter((c) => !c.isValueFixed && !c.value);
    const changes = [];
    for (const c of targets) {
      const ds = [...digits.get(name(c))].sort((a, x) => a - x);
      if (!ds.length) { status = label(c) + ' has no digit left: nothing filled.'; render(); return; }
      const same = ds.length === 1 ? c.value === ds[0] : (c.pencilMarks || []).slice().sort((a, x) => a - x).join() === ds.join();
      if (!same) changes.push([c, ds]);
    }
    if (!changes.length) { status = 'The notes already match.'; render(); return; }
    p.addCellsToUndoList(changes.map(([c]) => c));
    for (const [c, ds] of changes) {
      if (ds.length === 1) { c.pencilMarks = []; c.value = ds[0]; } else { c.value = 0; c.pencilMarks = ds; }
      c._addQuestionMarkToPencilMarks = false;
      c._underlinePencilMarks = false;
      try { if (typeof c.render === 'function') c.render(); } catch (e) { /* ignore */ }
    }
    try { if (typeof b.checkIfSolved === 'function') b.checkIfSolved(true); } catch (e) { /* ignore */ }
    try { if (typeof p.updateControlsBasedOnHighlightedCells === 'function') p.updateControlsBasedOnHighlightedCells(); } catch (e) { /* ignore */ }
    status = 'Filled ' + changes.length + (changes.length === 1 ? ' cell.' : ' cells.') + ' Undo takes it back.';
    render();
  }

  // ---- following the selection ----
  function takeSelection() {
    const list = readSelection();
    const key = keyOf(list);
    if (key === cellsKey) return false;
    cells = list;
    cellsKey = key;
    autoTotal = list.length ? wholeCageTotal(list) : null;
    total = autoTotal != null ? String(autoTotal) : '';
    faded = new Set();
    status = '';
    compute();
    return true;
  }

  // ---- the panel ----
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
  // The panel, made the first time it is opened.
  function host() {
    let panel = document.getElementById(PANEL_ID);
    if (!panel) {
      panel = el('div');
      panel.id = PANEL_ID;
      // Taps and keys in the panel must not reach the site: a tap would clear the selection, a key would
      // type into the grid (Shift's own key-up goes through, or the site would think Shift is still down).
      // Esc closes it, wherever the keyboard is.
      for (const type of ['mousedown', 'touchstart', 'keypress']) panel.addEventListener(type, (e) => e.stopPropagation());
      kbdPop(panel, { close, name: 'Advanced calculator', keys: PANEL_KEYS, onKey: (e, typing) => {
        // Down from the total box goes to the combinations.
        if (typing && e.key === 'ArrowDown' && e.target.classList.contains('dksm-advcalc-total')) {
          const c = panel.querySelector('.dksm-advcalc-combo');
          if (c) { c.focus(); return true; }
        }
        return false;
      } });
    }
    if (panel.parentNode !== document.body) document.body.appendChild(panel);
    place(panel);
    return panel;
  }
  // The area on screen that a few page parts cover together.
  function rectOf(selectors) {
    const parts = selectors.map((s) => document.querySelector(s)).filter(Boolean)
      .map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
    if (!parts.length) return null;
    return { top: Math.min(...parts.map((r) => r.top)), bottom: Math.max(...parts.map((r) => r.bottom)),
      left: Math.min(...parts.map((r) => r.left)), right: Math.max(...parts.map((r) => r.right)) };
  }
  // Place the panel: below the grid on Touchscreen, over the Combinations and Calculator panels on Laptop/Desktop.
  function place(panel) {
    if (touch()) {
      // Phones: all the space below the grid, the full width, down to the bottom of the screen: over the
      // controls, and over the ad while it is open (KillerFun, Dec 14: a pop-up the player opens may cover the
      // ad while open; it is never hidden otherwise). With the on-screen keyboard up (typing the total), it
      // sits just above the keyboard instead, so the box stays in view. The visible area is visualViewport.
      const vv = W.visualViewport || window.visualViewport;
      const visTop = vv ? vv.offsetTop : 0;
      const visBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
      const grid = rectOf(['#puzzleBoard']);
      const r = rectOf(['#puzzleNumberPad', '#puzzleSmallMenu.active', '.controls-container.active', '#puzzleCombinations', '#puzzleCalculator']);
      // Controls beside the grid (a tablet held sideways): over the controls, as before.
      const below = !grid || visBottom - grid.bottom >= 180;
      let top = below ? (grid ? grid.bottom + 2 : (r ? r.top : visBottom * 0.55)) : (r ? Math.max(0, r.top) : visBottom * 0.55);
      const side = below || !r ? 'left:0;right:0;' : `left:${Math.round(Math.max(0, r.left))}px;width:${Math.round(Math.min(window.innerWidth, r.right) - Math.max(0, r.left))}px;`;
      const a = document.activeElement;
      const typing = !!(a && a.closest && a.closest('#' + PANEL_ID) && a.tagName === 'INPUT');
      const screenH = window.screen && window.screen.height ? window.screen.height : 0;
      const kb = typing && vv && (vv.height < window.innerHeight * 0.85 || (screenH > 0 && vv.height < screenH * 0.6));
      if (kb || visBottom - top < 180) top = Math.max(visTop, visBottom - Math.max(180, Math.min(vv ? vv.height : visBottom, (visBottom - visTop) * 0.6)));
      top = Math.max(visTop, Math.min(top, visBottom - 180));
      panel.className = 'dksm-advcalc-touch dksm-pop';
      panel.style.cssText = `position:fixed;top:${Math.round(top)}px;height:${Math.round(visBottom - top)}px;` + side;
      if (kb && a && typeof a.scrollIntoView === 'function') { try { a.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ } }
    } else {
      // Desktop: over the Combinations and Calculator panels, beside the grid. Fixed, and kept inside the
      // window, so it never makes the page longer or wider: a scroll bar appearing narrows the page, and near
      // the site's 1500px breakpoint that rearranges the whole layout.
      const r = rectOf(['#puzzleCombinations', '#puzzleCalculator']);
      const vw = document.documentElement.clientWidth || window.innerWidth;
      const vh = document.documentElement.clientHeight || window.innerHeight;
      const width = Math.min(Math.max(r ? r.right - r.left : 0, 300), 400, vw - 16);
      const left = Math.max(8, Math.min(r ? r.left : vw - 8 - width, vw - 8 - width));
      const top = Math.max(8, Math.min(r ? r.top : 80, vh - 268));
      panel.className = 'dksm-advcalc-side dksm-pop';
      panel.style.cssText = `position:fixed;top:${Math.round(top)}px;left:${Math.round(left)}px;width:${Math.round(width)}px;max-height:${Math.round(Math.max(260, vh - top - 8))}px;`;
    }
  }

  // Draw the panel again: the cells, the total box, the results and the buttons.
  function render() {
    const existing = document.getElementById(PANEL_ID);
    if (!open || !on()) { if (existing) existing.remove(); return; }
    const panel = host();
    // Typing the total: don't rebuild under the player's fingers, just the results.
    const typing = document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('dksm-advcalc-total');
    if (typing && panel.dataset.cells === cellsKey && panel.querySelector('.dksm-advcalc-results')) {
      const old = panel.querySelector('.dksm-advcalc-results');
      old.replaceWith(results());
      return;
    }
    // The keyboard keeps its place when the panel is drawn again.
    const a = document.activeElement;
    const had = a && panel.contains(a) ? (a.dataset.combo ? '[data-combo="' + a.dataset.combo + '"]' : a.className ? '.' + a.className.split(' ')[0] : null) : null;
    panel.textContent = '';
    panel.dataset.cells = cellsKey;
    const head = el('div', 'dksm-advcalc-head');
    head.appendChild(el('h3', 'dksm-pop-title', 'Advanced calculator'));
    const x = button('\u2715', 'dksm-advcalc-close dksm-pop-x', close);
    x.setAttribute('aria-label', 'Close');
    head.appendChild(x);
    panel.appendChild(head);
    if (had) setTimeout(() => {
      const again = panel.querySelector(had) || panel.querySelector('.dksm-advcalc-total');
      if (again && !panel.contains(document.activeElement)) { try { again.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    }, 0);

    if (!cells.length) {
      panel.appendChild(el('p', 'dksm-advcalc-hint', 'Select the cells to work out: any cells, across cages too.'));
      return;
    }
    panel.appendChild(el('div', 'dksm-advcalc-cells', cells.length + (cells.length === 1 ? ' cell: ' : ' cells: ') + cells.map(label).join(', ')));
    const { whole } = cagesOf(cells);
    if (whole.length && !(whole.length === 1 && autoTotal != null)) {
      panel.appendChild(el('div', 'dksm-advcalc-note', 'Cages inside: ' + whole.map((g) => g.sum + ' (' + g.cells.length + ' cells)').join(', ')));
    }
    // What the board rules out of the selected cells, and why.
    const ruled = cells.map((c) => [c, (context().get(c) || { why: [] }).why]).filter(([, w]) => w.length);
    if (ruled.length) {
      const det = el('details', 'dksm-advcalc-ruled');
      det.appendChild(el('summary', null, 'Ruled out by the board (' + ruled.length + (ruled.length === 1 ? ' cell)' : ' cells)')));
      for (const [c, why] of ruled) {
        for (const [digits, text] of why) det.appendChild(el('div', 'dksm-advcalc-why', label(c) + ': no ' + digits.join(' ') + ', ' + text));
      }
      panel.appendChild(det);
    }
    const row = el('label', 'dksm-advcalc-row');
    row.appendChild(el('span', null, 'Total'));
    const input = el('input', 'dksm-advcalc-total');
    input.type = 'number';
    input.inputMode = 'numeric';
    input.min = '1';
    input.max = String(cells.length * 9);
    input.value = total;
    input.placeholder = autoTotal != null ? String(autoTotal) : 'sum';
    input.addEventListener('input', () => {
      total = input.value.trim();
      faded = new Set();
      status = '';
      compute();
      render();
    });
    row.appendChild(input);
    if (autoTotal != null) row.appendChild(el('span', 'dksm-advcalc-muted', 'whole cages'));
    panel.appendChild(row);
    panel.appendChild(results());
  }

  // The results: each cell's digits, and each combination with how many ways it fits (tap to fade).
  function results() {
    const box = el('div', 'dksm-advcalc-results');
    if (!result) return box;
    if (result.pending) { box.appendChild(el('p', 'dksm-advcalc-muted dksm-advcalc-working', 'Working it out…')); return box; }
    if (result.error) { box.appendChild(el('p', 'dksm-advcalc-error', result.error)); return box; }
    const digits = digitsNow();
    // Each cell's digits, in board order.
    const grid = el('div', 'dksm-advcalc-digits');
    for (const c of cells) {
      const line = el('div', 'dksm-advcalc-cell');
      line.appendChild(el('span', 'dksm-advcalc-cellname', label(c)));
      const ds = [...digits.get(name(c))].sort((a, b) => a - b);
      line.appendChild(el('span', 'dksm-advcalc-celldigits' + (ds.length ? '' : ' dksm-advcalc-none'), ds.length ? ds.join(' ') : 'none'));
      grid.appendChild(line);
    }
    box.appendChild(grid);
    // The combinations: tap to fade.
    const left = result.combos.filter((cb) => !faded.has(cb.key)).length;
    box.appendChild(el('div', 'dksm-advcalc-section', result.combos.length === 1 ? '1 combination' : result.combos.length + ' combinations'
      + (faded.size ? ' (' + left + ' left)' : '')));
    const list = el('div', 'dksm-advcalc-combos');
    for (const cb of result.combos) {
      const item = button('', 'dksm-advcalc-combo' + (faded.has(cb.key) ? ' dksm-advcalc-faded' : ''), () => {
        if (faded.has(cb.key)) faded.delete(cb.key); else faded.add(cb.key);
        status = '';
        render();
      });
      item.dataset.combo = cb.key;
      item.appendChild(el('span', 'dksm-advcalc-combodigits', cb.digits.join(' ')));
      item.appendChild(el('span', 'dksm-advcalc-ways', cb.count + (cb.more ? '+' : '') + (cb.count === 1 ? ' way' : ' ways')));
      list.appendChild(item);
    }
    box.appendChild(list);
    if (result.aborted) box.appendChild(el('p', 'dksm-advcalc-muted', 'Some combinations have too many ways to count them all.'));
    const acts = el('div', 'dksm-advcalc-actions');
    const playing = !(puzzle() && puzzle().hasBeenSolved);
    if (playing) acts.appendChild(button('Fill notes', 'dksm-advcalc-fill dksm-pop-main', fill, KEYS.fill));
    if (faded.size) acts.appendChild(button('Unfade all', 'dksm-advcalc-unfade', () => { faded = new Set(); status = ''; render(); }, KEYS.unfade));
    box.appendChild(acts);
    box.appendChild(el('div', 'dksm-advcalc-status', status));
    return box;
  }

  // Open the panel for the selected cells.
  function openPanel() {
    if (!on()) return;
    open = true;
    cellsKey = '\u0000'; // read the selection afresh
    takeSelection();
    render();
    // The keyboard always starts in the total box (or in the panel, with no cells selected).
    const panel = document.getElementById(PANEL_ID);
    // On Touchscreen only an empty box takes it, so the on-screen keyboard doesn't cover the answers.
    const input = panel && panel.querySelector('.dksm-advcalc-total');
    if (panel) popFocus(panel, input && (!touch() || !input.value) ? input : panel);
  }
  // Close the panel; the keyboard goes back to the grid, with the selection as it was.
  function close() {
    open = false;
    job++;
    if (jobTimer) stopWorker();
    const panel = document.getElementById(PANEL_ID);
    if (panel) popClosed(panel);
    render();
    try { const p = puzzle(); if (p && typeof p.focus === 'function' && !newestPop()) p.focus(); } catch (e) { /* ignore */ }
  }
  // Open or close the panel.
  function toggle() { if (open) close(); else openPanel(); }

  // ---- the Advanced button in the Calculator's header ----
  // A tab resting on the inside bottom edge of the Calculator window, on every layout (phone: inside the Calc
  // tab). Cell notes puts a matching "Notes" tab in the Combinations window.
  function installButton() {
    const inner = document.querySelector('#puzzleCalculator .controls-inner');
    if (!inner) return;
    for (const old of document.querySelectorAll('#puzzleCalculator > header .' + BUTTON_CLASS + ', #puzzleCalculator .calculator-header .' + BUTTON_CLASS)) old.remove();
    let b = inner.querySelector(':scope > .' + BUTTON_CLASS + ', :scope > .dksm-tab-row > .' + BUTTON_CLASS);
    if (!b) {
      b = el('a', BUTTON_CLASS + ' dksm-tool-tab');
      b.setAttribute('role', 'button');
      b.setAttribute('tabindex', '0');
      b.title = 'Advanced calculator: any cells, repeats where allowed (Shift+K)';
      b.appendChild(el('span', 'dksm-advcalc-icon', '∑'));
      b.appendChild(document.createTextNode('+')); // "∑+" (Clark's label)
      // A tap here must not reach the site (it would switch tabs or clear the selection).
      for (const type of ['mousedown', 'touchstart']) b.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
      let lastTouch = 0;
      b.addEventListener('touchend', (e) => { e.preventDefault(); e.stopPropagation(); lastTouch = Date.now(); toggle(); });
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (Date.now() - lastTouch > 600) toggle(); });
      b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); toggle(); } });
      inner.appendChild(b);
    }
    // Every layout: one row of tabs (Touchscreen: shared with Shortcuts' − ! Reset), 33px tall.
    {
      let row = inner.querySelector(':scope > .dksm-tab-row');
      if (!row) {
        row = el('div', 'dksm-tab-row');
        inner.appendChild(row);
      }
      if (b.parentNode !== row) row.insertBefore(b, row.firstChild);
      b.style.order = '0';
    }
    b.style.display = on() ? '' : 'none';
    inner.classList.toggle('dksm-has-tool-tab', on());
  }

  // ---- keys: Shift+K opens and closes (desktop) ----
  function installKeys() {
    window.addEventListener('keydown', (e) => {
      if (!on() || !e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || (e.keyCode || e.which) !== 75) return;
      const t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) && !(t.closest && t.closest('#' + PANEL_ID))) return;
      if (W.DKS.modal && typeof W.DKS.modal.isVisible === 'function' && W.DKS.modal.isVisible()) return;
      // Another script's pop-up keeps the keyboard.
      const top = newestPop();
      if (top && top.id !== PANEL_ID) return;
      e.preventDefault();
      e.stopPropagation();
      toggle();
    }, true);
    popEscape((top) => top.id === PANEL_ID, close);
    popKeepFocus();
    popTitleFont();
  }

  // ---- hooking in ----
  function install() {
    const dks = W.DKS;
    if (!dks || !dks.Puzzle || !dks.puzzle || !dks.puzzle.board || !dks.puzzle.board._cells) return false;
    const pp = dks.Puzzle.prototype;
    if (typeof pp.updateControlsBasedOnHighlightedCells === 'function' && !pp.updateControlsBasedOnHighlightedCells[PATCH_FLAG]) {
      const update = pp.updateControlsBasedOnHighlightedCells;
      pp.updateControlsBasedOnHighlightedCells = forPage(function () {
        const r = update.apply(this, arguments);
        try { if (open && takeSelection()) render(); } catch (e) { /* never break the site */ }
        return r;
      });
      pp.updateControlsBasedOnHighlightedCells[PATCH_FLAG] = true;
    }
    // Every timer tick the site takes focus back from any box but its own Calculator's (a second later the
    // next digit typed lands in the grid). Leave the panel's Total box alone.
    if (typeof pp.onTimerTick === 'function' && !pp.onTimerTick[PATCH_FLAG]) {
      const tick = pp.onTimerTick;
      pp.onTimerTick = forPage(function () {
        const a = document.activeElement;
        if (a && a.closest && a.closest('#' + PANEL_ID)) return undefined; // the tick only takes focus
        return tick.apply(this, arguments);
      });
      pp.onTimerTick[PATCH_FLAG] = true;
    }
    installButton();
    installKeys();
    const replace = () => { if (open) { const p = document.getElementById(PANEL_ID); if (p) place(p); } };
    window.addEventListener('resize', replace);
    window.addEventListener('scroll', replace, { passive: true });
    // The keyboard opening or closing changes only the visible area on some phones (no window resize).
    const vvp = W.visualViewport || window.visualViewport;
    if (vvp && vvp.addEventListener) { vvp.addEventListener('resize', replace); vvp.addEventListener('scroll', replace); }
    document.addEventListener('focusin', () => setTimeout(replace, 50));
    document.addEventListener('focusout', () => setTimeout(replace, 50));
    // The site redraws its panels now and then: keep the button there.
    try { new MutationObserver(() => installButton()).observe(document.getElementById('puzzleCalculator') || document.body, { childList: true, subtree: true }); } catch (e) { /* ignore */ }
    return true;
  }

  // Add the panel's style once.
  function installStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = `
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
      #${PANEL_ID} { z-index: 2147483640; overflow: auto; padding-top: 0; }
      #${PANEL_ID}.dksm-advcalc-touch { border-radius: 0; }
      /* The title and ✕ stay put; the rest scrolls. */
      #${PANEL_ID} .dksm-advcalc-head { position: sticky; top: 0; z-index: 3; background: var(--p-bg); display: flex; align-items: center;
        min-height: 36px; padding: 10px 44px 6px 0; margin-bottom: 4px; }
      #${PANEL_ID} .dksm-advcalc-head h3 { margin: 0; }
      #${PANEL_ID} .dksm-advcalc-head .dksm-pop-x { right: -4px; }
      #${PANEL_ID} button { padding: 4px 10px; }
      #${PANEL_ID} .dksm-advcalc-cells { font-size: 13px; opacity: .85; margin-bottom: 4px; }
      #${PANEL_ID} .dksm-advcalc-note, #${PANEL_ID} .dksm-advcalc-muted { font-size: 12px; opacity: .7; }
      #${PANEL_ID} .dksm-advcalc-ruled { font-size: 12px; margin: 4px 0; }
      #${PANEL_ID} .dksm-advcalc-ruled summary { cursor: pointer; opacity: .8; }
      #${PANEL_ID} .dksm-advcalc-why { opacity: .8; margin-left: 1em; }
      #${PANEL_ID} .dksm-advcalc-row { display: flex; align-items: center; gap: 8px; margin: 6px 0; }
      #${PANEL_ID} .dksm-advcalc-total { width: 5em; font: inherit; font-size: 16px; padding: 4px 6px; border: 1px solid var(--p-line); border-radius: 6px; background: inherit; color: inherit; }
      #${PANEL_ID} .dksm-advcalc-digits { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 2px 10px; margin: 6px 0; }
      #${PANEL_ID} .dksm-advcalc-cellname { display: inline-block; min-width: 3.6em; opacity: .7; font-size: 12px; }
      #${PANEL_ID} .dksm-advcalc-celldigits { font-weight: 600; letter-spacing: .5px; }
      #${PANEL_ID} .dksm-advcalc-none, #${PANEL_ID} .dksm-advcalc-error { color: #c0392b; }
      html.dark-mode #${PANEL_ID} .dksm-advcalc-none, html.dark-mode #${PANEL_ID} .dksm-advcalc-error { color: #ff7b6b; }
      #${PANEL_ID} .dksm-advcalc-section { margin: 8px 0 4px; font-size: 12px; opacity: .75; }
      #${PANEL_ID} .dksm-advcalc-combos { display: flex; flex-wrap: wrap; gap: 4px; }
      #${PANEL_ID} button.dksm-advcalc-combo { display: inline-flex; flex-direction: column; align-items: center; padding: 4px 8px; height: auto; }
      #${PANEL_ID} .dksm-advcalc-combodigits { font-weight: 700; font-size: 15px; }
      #${PANEL_ID} .dksm-advcalc-ways { font-size: 11px; opacity: .7; }
      #${PANEL_ID} .dksm-advcalc-faded { opacity: .35; text-decoration: line-through; }
      #${PANEL_ID} .dksm-advcalc-actions { display: flex; gap: 6px; margin-top: 8px; }
      #${PANEL_ID} .dksm-advcalc-status { font-size: 12px; margin-top: 4px; min-height: 1em; }
      #puzzleCalculator .controls-inner.dksm-has-tool-tab { padding-bottom: 26px; }
      .dksm-tool-tab { position: absolute; bottom: 0; left: 50%; transform: translateX(-50%); z-index: 5; display: inline-flex;
        align-items: center; gap: 3px; padding: 3px 12px 2px; border-radius: 7px 7px 0 0; background: #227832; color: #fff !important;
        font: 600 12px/1.4 system-ui, sans-serif; white-space: nowrap; cursor: pointer; user-select: none; text-decoration: none !important; }
      .dksm-tool-tab:hover { filter: brightness(1.12); }
      #puzzleCalculator .controls-inner.dksm-has-tool-tab:has(> .dksm-tab-row) { padding-bottom: 37px; }
      .dksm-tab-row { position: absolute; left: 0; right: 0; bottom: 0; z-index: 5; display: flex; justify-content: center; align-items: flex-end; gap: 3px; padding: 0 3px; pointer-events: none; }
      .dksm-tab-row > * { position: relative !important; left: auto !important; bottom: auto !important; transform: none !important; pointer-events: auto;
        flex: 1 1 0; max-width: 64px; min-width: 0 !important; height: 33px !important; padding: 0 !important; font-size: 19px !important; border-radius: 8px 8px 0 0 !important; }
      .dksm-tab-row > .dksm-tool-tab { justify-content: center; box-sizing: border-box; }
      .dksm-tool-tab.${BUTTON_CLASS} { gap: 0; } /* "∑+" reads as one sign */
    `;
    (document.head || document.documentElement).appendChild(s);
  }

  // ---- Tampermonkey menu: open/close, and on/off, on puzzle pages ----
  if (ON_PUZZLE && typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('Advanced calculator: open / close', () => toggle());
    GM_registerMenuCommand('Advanced calculator: on / off', () => {
      settings = Object.assign({}, settings, { enabled: !settings.enabled });
      saveSettings(settings);
      if (!on()) open = false;
      installButton();
      render();
    });
  }

  // ---- DKS Scripts settings panel (scripts/dks-settings.user.js) ----
  // Scripts can't read each other's Tampermonkey storage, so they talk through the page, two ways at once:
  // attributes on a shared hidden element (#dksm-bus), which every script sees whatever sandbox it runs in,
  // and page events carrying JSON strings. This script announces itself and its settings; the settings
  // script sends back changes, which are saved here and applied at once.
  const HUB_ID = 'advanced-calculator';
  const HUB_SCHEMA = [
    { key: 'enabled', label: 'On' },
    { key: 'cageSets', label: 'Rule out a cage\'s digits from the rest of its row, column or box when its notes leave it one combination (a 2-cell 17 noted 8 9)' },
    { key: 'noteSets', label: 'Rule out pairs, triples and quads in your notes from the rest of their row, column or box' },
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
    const json = JSON.stringify({ id: HUB_ID, name: 'Advanced calculator', version, settings: HUB_SCHEMA, values: settings });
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
    if (ON_PUZZLE) {
      if (!on()) open = false;
      installButton();
      if (open) {
        status = '';
        compute();
        const pn = document.getElementById(PANEL_ID);
        if (pn) pn.dataset.cells = ''; // rebuild all of it: the ruled-out list changes too
      }
      render();
    }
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
  installStyle();
  let tries = 0;
  const wait = setInterval(() => {
    tries += 1;
    if (install() || tries > 40) clearInterval(wait);
  }, 250);
})();

// ======================================================================================================
// multicell-combos engine: clarkburbidge/multicell-combos, src/multicell.js, copied unchanged.
// ENGINE-SOURCE: commit 9aa1e4ae66f3efb7111497b4affacc69d925303f, sha256 54eee2e94e59c949580099d1f77cf38f956cb9838c8da20d3a880b3f18a50951
// To update: copy the new src/multicell.js between the BEGIN and END lines and change the line above; the
// tests check that the block matches the sha256 given there.
// ======================================================================================================
function dksmEngine() {
// ENGINE-BEGIN
/*
 * multicell: Killer sudoku multi-cell combination and candidate analysis.
 *
 * Given a set of cells (each with its current candidates) and the constraints
 * on them (cages, arbitrary sums such as innies/outies, no-repeat groups, and
 * the normal row/column/box rules), it works out:
 *   - every digit combination each sum can use, and why each failed one fails,
 *   - every ordering (placement of those digits into the cells), and why each
 *     failed placement fails,
 *   - every candidate that can be eliminated, with a step-by-step proof.
 *
 * Runs unchanged in Node (require) and in the browser (window.Multicell).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Multicell = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

  const DEFAULTS = {
    joint: true, // run whole-puzzle hypothesis search after per-group logic
    maxTreeNodes: 4000, // lines recorded per explanation tree
    maxOrderingsListed: 2000, // orderings listed per combination
    searchLimit: 3000000, // search steps per ordering search
    jointNodeLimit: 300000, // search steps per hypothesis
    countLimit: 50000, // stop counting whole solutions after this many
    maxReportLines: 60000, // total tree lines / listed orderings across a report section
    maxRounds: 1000,
  };

  // ---------------------------------------------------------------- helpers

  function range(a, b) {
    const out = [];
    for (let i = a; i <= b; i++) out.push(i);
    return out;
  }
  const sortNum = (arr) => arr.slice().sort((a, b) => a - b);
  const fmtSet = (s) => '{' + sortNum([...s]).join(',') + '}';
  const fmtCombo = (digits) => digits.join('+');
  const fmtCell = (name, cand) => `${name} ${fmtSet(cand.get(name))}`;
  const fmtAssign = (pairs) => pairs.map(([c, d]) => `${c}=${d}`).join(', ');
  const plural = (n, one, many) => (n === 1 ? one : many || one + 's');
  const orList = (xs) =>
    xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' or ' + xs[xs.length - 1];
  const andList = (xs) =>
    xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];

  function countMap(digits) {
    const m = new Map();
    for (const d of digits) m.set(d, (m.get(d) || 0) + 1);
    return m;
  }

  function cloneCands(cand) {
    const out = new Map();
    for (const [k, v] of cand) out.set(k, new Set(v));
    return out;
  }

  function parseError(lineNo, msg) {
    const e = new Error(lineNo ? `Line ${lineNo}: ${msg}` : msg);
    e.line = lineNo;
    return e;
  }

  // ---------------------------------------------------------------- parsing

  const RC_RE = /^r([1-9](?:-[1-9])?|[1-9]+)c([1-9](?:-[1-9])?|[1-9]+)$/i;
  const NAME_RE = /^[A-Za-z_][A-Za-z0-9_']*$/;
  const KEYWORDS = new Set(['cage', 'sum', 'distinct', 'peers', 'nogrid', 'grid']);

  function expandIndexSpec(spec) {
    const m = spec.match(/^([1-9])-([1-9])$/);
    if (m) {
      const a = +m[1];
      const b = +m[2];
      return a <= b ? range(a, b) : range(b, a);
    }
    return [...new Set(spec.split('').map(Number))];
  }

  function expandCellToken(tok, lineNo) {
    const m = tok.match(RC_RE);
    if (m) {
      const out = [];
      for (const r of expandIndexSpec(m[1]))
        for (const c of expandIndexSpec(m[2])) out.push(`r${r}c${c}`);
      return out;
    }
    if (/^r\d*c\d*$/i.test(tok) || /^r[\d-]+c[\d-]+$/i.test(tok))
      throw parseError(lineNo, `"${tok}" is not a valid cell (rows and columns run 1-9).`);
    if (NAME_RE.test(tok) && !KEYWORDS.has(tok.toLowerCase())) return [tok];
    throw parseError(
      lineNo,
      `"${tok}" is not a cell. Use r1c1 style (ranges like r1c1-3 or r12c4 are fine) or a plain name like A.`
    );
  }

  function parseCellList(text, lineNo) {
    const toks = text.split(/[\s,;]+/).filter(Boolean);
    const out = [];
    for (const t of toks) out.push(...expandCellToken(t, lineNo));
    const seen = new Set();
    for (const c of out) {
      if (seen.has(c)) throw parseError(lineNo, `${c} is listed twice.`);
      seen.add(c);
    }
    return out;
  }

  function parseCands(spec, lineNo) {
    let s = spec.replace(/[\s,{}]/g, '');
    if (s === '' || /^(all|any|\*)$/i.test(s)) return new Set(DIGITS);
    let negate = false;
    if (s[0] === '!' || s[0] === '^') {
      negate = true;
      s = s.slice(1);
    } else if (/^not/i.test(s)) {
      negate = true;
      s = s.slice(3);
    }
    const picked = new Set();
    const re = /([1-9])(?:-([1-9]))?/y;
    let pos = 0;
    while (pos < s.length) {
      re.lastIndex = pos;
      const m = re.exec(s);
      if (!m) throw parseError(lineNo, `Can't read candidates "${spec.trim()}". Use digits like 1259, ranges like 1-4, or !59 for "all but 5 and 9".`);
      if (m[2]) for (const d of expandIndexSpec(`${m[1]}-${m[2]}`)) picked.add(d);
      else picked.add(+m[1]);
      pos = re.lastIndex;
    }
    const out = negate ? new Set(DIGITS.filter((d) => !picked.has(d))) : picked;
    if (!out.size) throw parseError(lineNo, 'That leaves the cell with no candidates.');
    return out;
  }

  /**
   * Text format (one statement per line, # starts a comment):
   *   r1c1: 1234          candidates (also "r1c1 = 1-4", "r1c2-3: !59", "A: 789")
   *   cage 15: r1c1 r1c2  a cage: sums to 15, no repeats
   *   cage A 15: ...      optional label
   *   sum 23: r1c1 r4c4   a total with repeats allowed (innies, outies, ...),
   *                       except between cells that see each other
   *   distinct: A B C     no repeats, no total
   *   nogrid              don't treat r1c1-style cells as sharing rows/cols/boxes
   * Cells named r<row>c<col> automatically see cells in the same row, column
   * and 3x3 box. Any cell not given candidates starts with 1-9.
   */
  function parse(text) {
    const p = { cells: new Map(), order: [], groups: [], grid: true };
    const ensure = (name) => {
      if (!p.cells.has(name)) {
        const m = name.match(/^r([1-9])c([1-9])$/);
        const cell = { name, cands: new Set(DIGITS), r: null, c: null, b: null, given: false };
        if (m) {
          cell.r = +m[1];
          cell.c = +m[2];
          cell.b = Math.floor((cell.r - 1) / 3) * 3 + Math.floor((cell.c - 1) / 3) + 1;
        }
        p.cells.set(name, cell);
        p.order.push(name);
      }
      return p.cells.get(name);
    };

    String(text)
      .split(/\r?\n/)
      .forEach((raw, i) => {
        const lineNo = i + 1;
        const line = raw.replace(/#.*/, '').trim();
        if (!line) return;
        const first = line.split(/[\s:=]+/)[0].toLowerCase();

        if (first === 'nogrid' || /^grid\s+off$/i.test(line)) {
          p.grid = false;
          return;
        }
        if (/^grid\s+on$/i.test(line)) {
          p.grid = true;
          return;
        }

        if (first === 'cage' || first === 'sum' || first === 'distinct' || first === 'peers') {
          const colon = line.indexOf(':');
          if (colon < 0) throw parseError(lineNo, `Put a ":" before the cells, e.g. "${first}${first === 'distinct' || first === 'peers' ? '' : ' 15'}: r1c1 r1c2".`);
          const head = line.slice(0, colon).trim().split(/\s+/).slice(1);
          const kind = first === 'peers' ? 'distinct' : first;
          let sum = null;
          let label = null;
          if (kind === 'distinct') {
            label = head.join(' ') || null;
          } else {
            const nums = head.filter((t) => /^\d+$/.test(t));
            const others = head.filter((t) => !/^\d+$/.test(t));
            if (nums.length !== 1) throw parseError(lineNo, `A ${kind} needs exactly one total, e.g. "${kind} 15: r1c1 r1c2".`);
            sum = +nums[0];
            label = others.join(' ') || null;
          }
          const cells = parseCellList(line.slice(colon + 1), lineNo);
          if (!cells.length) throw parseError(lineNo, `No cells given for this ${kind}.`);
          if (kind === 'distinct' && cells.length < 2) throw parseError(lineNo, 'A no-repeat group needs at least two cells.');
          if (kind === 'cage' && cells.length > 9) throw parseError(lineNo, 'A cage can have at most 9 cells.');
          cells.forEach(ensure);
          p.groups.push({ kind, sum, label, cells, distinct: kind !== 'sum', line: lineNo });
          return;
        }

        const m = line.match(/^([^:=]+)[:=](.*)$/);
        if (!m)
          throw parseError(lineNo, `Don't understand "${line}". Expected "r1c1: 123", "cage 15: ...", "sum 20: ...", "distinct: ..." or "nogrid".`);
        const cells = parseCellList(m[1], lineNo);
        const cands = parseCands(m[2], lineNo);
        for (const c of cells) {
          const cell = ensure(c);
          cell.cands = new Set(cands);
          cell.given = true;
        }
      });

    const counters = { cage: 0, sum: 0, distinct: 0 };
    const kindWord = { cage: 'cage', sum: 'sum', distinct: 'no-repeat group' };
    for (const g of p.groups) {
      counters[g.kind]++;
      g.name = `${kindWord[g.kind]} ${g.label || counters[g.kind]}`;
    }
    if (!p.groups.some((g) => g.kind !== 'distinct') && p.cells.size === 0)
      throw parseError(0, 'Nothing to analyse: add at least one cage or sum.');
    return p;
  }

  // ---------------------------------------------------------------- peers

  function buildPeers(p) {
    const map = new Map(p.order.map((n) => [n, new Map()]));
    const names = p.order;
    for (let i = 0; i < names.length; i++) {
      for (let j = i + 1; j < names.length; j++) {
        const a = p.cells.get(names[i]);
        const b = p.cells.get(names[j]);
        const reasons = [];
        if (p.grid && a.r && b.r) {
          if (a.r === b.r) reasons.push(`same row ${a.r}`);
          if (a.c === b.c) reasons.push(`same column ${a.c}`);
          if (a.b === b.b) reasons.push(`same box ${a.b}`);
        }
        for (const g of p.groups)
          if (g.distinct && g.cells.includes(a.name) && g.cells.includes(b.name)) reasons.push(`both in ${g.name}`);
        if (reasons.length) {
          map.get(a.name).set(b.name, reasons);
          map.get(b.name).set(a.name, reasons);
        }
      }
    }
    return map;
  }

  function makeCtx(p, opts) {
    const peers = buildPeers(p);
    return {
      p,
      peers,
      opts: Object.assign({}, DEFAULTS, opts || {}),
      budget: { lines: 0, listed: 0 },
      sees: (a, b) => peers.get(a).has(b),
      why: (a, b) => (peers.get(a).get(b) || []).join(', '),
    };
  }

  function maxIndependent(cells, sees) {
    let best = 0;
    const chosen = [];
    (function rec(i) {
      if (chosen.length + (cells.length - i) <= best) return;
      if (i === cells.length) {
        best = chosen.length;
        return;
      }
      const c = cells[i];
      if (chosen.every((x) => !sees(x, c))) {
        chosen.push(c);
        rec(i + 1);
        chosen.pop();
      }
      rec(i + 1);
    })(0);
    return best;
  }

  // ---------------------------------------------------------------- combinations

  /** Every multiset of n digits (each used at most maxMult times) totalling S. */
  function theoreticalCombos(n, S, maxMult) {
    const out = [];
    const cur = [];
    (function rec(d, left, rest) {
      if (left === 0) {
        if (rest === 0) out.push(cur.slice());
        return;
      }
      if (d > 9 || rest < left * d || rest > left * 9) return;
      for (let k = Math.min(maxMult, left); k >= 0; k--) {
        for (let i = 0; i < k; i++) cur.push(d);
        rec(d + 1, left - k, rest - k * d);
        for (let i = 0; i < k; i++) cur.pop();
      }
    })(1, n, S);
    return out;
  }

  function extremeSum(n, maxMult, fromTop) {
    const digits = [];
    for (const d of fromTop ? DIGITS.slice().reverse() : DIGITS) {
      for (let k = 0; k < maxMult && digits.length < n; k++) digits.push(d);
      if (digits.length === n) break;
    }
    if (digits.length < n) return null;
    if (fromTop) digits.reverse();
    return digits;
  }

  /**
   * Try to place the digits (counts) into the cells, one cell at a time, and
   * record every branch: which digit each cell takes and why branches die.
   * With `fixed`, that cell is placed first and only with that digit.
   */
  function searchOrderings(cellsIn, counts, cand, ctx, fixed, record) {
    const o = ctx.opts;
    const cells = fixed ? [fixed.cell, ...cellsIn.filter((c) => c !== fixed.cell)] : cellsIn.slice();
    const left = new Map(counts);
    const digits = sortNum([...counts.keys()]);
    const assign = [];
    const possible = new Map(cellsIn.map((c) => [c, new Set()]));
    const orderings = [];
    const tree = [];
    let count = 0;
    let steps = 0;
    let recorded = 0;
    let truncated = false;
    let listTruncated = false;
    let aborted = false;
    let saturated = false;
    let found = 0;
    // Without a record we only need which digit each cell can take: stop once all are seen.
    const target = cellsIn.reduce((t, c) => t + [...cand.get(c)].filter((d) => counts.has(d)).length, 0);

    const add = (list, node) => {
      if (!list || !record) return null;
      if (recorded >= o.maxTreeNodes || ctx.budget.lines <= 0) {
        truncated = true;
        return null;
      }
      recorded++;
      ctx.budget.lines--;
      list.push(node);
      return node;
    };

    function rec(i, list) {
      if (i === cells.length) {
        count++;
        const at = new Map(assign);
        const ord = cellsIn.map((c) => [c, at.get(c)]);
        for (const [c, d] of ord) {
          if (!possible.get(c).has(d)) found++;
          possible.get(c).add(d);
        }
        if (!record && found === target) saturated = true;
        if (record && orderings.length < o.maxOrderingsListed && ctx.budget.listed > 0) {
          orderings.push(ord);
          ctx.budget.listed--;
        } else listTruncated = true;
        if (list && record && recorded < o.maxTreeNodes && ctx.budget.lines > 0) add(list, { t: `✓ fits: ${fmtAssign(ord)}` });
        else if (list && record) truncated = true;
        return true;
      }
      const c = cells[i];
      let avail = digits.filter((d) => left.get(d) > 0);
      if (fixed && i === 0) avail = avail.filter((d) => d === fixed.digit);
      const notCand = avail.filter((d) => !cand.get(c).has(d));
      if (notCand.length)
        add(list, { t: `✗ ${c} can't be ${orList(notCand)}: not ${plural(notCand.length, 'a candidate', 'candidates')} (${fmtCell(c, cand)})` });
      let any = false;
      for (const d of avail) {
        if (!cand.get(c).has(d)) continue;
        if (++steps > o.searchLimit) {
          aborted = true;
          return any;
        }
        const clash = assign.find(([a, v]) => v === d && ctx.sees(a, c));
        if (clash) {
          add(list, { t: `✗ ${c}=${d} clashes with ${clash[0]}=${d} (${ctx.why(clash[0], c)})` });
          continue;
        }
        const node = add(list, { t: `${c} = ${d}`, c: [] });
        left.set(d, left.get(d) - 1);
        assign.push([c, d]);
        const ok = rec(i + 1, node ? node.c : null);
        assign.pop();
        left.set(d, left.get(d) + 1);
        if (node && !ok) node.t += ' → dead end, nothing below works';
        any = any || ok;
        if (aborted || saturated) return any;
      }
      return any;
    }
    rec(0, tree);
    return { count, orderings, possible, tree, truncated, listTruncated, aborted };
  }

  function checkCombo(g, digits, cand, ctx, record) {
    const counts = countMap(digits);
    const uniq = sortNum([...counts.keys()]);
    const reasons = [];

    for (const d of uniq) {
      const holders = g.cells.filter((c) => cand.get(c).has(d));
      if (!holders.length)
        reasons.push({ t: `**${d}** is not a candidate in any of the cells (${g.cells.map((c) => fmtCell(c, cand)).join(', ')})` });
    }
    for (const [d, k] of counts) {
      if (k < 2) continue;
      const holders = g.cells.filter((c) => cand.get(c).has(d));
      if (!holders.length) continue;
      if (holders.length < k) {
        reasons.push({ t: `**${d}** is needed ${k} times, but only ${holders.length} ${plural(holders.length, 'cell')} can hold it (${holders.join(', ')})` });
        continue;
      }
      const mi = maxIndependent(holders, ctx.sees);
      if (mi < k) {
        const pairs = [];
        for (let i = 0; i < holders.length; i++)
          for (let j = i + 1; j < holders.length; j++)
            if (ctx.sees(holders[i], holders[j]))
              pairs.push({ t: `${holders[i]} and ${holders[j]} see each other (${ctx.why(holders[i], holders[j])})` });
        reasons.push({
          t: `**${d}** is needed ${k} times, but of the cells that can hold it (${holders.join(', ')}) at most ${mi} can take ${d} together without two of them seeing each other`,
          c: pairs,
        });
      }
    }
    for (const c of g.cells) {
      if (![...cand.get(c)].some((d) => counts.has(d)))
        reasons.push({ t: `${fmtCell(c, cand)} can't take any of the digits ${fmtSet(uniq)}` });
    }
    if (reasons.length) return { digits, ok: false, reasons, possible: null };

    const s = searchOrderings(g.cells, counts, cand, ctx, null, record);
    if (s.count === 0 && !s.aborted)
      return {
        digits,
        ok: false,
        reasons: [{ t: 'the digits fit the cells one at a time, but no complete ordering works:', c: s.tree }],
        search: s,
        possible: s.possible,
      };
    return { digits, ok: true, reasons: [], search: s, possible: s.possible, aborted: s.aborted };
  }

  function analyzeGroup(g, cand, ctx, record) {
    const n = g.cells.length;
    const maxMult = g.distinct ? 1 : Math.min(n, maxIndependent(g.cells, ctx.sees));
    const theo = g.sum == null ? [] : theoreticalCombos(n, g.sum, maxMult);
    const combos = theo.map((digits) => checkCombo(g, digits, cand, ctx, record));
    const possible = new Map(g.cells.map((c) => [c, new Set()]));
    let aborted = false;
    for (const cb of combos) {
      if (cb.aborted) aborted = true;
      if (cb.ok) for (const [c, s] of cb.possible) for (const d of s) possible.get(c).add(d);
    }
    const valid = combos.filter((cb) => cb.ok);
    const must = DIGITS.filter((d) => valid.length && valid.every((cb) => cb.digits.includes(d)));
    const never = DIGITS.filter((d) => !valid.some((cb) => cb.digits.includes(d)));
    const lo = extremeSum(n, maxMult, false);
    const hi = extremeSum(n, maxMult, true);
    const eliminations = [];
    if (!aborted && g.sum != null) {
      for (const c of g.cells)
        for (const d of sortNum([...cand.get(c)]))
          if (!possible.get(c).has(d)) eliminations.push({ cell: c, digit: d });
    }
    return { group: g, maxMult, lo, hi, combos, valid, possible, must, never, eliminations, aborted };
  }

  function boundsNode(a, ctx) {
    const g = a.group;
    const n = g.cells.length;
    const lines = [];
    if (!g.distinct) {
      if (a.maxMult === 1)
        lines.push({ t: `every pair of these cells sees each other, so no digit can repeat` });
      else
        lines.push({ t: `digits may repeat, but only in cells that don't see each other: at most ${a.maxMult} of these cells are free of each other, so a digit can appear at most ${a.maxMult} times` });
    }
    if (a.lo && a.hi) {
      const lo = a.lo.reduce((x, y) => x + y, 0);
      const hi = a.hi.reduce((x, y) => x + y, 0);
      lines.push({ t: `${n} ${plural(n, 'cell')}: the smallest possible total is ${fmtCombo(a.lo)} = ${lo}, the largest is ${fmtCombo(a.hi)} = ${hi}` });
      if (g.sum < lo || g.sum > hi) lines.push({ t: `✗ ${g.sum} is outside that range, so this ${g.kind} is impossible` });
    }
    return lines;
  }

  function comboNode(cb, cand, ctx, verbose) {
    if (!cb.ok) return { t: `✗ ${fmtCombo(cb.digits)}: ruled out`, c: cb.reasons };
    const s = cb.search;
    const kids = [];
    const list = s.orderings.map((o) => ({ t: fmtAssign(o) }));
    if (s.listTruncated) list.push({ t: `… ${s.count - s.orderings.length} more not listed (raise the line limits)` });
    kids.push({ t: `${s.count}${s.aborted ? '+' : ''} ${plural(s.count, 'ordering fits', 'orderings fit')}:`, c: list });
    kids.push({
      t: 'cell by cell: ' + [...s.possible].map(([c, ds]) => `${c} ${fmtSet(ds)}`).join(', '),
    });
    if (verbose) {
      const tree = s.tree.slice();
      if (s.truncated) tree.push({ t: '… tree cut short here (raise the line limits)' });
      kids.push({ t: 'how every ordering was tried:', c: tree });
    }
    if (s.aborted) kids.push({ t: '⚠ search limit reached: this list may be incomplete, so nothing is eliminated from it' });
    return { t: `✓ ${fmtCombo(cb.digits)}`, c: kids };
  }

  /** Why digit d can't go in cell. kind 'nocombo'/'ruledout' reasons don't depend on the cell. */
  function explainGroupElim(a, cell, d, cand, ctx) {
    const g = a.group;
    const n = g.cells.length;
    const withD = a.combos.filter((cb) => cb.digits.includes(d));
    if (!withD.length) return { kind: 'nocombo' };
    const validD = withD.filter((cb) => cb.ok);
    if (!validD.length) {
      return {
        kind: 'ruledout',
        t: `every combination of ${g.name} that uses ${d} is ruled out:`,
        c: withD.map((cb) => ({ t: `✗ ${fmtCombo(cb.digits)}`, c: cb.reasons })),
      };
    }
    return {
      kind: 'ordering',
      t: `${d} is only in ${validD.map((cb) => fmtCombo(cb.digits)).join(', ')}, and no ordering of ${validD.length > 1 ? 'those' : 'it'} puts ${d} in ${cell}:`,
      c: validD.map((cb) => {
        const s = searchOrderings(g.cells, countMap(cb.digits), cand, ctx, { cell, digit: d }, true);
        const tree = s.tree.slice();
        if (s.truncated) tree.push({ t: '… cut short (raise the line limits)' });
        return { t: `${fmtCombo(cb.digits)} with ${cell}=${d}:`, c: tree };
      }),
    };
  }

  /** Turn a group's eliminations into explanation lines, merging ones that share a reason. */
  function groupElimLines(a, cand, ctx) {
    const g = a.group;
    const n = g.cells.length;
    const lines = [];
    const raw = a.eliminations.map((e) => ({ ...e, why: explainGroupElim(a, e.cell, e.digit, cand, ctx) }));

    // Digits in no combination at all: one line per set of cells.
    const noc = new Map();
    for (const e of raw.filter((e) => e.why.kind === 'nocombo')) {
      if (!noc.has(e.cell)) noc.set(e.cell, []);
      noc.get(e.cell).push(e.digit);
    }
    const bySig = new Map();
    for (const [cell, ds] of noc) {
      const k = ds.join(',');
      if (!bySig.has(k)) bySig.set(k, { ds, cells: [] });
      bySig.get(k).cells.push(cell);
    }
    const only = a.combos.map((cb) => fmtCombo(cb.digits)).join(', ');
    for (const { ds, cells } of bySig.values())
      lines.push({
        cells,
        digits: ds,
        t: `remove **${andList(ds.map(String))}** from ${andList(cells)}: no combination of ${n} digits${g.distinct ? ' without repeats' : ''} adding to ${g.sum} uses ${orList(ds.map(String))}`,
        c: [{ t: `the only combinations are ${only}` }],
      });

    // Digits whose every combination is ruled out: one line per digit.
    const ro = new Map();
    for (const e of raw.filter((e) => e.why.kind === 'ruledout')) {
      if (!ro.has(e.digit)) ro.set(e.digit, { cells: [], why: e.why });
      ro.get(e.digit).cells.push(e.cell);
    }
    for (const [d, { cells, why }] of ro)
      lines.push({ cells, digits: [d], t: `remove **${d}** from ${andList(cells)}: ${why.t}`, c: why.c });

    // Cell-specific: the digit fits a combination, but never in this cell.
    for (const e of raw.filter((e) => e.why.kind === 'ordering'))
      lines.push({ cells: [e.cell], digits: [e.digit], t: `remove **${e.digit}** from ${e.cell}: ${e.why.t}`, c: e.why.c });
    return lines;
  }

  // ---------------------------------------------------------------- whole-puzzle search

  function jointEngine(ctx) {
    const p = ctx.p;
    const sumGroups = p.groups.filter((g) => g.sum != null);
    const names = p.order;
    const inSum = new Set(sumGroups.flatMap((g) => g.cells));
    // Groups small enough to re-run full combination logic at every search node.
    const light = new Set(
      sumGroups.filter((g) => {
        const mm = g.distinct ? 1 : maxIndependent(g.cells, ctx.sees);
        return g.cells.length <= (g.distinct ? 6 : 5) && theoreticalCombos(g.cells.length, g.sum, mm).length <= 80;
      })
    );

    /** Sum bounds for every group; cells with one candidate count as placed. */
    function check(dom) {
      for (const g of sumGroups) {
        let A = 0;
        const U = [];
        for (const c of g.cells) {
          if (dom.get(c).size === 1) A += [...dom.get(c)][0];
          else U.push(c);
        }
        const R = g.sum - A;
        if (!U.length) {
          if (R !== 0) return `${g.name} would total ${A}, not ${g.sum}`;
          continue;
        }
        let mn = 0;
        let mx = 0;
        for (const u of U) {
          const s = dom.get(u);
          mn += Math.min(...s);
          mx += Math.max(...s);
        }
        const what = U.map((u) => `${u} ${fmtSet(dom.get(u))}`).join(', ');
        if (R < mn) return `${g.name} would still need ${R} from ${what}, but they add up to at least ${mn}`;
        if (R > mx) return `${g.name} would still need ${R} from ${what}, but they add up to at most ${mx}`;
      }
      return null;
    }

    /**
     * Apply the consequences of the current candidates until nothing changes:
     * a cell with one candidate clears it from the cells it sees, and each
     * small sum keeps only digits some workable combination/ordering allows.
     */
    function propagate(domIn, record) {
      const dom = new Map(domIn);
      const effects = [];
      const done = new Set();
      const say = (t) => record && effects.push({ t: `→ ${t}` });
      for (let guard = 0; guard < 500; guard++) {
        let changed = false;
        for (const n of names) {
          if (dom.get(n).size !== 1 || done.has(n)) continue;
          done.add(n);
          const d = [...dom.get(n)][0];
          const hit = [];
          for (const q of ctx.peers.get(n).keys()) {
            if (!dom.get(q).has(d)) continue;
            const s = new Set(dom.get(q));
            s.delete(d);
            dom.set(q, s);
            hit.push(q);
            if (!s.size)
              return { effects, fail: `${q} would have no candidates left: ${d} was its last, and it sees ${n} (${ctx.why(q, n)})` };
          }
          if (hit.length) {
            say(`${n} is ${d}, so ${d} leaves ${andList(hit)}`);
            changed = true;
          }
        }
        if (changed) continue;
        for (const g of sumGroups) {
          if (!light.has(g)) continue;
          const a = analyzeGroup(g, dom, ctx, false);
          if (a.aborted) continue;
          if (!a.valid.length)
            return {
              effects,
              fail: `${g.name} (${g.sum}) has no workable combination left with ${g.cells.map((c) => `${c} ${fmtSet(dom.get(c))}`).join(', ')}`,
            };
          if (!a.eliminations.length) continue;
          const byCell = new Map();
          for (const e of a.eliminations) {
            if (!byCell.has(e.cell)) byCell.set(e.cell, []);
            byCell.get(e.cell).push(e.digit);
            const s = new Set(dom.get(e.cell));
            s.delete(e.digit);
            dom.set(e.cell, s);
          }
          say(
            `${g.name} (${g.sum}) can now only be ${a.valid.map((cb) => fmtCombo(cb.digits)).join(' or ')}, so ` +
              [...byCell].map(([c, ds]) => `${c} becomes ${fmtSet(dom.get(c))}`).join(', ')
          );
          changed = true;
          break;
        }
        if (!changed) break;
      }
      const fail = check(dom);
      return { dom, effects, fail };
    }

    function pickVar(dom) {
      let best = null;
      let bestKey = Infinity;
      for (const n of names) {
        const size = dom.get(n).size;
        if (size < 2) continue;
        const key = size * 2 + (inSum.has(n) ? 0 : 1);
        if (key < bestKey) {
          best = n;
          bestKey = key;
        }
      }
      return best;
    }

    /** Suppose cell=d: find a complete arrangement, or prove none exists. */
    function hypothesis(cand, cell, d, record) {
      const o = ctx.opts;
      let nodes = 0;
      let recorded = 0;
      let truncated = false;
      let aborted = false;
      let witness = null;
      const add = (list, node) => {
        if (!list || !record) return null;
        if (recorded >= o.maxTreeNodes || ctx.budget.lines <= 0) {
          truncated = true;
          return null;
        }
        recorded++;
        ctx.budget.lines--;
        list.push(node);
        return node;
      };
      const assign = (dom, v, x) => {
        const d2 = new Map(dom);
        d2.set(v, new Set([x]));
        return propagate(d2, record);
      };
      function dfs(dom, list) {
        const v = pickVar(dom);
        if (!v) {
          witness = names.map((n) => [n, [...dom.get(n)][0]]);
          return true;
        }
        for (const x of sortNum([...dom.get(v)])) {
          if (++nodes > o.jointNodeLimit) {
            aborted = true;
            return false;
          }
          const r = assign(dom, v, x);
          if (r.fail) {
            add(list, { t: `✗ try ${v} = ${x}`, c: [...r.effects, { t: `✗ ${r.fail}` }] });
            continue;
          }
          const node = add(list, { t: `try ${v} = ${x}`, c: r.effects.slice() });
          if (dfs(r.dom, node ? node.c : null)) return true;
          if (aborted) return false;
          if (node) node.t = `✗ try ${v} = ${x}: every option below fails`;
        }
        return false;
      }
      const start = assign(cand, cell, d);
      const root = { t: `Suppose ${cell} = ${d}`, c: start.effects.slice() };
      if (start.fail) {
        root.c.push({ t: `✗ ${start.fail}` });
        return { witness: null, aborted: false, tree: root };
      }
      if (record) {
        const v = pickVar(start.dom);
        if (v) root.c.push({ t: `${v} is the most restricted cell left, so try each of its candidates ${fmtSet(start.dom.get(v))}:` });
      }
      dfs(start.dom, root.c);
      if (truncated) root.c.push({ t: '… cut short (raise the line limits)' });
      return { witness, aborted, tree: root };
    }

    function countSolutions(cand) {
      let count = 0;
      let nodes = 0;
      let capped = false;
      const start = propagate(cand, false);
      if (start.fail) return { count: 0, capped: false };
      (function dfs(dom) {
        if (capped) return;
        const v = pickVar(dom);
        if (!v) {
          if (++count >= ctx.opts.countLimit) capped = true;
          return;
        }
        for (const x of dom.get(v)) {
          if (capped) return;
          if (++nodes > ctx.opts.jointNodeLimit * 10) {
            capped = true;
            return;
          }
          const d2 = new Map(dom);
          d2.set(v, new Set([x]));
          const r = propagate(d2, false);
          if (!r.fail) dfs(r.dom);
        }
      })(start.dom);
      return { count, capped };
    }

    return { hypothesis, countSolutions, inSum };
  }

  // ---------------------------------------------------------------- driver

  function analyze(input, opts) {
    const p = typeof input === 'string' ? parse(input) : input;
    const ctx = makeCtx(p, opts);
    const o = ctx.opts;
    ctx.budget.lines = o.maxReportLines;
    ctx.budget.listed = o.maxReportLines;
    const initial = new Map(p.order.map((n) => [n, new Set(p.cells.get(n).cands)]));
    const cand = cloneCands(initial);
    const steps = [];
    const sumGroups = p.groups.filter((g) => g.sum != null);
    const engine = jointEngine(ctx);
    let contradiction = null;

    const startAnalyses = sumGroups.map((g) => analyzeGroup(g, cand, ctx, true));

    const removeCand = (cell, d) => {
      cand.get(cell).delete(d);
      if (!cand.get(cell).size && !contradiction)
        contradiction = { t: `${cell} has no candidates left, so these constraints can't all be true` };
    };

    for (let round = 0; round < o.maxRounds && !contradiction; round++) {
      let progress = false;

      // 1. A cell with one candidate removes that digit from every cell it sees.
      for (const n of p.order) {
        if (cand.get(n).size !== 1) continue;
        const d = [...cand.get(n)][0];
        const hits = [...ctx.peers.get(n).keys()].filter((q) => cand.get(q).has(d));
        if (!hits.length) continue;
        steps.push({
          kind: 'single',
          title: `${n} can only be ${d}, so ${d} goes from the cells it sees`,
          elims: hits.map((q) => ({ cell: q, digit: d })),
          lines: hits.map((q) => ({ t: `remove **${d}** from ${q}: it sees ${n} (${ctx.why(q, n)})` })),
        });
        hits.forEach((q) => removeCand(q, d));
        progress = true;
        break;
      }
      if (progress) continue;

      // 2. Per sum: candidates no valid combination/ordering can use.
      for (const g of sumGroups) {
        const a = analyzeGroup(g, cand, ctx, false);
        if (!a.valid.length && !a.aborted) {
          contradiction = {
            t: `${g.name} has no workable combination left:`,
            c: a.combos.length ? a.combos.map((cb) => comboNode(cb, cand, ctx, false)) : boundsNode(a, ctx),
          };
          break;
        }
        if (!a.eliminations.length) continue;
        const lines = groupElimLines(a, cand, ctx);
        steps.push({
          kind: 'group',
          title: `${g.name} (${g.sum}: ${g.cells.join(' ')}): workable ${plural(a.valid.length, 'combination')} ${a.valid.map((cb) => fmtCombo(cb.digits)).join(', ')}`,
          group: g.name,
          lines,
          elims: a.eliminations,
        });
        a.eliminations.forEach((e) => removeCand(e.cell, e.digit));
        progress = true;
        break;
      }
      if (progress || contradiction) continue;

      // 3. Whole-puzzle: try each remaining candidate and look for a contradiction.
      if (!o.joint) break;
      const witnessed = new Set();
      const ordered = [...p.order.filter((n) => engine.inSum.has(n)), ...p.order.filter((n) => !engine.inSum.has(n))];
      outer: for (const n of ordered) {
        for (const d of sortNum([...cand.get(n)])) {
          if (witnessed.has(`${n}:${d}`)) continue;
          const h = engine.hypothesis(cand, n, d, false);
          if (h.witness) {
            for (const [c, v] of h.witness) witnessed.add(`${c}:${v}`);
            continue;
          }
          if (h.aborted) continue;
          const proof = engine.hypothesis(cand, n, d, true);
          steps.push({
            kind: 'joint',
            title: `${n} can't be ${d}: assuming it leads to a contradiction in every branch`,
            elims: [{ cell: n, digit: d }],
            lines: [{ t: `remove **${d}** from ${n}. Every branch after assuming it fails:`, c: [proof.tree] }],
          });
          removeCand(n, d);
          progress = true;
          break outer;
        }
      }
      if (!progress) break;
    }

    ctx.budget.listed = o.maxReportLines;
    const savedLines = ctx.budget.lines;
    ctx.budget.lines = 0; // final listing shows orderings, not trees
    const finalAnalyses = contradiction ? [] : sumGroups.map((g) => analyzeGroup(g, cand, ctx, true));
    ctx.budget.lines = savedLines;
    const solutions = contradiction ? { count: 0, capped: false } : engine.countSolutions(cand);
    return { puzzle: p, ctx, initial, final: cand, steps, startAnalyses, finalAnalyses, contradiction, solutions };
  }

  // ---------------------------------------------------------------- report

  function buildReport(res) {
    const { puzzle: p, ctx, initial, final, steps } = res;
    const sections = [];

    // Setup
    const setup = [];
    setup.push({
      t: 'Cells and starting candidates:',
      c: p.order.map((n) => ({ t: `${n} ${fmtSet(initial.get(n))}${p.cells.get(n).given ? '' : ' (not given, so 1-9)'}` })),
    });
    setup.push({
      t: 'Constraints:',
      c: p.groups.map((g) => ({
        t:
          g.kind === 'cage'
            ? `${g.name}: ${g.cells.join(' ')} add up to ${g.sum}, no repeats`
            : g.kind === 'sum'
              ? `${g.name}: ${g.cells.join(' ')} add up to ${g.sum}; repeats allowed except between cells that see each other`
              : `${g.name}: ${g.cells.join(' ')} all different`,
      })),
    });
    const pairs = [];
    for (let i = 0; i < p.order.length; i++)
      for (let j = i + 1; j < p.order.length; j++)
        if (ctx.sees(p.order[i], p.order[j]))
          pairs.push({ t: `${p.order[i]} – ${p.order[j]}: ${ctx.why(p.order[i], p.order[j])}` });
    setup.push({
      t: `Cells that see each other, so can't share a digit (${pairs.length} ${plural(pairs.length, 'pair')})${p.grid ? '' : '; grid rows/columns/boxes are off'}:`,
      c: pairs.length ? pairs : [{ t: 'none' }],
    });
    sections.push({ h: 'Setup', nodes: setup });

    // Starting combinations and orderings
    for (const a of res.startAnalyses) {
      const g = a.group;
      const nodes = [...boundsNode(a, ctx)];
      nodes.push({
        t: `${a.combos.length} ${plural(a.combos.length, 'combination adds', 'combinations add')} up to ${g.sum} in principle; ${a.valid.length} ${plural(a.valid.length, 'is', 'are')} workable here:`,
        c: a.combos.map((cb) => comboNode(cb, initial, ctx, true)),
      });
      if (a.valid.length) {
        if (a.must.length) nodes.push({ t: `every workable combination contains ${andList(a.must.map(String))}` });
        nodes.push({
          t: 'what each cell can be, from this constraint alone:',
          c: g.cells.map((c) => {
            const lost = sortNum([...initial.get(c)].filter((d) => !a.possible.get(c).has(d)));
            return { t: `${c} ${fmtSet(a.possible.get(c))}${lost.length ? ` (loses ${lost.join(',')})` : ''}` };
          }),
        });
      }
      sections.push({ h: `${cap(g.name)} = ${g.sum}: ${g.cells.join(' ')}`, nodes });
    }

    // Steps
    const stepNodes = steps.map((s, i) => ({
      t: `**Step ${i + 1}.** ${s.title}`,
      c: s.lines,
    }));
    if (res.contradiction) stepNodes.push({ t: `**Contradiction.** ${res.contradiction.t}`, c: res.contradiction.c });
    if (!stepNodes.length) stepNodes.push({ t: 'No candidates can be removed: every remaining candidate is part of at least one complete, valid arrangement.' });
    else if (!res.contradiction)
      stepNodes.push({ t: 'Nothing more can be removed: every remaining candidate is part of at least one complete, valid arrangement.' });
    sections.push({ h: 'Deductions, step by step', nodes: stepNodes });

    // Final
    const rows = p.order.map((n) => {
      const lost = sortNum([...initial.get(n)].filter((d) => !final.get(n).has(d)));
      return [n, fmtSet(initial.get(n)), fmtSet(final.get(n)), lost.length ? lost.join(',') : '–'];
    });
    const finalNodes = [];
    for (const a of res.finalAnalyses) {
      const g = a.group;
      const kids = a.valid.map((cb) => {
        const s = cb.search;
        const list = s.orderings.map((o) => ({ t: fmtAssign(o) }));
        if (s.listTruncated) list.push({ t: `… ${s.count - s.orderings.length} more` });
        return { t: `${fmtCombo(cb.digits)}: ${s.count}${s.aborted ? '+' : ''} ${plural(s.count, 'ordering')}`, c: list };
      });
      if (a.must.length) kids.push({ t: `must contain ${andList(a.must.map(String))}` });
      kids.push({ t: `can't contain ${a.never.length ? andList(a.never.map(String)) : '(no digit is ruled out)'}` });
      finalNodes.push({ t: `${g.name} = ${g.sum}: ${a.valid.length} workable ${plural(a.valid.length, 'combination')}`, c: kids });
    }
    if (!res.contradiction) {
      const sCount = res.solutions;
      finalNodes.push({
        t: `Complete arrangements of all ${p.order.length} cells that satisfy everything: ${sCount.count}${sCount.capped ? '+ (stopped counting)' : ''}`,
      });
    }
    sections.push({ h: 'Result', table: { head: ['Cell', 'Start', 'Now', 'Removed'], rows }, nodes: finalNodes });
    return sections;
  }

  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  
  function toMarkdown(res, title) {
    const sections = buildReport(res);
    const out = [`# ${title || 'Multi-cell combination analysis'}`, ''];
    const walk = (nodes, depth) => {
      for (const n of nodes) {
        out.push(`${'  '.repeat(depth)}- ${n.t}`);
        if (n.c && n.c.length) walk(n.c, depth + 1);
      }
    };
    for (const s of sections) {
      out.push(`## ${s.h}`, '');
      if (s.table) {
        out.push(`| ${s.table.head.join(' | ')} |`, `| ${s.table.head.map(() => '---').join(' | ')} |`);
        for (const r of s.table.rows) out.push(`| ${r.join(' | ')} |`);
        out.push('');
      }
      walk(s.nodes, 0);
      out.push('');
    }
    return out.join('\n');
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  }
  function inline(s) {
    return escapeHtml(s)
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/`(.+?)`/g, '<code>$1</code>')
      .replace(/^(✓)/, '<span class="ok">$1</span>')
      .replace(/^(✗)/, '<span class="bad">$1</span>');
  }

  /** HTML fragment: sections with collapsible trees. openDepth: levels opened by default. */
  function toHTML(res, openDepth) {
    const sections = buildReport(res);
    const od = openDepth == null ? 1 : openDepth;
    const walk = (nodes, depth) =>
      '<ul>' +
      nodes
        .map((n) =>
          n.c && n.c.length
            ? `<li><details${depth < od ? ' open' : ''}><summary>${inline(n.t)}</summary>${walk(n.c, depth + 1)}</details></li>`
            : `<li>${inline(n.t)}</li>`
        )
        .join('') +
      '</ul>';
    return sections
      .map((s) => {
        let h = `<section><h2>${inline(s.h)}</h2>`;
        if (s.table)
          h +=
            '<div class="tablewrap"><table><thead><tr>' +
            s.table.head.map((x) => `<th>${escapeHtml(x)}</th>`).join('') +
            '</tr></thead><tbody>' +
            s.table.rows.map((r) => '<tr>' + r.map((x) => `<td>${escapeHtml(x)}</td>`).join('') + '</tr>').join('') +
            '</tbody></table></div>';
        return h + walk(s.nodes, 0) + '</section>';
      })
      .join('');
  }

  function toJSON(res) {
    const sets = (m) => Object.fromEntries([...m].map(([k, v]) => [k, sortNum([...v])]));
    return {
      cells: res.puzzle.order,
      constraints: res.puzzle.groups.map((g) => ({ name: g.name, kind: g.kind, sum: g.sum, cells: g.cells })),
      initial: sets(res.initial),
      final: sets(res.final),
      contradiction: res.contradiction ? res.contradiction.t : null,
      groups: res.finalAnalyses.map((a) => ({
        name: a.group.name,
        combinations: a.combos.map((cb) => ({
          digits: cb.digits,
          ok: cb.ok,
          orderings: cb.ok ? cb.search.orderings.map((o) => Object.fromEntries(o)) : [],
          orderingCount: cb.ok ? cb.search.count : 0,
        })),
        mustContain: a.must,
        cannotContain: a.never,
      })),
      steps: res.steps.map((s) => ({ kind: s.kind, title: s.title, eliminations: s.elims.map((e) => ({ cell: e.cell, digit: e.digit })) })),
      solutions: res.solutions,
      report: buildReport(res),
    };
  }

  return {
    DIGITS,
    DEFAULTS,
    parse,
    analyze,
    buildReport,
    toMarkdown,
    toHTML,
    toJSON,
    theoreticalCombos,
    _internal: { buildPeers, makeCtx, maxIndependent, analyzeGroup, searchOrderings },
  };
});
// ENGINE-END
}
dksmEngine();
