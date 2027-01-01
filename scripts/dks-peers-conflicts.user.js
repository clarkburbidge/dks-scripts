// ==UserScript==
// @name         DKS Scripts: Peers and conflicts
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.2.3
// @description  On Daily Killer Sudoku: tint the selected cell's row, column, box and cage, and show rule breaks in your own entries in red (repeated digits, cages that add up wrong, notes that clash with a placed digit).
// @author       Clark Burbidge
// @copyright    2026, Clark Burbidge
// @license      GPL-3.0-only; https://www.gnu.org/licenses/gpl-3.0.html
// @match        https://www.dailykillersudoku.com/*
// @match        https://dailykillersudoku.com/*
// @updateURL    https://gist.github.com/clarkburbidge/97de7f9d9f777b61213378f17cf985d2/raw/dks-peers-conflicts.user.js
// @downloadURL  https://gist.github.com/clarkburbidge/97de7f9d9f777b61213378f17cf985d2/raw/dks-peers-conflicts.user.js
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==

// ============================================================================================
// WHAT THIS SCRIPT DOES
// Tints the selected cell's row, column, box and cage, and shows clashes between your own entries in
// red: a digit placed twice in a unit, a cage that can no longer add up, notes that a placed digit
// rules out, and (two settings, off to start) notes that a naked set in your own notes rules out. It never compares anything with the solution, so it can't act as a hint. Each part is a setting.
//
// WHAT IT TOUCHES (a summary for anyone checking the code before installing)
// - Network: none. It never sends or fetches anything.
// - Storage: one Tampermonkey value, 'dksm.peers', holding its on/off settings.
// - The page: a short green sign over the grid for X, one style, and classes on the grid's cells for the tints and red digits. Red note digits
//   are drawn by wrapping them in a small span after the site draws the cell; nothing is read as HTML.
//   It also uses the hidden #dksm-bus element that the DKS Scripts settings panel shares.
// - The site's code: it adds a step after two site routines (updating the controls, drawing a cell), so
//   the tints and red digits follow every tap, key, Undo or Fill. The site's routines still run first,
//   unchanged, and an error in this script can't stop them.
// - Keys: X (Laptop/Desktop, or any layout with a keyboard) removes the red note digits from the selected cells,
//   at most 9 cells at a time, and a cell left with one note gets it as its value, as one Undo step. That is the
//   only change it ever makes to your entries.
//
// HOW IT WORKS, in more detail
// ============================================================================================

// Peers: the cell under the cursor (the last one tapped) tints every cell sharing its row, column or box
// pale green, and its cage a little stronger. Selected cells keep the site's own highlight.
// Conflicts compare your entries with each other and the givens, never with the solution:
//   - a digit placed twice in a row, column, box or cage: both digits turn red;
//   - a cage whose placed digits already go over its sum, or are all filled and don't add up to it: the
//     cage gets a pale red tint (its sum is drawn on the site's canvas, so it can't be recoloured);
//   - a note that a placed digit in the same row, column, box or cage rules out: that note digit is red;
//   - (settings, off to start) a note ruled out by a naked pair, triple or quad in your notes: in a cage
//     (cageSets, also a cage noted down to one combination), or across cages in a row, column or box (houseSets).
// Everything updates whenever the site updates its controls: after every tap, key, Undo or Fill.

(function () {
  'use strict';

  // The site's own JS objects (DKS) live on the page window; Tampermonkey may sandbox `window`.
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  // Puzzle pages only. Elsewhere the script just answers the settings panel, so a new install shows there too.
  const ON_PUZZLE = /^\/(?:[mkd]\/)?puzzle\//.test(location.pathname);

  // The one storage key this script uses, and its settings when nothing is saved yet: enabled = on/off,
  // then one switch per part. A marker so site routines are never wrapped twice, the style's id, and the
  // classes this script puts on cells.
  const SETTINGS_KEY = 'dksm.peers';
  const DEFAULTS = { enabled: true, peers: true, repeats: true, cageSums: true, noteClash: true, cageSets: false, houseSets: false, zapKey: true };
  const PATCH_FLAG = '__dksmPeers';
  const STYLE_ID = 'dksm-peers-style';
  const CLASSES = ['dksm-peer', 'dksm-peer-cage', 'dksm-repeat', 'dksm-cage-bad'];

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
  // True when the script is on and this part of it is switched on.
  const on = (key) => settings.enabled !== false && !!settings[key];

  // Firefox: a function handed to the page must be exported to it, or the page can't call it.
  const forPage = (fn) => (typeof exportFunction === 'function' ? exportFunction(fn, W) : fn);

  // ---- geometry ----
  function boxOf(cell, n) {
    const rows = Math.floor(Math.sqrt(n));
    const cols = n / rows;
    return Math.floor(cell.row / rows) * 100 + Math.floor(cell.column / cols);
  }
  // True when two different cells share a row, column or box.
  const sees = (a, b, n) => a !== b && (a.row === b.row || a.column === b.column || boxOf(a, n) === boxOf(b, n)
    || (a.cage && a.cage === b.cage));

  // ---- note decoration: which note digits are red, per cell ----
  const noteClash = new Map(); // cell -> Set of note digits ruled out by a placed peer
  let decorating = false;

  // Wrap each ruled-out digit of the cell's notes in a red span (after the site has drawn the cell).
  function decorateNotes(cell) {
    const set = noteClash.get(cell);
    const el = cell.element && cell.element[0];
    if (!set || !set.size || !el) return;
    const span = el.querySelector('.pencil-marks');
    if (!span) return;
    const walker = document.createTreeWalker(span, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const text = node.nodeValue;
      if (![...text].some((ch) => set.has(Number(ch)))) continue;
      const frag = document.createDocumentFragment();
      for (const ch of text) {
        if (set.has(Number(ch))) {
          const red = document.createElement('span');
          red.className = 'dksm-note-clash';
          red.textContent = ch;
          frag.appendChild(red);
        } else {
          frag.appendChild(document.createTextNode(ch));
        }
      }
      node.parentNode.replaceChild(frag, node);
    }
  }

  // ---- the work: recompute peers and conflicts for the whole grid ----
  let lastNoteKeys = new Map(); // cell -> the clash set last drawn, so a cell is redrawn only when it changes

  // Work out again, for the whole grid, which cells are tinted and which digits are red, and update only
  // the cells that changed. Read only, apart from the cells' classes.
  function refresh() {
    const dks = W.DKS;
    const board = dks && dks.puzzle && dks.puzzle.board;
    if (!board || !board._cells) return;
    const n = board.size;
    const cells = [].concat(...board._cells);
    const add = new Map(); // cell -> Set of classes
    const mark = (cell, cls) => { if (!add.has(cell)) add.set(cell, new Set()); add.get(cell).add(cls); };

    // Peers of the cursor.
    if (on('peers')) {
      const cur = board._currentCursor;
      const selected = new Set(board.highlightedCells || []);
      if (cur && selected.size) {
        for (const c of cells) {
          if (selected.has(c) || c === cur) continue;
          if (c.cage && c.cage === cur.cage) mark(c, 'dksm-peer-cage');
          else if (c.row === cur.row || c.column === cur.column || boxOf(c, n) === boxOf(cur, n)) mark(c, 'dksm-peer');
        }
      }
    }

    // Repeated digits (placed digits and givens).
    if (on('repeats')) {
      const placed = cells.filter((c) => c.value);
      for (let i = 0; i < placed.length; i++) {
        for (let j = i + 1; j < placed.length; j++) {
          const a = placed[i];
          const b = placed[j];
          if (a.value === b.value && sees(a, b, n)) { mark(a, 'dksm-repeat'); mark(b, 'dksm-repeat'); }
        }
      }
    }

    // Cages that add up wrong.
    if (on('cageSums')) {
      for (const cage of board._cages || []) {
        if (!cage || !cage.sum || !cage.cells) continue;
        const total = cage.cells.reduce((t, c) => t + (c.value || 0), 0);
        const full = cage.cells.every((c) => c.value);
        if (total > cage.sum || (full && total !== cage.sum)) for (const c of cage.cells) mark(c, 'dksm-cage-bad');
      }
    }

    // Notes ruled out by a placed digit the cell sees.
    const nextClash = new Map();
    if (on('noteClash')) {
      const placed = cells.filter((c) => c.value);
      for (const c of cells) {
        if (c.value || !c.pencilMarks || !c.pencilMarks.length) continue;
        const set = new Set();
        for (const p of placed) if (c.pencilMarks.indexOf(p.value) !== -1 && sees(c, p, n)) set.add(p.value);
        if (set.size) nextClash.set(c, set);
      }
    }

    // Notes ruled out by a naked set in the player's own notes (Clark, Dec 26; both off to start). A set is k cells
    // (2 to 4) noted with only k digits between them, so those digits must go in those cells. "No question": only
    // cells with notes, the notes as written, nothing guessed and nothing removed.
    //   cageSets: the set lies in one cage: its digits turn red in the rest of the cage, and in the rest of any
    //             row, column or box holding the whole set. A whole cage noted down to one combination (every
    //             cell noted, the noted digits exactly one set of digits adding to its sum) counts too.
    //   houseSets: the set lies in a row, column or box across cages: its digits turn red in the rest of it.
    if (on('cageSets') || on('houseSets')) {
      const noted = (c) => !c.value && Array.isArray(c.pencilMarks) && c.pencilMarks.length > 0;
      const redden = (c, digits) => {
        if (!noted(c)) return;
        const hit = digits.filter((d) => c.pencilMarks.indexOf(d) !== -1);
        if (!hit.length) return;
        if (!nextClash.has(c)) nextClash.set(c, new Set());
        for (const d of hit) nextClash.get(c).add(d);
      };
      const lines = [];
      for (let i = 0; i < n; i++) {
        lines.push(cells.filter((c) => c.row === i), cells.filter((c) => c.column === i));
      }
      const boxes = new Map();
      for (const c of cells) { const b = boxOf(c, n); if (!boxes.has(b)) boxes.set(b, []); boxes.get(b).push(c); }
      const houses = lines.concat([...boxes.values()]);
      const union = (group) => [...new Set([].concat(...group.map((c) => c.pencilMarks)))];
      // Every set of 2 to 4 noted cells among these cells, each with at most 4 notes, holding only as many digits.
      const setsIn = (list) => {
        const pool = list.filter((c) => noted(c) && c.pencilMarks.length <= 4);
        const out = [];
        const rec = (from, group) => {
          if (group.length >= 2 && union(group).length === group.length) out.push(group);
          if (group.length === 4) return;
          for (let i = from; i < pool.length; i++) rec(i + 1, group.concat([pool[i]]));
        };
        rec(0, []);
        return out;
      };
      // A set's digits turn red in the rest of every row, column or box holding all of it.
      const outInHouses = (group, digits) => {
        for (const h of houses) if (group.every((c) => h.includes(c))) for (const c of h) if (!group.includes(c)) redden(c, digits);
      };
      if (on('cageSets')) {
        for (const cage of board._cages || []) {
          if (!cage || !cage.cells || cage.cells.length < 2) continue;
          const groups = setsIn(cage.cells);
          // The whole cage noted down to one combination (more than 4 cells, or notes the subsets miss).
          if (cage.sum && cage.cells.every((c) => c.value || noted(c))) {
            const digits = new Set();
            for (const c of cage.cells) (c.value ? [c.value] : c.pencilMarks).forEach((d) => digits.add(d));
            const total = [...digits].reduce((t, d) => t + d, 0);
            if (digits.size === cage.cells.length && total === cage.sum) groups.push(cage.cells.slice());
          }
          for (const group of groups) {
            const digits = union(group.filter((c) => !c.value)).concat(group.filter((c) => c.value).map((c) => c.value));
            for (const c of cage.cells) if (!group.includes(c)) redden(c, digits);
            outInHouses(group, digits);
          }
        }
      }
      if (on('houseSets')) {
        for (const h of houses) {
          for (const group of setsIn(h)) {
            if (group.every((c) => c.cage && c.cage === group[0].cage)) continue; // one cage: the cage switch's job
            const digits = union(group);
            for (const c of h) if (!group.includes(c)) redden(c, digits);
          }
        }
      }
    }

    // Apply classes.
    for (const c of cells) {
      const el = c.element && c.element[0];
      if (!el) continue;
      const want = add.get(c);
      for (const cls of CLASSES) el.classList.toggle(cls, !!(want && want.has(cls)));
    }
    // Redraw cells whose red notes changed (the site's render, then the decoration).
    const key = (s) => (s ? [...s].sort().join('') : '');
    const changed = cells.filter((c) => key(nextClash.get(c)) !== key(lastNoteKeys.get(c)));
    noteClash.clear();
    for (const [c, s] of nextClash) noteClash.set(c, s);
    lastNoteKeys = nextClash;
    decorating = true;
    try {
      for (const c of changed) c.render();
    } finally {
      decorating = false;
    }
  }

  // Take every tint and red digit away (used when the script or a part is switched off).
  function clearAll() {
    for (const el of document.querySelectorAll(CLASSES.map((c) => '.' + c).join(','))) el.classList.remove(...CLASSES);
    refresh(); // with the parts switched off, this also redraws notes without red
  }

  // ---- hooking in ----
  function install() {
    const dks = W.DKS;
    if (!dks || !dks.Puzzle || !dks.Cell || !dks.puzzle || !dks.puzzle.board) return false;
    const pp = dks.Puzzle.prototype;
    if (!pp.updateControlsBasedOnHighlightedCells[PATCH_FLAG]) {
      const update = pp.updateControlsBasedOnHighlightedCells;
      pp.updateControlsBasedOnHighlightedCells = forPage(function () {
        const result = update.apply(this, arguments);
        try { refresh(); } catch (e) { /* never break the site */ }
        return result;
      });
      pp.updateControlsBasedOnHighlightedCells[PATCH_FLAG] = true;
    }
    const cp = dks.Cell.prototype;
    if (!cp.render[PATCH_FLAG]) {
      const render = cp.render;
      cp.render = forPage(function () {
        const result = render.apply(this, arguments);
        try { decorateNotes(this); } catch (e) { /* ignore */ }
        return result;
      });
      cp.render[PATCH_FLAG] = true;
    }
    refresh();
    return true;
  }

  // ---- X: remove the red note digits from the selected cells (zapKey) ----
  const ZAP_MAX = 9; // at most one row's worth per press, never the whole grid
  const isTyping = (t) => !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''));
  const canPlay = (p) => !!(p && p._unpackedOkay !== false && (typeof p.isUserInteractionEnabled !== 'function' || p.isUserInteractionEnabled()));
  // The cells to act on: the selection, or the cursor cell when nothing is selected.
  function zapCells(board) {
    const sel = Array.isArray(board.highlightedCells) ? board.highlightedCells.filter(Boolean) : [];
    if (sel.length) return sel;
    const cur = board._currentCursor;
    return cur && typeof cur === 'object' && 'row' in cur ? [cur] : [];
  }
  // A cell left with one note (and no question mark) gets it as its value, as the site does when you take away a note.
  const lonely = (c) => !c.value && !c.isValueFixed && Array.isArray(c.pencilMarks) && c.pencilMarks.length === 1 && !c._addQuestionMarkToPencilMarks;
  // Returns how many cells changed, or -1 when the selection is too big.
  function zapRed() {
    const p = W.DKS && W.DKS.puzzle;
    const board = p && p.board;
    if (!board || !canPlay(p) || typeof p.addCellsToUndoList !== 'function') return 0;
    const n = board.size;
    const cells = zapCells(board);
    if (cells.length > ZAP_MAX) return -1;
    const open = (c) => !c.value && !c.isValueFixed && Array.isArray(c.pencilMarks);
    // What each cell keeps once its red notes go.
    const plan = new Map();
    for (const c of cells) {
      if (!open(c)) continue;
      const red = noteClash.get(c);
      const keep = red ? c.pencilMarks.filter((d) => !red.has(d)) : c.pencilMarks.slice();
      if (keep.length !== c.pencilMarks.length || (keep.length === 1 && !c._addQuestionMarkToPencilMarks)) plan.set(c, keep);
    }
    // Cells that would get the same value while seeing each other stay as notes (the site does the same on a
    // multi-cell entry), so one press never places a digit twice in a row, column, box or cage.
    const promote = [...plan].filter(([c, keep]) => keep.length === 1 && !c._addQuestionMarkToPencilMarks);
    const blocked = new Set();
    for (const [a, ka] of promote) for (const [b, kb] of promote) if (a !== b && ka[0] === kb[0] && sees(a, b, n)) { blocked.add(a); blocked.add(b); }
    for (const c of blocked) if (plan.get(c).length === c.pencilMarks.length) plan.delete(c); // nothing else to do there
    if (!plan.size) return 0;
    let removed = 0;
    const placedAt = [];
    for (const [c, keep] of plan) removed += c.pencilMarks.length - keep.length;
    const list = new W.Array();
    for (const c of plan.keys()) list.push(c);
    p.addCellsToUndoList(list); // one Undo step: the site records each cell as it is now
    let placed = false;
    for (const [c, keep] of plan) {
      c.pencilMarks.splice(0, c.pencilMarks.length, ...keep);
      if (keep.length === 1 && !blocked.has(c) && !c._addQuestionMarkToPencilMarks) {
        c.value = c.pencilMarks.pop();
        c._underlinePencilMarks = false;
        placed = true;
        placedAt.push(c);
      } else if (!keep.length) {
        c._underlinePencilMarks = false;
        c._addQuestionMarkToPencilMarks = false;
      }
      c.removeErrorTint();
      c.render();
    }
    p._hasChangedSinceLastSave = true;
    if (placed && typeof board.checkIfSolved === 'function') { try { board.checkIfSolved(true); } catch (e) { /* ignore */ } }
    if (typeof p.updateControlsBasedOnHighlightedCells === 'function') p.updateControlsBasedOnHighlightedCells();
    else refresh();
    // The sign: what went, or the value a cell got.
    const one = placedAt.length === 1 ? placedAt[0] : null;
    showSign('X', one ? 'R' + (one.row + 1) + 'C' + (one.column + 1) + ' = ' + one.value
      : placedAt.length ? (removed ? '\u2212' + removed + ' red, ' : '') + placedAt.length + ' values' : '\u2212' + removed + ' red');
    return plan.size;
  }
  function installZapKey() {
    window.addEventListener('keydown', (e) => {
      if (!on('zapKey') || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.repeat) return;
      if (!(e.key === 'x' || e.key === 'X' || e.code === 'KeyX')) return;
      if (isTyping(e.target) || document.querySelector('[data-dksm-pop]') || (W.DKS && W.DKS.modal && typeof W.DKS.modal.isVisible === 'function' && W.DKS.modal.isVisible())) return;
      const p = W.DKS && W.DKS.puzzle;
      if (!p || (p._isInFocus === false)) return; // only while the grid has the keyboard
      e.preventDefault();
      e.stopImmediatePropagation();
      try {
        const n = zapRed();
        if (n === -1) showSign('X', '9 cells max', true);
        else if (n === 0) showSign('X', 'no red', true);
      } catch (err) { /* never break the site */ }
    }, true);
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

  // ---- style ----
  function installStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    // Tints are inset shadows: they sit over the site's own cell background and under the digits.
    style.textContent = `
      .dksm-peer { box-shadow: inset 0 0 0 200px rgba(34,120,50,.13); }
      .dksm-peer-cage { box-shadow: inset 0 0 0 200px rgba(34,120,50,.25); }
      html.dark-mode .dksm-peer { box-shadow: inset 0 0 0 200px rgba(110,200,130,.13); }
      html.dark-mode .dksm-peer-cage { box-shadow: inset 0 0 0 200px rgba(110,200,130,.25); }
      .dksm-cage-bad { box-shadow: inset 0 0 0 200px rgba(211,47,47,.16); }
      html.dark-mode .dksm-cage-bad { box-shadow: inset 0 0 0 200px rgba(255,90,90,.20); }
      .dksm-repeat .cell-contents { color: #d32f2f !important; }
      html.dark-mode .dksm-repeat .cell-contents { color: #ff6b6b !important; }
      .dksm-note-clash { color: #d32f2f; font-weight: 700; }
      html.dark-mode .dksm-note-clash { color: #ff6b6b; }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  // ---- Tampermonkey menu: one on/off item, on puzzle pages ----
  if (ON_PUZZLE && typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('Peers and conflicts: on / off', () => {
      settings = Object.assign({}, settings, { enabled: !settings.enabled });
      saveSettings(settings);
      clearAll();
    });
  }

  // ---- DKS Scripts settings panel (scripts/dks-settings.user.js) ----
  // Scripts can't read each other's Tampermonkey storage, so they talk through the page, two ways at once:
  // attributes on a shared hidden element (#dksm-bus), which every script sees whatever sandbox it runs in,
  // and page events carrying JSON strings. This script announces itself and its settings; the settings
  // script sends back changes, which are saved here and applied at once.
  const HUB_ID = 'peers-conflicts';
  const HUB_SCHEMA = [
    { key: 'enabled', label: 'On' },
    { key: 'peers', label: 'Tint the selected cell’s row, column, box and cage' },
    { key: 'repeats', label: 'Red digits where a digit repeats' },
    { key: 'cageSums', label: 'Red tint on cages that add up wrong' },
    { key: 'noteClash', label: 'Red notes that a placed digit rules out' },
    { key: 'cageSets', label: 'Red notes that a naked set in a cage rules out' },
    { key: 'houseSets', label: 'Red notes that a naked set across cages rules out' },
    { key: 'zapKey', label: 'X removes the red notes from the selected cells' },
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
    const json = JSON.stringify({ id: HUB_ID, name: 'Peers and conflicts', version, settings: HUB_SCHEMA, values: settings });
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
    if (ON_PUZZLE) clearAll();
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
  installZapKey();
  let tries = 0;
  const wait = setInterval(() => {
    tries += 1;
    if (install() || tries > 40) clearInterval(wait);
  }, 250);
})();
