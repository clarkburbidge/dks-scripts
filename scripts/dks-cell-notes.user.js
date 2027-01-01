// ==UserScript==
// @name         DKS Scripts: Cell notes
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.6.4
// @description  On Daily Killer Sudoku: write a note about any group of cells ("R4C3, R5C3: outies of rows 1-3"), marked on the grid with a coloured letter, and optionally save the Calculator with it. Notes are kept per puzzle in this browser, with export and import.
// @author       Clark Burbidge
// @copyright    2026, Clark Burbidge
// @license      GPL-3.0-only; https://www.gnu.org/licenses/gpl-3.0.html
// @match        https://www.dailykillersudoku.com/*
// @match        https://dailykillersudoku.com/*
// @updateURL    https://gist.github.com/clarkburbidge/15208ae2d3c1bc8eeb9ec2ea8b5f489d/raw/dks-cell-notes.user.js
// @downloadURL  https://gist.github.com/clarkburbidge/15208ae2d3c1bc8eeb9ec2ea8b5f489d/raw/dks-cell-notes.user.js
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==

// ============================================================================================
// WHAT THIS SCRIPT DOES
// Write a note about any group of cells, marked on the grid with a coloured letter, and keep the
// Calculator's settings with it. Notes are kept for each puzzle, and Export and Import move them to
// another browser.
//
// WHAT IT TOUCHES (a summary for anyone checking the code before installing)
// - Network: none. It never sends or fetches anything.
// - Storage: Tampermonkey values only: 'dksm.notes.settings' (its settings), 'dksm.notes.index' (a list
//   of the puzzles that have notes: how many, when last opened, whether solved) and one value per puzzle,
//   'dksm.notes.p.<puzzle number>', holding that puzzle's notes. It keeps up to 200 puzzles by default
//   and asks before removing the oldest (a setting).
// - Files: Export saves a .json file of your notes to your device; Import reads only a file you choose.
// - The page: the letters on the grid, the Notes panel and tab, the Notes button, a short green sign or message, a
//   see-through peek at a cell's notes (the mouse resting on its letters, or its cells selected on
//   Touchscreen; it never takes a tap), and one style. To show the peek it follows the mouse over the grid;
//   nothing is recorded. Note text is always shown as plain text, never read as HTML. It also uses the hidden #dksm-bus
//   element that the DKS Scripts settings panel shares.
// - Keys: on Laptop/Desktop it listens for N (never while you type in a box). While its panel or the
//   long-press Notes tab is open it also listens for that pop-up's own keys (arrows, Enter, Esc, each button's
//   underlined letter, Ctrl+Enter to save, Alt plus 1 to 6 for the starters). No key is recorded.
// - The site's code: it adds a step after a few site routines (drawing a cell, drawing Combinations,
//   updating the controls, the timer, a solved puzzle, Start Again) to draw the letters, keep the panel
//   up to date, and clear the puzzle's notes on Start Again. The site's routines still run first,
//   unchanged. It reads the Calculator, and sets it back only when you ask a note to restore it.
// - It never changes your digits or pencil marks.
//
// HOW IT WORKS, in more detail
// ============================================================================================

// Notes on groups of cells, for remembering how you got somewhere.
//   New note: select any cells, then the Notes button (Touchscreen: right end of the timer row in the Menu tab, or
//             the Notes tab in the Long-press menu; Laptop/Desktop: the Notes panel under the Calculator, or N).
//             It starts as "R4C3, R5C3: "; everything after its letter is yours to change. "Start with" buttons
//             swap that first line for a starter: A, B: / A + B = / A - B = / A = B + / A = B - / A = B, with the
//             cells in the order you selected them (the sign goes between each cell after the first). The order
//             strip below shows the cells as buttons: drag one onto another, or tap one then the other, to swap them.
//             In the long-press menu's Notes tab, a second Save sits beside the close, above the on-screen keyboard.
//   View:     the same button or key, when every selected cell is in one note (one cell of B, or several of
//             B's cells), opens B instead of starting a new note. Cells from two notes, or noted and plain
//             cells together, start a new note. No selection: the list.
//   Marks:    each note has a letter (A-Z without I and O, then AA, AB...) in one of six colours, drawn in the
//             middle of the top edge of its cells (up to 3; more show 2 and a +), in the same spot in every cell unless a cage sum is really under them, leaving the corners to Corner marks. Letters are never reused in a puzzle, so "see C" stays true.
//   List:     an accordion, one note open at a time; the open note's cells get a light tint in its colour.
//             Tapping a cell that has notes offers "2 notes" (Touchscreen) or lists them first (Laptop/Desktop).
//   Calculator: a note can keep the Calculator's size, sum and faded combinations, and put them back later.
//   Storage:  per puzzle in this browser (Tampermonkey storage), for up to 200 puzzles by default. A new
//             puzzle over the limit removes the notes of the puzzle opened longest ago: it asks first (with an
//             Export button) unless "Remove the oldest notes without asking" is on. Start Again wipes the
//             puzzle's notes. Export all / Import move notes between browsers.

(function () {
  'use strict';

  // The site's own JS objects (DKS) live on the page window; Tampermonkey may sandbox `window`.
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  // Puzzle pages only. Elsewhere the script just answers the settings panel, so a new install shows there too.
  const ON_PUZZLE = /^\/(?:[mkd]\/)?puzzle\//.test(location.pathname);

  // The storage keys this script uses (settings, the puzzle list, and the start of each puzzle's key), its
  // settings when nothing is saved yet (enabled = on/off, marks = letters on the grid, quietRemoval = remove
  // the oldest without asking, limit = puzzles kept), the limits on offer, and the export file's format name.
  const SETTINGS_KEY = 'dksm.notes.settings';
  const INDEX_KEY = 'dksm.notes.index';
  const PUZZLE_KEY = 'dksm.notes.p.';
  const DEFAULTS = { enabled: true, marks: true, quietRemoval: false, limit: 200, hoverPeek: true, touchPeek: true };
  const LIMITS = [50, 100, 200, 500, 1000];
  const EXPORT_FORMAT = 'dks-scripts-notes';
  const PATCH_FLAG = '__dksmNotes';
  const STYLE_ID = 'dksm-notes-style';
  const PANEL_ID = 'dksm-notes';
  const PILL_ID = 'dksm-notes-pill';
  const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O
  // Light mode / dark mode. Chosen for contrast on plain, selected and tinted cells, and to differ from the
  // site's colours and the other scripts' (green, navy, pink, magenta, blue, orange, red).
  // In the order notes take them (Clark, Dec 26): each next note jumps to the most different colour, so notes
  // side by side stand apart by colour as well as letter: teal, brown, blue, amber, purple, olive.
  const COLOURS = [['#005f56', '#4dd0c4'], ['#6d4c41', '#d2b49c'], ['#005a80', '#6fd3ff'],
    ['#6e5200', '#ffd54f'], ['#6a1b9a', '#c9a0ff'], ['#525c00', '#cddc39']];

  // ---- storage (Tampermonkey; falls back to nothing saved) ----
  const get = (k, d) => { try { return typeof GM_getValue === 'function' ? GM_getValue(k, d) : d; } catch (e) { return d; } };
  // Save a value; remove a value.
  const set = (k, v) => { try { if (typeof GM_setValue === 'function') GM_setValue(k, v); } catch (e) { /* ignore */ } };
  const del = (k) => { try { if (typeof GM_deleteValue === 'function') GM_deleteValue(k); else set(k, null); } catch (e) { /* ignore */ } };

  let settings = Object.assign({}, DEFAULTS, get(SETTINGS_KEY, {}) || {});
  // Save the settings, and whether the script is on.
  const saveSettings = () => set(SETTINGS_KEY, settings);
  const on = () => settings.enabled !== false;

  // index: puzzle id -> { count, opened (ms), solved }
  const loadIndex = () => Object.assign({}, get(INDEX_KEY, {}) || {});
  // Save the list of puzzles with notes.
  const saveIndex = (ix) => set(INDEX_KEY, ix);
  // puzzle data: { next, last, notes: [{ id, text, cells: [[r, c]], calc, created, updated }] }
  const loadPuzzle = (pid) => {
    const p = get(PUZZLE_KEY + pid, null);
    return p && Array.isArray(p.notes) ? p : { next: 0, last: null, notes: [] };
  };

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

  // ---- names ----
  const letter = (i) => (i < LETTERS.length ? LETTERS[i] : LETTERS[Math.floor(i / LETTERS.length) - 1] + LETTERS[i % LETTERS.length]);
  // The site's dark mode, and note number i's colour in the current mode.
  const dark = () => document.documentElement.classList.contains('dark-mode');
  const colour = (i) => COLOURS[i % COLOURS.length][dark() ? 1 : 0];
  // Standard notation, by row: R1C123, R4C3.
  function cellsLabel(cells) {
    const rows = new Map();
    for (const [r, c] of cells.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
      if (!rows.has(r)) rows.set(r, []);
      rows.get(r).push(c + 1);
    }
    return [...rows].map(([r, cs]) => 'R' + (r + 1) + 'C' + cs.join('')).join(', ');
  }
  // Note starters (Clark's templates): a tap puts the selected cells, in the order they were selected, into the
  // note's first line. Every starter but the first puts its sign between each cell after the first:
  // [name, sign after the first cell, sign between the others, sign at the end]. The first, A, B:, is the usual start.
  const STARTERS = [
    ['A, B:'],
    ['A + B =', ' + ', ' + ', ' = '],
    ['A \u2212 B =', ' - ', ' - ', ' = '],
    ['A = B +', ' = ', ' + ', ' + '],
    ['A = B \u2212', ' = ', ' - ', ' - '],
    ['A = B', ' = ', ' = ', ''],
  ];
  const starterText = (st, l) => l[0] + l.slice(1).map((x, k) => (k ? st[2] : st[1]) + x).join('') + st[3];
  // The "Start with" row of starter buttons for a new note on these cells. A tap swaps the note's first line for
  // the starter (the rest is kept) and puts the cursor at its end. Below it, the order strip shows the starter
  // with each cell as a button: drag a cell onto another, or tap one and then the other, to swap them; the signs
  // stay put and the first line follows. changed(text) passes the new text on.
  function starterRow(pairs, ta, changed, btnClass) {
    const wrap = el('div', 'dksm-gn-starters');
    wrap.appendChild(el('div', 'dksm-gn-starters-label', 'Start with'));
    const row = el('div', 'dksm-gn-starters-row');
    const labels = pairs.map(([r, c]) => 'R' + (r + 1) + 'C' + (c + 1));
    let order = labels.map((x, k) => k);
    let cur = 0;
    let picked = -1;
    const help = el('div', 'dksm-gn-starters-label dksm-gn-order-help', 'Drag a cell, or tap two, to swap them');
    const strip = el('div', 'dksm-gn-order');
    help.style.display = strip.style.display = 'none';
    const first = () => (cur ? starterText(STARTERS[cur], order.map((k) => labels[k])) : cellsLabel(pairs) + ': ');
    const write = (focus) => {
      const f = first();
      const nl = ta.value.indexOf('\n');
      ta.value = f + (nl === -1 ? '' : ta.value.slice(nl));
      changed(ta.value);
      if (focus) {
        ta.focus();
        try { ta.setSelectionRange(f.length, f.length); } catch (err) { /* some inputs refuse */ }
      }
    };
    const swap = (a, b) => {
      if (a === b || a < 0 || b < 0) return;
      [order[a], order[b]] = [order[b], order[a]];
      picked = -1;
      write(false);
      drawStrip();
    };
    function drawStrip() {
      strip.textContent = '';
      const show = cur > 0 && labels.length > 1;
      help.style.display = strip.style.display = show ? '' : 'none';
      if (!show) return;
      const st = STARTERS[cur];
      order.forEach((k, pos) => {
        if (pos) strip.appendChild(el('span', 'dksm-gn-sign', (pos > 1 ? st[2] : st[1]).trim()));
        const c = el('button', 'dksm-gn-cellchip' + (pos === picked ? ' dksm-on' : ''), labels[k]);
        c.type = 'button';
        c.setAttribute('data-pos', String(pos));
        let start = null;
        let moved = false;
        c.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          start = { x: e.clientX, y: e.clientY };
          moved = false;
          try { c.setPointerCapture(e.pointerId); } catch (err) { /* not offered */ }
        });
        c.addEventListener('pointermove', (e) => {
          if (!start) return;
          const dx = e.clientX - start.x;
          const dy = e.clientY - start.y;
          if (!moved && Math.hypot(dx, dy) < 6) return;
          moved = true;
          c.classList.add('dksm-gn-dragging');
          c.style.transform = `translate(${dx}px, ${dy}px)`;
        });
        const end = (e, cancel) => {
          if (!start) return;
          start = null;
          e.stopPropagation();
          c.classList.remove('dksm-gn-dragging');
          c.style.transform = '';
          if (cancel) return;
          if (moved) {
            c.style.visibility = 'hidden';
            const hit = document.elementFromPoint(e.clientX, e.clientY);
            c.style.visibility = '';
            const t = hit && hit.closest && hit.closest('.dksm-gn-cellchip');
            if (t && strip.contains(t)) swap(pos, Number(t.getAttribute('data-pos')));
          } else if (picked === -1) { picked = pos; drawStrip(); } else if (picked === pos) { picked = -1; drawStrip(); } else swap(picked, pos);
        };
        c.addEventListener('pointerup', (e) => end(e, false));
        c.addEventListener('pointercancel', (e) => end(e, true));
        c.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
        // Keyboard: Tab to a cell, then the left or right arrow moves it.
        c.addEventListener('keydown', (e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          e.preventDefault();
          e.stopPropagation();
          const to = pos + (e.key === 'ArrowLeft' ? -1 : 1);
          if (to < 0 || to >= order.length) return;
          swap(pos, to);
          const again = strip.querySelector('[data-pos="' + to + '"]');
          if (again) again.focus();
        });
        strip.appendChild(c);
      });
      if (st[3].trim()) strip.appendChild(el('span', 'dksm-gn-sign', st[3].trim()));
    }
    STARTERS.forEach((st, i) => {
      const b = el('button', 'dksm-gn-starter' + (btnClass ? ' ' + btnClass : ''), st[0]);
      b.type = 'button';
      b.setAttribute('data-starter', String(i));
      b.disabled = !pairs.length || (i > 0 && pairs.length < 2);
      b.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (b.disabled) return;
        cur = i;
        picked = -1;
        row.querySelectorAll('.dksm-gn-starter').forEach((x) => x.classList.toggle('dksm-on', x === b));
        write(true);
        drawStrip();
      });
      row.appendChild(b);
    });
    wrap.appendChild(row);
    wrap.appendChild(help);
    wrap.appendChild(strip);
    // Alt plus 1 to 6 while writing: that starter.
    ta.addEventListener('keydown', (e) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || !/^Digit[1-9]$/.test(e.code || '')) return;
      const b = row.querySelector('[data-starter="' + (Number(e.code.slice(5)) - 1) + '"]');
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      if (!b.disabled) b.click();
    });
    return wrap;
  }
  // A note's first line with text, for its title in the list.
  const firstLine = (t) => (String(t || '').split('\n').find((l) => l.trim()) || '').trim();

  // ---- the page ----
  const puzzle = () => (W.DKS && W.DKS.puzzle) || null;
  const board = () => { const p = puzzle(); return p && p.board; };
  // Read-only helpers: this puzzle's number, the Touchscreen layout, the selected cells, the cursor cell, a cell's row and column.
  const pid = () => { try { return String(puzzle().id()); } catch (e) { return null; } };
  const touch = () => document.documentElement.classList.contains('touchscreen-layout');
  const selection = () => { const b = board(); return b && b.highlightedCells ? b.highlightedCells.slice() : []; };
  const cursor = () => { const b = board(); return b && (b._currentCursor || (b.highlightedCells || [])[0]) || null; };
  const rc = (cell) => [cell.row, cell.column];

  // ---- state for this page ----
  let data = { next: 0, last: null, notes: [] };
  let openId = null; // the note open in the list
  let editing = null; // { id (or null for new), cells, text, keepCalc }
  let confirmRemove = null; // { victim, then }
  let status = '';
  let panelOpen = false; // touch layouts: the list covers the controls
  let view = 'list'; // 'list' (this puzzle's notes) or 'storage' (every puzzle's)
  let filter = 'all'; // storage view: all | solved | open
  let confirmDel = null; // storage view: a puzzle id, or 'solved', waiting for a second press
  let confirmNote = null; // the list: a note's id, waiting for "Yes, delete"
  const drafts = {}; // half-written new notes, by their cells: kept for the next N on those cells
  let store = null; // storage view: what is saved, read when the view opens
  let loadMs = null; // how long this puzzle's notes took to load
  // True once this puzzle is solved.
  const solvedNow = () => !!(puzzle() && puzzle().hasBeenSolved);

  // Save this puzzle's notes and update the puzzle list (a puzzle with no notes left is removed from both).
  function persist() {
    const id = pid();
    if (!id) return;
    const ix = loadIndex();
    if (data.notes.length) {
      set(PUZZLE_KEY + id, data);
      ix[id] = { count: data.notes.length, opened: Date.now(), solved: solvedNow() };
    } else {
      del(PUZZLE_KEY + id);
      delete ix[id];
    }
    saveIndex(ix);
    store = null;
  }

  // ---- marks on the grid ----
  function notesAt(cell) {
    return data.notes.filter((n) => n.cells.some(([r, c]) => r === cell.row && c === cell.column));
  }
  // The cells that show a cage sum, with how far across the cell the sum reaches (0 to 1), worked out once.
  // A cage with no known sum (some puzzle types hide them) draws nothing there, so it is left out.
  let sums = null, sumCtx = null;
  function sumCells() {
    if (!sums) {
      sums = new Map();
      const b = W.DKS && W.DKS.puzzle && W.DKS.puzzle.board;
      const K = (W.DKS && W.DKS.Constants) || {};
      const cellSize = b && b.size && K.PUZZLE_BOARD_SIZE ? K.PUZZLE_BOARD_SIZE / b.size : 0;
      for (const cage of (b && b._cages) || []) {
        if (!cage || !cage._cellThatWouldHoldSum) continue;
        if (typeof cage.hasKnownSum === 'function' ? !cage.hasKnownSum() : !cage.sum) continue;
        // The site draws the sum at the cage margin in sans-serif, as tall as PUZZLE_CAGE_SUM_HEIGHT (10-19 one
        // unit further left): measure the same text to see how far it reaches.
        let reach = 0.35;
        if (cellSize && K.PUZZLE_CAGE_SUM_HEIGHT) {
          if (!sumCtx) sumCtx = document.createElement('canvas').getContext('2d');
          sumCtx.font = Math.floor(K.PUZZLE_CAGE_SUM_HEIGHT) + 'px sans-serif';
          const w = sumCtx.measureText(String(cage.sum)).width;
          reach = ((K.PUZZLE_CAGE_MARGIN || 0) + w - (cage.sum >= 10 && cage.sum <= 19 ? 1 : 0)) / cellSize;
        }
        sums.set(cage._cellThatWouldHoldSum, reach);
      }
      // A cage with no sum may have a clue there (Cage clues script): it says how far it reaches.
      try {
        const hk = W.__dksmCageClues;
        if (hk && typeof hk.clueAt === 'function') {
          for (const cage of (b && b._cages) || []) {
            const h = cage && cage._cellThatWouldHoldSum;
            const c = h ? hk.clueAt(h) : null;
            if (c && c.reach > 0) sums.set(h, Math.max(sums.get(h) || 0, c.reach));
          }
        }
      } catch (e) { /* no clues */ }
    }
    return sums;
  }
  // Clues change: work the spots out again and draw the letters again.
  document.addEventListener('dksm:cage-clues', () => { sums = null; try { decorateAll(); } catch (e) { /* ignore */ } });
  // Draw the letters of a cell's notes in the middle of its top edge (the corners are Corner marks'), after the
  // site draws the cell. Up to 3 letters; more show the first 2 and a +. They move right of a cage sum only when
  // the sum would be under them.
  function decorate(cell) {
    const el = cell && cell.element && cell.element[0];
    if (!el) return;
    for (const old of el.querySelectorAll(':scope > .dksm-gn-marks, :scope > .dksm-gn-tint')) old.remove();
    if (!on()) return;
    const here = notesAt(cell);
    const open = openId != null && here.find((n) => n.id === openId);
    if (open) {
      const tint = document.createElement('div');
      tint.className = 'dksm-gn-tint';
      tint.style.background = colour(open.id);
      el.appendChild(tint);
    }
    if (!settings.marks || !here.length) return;
    const box = document.createElement('div');
    box.className = 'dksm-gn-marks';
    // The letters sit in the same spot in every cell. Only where a cage sum, a clue or a corner mark would really
    // be under them do they move, and then just far enough (see place).
    let reach = 0;
    try { reach = sumCells().get(cell) || 0; } catch (e) { /* ignore */ }
    const fill = (room) => {
      box.textContent = '';
      const show = here.length > room ? here.slice(0, Math.max(1, room - 1)) : here;
      for (const n of show) {
        const s = document.createElement('span');
        s.textContent = letter(n.id);
        s.style.color = colour(n.id);
        box.appendChild(s);
      }
      if (here.length > show.length) {
        const s = document.createElement('span');
        s.className = 'dksm-gn-more';
        s.textContent = '+';
        box.appendChild(s);
      }
    };
    fill(3);
    el.appendChild(box);
    place(el, box, fill, reach);
  }
  // Move the letters clear of what shares the top edge: the sum or clue on their left, and Corner marks' digits on
  // either side. They stay in the middle when nothing is under them. Else, in this order: the same letters moved as
  // little as possible; one under the other; fewer of them; and last, smaller.
  function place(el, box, fill, reach) {
    const wide = el.getBoundingClientRect().width;
    if (!wide) { if (reach) { box.classList.add('dksm-gn-by-sum'); fill(1); } return; } // can't measure: a safe spot
    const scale = el.offsetWidth ? wide / el.offsetWidth : 1; // Mag's close-up is a zoomed cell
    const cw = wide / scale;
    // An element's sides and height within the cell, in the cell's own pixels.
    const sides = (x) => {
      const o = el.getBoundingClientRect(), q = x.getBoundingClientRect();
      return { l: (q.left - o.left) / scale, r: (q.right - o.left) / scale, t: (q.top - o.top) / scale, b: (q.bottom - o.top) / scale };
    };
    const marks = Array.from(el.querySelectorAll(':scope > .dksm-cm')).map(sides);
    // The letters' own sides (the box is wider than they are), and the free space beside them.
    const extent = () => {
      const all = Array.from(box.children).map(sides);
      return { l: Math.min(...all.map((x) => x.l)), r: Math.max(...all.map((x) => x.r)), t: all[0].t, b: all[all.length - 1].b };
    };
    const free = (e) => {
      let l = reach * cw, r = cw;
      for (const m of marks) {
        if (m.b <= e.t + 0.5 || m.t >= e.b - 0.5) continue; // above or below the letters
        if ((m.l + m.r) / 2 < cw / 2) l = Math.max(l, m.r); else r = Math.min(r, m.l);
      }
      return { l, r };
    };
    // True when the letters are clear, after moving them if need be.
    const settle = (gap) => {
      const e = extent(), f = free(e);
      if (e.l >= f.l + gap - 0.05 && e.r <= f.r - gap + 0.05) return true;
      if (e.r - e.l > f.r - f.l - 2 * gap + 0.05) return false;
      const by = e.l < f.l + gap ? f.l + gap - e.l : f.r - gap - e.r;
      box.style.marginLeft = by + 'px';
      return true;
    };
    if (settle(1)) return;
    box.classList.add('dksm-gn-stack');
    for (const room of [3, 2, 1]) {
      fill(room);
      if (settle(1) || settle(0.3)) return;
    }
    const e = extent(), f = free(e);
    const size = parseFloat(getComputedStyle(box).fontSize) || 10;
    box.style.fontSize = Math.max(6, Math.floor(size * (f.r - f.l - 0.8) / (e.r - e.l) * 10) / 10) + 'px';
    if (!settle(0.3)) { // no room at all: start right of what is on the left
      const now = extent();
      box.style.marginLeft = (parseFloat(box.style.marginLeft) || 0) + free(now).l - now.l + 'px';
    }
  }
  // Corner marks come and go without the site drawing the cell: find the letters' spot again in those cells.
  function watchCorners() {
    const b = board();
    const root = b && b._element && b._element[0];
    if (!root) return;
    const isMark = (x) => x.nodeType === 1 && x.classList.contains('dksm-cm');
    new MutationObserver((records) => {
      const els = new Set();
      for (const rec of records) if ([...rec.addedNodes, ...rec.removedNodes].some(isMark)) els.add(rec.target);
      if (!els.size) return;
      for (const row of b._cells) for (const cell of row) if (cell.element && els.has(cell.element[0])) { try { decorate(cell); } catch (e) { /* ignore */ } }
    }).observe(root, { childList: true, subtree: true });
  }
  // Draw the letters on every cell again.
  function decorateAll() {
    const b = board();
    if (!b || !b._cells) return;
    for (const row of b._cells) for (const cell of row) decorate(cell);
  }

  // ---- the Calculator ----
  function readCalc() {
    const p = puzzle();
    const calc = p && p._calculator;
    if (!calc || !(calc._size > 0) || !(calc._sum > 0)) return null;
    const list = calc._combinations && calc._combinations._combinations;
    const combos = (list && list.combinations) || [];
    return { size: calc._size, sum: calc._sum, faded: combos.filter((c) => c.isEnabled === false).map((c) => c.values.join('')) };
  }
  // The Calculator as a note shows it: size, sum and how many combinations are faded.
  const calcText = (s) => `size ${s.size}, sum ${s.sum}` + (s.faded.length ? `, ${s.faded.length} faded` : '');
  // Put the Calculator back the way a note kept it (only when you ask).
  function restoreCalc(snap) {
    const p = puzzle();
    const calc = p && p._calculator;
    if (!calc || !snap || typeof calc._onSizeChanged !== 'function') return false;
    const tab = document.getElementById('puzzleCalculator');
    const header = tab && tab.querySelector(':scope > header');
    if (touch() && header && W.DKS.idOfTabInFocus !== 'puzzleCalculator') header.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    for (const [input, value, change] of [[calc._sizeInput, snap.size, '_onSizeChanged'], [calc._sumInput, snap.sum, '_onSumChanged']]) {
      if (input && input[0]) { input.val(String(value)); input[0].prevValue = value; input.css && input.css('color', ''); }
      calc[change](value);
    }
    const list = calc._combinations;
    const combos = list && list._combinations && list._combinations.combinations;
    if (combos) {
      for (const c of combos) c.isEnabled = snap.faded.indexOf(c.values.join('')) === -1;
      list._render();
    }
    return true;
  }

  // ---- notes ----
  function startNew(cells) {
    if (!cells.length) { status = 'Select the cells first.'; render(); return; }
    const pairs = cells.map(rc);
    const draft = drafts[JSON.stringify(pairs)];
    editing = { id: null, cells: pairs, text: draft || (cellsLabel(pairs) + ': '), keepCalc: !!readCalc() };
    openId = null;
    status = '';
    view = 'list';
    confirmDel = null;
    showPanel();
  }
  // Save the note being written or changed, with the Calculator too if asked.
  function saveEdit(text, keepCalc) {
    const now = Date.now();
    if (editing.id == null) {
      const add = () => {
        delete drafts[JSON.stringify(editing.cells)];
        const n = { id: data.next, text, cells: editing.cells, calc: keepCalc ? readCalc() : null, created: now, updated: now };
        data.next += 1;
        data.notes.push(n);
        openId = n.id;
        data.last = n.id;
        editing = null;
        persist();
        decorateAll();
        render();
        showSign('@pencil', 'Note saved');
      };
      if (!data.notes.length && !roomFor(pid(), add)) return; // asks first; add runs after
      add();
    } else {
      const n = data.notes.find((x) => x.id === editing.id);
      if (n) {
        n.text = text;
        if (keepCalc) n.calc = readCalc() || n.calc;
        else n.calc = null;
        n.updated = now;
        showSign(letter(n.id), 'Note saved');
      }
      editing = null;
      persist();
      render();
    }
  }
  // Delete one note (its letter is not used again in this puzzle).
  function deleteNote(id) {
    data.notes = data.notes.filter((n) => n.id !== id);
    if (openId === id) openId = null;
    persist();
    decorateAll();
    status = `Note ${letter(id)} deleted.`;
    render();
    showSign(letter(id), 'Note deleted');
  }
  // Give a note the cells that are selected now.
  function useSelection(id) {
    const n = data.notes.find((x) => x.id === id);
    const cells = selection();
    if (!n || !cells.length) { status = 'Select the cells first.'; render(); return; }
    n.cells = cells.map(rc);
    n.updated = Date.now();
    persist();
    decorateAll();
    status = `Note ${letter(id)} now covers ${cellsLabel(n.cells)}.`;
    render();
  }
  // Select a note's cells on the grid.
  function selectCells(id) {
    const n = data.notes.find((x) => x.id === id);
    const b = board();
    if (!n || !b || (puzzle() && puzzle().hasBeenSolved)) return;
    const cells = n.cells.map(([r, c]) => b._cells[r] && b._cells[r][c]).filter(Boolean);
    if (!cells.length) return;
    b._removeHighlightFromHighlightedCells();
    b._currentCursor = cells[0];
    b.highlightedCells = cells;
    b._drawHighlightedCells();
    if (typeof puzzle().focus === 'function') puzzle().focus();
  }
  // Open or close a note in the list.
  function toggleOpen(id) {
    openId = openId === id ? null : id;
    if (openId != null) { data.last = openId; persist(); }
    editing = null;
    decorateAll();
    render();
  }

  // ---- the limit: room for one more puzzle? ----
  // Returns true if there is room now; otherwise asks (or, quietly, makes room) and calls then() itself.
  function roomFor(id, then) {
    const ix = loadIndex();
    if (ix[id]) return true;
    const others = Object.keys(ix).filter((k) => k !== id);
    const limit = LIMITS.indexOf(settings.limit) !== -1 ? settings.limit : DEFAULTS.limit;
    if (others.length < limit) return true;
    const victim = others.sort((a, b) => (ix[a].opened || 0) - (ix[b].opened || 0))[0];
    if (settings.quietRemoval) {
      removePuzzle(victim);
      flash(`Notes for puzzle ${victim} removed (limit ${limit}).`);
      return true;
    }
    confirmRemove = { victim, opened: ix[victim].opened, count: ix[victim].count, limit, then };
    render();
    return false;
  }
  // Remove every note of one puzzle, to make room under the limit.
  function removePuzzle(id) {
    const ix = loadIndex();
    delete ix[id];
    saveIndex(ix);
    del(PUZZLE_KEY + id);
    store = null;
    if (id === pid()) {
      data = { next: 0, last: null, notes: [] };
      openId = null;
      editing = null;
      decorateAll();
      updateButtons();
    }
  }

  // ---- export / import ----
  // only: a puzzle id, a list of them, or nothing for every puzzle.
  function exportNotes(only, name) {
    const ix = loadIndex();
    if (pid() && data.notes.length) ix[pid()] = ix[pid()] || { count: data.notes.length, opened: Date.now() };
    const puzzles = {};
    const ids = only == null ? Object.keys(ix) : [].concat(only);
    for (const id of ids) {
      const p = id === pid() ? data : loadPuzzle(id);
      if (p.notes.length) puzzles[id] = Object.assign({ opened: ix[id] && ix[id].opened, solved: !!(ix[id] && ix[id].solved) }, p);
    }
    const out = { format: EXPORT_FORMAT, version: 1, exported: new Date().toISOString(), puzzles };
    const blob = new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name || (ids.length === 1 && only != null ? `dks-notes-puzzle-${ids[0]}.json` : 'dks-scripts-notes.json');
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    const n = Object.values(puzzles).reduce((t, p) => t + p.notes.length, 0);
    status = `Exported ${n} note${n === 1 ? '' : 's'} for ${plural(Object.keys(puzzles).length, 'puzzle')} to ${a.download}.`;
    render();
    return n;
  }
  // "1 note", "2 notes".
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  // Merge: notes are matched by letter; the more recently changed copy wins.
  function importNotes(text) {
    let src = null;
    try { src = JSON.parse(text); } catch (e) { /* below */ }
    if (!src || src.format !== EXPORT_FORMAT || !src.puzzles || typeof src.puzzles !== 'object') {
      status = 'That file is not a DKS Scripts notes export.';
      render();
      return;
    }
    const ix = loadIndex();
    let added = 0;
    let puzzles = 0;
    for (const [id, inc] of Object.entries(src.puzzles)) {
      if (!inc || !Array.isArray(inc.notes) || !/^\d+$/.test(id)) continue;
      const cur = id === pid() ? data : loadPuzzle(id);
      for (const n of inc.notes) {
        if (!n || typeof n.id !== 'number' || !Array.isArray(n.cells)) continue;
        const clean = { id: n.id, text: String(n.text || ''), cells: n.cells.filter((x) => Array.isArray(x) && x.length === 2).map(([r, c]) => [Number(r), Number(c)]),
          calc: n.calc && n.calc.size ? { size: Number(n.calc.size), sum: Number(n.calc.sum), faded: (n.calc.faded || []).map(String) } : null,
          created: Number(n.created) || Date.now(), updated: Number(n.updated) || Date.now() };
        const mine = cur.notes.find((x) => x.id === clean.id);
        if (!mine) { cur.notes.push(clean); added += 1; } else if (clean.updated > mine.updated) { Object.assign(mine, clean); added += 1; }
      }
      cur.notes.sort((a, b) => a.id - b.id);
      cur.next = Math.max(cur.next || 0, Number(inc.next) || 0, ...cur.notes.map((x) => x.id + 1));
      if (!cur.notes.length) continue;
      puzzles += 1;
      if (id === pid()) data = cur;
      set(PUZZLE_KEY + id, cur);
      const old = ix[id] || {};
      ix[id] = { count: cur.notes.length, opened: Math.max(old.opened || 0, Number(inc.opened) || 0), solved: !!(old.solved || inc.solved) };
    }
    saveIndex(ix);
    store = null;
    decorateAll();
    updateButtons();
    status = `Imported ${added} note${added === 1 ? '' : 's'} for ${puzzles} puzzle${puzzles === 1 ? '' : 's'}.`;
    render();
  }
  // Ask you to choose a notes file, then import it. Only the file you choose is read.
  function pickImport() {
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = '.json,application/json';
    file.style.display = 'none';
    file.addEventListener('change', () => {
      const f = file.files && file.files[0];
      file.remove();
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => importNotes(String(reader.result || ''));
      reader.readAsText(f);
    });
    document.body.appendChild(file);
    file.click();
  }

  // ---- a short message ----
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
  function flash(text) {
    const old = document.getElementById('dksm-notes-flash');
    if (old) old.remove();
    const el = document.createElement('div');
    el.id = 'dksm-notes-flash';
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  // ---- the list ----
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
    b.dataset.fk = cls.split(' ')[0] + (key ? '' : '');
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); onClick(); });
    return b;
  }
  // Each button's key (its underlined letter), kept together (Clark: one table, so it can be translated later).
  const KEYS = { newNote: 'n', select: 's', use: 'u', edit: 'e', del: 'd', calc: 'r', saved: 'a', back: 'b', exportAll: 'e', import: 'i',
    all: 'a', solved: 's', open: 'n', yes: 'y', cancel: 'c', save: 's' };
  // The keys the / list shows for the Notes panel.
  const PANEL_KEYS = [['Up, Down, Enter', 'Move through the notes, open one'], ['N', 'New note for the selection'], ['S, U', 'Select its cells, use the selected cells'],
    ['E, D', 'Edit, delete (asks first)'], ['R', 'Restore the Calculator'], ['A', 'Saved notes'], ['Ctrl+Enter', 'Save the note you are writing'],
    ['Alt+1\u20136', 'Start with, while writing'], ['Tab, Left, Right', 'Move a cell in the order strip'], ['Esc', 'One step back, then close']];
  // A note's coloured letter, as shown in the list.
  function badge(id) {
    const b = el('span', 'dksm-gn-badge', letter(id));
    b.style.color = colour(id);
    b.style.borderColor = colour(id);
    return b;
  }

  // Touch layouts: the list covers the controls (number pad and tabs), leaving the grid in view.
  // Desktop layouts: a panel of its own under the Calculator.
  function host() {
    let panel = document.getElementById(PANEL_ID);
    if (!panel) {
      panel = el('div');
      panel.id = PANEL_ID;
      // Taps and keys in the list must not reach the site: a tap would clear the selection, a key would
      // type into the grid.
      for (const type of ['mousedown', 'touchstart', 'keydown', 'keyup', 'keypress']) panel.addEventListener(type, (e) => e.stopPropagation());
      kbdPop(panel, { close: notesBack, name: 'Notes', keys: PANEL_KEYS, arrows: (e) => listArrows(panel, e), onKey: (e, typing) => notesKey(panel, e, typing) });
    }
    if (!panel.hasAttribute('data-dksm-pop')) kbdPop(panel, { close: notesBack, name: 'Notes', keys: PANEL_KEYS });
    if (panel.parentNode !== document.body) document.body.appendChild(panel);
    if (touch()) {
      panel.className = 'dksm-gn-overlay dksm-pop';
      placeOverlay(panel);
    } else {
      panel.className = 'dksm-gn-overlay dksm-gn-side dksm-pop';
      placeSide(panel);
    }
    return panel;
  }
  // Desktop layouts: the list opens over the Combinations and Calculator panels on the right.
  function sideRect() {
    const parts = ['#puzzleCombinations', '#puzzleCalculator'].map((s) => document.querySelector(s)).filter(Boolean)
      .map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
    if (!parts.length) return null;
    return { top: Math.min(...parts.map((r) => r.top)), left: Math.min(...parts.map((r) => r.left)), right: Math.max(...parts.map((r) => r.right)) };
  }
  // The width to stay inside. Desktop-on-mobile can lay the page out wider than clientWidth says.
  const viewWidth = (r) => {
    const cw = document.documentElement.clientWidth || window.innerWidth;
    return r && r.right > cw ? Math.max(cw, window.innerWidth) : cw;
  };
  // Laptop/Desktop: place the panel under the Calculator.
  function placeSide(panel) {
    const r = sideRect();
    const vw = viewWidth(r);
    const vh = window.innerHeight;
    // Never over the grid: start at the panels' left edge, widen into any free space to their right.
    let left = r ? Math.max(8, r.left) : Math.max(8, vw - 368);
    // At least as wide as the panels it covers (and 260); up to 360 where there is room on the right.
    let width = Math.max(r ? r.right - r.left : 0, 260, Math.min(360, vw - 8 - left));
    if (!r) left = Math.max(8, Math.min(left, vw - 8 - width));
    // Part of the page, over the panels (not fixed to the screen): it scrolls, zooms and pans with them.
    // At the panels' top, or at the top of the screen if the page is scrolled past it (set when drawn, so
    // it never moves while being scrolled or panned).
    const top = Math.max(r ? r.top : 80, 8) + window.scrollY;
    panel.style.cssText = `position:absolute;top:${Math.round(top)}px;left:${Math.round(left + window.scrollX)}px;width:${Math.round(width)}px;max-height:${Math.round(Math.max(240, vh - 16))}px;`;
  }
  // Touchscreen: where the controls under the grid are, for laying the panel over them.
  function controlsRect() {
    const parts = ['#puzzleNumberPad', '#puzzleSmallMenu.active', '.controls-container.active', '#puzzleCombinations', '#puzzleCalculator']
      .map((s) => document.querySelector(s)).filter(Boolean).map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
    if (!parts.length) return null;
    return { top: Math.min(...parts.map((r) => r.top)), bottom: Math.max(...parts.map((r) => r.bottom)),
      left: Math.min(...parts.map((r) => r.left)), right: Math.max(...parts.map((r) => r.right)) };
  }
  // Phones: over the controls under the grid. When the on-screen keyboard is up (a box in the panel has focus
  // and the visible area has shrunk), the panel moves up to sit just above the keyboard, so the box being typed
  // in stays in view. The browser reports the visible area as visualViewport.
  function keyboardUp(vv) {
    if (!vv) return false;
    const a = document.activeElement;
    const typing = a && a.closest && a.closest('#' + PANEL_ID) && /^(TEXTAREA|INPUT)$/.test(a.tagName);
    if (!typing) return false;
    // Chrome keeps the page's height and shrinks the visible area; Firefox shrinks both: compare with the screen.
    const screenH = window.screen && window.screen.height ? window.screen.height : 0;
    return vv.height < window.innerHeight * 0.85 || (screenH > 0 && vv.height < screenH * 0.6);
  }
  // Touchscreen: lay the panel over the controls, above the on-screen keyboard when it is up.
  function placeOverlay(panel) {
    const r = controlsRect();
    const vv = W.visualViewport || window.visualViewport;
    const vh = vv ? vv.height : window.innerHeight;
    const side = r ? `left:${Math.round(Math.max(0, r.left))}px;width:${Math.round(Math.min(window.innerWidth, r.right) - Math.max(0, r.left))}px;` : 'left:0;right:0;';
    if (keyboardUp(vv)) {
      // Fixed boxes are placed in the page's layout area; the visible part starts at offsetTop.
      const visTop = vv.offsetTop;
      const visBottom = vv.offsetTop + vv.height;
      const h = Math.max(160, Math.min(vh, Math.max(vh * 0.6, r ? visBottom - Math.max(visTop, r.top) : vh * 0.6)));
      const top = Math.max(visTop, visBottom - h);
      panel.style.cssText = `top:${Math.round(top)}px;height:${Math.round(visBottom - top)}px;` + side;
      const a = document.activeElement;
      if (a && panel.contains(a) && typeof a.scrollIntoView === 'function') { try { a.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ } }
      return;
    }
    const top = r ? Math.max(0, r.top) : vh * 0.55;
    panel.style.cssText = `top:${Math.round(top)}px;height:${Math.round(Math.max(160, vh - top))}px;` + side;
  }
  // The keyboard opening or closing changes only the visible area (no window resize on some phones).
  function watchKeyboard() {
    const vv = W.visualViewport || window.visualViewport;
    const again = () => { const p = document.getElementById(PANEL_ID); if (p && panelOpen && touch()) placeOverlay(p); };
    if (vv && vv.addEventListener) { vv.addEventListener('resize', again); vv.addEventListener('scroll', again); }
    document.addEventListener('focusin', () => setTimeout(again, 50));
    document.addEventListener('focusout', () => setTimeout(again, 50));
  }

  // Open the Notes panel.
  function showPanel() {
    panelOpen = true;
    render();
    const ta = document.querySelector(`#${PANEL_ID} textarea`);
    if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
  }
  // Close the Notes panel.
  function hidePanel() {
    panelOpen = false;
    keepDraft();
    editing = null;
    confirmNote = null;
    confirmRemove = null;
    view = 'list';
    confirmDel = null;
    const panel = document.getElementById(PANEL_ID);
    if (panel) { popClosed(panel); panel.remove(); }
    if (openId != null) { openId = null; decorateAll(); }
    updatePill();
  }
  // A half-written new note is kept for the next N on the same cells.
  function keepDraft() {
    if (!editing || editing.id != null) return;
    const ta = document.querySelector(`#${PANEL_ID} .dksm-gn-edit textarea`);
    const text = ta ? ta.value : editing.text;
    const key = JSON.stringify(editing.cells);
    if (text && text.trim() && text !== cellsLabel(editing.cells) + ': ') drafts[key] = text; else delete drafts[key];
  }
  // Esc: one step back at a time. A question's answer is No; Saved notes goes back to Notes; the note being written
  // goes back to the list (and is kept for the next N on those cells); then the panel closes.
  function notesBack() {
    if (confirmNote != null) { confirmNote = null; render(); return; }
    if (confirmDel != null) { confirmDel = null; render(); return; }
    if (confirmRemove) { confirmRemove = null; render(); return; }
    if (view === 'storage') { view = 'list'; status = ''; render(); return; }
    if (editing) { keepDraft(); editing = null; status = ''; render(); return; }
    hidePanel();
  }
  // The list: up and down arrows move through the notes; Enter or Space opens one.
  function listArrows(panel, e) {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return false;
    const rows = [...panel.querySelectorAll('.dksm-gn-row[tabindex]')];
    if (!rows.length) return false;
    const a = document.activeElement;
    const at = rows.indexOf(a && a.closest ? a.closest('.dksm-gn-row[tabindex]') || (a.closest('.dksm-gn-item') || {}).firstChild : null);
    const next = rows[at < 0 ? (e.key === 'ArrowDown' ? 0 : rows.length - 1) : Math.max(0, Math.min(rows.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))];
    next.focus();
    next.scrollIntoView({ block: 'nearest' });
    return true;
  }
  function notesKey(panel, e, typing) {
    const a = document.activeElement;
    // Ctrl+Enter saves the note being written.
    if (typing && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      const b = panel.querySelector('.dksm-gn-save');
      if (b && !b.disabled) b.click();
      return true;
    }
    if (typing) return false;
    if ((e.key === 'Enter' || e.key === ' ') && a && a.classList && a.classList.contains('dksm-gn-row')) { a.click(); return true; }
    return false;
  }

  // Draw the Notes panel again: the list, the note being written, or every puzzle's notes.
  function render() {
    updatePill();
    updateButtons();
    const visible = on() && panelOpen;
    let panel = document.getElementById(PANEL_ID);
    if (!visible) { if (panel) panel.remove(); return; }
    const fresh = !document.getElementById(PANEL_ID);
    panel = host();
    // Typing in the box: don't rebuild under the player's fingers.
    const ta = panel.querySelector('textarea');
    if (editing && ta && document.activeElement === ta && panel.querySelector('.dksm-gn-edit')) { editing.text = ta.value; return; }
    // The keyboard keeps its place when the panel is drawn again (or goes inside, when it opens).
    const had = document.activeElement && panel.contains(document.activeElement) ? document.activeElement.dataset.fk || '' : null;
    panel.textContent = '';
    drawPanel(panel);
    const again = had ? panel.querySelector('[data-fk="' + had + '"]') : null;
    if (again) { try { again.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    else if (fresh || had != null) popFocus(panel, panel.querySelector('.dksm-gn-edit textarea, .dksm-gn-ask ~ button, .dksm-gn-item-open .dksm-gn-row, .dksm-gn-new, .dksm-gn-row[tabindex]'));
  }
  function drawPanel(panel) {
    const head = el('div', 'dksm-gn-head');
    const h3 = el('h3', 'dksm-pop-title', view === 'storage' ? 'Saved notes' : 'Notes');
    head.appendChild(h3);
    const headActs = el('div', 'dksm-gn-head-actions');
    if (view === 'storage') headActs.appendChild(button('Back', 'dksm-gn-back', () => { view = 'list'; confirmDel = null; status = ''; render(); }, KEYS.back));
    head.appendChild(headActs);
    const x = button('\u2715', 'dksm-gn-close dksm-pop-x', hidePanel);
    x.setAttribute('aria-label', 'Close');
    head.appendChild(x);
    panel.appendChild(head);

    if (confirmRemove) { panel.appendChild(confirmBox()); return; }
    if (view === 'storage') { storageView(panel); return; }
    if (editing) {
      // New note: its badge and "New note" are the title; "Start with", Cancel and Save share the row under it,
      // and that row stays put while the rest scrolls.
      const id = editing.id == null ? data.next : editing.id;
      h3.textContent = '';
      h3.append(badge(id), editing.id == null ? 'New note' : 'Edit note');
      const box = editBox();
      const bar = el('div', 'dksm-gn-bar');
      bar.appendChild(el('span', 'dksm-gn-starters-label', editing.id == null ? 'Start with' : ''));
      bar.appendChild(box.__cancel);
      bar.appendChild(box.__save);
      head.appendChild(bar);
      panel.appendChild(box);
      return;
    }

    const cells = selection();
    const playing = !(puzzle() && puzzle().hasBeenSolved);
    if (cells.length && playing) {
      const pairs = cells.map(rc);
      panel.appendChild(button(`+ New note: ${cells.length} cell${cells.length === 1 ? '' : 's'} (${cellsLabel(pairs)})`, 'dksm-gn-new dksm-pop-main', () => startNew(cells), KEYS.newNote));
    } else if (!data.notes.length) {
      panel.appendChild(el('p', 'dksm-gn-hint', 'Select some cells, then make a note about them here.'));
    }

    // That cell's notes first, then the rest.
    const cur = cursor();
    const mine = cur ? notesAt(cur) : [];
    const rest = data.notes.filter((n) => mine.indexOf(n) === -1);
    if (mine.length) {
      panel.appendChild(el('div', 'dksm-gn-section', `Notes for R${cur.row + 1}C${cur.column + 1}`));
      for (const n of mine) panel.appendChild(item(n));
      if (rest.length) panel.appendChild(el('div', 'dksm-gn-section', 'Other notes'));
    }
    for (const n of rest) panel.appendChild(item(n));

    const foot = el('div', 'dksm-gn-foot');
    foot.appendChild(button('Saved notes, export, import…', 'dksm-gn-storage', () => { view = 'storage'; filter = 'all'; confirmDel = null; store = null; status = ''; render(); }, KEYS.saved));
    panel.appendChild(foot);
    panel.appendChild(el('div', 'dksm-gn-status', status));
  }

  // ---- every puzzle's notes: how much is kept, and tidying up ----
  function scan() {
    const t0 = performance.now();
    const ix = loadIndex();
    const here = pid();
    if (here && data.notes.length && !ix[here]) ix[here] = { count: data.notes.length, opened: Date.now() };
    let bytes = JSON.stringify(ix).length;
    let notes = 0;
    const rows = [];
    for (const id of Object.keys(ix)) {
      const p = id === here ? data : get(PUZZLE_KEY + id, null);
      const count = p && Array.isArray(p.notes) ? p.notes.length : 0;
      if (p) bytes += JSON.stringify(p).length;
      notes += count;
      rows.push({ id, count, opened: ix[id].opened || 0, solved: !!ix[id].solved || (id === here && solvedNow()), here: id === here });
    }
    rows.sort((a, b) => b.opened - a.opened);
    return { rows, notes, bytes, ms: performance.now() - t0 };
  }
  // Text helpers for the view of every puzzle's notes: a time, a size, a date, and a puzzle's link on this site.
  const ms = (t) => (t == null ? '?' : t < 10 ? t.toFixed(1) + ' ms' : Math.round(t) + ' ms');
  const size = (b) => (b < 1024 ? b + ' bytes' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(2) + ' MB');
  const day = (t) => (t ? new Date(t).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' }) : 'unknown');
  function puzzleUrl(id) {
    const path = location.pathname.replace(/\d+(?!.*\d)/, id);
    return location.origin + path;
  }
  // Delete every note of the given puzzles.
  function deletePuzzles(ids) {
    for (const id of ids) removePuzzle(id);
  }
  // The view of every puzzle's notes: totals, filters, open, export, archive and delete.
  function storageView(panel) {
    const s = store || (store = scan());
    const limit = LIMITS.indexOf(settings.limit) !== -1 ? settings.limit : DEFAULTS.limit;
    const sum = el('div', 'dksm-gn-summary');
    sum.appendChild(el('div', 'dksm-gn-totals', `${plural(s.rows.length, 'puzzle')} of ${limit} · ${plural(s.notes, 'note')} · ${size(s.bytes)}`));
    sum.appendChild(el('div', 'dksm-gn-timing', `This puzzle's notes loaded in ${ms(loadMs)}. Reading all saved notes took ${ms(s.ms)}.`));
    panel.appendChild(sum);
    const foot = el('div', 'dksm-gn-foot dksm-gn-tools');
    foot.appendChild(button('Export all', 'dksm-gn-export', () => exportNotes(), KEYS.exportAll));
    foot.appendChild(button('Import', 'dksm-gn-import', pickImport, KEYS.import));
    const lim = el('label', 'dksm-gn-limit');
    lim.appendChild(document.createTextNode('Keep notes for '));
    const sel = el('select');
    for (const v of LIMITS) { const o = el('option', null, String(v)); o.value = String(v); if (v === limit) o.selected = true; sel.appendChild(o); }
    sel.addEventListener('change', () => { settings.limit = Number(sel.value); saveSettings(); hubAnnounce(); render(); });
    lim.appendChild(sel);
    lim.appendChild(document.createTextNode(' puzzles'));
    foot.appendChild(lim);
    const q = el('label', 'dksm-gn-keep dksm-gn-quiet');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = !!settings.quietRemoval;
    box.addEventListener('change', () => { settings.quietRemoval = box.checked; saveSettings(); hubAnnounce(); });
    q.appendChild(box);
    q.appendChild(document.createTextNode(' At the limit, remove the oldest notes without asking'));
    foot.appendChild(q);
    panel.appendChild(foot);
    panel.appendChild(el('div', 'dksm-gn-status', status));

    const solved = s.rows.filter((r) => r.solved);
    const tabs = el('div', 'dksm-gn-filter');
    for (const [k, label] of [['all', `All (${s.rows.length})`], ['solved', `Solved (${solved.length})`], ['open', `Not solved (${s.rows.length - solved.length})`]]) {
      tabs.appendChild(button(label, `dksm-gn-filter-${k}${filter === k ? ' dksm-gn-on dksm-pop-on' : ''}`, () => { filter = k; confirmDel = null; render(); }, KEYS[k]));
    }
    panel.appendChild(tabs);

    if (filter === 'solved' && solved.length) {
      const ids = solved.map((r) => r.id);
      const n = solved.reduce((t, r) => t + r.count, 0);
      const bulk = el('div', 'dksm-gn-actions dksm-gn-bulk');
      if (confirmDel === 'solved') {
        bulk.appendChild(el('span', 'dksm-gn-ask', `Delete ${plural(n, 'note')} for ${plural(ids.length, 'solved puzzle')}?`));
        bulk.appendChild(button('Yes, delete', 'dksm-gn-delete-solved-yes dksm-pop-final', () => {
          deletePuzzles(ids); confirmDel = null; status = `Deleted ${plural(n, 'note')} for ${plural(ids.length, 'solved puzzle')}.`; render();
        }, KEYS.yes));
        bulk.appendChild(button('Cancel', 'dksm-gn-cancel', () => { confirmDel = null; render(); }, KEYS.cancel));
      } else {
        bulk.appendChild(button('Archive all solved', 'dksm-gn-archive', () => {
          const name = `dks-notes-solved-${new Date().toISOString().slice(0, 10)}.json`;
          exportNotes(ids, name);
          deletePuzzles(ids);
          status = `Archived ${plural(n, 'note')} for ${plural(ids.length, 'solved puzzle')} to ${name}, and removed them here.`;
          render();
        }));
        bulk.appendChild(button('Delete all solved', 'dksm-gn-delete-solved', () => { confirmDel = 'solved'; render(); }));
      }
      panel.appendChild(bulk);
    }

    const shown = s.rows.filter((r) => filter === 'all' || (filter === 'solved') === r.solved);
    if (!shown.length) panel.appendChild(el('p', 'dksm-gn-hint', s.rows.length ? 'No puzzles here.' : 'No notes saved yet.'));
    const list = el('div', 'dksm-gn-plist');
    for (const r of shown) {
      const row = el('div', 'dksm-gn-prow' + (r.here ? ' dksm-gn-here' : ''));
      row.dataset.puzzle = r.id;
      const line = el('div', 'dksm-gn-pline');
      line.appendChild(el('b', null, `Puzzle ${r.id}` + (r.here ? ' (this one)' : '')));
      line.appendChild(el('span', 'dksm-gn-pinfo', ` · ${plural(r.count, 'note')} · opened ${day(r.opened)}` + (r.solved ? ' · solved' : '')));
      row.appendChild(line);
      const acts = el('div', 'dksm-gn-actions');
      if (confirmDel === r.id) {
        acts.appendChild(el('span', 'dksm-gn-ask', `Delete ${plural(r.count, 'note')}?`));
        acts.appendChild(button('Yes, delete', 'dksm-gn-pdelete-yes dksm-pop-final', () => {
          removePuzzle(r.id); confirmDel = null; status = `Deleted the notes for puzzle ${r.id}.`; render();
        }, KEYS.yes));
        acts.appendChild(button('Cancel', 'dksm-gn-cancel', () => { confirmDel = null; render(); }, KEYS.cancel));
      } else {
        if (!r.here) {
          const a = el('a', 'dksm-gn-open', 'Open puzzle');
          a.href = puzzleUrl(r.id);
          acts.appendChild(a);
        }
        acts.appendChild(button('Export', 'dksm-gn-pexport', () => exportNotes(r.id)));
        acts.appendChild(button('Delete', 'dksm-gn-pdelete dksm-pop-red', () => { confirmDel = r.id; render(); }));
      }
      row.appendChild(acts);
      list.appendChild(row);
    }
    panel.appendChild(list);
  }

  // One note in the list, with its buttons.
  function item(n) {
    const box = el('div', 'dksm-gn-item' + (n.id === openId ? ' dksm-gn-item-open' : ''));
    box.dataset.note = letter(n.id);
    const row = el('div', 'dksm-gn-row');
    row.setAttribute('role', 'button');
    row.tabIndex = 0;
    row.dataset.fk = 'row-' + n.id;
    row.appendChild(badge(n.id));
    row.appendChild(el('span', 'dksm-gn-title', firstLine(n.text) || cellsLabel(n.cells)));
    row.appendChild(el('span', 'dksm-gn-count', `${n.cells.length} cell${n.cells.length === 1 ? '' : 's'}`));
    row.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); toggleOpen(n.id); });
    box.appendChild(row);
    if (n.id !== openId) return box;
    const body = el('div', 'dksm-gn-body');
    // The title already shows the first line: the body shows the rest, if any.
    const lines = String(n.text || '').split('\n');
    const firstAt = lines.findIndex((l) => l.trim());
    const more = lines.slice(firstAt + 1).join('\n').trim();
    if (firstAt === -1 || more) body.appendChild(el('div', 'dksm-gn-text', firstAt === -1 ? '' : more));
    body.appendChild(el('div', 'dksm-gn-cells', 'Cells: ' + cellsLabel(n.cells) + (n.calc ? ' · Calculator: ' + calcText(n.calc) : '')));
    const acts = el('div', 'dksm-gn-actions');
    const playing = !(puzzle() && puzzle().hasBeenSolved);
    if (confirmNote === n.id) {
      // Deleting a note asks first.
      acts.appendChild(el('span', 'dksm-gn-ask', `Delete note ${letter(n.id)}?`));
      acts.appendChild(button('Yes, delete', 'dksm-gn-delete-yes dksm-pop-final', () => { confirmNote = null; deleteNote(n.id); }, KEYS.yes));
      acts.appendChild(button('Cancel', 'dksm-gn-cancel', () => { confirmNote = null; render(); }, KEYS.cancel));
      body.appendChild(acts);
      box.appendChild(body);
      return box;
    }
    if (playing) acts.appendChild(button('Select cells', 'dksm-gn-select', () => { selectCells(n.id); render(); }, KEYS.select));
    if (playing && selection().length) acts.appendChild(button('Use selected cells', 'dksm-gn-use', () => useSelection(n.id), KEYS.use));
    if (n.calc) acts.appendChild(button('Restore Calculator', 'dksm-gn-calc', () => {
      status = restoreCalc(n.calc) ? `Calculator set to ${calcText(n.calc)}.` : 'The Calculator could not be set.';
      hidePanel(); // the Calculator is under the list
    }, KEYS.calc));
    acts.appendChild(button('Edit', 'dksm-gn-edit-button', () => { editing = { id: n.id, cells: n.cells, text: n.text, keepCalc: !!n.calc }; showPanel(); }, KEYS.edit));
    acts.appendChild(button('Delete', 'dksm-gn-delete dksm-pop-red', () => { confirmNote = n.id; render(); }, KEYS.del));
    body.appendChild(acts);
    box.appendChild(body);
    return box;
  }

  // The box for writing or changing a note.
  function editBox() {
    const box = el('div', 'dksm-gn-edit');
    const id = editing.id == null ? data.next : editing.id;
    const ta = el('textarea');
    ta.rows = window.innerWidth < 600 ? 2 : 4;
    ta.dataset.fk = 'text';
    ta.value = editing.text;
    ta.setAttribute('aria-label', 'Note ' + letter(id));
    ta.addEventListener('input', () => { editing.text = ta.value; });
    if (editing.id == null) box.appendChild(starterRow(editing.cells, ta, (t) => { editing.text = t; }));
    box.appendChild(ta);
    const snap = readCalc();
    const old = editing.id != null && (data.notes.find((x) => x.id === editing.id) || {}).calc;
    let keep = null;
    if (snap || old) {
      const lab = el('label', 'dksm-gn-keep');
      keep = el('input');
      keep.type = 'checkbox';
      keep.checked = editing.keepCalc;
      keep.addEventListener('change', () => { editing.keepCalc = keep.checked; });
      lab.appendChild(keep);
      lab.appendChild(document.createTextNode(' Save the Calculator with this note (' + calcText(snap || old) + ')'));
      box.appendChild(lab);
    }
    // Save and Cancel go in the row under the title (see render), which stays in view.
    box.__save = button('Save', 'dksm-gn-save dksm-pop-main', () => saveEdit(ta.value, !!(keep && keep.checked)), KEYS.save);
    box.__cancel = button('Cancel', 'dksm-gn-cancel', () => { delete drafts[JSON.stringify(editing.cells)]; editing = null; status = ''; render(); }, KEYS.cancel);
    return box;
  }

  // The question before removing the oldest puzzle's notes, with an Export button.
  function confirmBox() {
    const c = confirmRemove;
    const box = el('div', 'dksm-gn-confirm');
    const when = c.opened ? new Date(c.opened).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' }) : 'a while ago';
    box.appendChild(el('p', null, `You keep notes for up to ${c.limit} puzzles. To make room, the ${c.count} note${c.count === 1 ? '' : 's'} for puzzle ${c.victim} (last opened ${when}) will be removed.`));
    const acts = el('div', 'dksm-gn-actions');
    acts.appendChild(button(`Export puzzle ${c.victim} first`, 'dksm-gn-export-one', () => { exportNotes(c.victim); }, 'e'));
    acts.appendChild(button('Remove and save', 'dksm-gn-remove dksm-pop-red', () => { const then = c.then; removePuzzle(c.victim); confirmRemove = null; then(); }, 'r'));
    acts.appendChild(button('Cancel', 'dksm-gn-cancel', () => { confirmRemove = null; render(); }, KEYS.cancel));
    box.appendChild(acts);
    const lab = el('label', 'dksm-gn-keep');
    const quiet = el('input');
    quiet.type = 'checkbox';
    quiet.checked = !!settings.quietRemoval;
    quiet.addEventListener('change', () => { settings.quietRemoval = quiet.checked; saveSettings(); hubAnnounce(); });
    lab.appendChild(quiet);
    lab.appendChild(document.createTextNode(' From now on, remove the oldest notes without asking'));
    box.appendChild(lab);
    return box;
  }

  // ---- the Notes tab: on the inside bottom edge of the Combinations window, every layout ----
  // "Notes", or how many notes the selected cell has ("2 notes"). The Advanced calculator puts a matching tab
  // in the Calculator window.
  function updatePill() {
    const inner = document.querySelector('#puzzleCombinations .controls-inner');
    let pill = document.getElementById(PILL_ID);
    if (!inner || !on()) {
      if (pill) pill.remove();
      if (inner) {
        inner.classList.remove('dksm-has-notes-tab');
        const row = inner.querySelector(':scope > .dksm-tab-row');
        if (row && !row.children.length) row.remove();
      }
      return;
    }
    if (!pill) {
      pill = el('a', 'dksm-tool-tab');
      pill.id = PILL_ID;
      pill.setAttribute('role', 'button');
      pill.setAttribute('tabindex', '0');
      pill.title = 'Notes for the selected cells (N)';
      // A tap here must not reach the site (it would switch tabs or clear the selection).
      for (const type of ['mousedown', 'touchstart']) pill.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
      const go = () => {
        // "2 notes": that cell's notes. "Notes": view the selection's note, or start one, as N does.
        const first = notesAt(cursor() || {})[0];
        if (panelOpen) { hidePanel(); return; }
        if (!first) { noteAction(); return; }
        openId = first.id;
        decorateAll();
        showPanel();
      };
      let lastTouch = 0;
      pill.addEventListener('touchend', (e) => { e.preventDefault(); e.stopPropagation(); lastTouch = Date.now(); go(); });
      pill.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (Date.now() - lastTouch > 600) go(); });
      pill.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); go(); } });
    }
    // Every layout: one row of tabs shared with Shortcuts (Touchscreen: − ! Show/Hide Reset), P-lock and Cell
    // colours (Laptop/Desktop), so the Notes tab is just the pencil, with how many notes the cell has ("✎2").
    let home = inner.querySelector(':scope > .dksm-tab-row');
    if (!home) {
      home = el('div', 'dksm-tab-row');
      inner.appendChild(home);
    }
    pill.style.order = '0';
    if (pill.parentNode !== home) home.insertBefore(pill, home.firstChild);
    inner.classList.add('dksm-has-notes-tab');
    const cur = cursor();
    const n = cur ? notesAt(cur).length : 0;
    pill.textContent = '✎' + (n ? n : '');
    pill.title = !n ? 'Notes for the selected cells (N)' : (n === 1 ? '1 note' : n + ' notes') + ' on this cell (N)';
  }

  // ---- buttons ----
  function installButtons() {
    // Phone: the right end of the timer row, first page of the Menu tab.
    const timer = document.querySelector('#puzzleSmallMenu li.sm-menu-timer');
    if (timer && !timer.querySelector('.dksm-gn-button')) {
      const b = el('span', 'dksm-gn-button');
      b.setAttribute('role', 'button');
      b.appendChild(el('span', 'dksm-gn-button-label', 'Notes'));
      b.appendChild(el('span', 'dksm-gn-button-count'));
      // The row itself pauses the timer: this part must not.
      for (const type of ['mousedown', 'touchstart', 'touchend', 'mouseup']) b.addEventListener(type, (e) => e.stopPropagation());
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); noteAction(); });
      timer.appendChild(b);
    }
    updateButtons();
  }
  // Show or hide the Notes buttons with the on/off switch.
  function updateButtons() {
    for (const b of document.querySelectorAll('.dksm-gn-button')) b.style.display = on() ? '' : 'none';
    for (const c of document.querySelectorAll('.dksm-gn-button-count')) c.textContent = on() && data.notes.length ? String(data.notes.length) : '';
  }
  // N, the Notes button and the long-press Note: view the note the selection belongs to, else start a new one.
  function noteAction() {
    if (!on()) return;
    const cells = selection().length ? selection() : (cursor() ? [cursor()] : []);
    const playing = !(puzzle() && puzzle().hasBeenSolved);
    if (!cells.length) { openFromButton(); return; }
    // The notes holding every selected cell.
    const common = data.notes.filter((n) => cells.every((c) => n.cells.some(([r, col]) => r === c.row && col === c.column)));
    if (common.length) {
      const last = common.find((n) => n.id === data.last);
      openId = (last || common[0]).id;
      editing = null;
      view = 'list';
      status = '';
      decorateAll();
      showPanel();
      return;
    }
    if (playing) startNew(cells); else openFromButton();
  }
  // The Notes button: open the panel at the selection's note, or start one.
  function openFromButton() {
    if (!on()) return;
    const cur = cursor();
    const mine = cur ? notesAt(cur) : [];
    openId = mine.length ? mine[0].id : (data.notes.some((n) => n.id === data.last) ? data.last : null);
    editing = null;
    decorateAll();
    showPanel();
  }
  // The Long-press menu (or Shortcuts 0.4.0-0.4.x) gets a Notes tab (older Shortcuts get a "Note" button). The tab
  // shows the note that holds every selected cell, ready to edit, or a new one for them: Save, All notes (the
  // Notes panel) and Delete.
  function fillNotePane(pane, pop) {
    pane.textContent = '';
    const cells = selection().length ? selection() : (cursor() ? [cursor()] : []);
    const pairs = cells.map(rc);
    const common = data.notes.filter((n) => cells.length && cells.every((c) => n.cells.some(([r, col]) => r === c.row && col === c.column)));
    const note = common.find((n) => n.id === data.last) || common[0] || null;
    const playing = !(puzzle() && puzzle().hasBeenSolved);
    const ta = el('textarea', 'dksm-gn-pop-text');
    ta.value = note ? note.text : (pairs.length ? cellsLabel(pairs) + ': ' : '');
    ta.disabled = !cells.length;
    // One Save, at the top of the tab under the ✕ (it stays in reach of the on-screen keyboard). Ctrl+Enter saves too.
    const head = el('div', 'dksm-gn-pop-head');
    head.appendChild(el('span', 'dksm-gn-starters-label', !note && cells.length ? 'Start with' : (note ? `Note ${letter(note.id)}` : '')));
    pane.appendChild(head);
    if (!note && cells.length) pane.appendChild(starterRow(pairs, ta, () => {}, 'dksm-unit-b'));
    pane.appendChild(ta);
    ta.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      e.stopPropagation();
      const b = pane.querySelector('.dksm-gn-pop-save');
      if (b && !b.disabled) b.click();
    });
    const row = el('div', 'dksm-gn-pop-row');
    const act = (text, cls, fn, disabled, key, where) => {
      const b = el('button', 'dksm-unit-b ' + cls, text);
      b.type = 'button';
      if (key) keyLabel(b, text, key);
      b.disabled = !!disabled;
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (!b.disabled) fn(b); });
      (where || row).appendChild(b);
      return b;
    };
    const closePop = () => { const x = pop.querySelector('.dksm-unit-close'); if (x) x.click(); else pop.remove(); }; // the menu tidies up
    act('Save', 'dksm-gn-pop-save', () => {
      const text = ta.value;
      if (note) {
        note.text = text;
        note.updated = Date.now();
        data.last = note.id;
        persist();
        decorateAll();
        render();
        if (!showSign(letter(note.id), 'Note saved')) flash(`Note ${letter(note.id)} saved`);
      } else {
        editing = { id: null, cells: pairs, text, keepCalc: false };
        saveEdit(text, false);
        if (!showSign('@pencil', 'Note saved')) flash('Note saved');
      }
      closePop();
    }, !cells.length || (!note && !playing), 's', head);
    act('All notes', 'dksm-gn-pop-all', () => { closePop(); noteAction(); }, false, 'a');
    // Delete asks first: the button turns into "Yes, delete", with Cancel beside it.
    act('Delete', 'dksm-gn-pop-del dksm-pop-red', (b) => {
      b.hidden = true;
      const yes = act('Yes, delete', 'dksm-gn-pop-del-yes dksm-pop-final', () => { deleteNote(note.id); if (document.documentElement.getAttribute('data-dksm-signs') === 'off') flash(`Note ${letter(note.id)} deleted`); closePop(); }, false, 'y');
      const no = act('Cancel', 'dksm-gn-pop-del-no', () => { yes.remove(); no.remove(); b.hidden = false; b.focus(); }, false, 'c');
      yes.focus();
    }, !note, 'd');
    pane.appendChild(row);
    pane.appendChild(el('div', 'dksm-unit-hint', note ? `Note ${letter(note.id)}, for the selected cells.` : 'A new note for the selected cells.'));
  }
  // Add the Notes tab to the long-press menu whenever it opens.
  function watchUnitPopup() {
    new MutationObserver(() => {
      const pop = document.getElementById('dksm-unit-popup');
      if (!pop || !on() || pop.querySelector('.dksm-gn-popup, [data-tab="note"]')) return;
      const tabs = pop.querySelector('.dksm-unit-tabs');
      if (tabs) {
        const tab = el('button', 'dksm-unit-tab', 'Notes');
        tab.type = 'button';
        tab.dataset.tab = 'note';
        const pane = el('div', 'dksm-unit-pane');
        pane.dataset.pane = 'note';
        pane.hidden = true;
        // Runs before the menu's own tab handler (on the row), which then shows the pane.
        tab.addEventListener('click', () => fillNotePane(pane, pop));
        const close = tabs.querySelector('.dksm-unit-close');
        tabs.insertBefore(tab, close || null);
        pop.appendChild(pane);
        return;
      }
      const b = el('button', 'dksm-gn-popup', 'Note');
      b.type = 'button';
      b.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        pop.remove();
        noteAction();
      });
      pop.appendChild(b);
    }).observe(document.body, { childList: true });
  }
  // Desktop: N views the selection's note, or starts a new one (see noteAction).
  function installKeys() {
    window.addEventListener('keydown', (e) => {
      if (!on() || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || (e.keyCode || e.which) !== 78) return;
      const t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (W.DKS.modal && W.DKS.modal.isVisible && W.DKS.modal.isVisible()) return;
      // Inside a pop-up its own keys win (N in the Notes list is New note); another script's pop-up keeps the keyboard.
      if (inPop(e)) return;
      const top = newestPop();
      if (top && top.id !== PANEL_ID) return;
      e.preventDefault();
      noteAction();
    }, true);
    popKeepFocus();
    popTitleFont();
    popEscape((top) => top.id === PANEL_ID, notesBack);
  }

  // ---- hooking in ----
  // ---- a see-through peek at the notes (Clark, Dec 31): hoverPeek (Laptop/Desktop), touchPeek (Touchscreen) ----
  // Laptop/Desktop: the mouse resting on a cell's letters shows that cell's notes just below them.
  // Touchscreen: selecting exactly a note's cells shows that note; selecting one cell with letters shows its notes.
  // Either way it is see-through, never takes a tap or click (pointer-events: none) and never covers the
  // selected cells. It goes when the mouse moves off the letters or the selection changes. Text only, never HTML.
  const PEEK_ID = 'dksm-gn-peek';
  function hidePeek() { const e = document.getElementById(PEEK_ID); if (e) e.remove(); }
  function peekBox(notes) {
    hidePeek();
    const box = document.createElement('div');
    box.id = PEEK_ID;
    for (const n of notes) {
      const row = document.createElement('div');
      row.className = 'dksm-gn-peek-row';
      const b = document.createElement('span');
      b.className = 'dksm-gn-peek-badge';
      b.textContent = letter(n.id);
      b.style.background = colour(n.id);
      const t = document.createElement('span');
      t.textContent = String(n.text || '');
      row.append(b, t);
      box.appendChild(row);
    }
    document.body.appendChild(box);
    return box;
  }
  // Anything of ours or the site's open over the grid: no peek then.
  const busy = () => !!(editing || panelOpen && touch() || document.querySelector('[data-dksm-pop], #dksm-unit-popup')
    || (W.DKS && W.DKS.modal && typeof W.DKS.modal.isVisible === 'function' && W.DKS.modal.isVisible()));
  const gridRect = () => { const b = board(); return b && b._canvas ? b._canvas.getBoundingClientRect() : null; };
  // Touchscreen: after each change of selection.
  let peekKey = '';
  function touchPeek() {
    if (!on() || !settings.touchPeek || !touch() || busy()) { hidePeek(); peekKey = ''; return; }
    const sel = selection();
    let notes = [];
    if (sel.length === 1) notes = notesAt(sel[0]);
    else if (sel.length > 1) {
      const key = (cells) => cells.map(([r, c]) => r + ',' + c).sort().join(';');
      const want = key(sel.map(rc));
      notes = data.notes.filter((n) => key(n.cells) === want);
    }
    const k = notes.map((n) => n.id + ':' + n.updated).join(',') + '@' + sel.map(rc).join(';');
    if (!notes.length) { hidePeek(); peekKey = ''; return; }
    if (k === peekKey && document.getElementById(PEEK_ID)) return;
    peekKey = k;
    const g = gridRect();
    if (!g) return;
    const b = board();
    const n = b.size;
    const top = Math.min(...sel.map((c) => g.top + g.height * c.row / n));
    const bottom = Math.max(...sel.map((c) => g.top + g.height * (c.row + 1) / n));
    const box = peekBox(notes);
    box.classList.add('dksm-gn-peek-touch');
    box.style.left = (g.left + 8) + 'px';
    box.style.width = Math.max(120, g.width - 16) + 'px';
    const h = box.offsetHeight;
    // Above the selection, unless the grid has no room there or a Cage clues tag is showing above it: then below.
    const tag = [...document.querySelectorAll('.dksm-clue-tag')].some((t) => { const r = t.getBoundingClientRect(); return r.width && r.bottom <= top + 2 && r.bottom >= top - h - 8; });
    box.style.top = (top - h - 6 >= g.top && !tag ? top - h - 6 : bottom + 6) + 'px';
  }
  // Laptop/Desktop: the mouse over a cell's letters, resting about a third of a second.
  let hoverCell = null;
  let hoverTimer = 0;
  function marksUnder(x, y) {
    for (const m of document.querySelectorAll('.dksm-gn-marks')) {
      const r = m.getBoundingClientRect();
      if (x >= r.left - 3 && x <= r.right + 3 && y >= r.top - 3 && y <= r.bottom + 3) return m;
    }
    return null;
  }
  function installHoverPeek() {
    document.addEventListener('pointermove', (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      if (!on() || !settings.hoverPeek || touch() || busy()) { if (hoverCell) { hoverCell = null; hidePeek(); } return; }
      const m = marksUnder(e.clientX, e.clientY);
      if (m === hoverCell) return;
      hoverCell = m;
      clearTimeout(hoverTimer);
      hidePeek();
      if (!m) return;
      hoverTimer = setTimeout(() => {
        if (hoverCell !== m || !m.isConnected || busy()) return;
        const b = board();
        const cell = b && [].concat(...b._cells).find((c) => c.element && c.element[0] === m.parentElement);
        const notes = cell ? notesAt(cell) : [];
        if (!notes.length) return;
        const box = peekBox(notes);
        const r = m.getBoundingClientRect();
        const w = box.offsetWidth;
        box.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
        const h = box.offsetHeight;
        box.style.top = (r.bottom + 8 + h <= window.innerHeight - 8 ? r.bottom + 8 : Math.max(8, r.top - h - 8)) + 'px';
      }, 300);
    }, true);
    // A click, key or scroll puts it away (it comes back on the next rest).
    for (const t of ['mousedown', 'keydown', 'wheel']) document.addEventListener(t, () => { if (!touch()) { clearTimeout(hoverTimer); hoverCell = null; hidePeek(); } }, true);
  }

  function install() {
    const dks = W.DKS;
    if (!dks || !dks.Puzzle || !dks.Cell || !dks.Board || !dks.puzzle || !dks.puzzle.board || !pid()) return false;
    const t0 = performance.now();
    loadIndex();
    data = loadPuzzle(pid());
    loadMs = performance.now() - t0;
    if (data.notes.length) persist(); // marks this puzzle as just opened
    const cp = dks.Cell.prototype;
    if (!cp.render[PATCH_FLAG]) {
      const render0 = cp.render;
      cp.render = forPage(function () {
        const result = render0.apply(this, arguments);
        try { decorate(this); } catch (e) { /* never break the site */ }
        return result;
      });
      cp.render[PATCH_FLAG] = true;
      watchCorners();
    }
    // The site empties the Combinations window each time it redraws it (a click away from the grid, a pause,
    // a new selection): put the Notes tab back every time, not only when the selection changes.
    const lp = dks.CombinationsList && dks.CombinationsList.prototype;
    if (lp && typeof lp._render === 'function' && !lp._render[PATCH_FLAG]) {
      const render1 = lp._render;
      lp._render = forPage(function () {
        const result = render1.apply(this, arguments);
        try { if (W.DKS.puzzle && this === W.DKS.puzzle._combinations) updatePill(); } catch (e) { /* never break the site */ }
        return result;
      });
      lp._render[PATCH_FLAG] = true;
    }
    const pp = dks.Puzzle.prototype;
    if (!pp.updateControlsBasedOnHighlightedCells[PATCH_FLAG]) {
      const update = pp.updateControlsBasedOnHighlightedCells;
      pp.updateControlsBasedOnHighlightedCells = forPage(function () {
        const result = update.apply(this, arguments);
        try { if (!editing && !confirmRemove) render(); else updatePill(); } catch (e) { /* ignore */ }
        try { touchPeek(); } catch (e) { /* ignore */ }
        return result;
      });
      pp.updateControlsBasedOnHighlightedCells[PATCH_FLAG] = true;
    }
    // Every timer tick the site takes focus away from any text box but its Calculator's: not from ours.
    if (typeof pp.onTimerTick === 'function' && !pp.onTimerTick[PATCH_FLAG]) {
      const tick = pp.onTimerTick;
      pp.onTimerTick = forPage(function () {
        const a = document.activeElement;
        if (a && a.closest && a.closest('#' + PANEL_ID)) return undefined;
        return tick.apply(this, arguments);
      });
      pp.onTimerTick[PATCH_FLAG] = true;
    }
    if (typeof pp.onPuzzleSolved === 'function' && !pp.onPuzzleSolved[PATCH_FLAG]) {
      const solved = pp.onPuzzleSolved;
      pp.onPuzzleSolved = forPage(function () {
        const result = solved.apply(this, arguments);
        try { if (data.notes.length) persist(); render(); } catch (e) { /* ignore */ }
        return result;
      });
      pp.onPuzzleSolved[PATCH_FLAG] = true;
    }
    // Start Again (after the site's "Are you sure?") wipes this puzzle's notes.
    const bp = dks.Board.prototype;
    if (typeof bp.startAgain === 'function' && !bp.startAgain[PATCH_FLAG]) {
      const again = bp.startAgain;
      bp.startAgain = forPage(function () {
        const result = again.apply(this, arguments);
        try {
          if (this === board() && data.notes.length) {
            const n = data.notes.length;
            data = { next: 0, last: null, notes: [] };
            openId = null;
            editing = null;
            persist();
            decorateAll();
            render();
            updateButtons();
            flash(`Start Again: ${n} note${n === 1 ? '' : 's'} cleared.`);
          }
        } catch (e) { /* ignore */ }
        return result;
      });
      bp.startAgain[PATCH_FLAG] = true;
    }
    installButtons();
    installKeys();
    watchUnitPopup();
    watchKeyboard();
    window.addEventListener('resize', () => { if (panelOpen) render(); else updatePill(); });
    decorateAll();
    render();
    return true;
  }

  // Show or take away everything when the script is switched on or off.
  function applyOnOff() {
    if (!on()) hidePanel();
    decorateAll();
    render();
  }

  // ---- style ----
  function installStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #${PEEK_ID} { position: fixed; z-index: 2147483000; max-width: 320px; box-sizing: border-box; padding: 8px 10px; border-radius: 10px;
        pointer-events: none; font: 15px/1.35 system-ui, sans-serif; color: #1c1f26; background: rgba(255,255,255,.76);
        border: 1px solid rgba(120,130,150,.45); box-shadow: 0 3px 12px rgba(0,0,0,.25); -webkit-backdrop-filter: blur(2px); backdrop-filter: blur(2px);
        overflow-wrap: anywhere; -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
      html.dark-mode #${PEEK_ID} { color: #eef; background: rgba(33,38,50,.74); border-color: rgba(120,130,160,.5); }
      #${PEEK_ID}.dksm-gn-peek-touch { max-width: none; }
      #${PEEK_ID} .dksm-gn-peek-row { display: flex; gap: 8px; align-items: flex-start; margin: 2px 0; }
      #${PEEK_ID} .dksm-gn-peek-badge { flex: 0 0 auto; min-width: 20px; height: 20px; padding: 0 3px; box-sizing: border-box; border-radius: 5px; color: #fff;
        font: 700 13px/20px system-ui, sans-serif; text-align: center; }
      #dksm-unit-popup .dksm-gn-pop-text { display: block; width: 100%; box-sizing: border-box; height: 92px; margin: 0; padding: 8px; border-radius: 6px;
        border: 1px solid #dfe3ea; background: #f4f5f8; color: #222; font: 14px/1.35 system-ui, sans-serif; resize: none; }
      html.dark-mode #dksm-unit-popup .dksm-gn-pop-text { background: #1f2430; color: #fff; border-color: #57627c; }
      #dksm-unit-popup .dksm-gn-pop-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 0 0 6px; }
      #dksm-unit-popup .dksm-gn-pop-head .dksm-gn-starters-label { margin: 0; }
      #dksm-unit-popup .dksm-gn-starters > .dksm-gn-starters-label:first-child { display: none; }
      #dksm-unit-popup .dksm-unit-b.dksm-gn-pop-save { flex: 0 0 auto; padding: 4px 16px; background: #227832; color: #fff; font-weight: 600; }
      #dksm-unit-popup .dksm-unit-b.dksm-gn-pop-del-yes { background: #b3261e; color: #fff; font-weight: 600; }
      #dksm-unit-popup .dksm-unit-b.dksm-gn-pop-del { background: var(--p-red-bg, #f3d4d4); color: var(--p-red, #7a1d1d); }
      .dksm-gn-starters-label { font-size: 12px; opacity: .7; margin: 0 0 4px; }
      .dksm-gn-starters-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; margin-bottom: 6px; }
      #dksm-unit-popup .dksm-gn-starter { height: 34px; font-size: 14px; }
      #${PANEL_ID} .dksm-gn-starter { padding: 6px 4px; white-space: nowrap; }
      .dksm-gn-starter:disabled { opacity: .35; cursor: default; }
      .dksm-gn-order { display: flex; flex-wrap: wrap; align-items: center; gap: 3px; margin: 0 0 6px; padding: 5px; border-radius: 6px;
        border: 1px dashed rgba(128,128,128,.6); }
      .dksm-gn-order .dksm-gn-sign { padding: 0 2px; opacity: .75; }
      :is(#${PANEL_ID}, #dksm-unit-popup) .dksm-gn-order button.dksm-gn-cellchip { padding: 6px 5px; border-radius: 5px; border: 1px solid rgba(128,128,128,.7) !important; background: #fff;
        color: #222; font: 600 14px/1 system-ui, sans-serif; touch-action: none; user-select: none; -webkit-user-select: none; cursor: grab; margin: 0; height: auto; }
      html.dark-mode :is(#${PANEL_ID}, #dksm-unit-popup) .dksm-gn-order button.dksm-gn-cellchip { background: #2c3242; color: #fff; }
      :is(#${PANEL_ID}, #dksm-unit-popup) .dksm-gn-order button.dksm-gn-cellchip.dksm-on { background: #fff3a8; color: #222; border-color: #c9a400 !important; }
      :is(#${PANEL_ID}, #dksm-unit-popup) .dksm-gn-order button.dksm-gn-cellchip.dksm-gn-dragging { position: relative; z-index: 5; background: #fff3a8; color: #222; box-shadow: 0 4px 10px rgba(0,0,0,.3); cursor: grabbing; }
      .dksm-gn-starter.dksm-on { font-weight: 700; box-shadow: inset 0 0 0 2px currentColor; }
      #dksm-unit-popup .dksm-gn-pop-row { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 4px; margin-top: 6px; }
      .dksm-gn-marks { position: absolute; top: 4px; left: 50%; transform: translateX(-50%); width: 40%; display: flex; justify-content: center;
        flex-wrap: wrap; gap: 1px 3px; font: 800 clamp(10px, 1.4vw + 5px, 15px)/1 system-ui, sans-serif;
        pointer-events: none; z-index: 3; }
      .dksm-gn-marks.dksm-gn-by-sum { left: 62%; width: auto; transform: none; flex-wrap: nowrap; justify-content: flex-start; }
      .dksm-gn-marks.dksm-gn-stack { width: min-content; }
      .dksm-gn-marks span { display: block; }
      .dksm-gn-marks .dksm-gn-more { color: #333; }
      html.dark-mode .dksm-gn-marks .dksm-gn-more { color: #ddd; }
      .dksm-gn-tint { position: absolute; inset: 0; opacity: .2; pointer-events: none; z-index: 2; }
      #puzzleSmallMenu li.sm-menu-timer { position: relative; }
      #puzzleSmallMenu li.sm-menu-timer .dksm-gn-button { position: absolute; top: 0; right: 0; bottom: 0; width: 46%;
        display: flex; align-items: center; justify-content: center; gap: .3em; font-size: .9em;
        border-left: 1px solid rgba(255,255,255,.18); }
      #puzzleSmallMenu li.sm-menu-timer .dksm-gn-button-count:not(:empty) { min-width: 1.4em; padding: 0 .3em; border-radius: .7em;
        background: #227832; color: #fff; font-size: .8em; line-height: 1.4em; text-align: center; }
      #puzzleSmallMenu ul.second-page li.sm-menu-timer .dksm-gn-button { display: none !important; }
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
      #${PANEL_ID}.dksm-gn-overlay { position: fixed; z-index: 2147483640; overflow: auto; padding: 0 14px 14px; scroll-padding-top: 70px; }
      /* The title row, ✕, and the note's Cancel and Save stay put; only what is below them scrolls. */
      #${PANEL_ID} .dksm-gn-head { position: sticky; top: 0; z-index: 3; background: var(--p-bg); display: flex; flex-wrap: wrap; align-items: center;
        justify-content: space-between; padding: 10px 0 6px; margin: 0 0 4px; min-height: 36px; }
      #${PANEL_ID} .dksm-gn-head h3 { margin: 0; display: flex; align-items: center; gap: 8px; }
      #${PANEL_ID} .dksm-gn-head .dksm-pop-x { top: 10px; right: -4px; }
      #${PANEL_ID} .dksm-gn-bar { flex-basis: 100%; display: flex; align-items: center; gap: 6px; margin-top: 6px; }
      #${PANEL_ID} .dksm-gn-bar .dksm-gn-starters-label { flex: 1; margin: 0; }
      #${PANEL_ID} .dksm-gn-edit .dksm-gn-starters > .dksm-gn-starters-label:first-child { display: none; }
      #${PANEL_ID} button { padding: 4px 12px; }
      #${PANEL_ID} button.dksm-gn-new { width: 100%; padding: 8px; margin-bottom: 6px; text-align: left; overflow-wrap: anywhere; }
      #${PANEL_ID} .dksm-gn-hint { margin: 4px 0 8px; font-size: 13px; opacity: .75; }
      #${PANEL_ID} .dksm-gn-section { margin: 8px 0 2px; font-size: 12px; font-weight: 700; opacity: .7; text-transform: uppercase; letter-spacing: .03em; }
      #${PANEL_ID} .dksm-gn-item { border-top: 1px solid rgba(128,128,128,.3); }
      #${PANEL_ID} .dksm-gn-row { display: flex; align-items: center; gap: 8px; padding: 7px 4px; cursor: pointer; border-radius: 6px; }
      #${PANEL_ID} .dksm-gn-row:focus-visible { outline: 3px solid #5b8def; outline-offset: -1px; }
      #${PANEL_ID} .dksm-gn-badge { flex: none; min-width: 1.6em; padding: 0 .25em; box-sizing: border-box; text-align: center;
        font-weight: 800; border: 2px solid; border-radius: 4px; line-height: 1.4; }
      #${PANEL_ID} .dksm-gn-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      #${PANEL_ID} .dksm-gn-item-open .dksm-gn-title { font-weight: 700; white-space: pre-wrap; overflow-wrap: anywhere; }
      #${PANEL_ID} .dksm-gn-count { flex: none; font-size: 12px; opacity: .65; }
      #${PANEL_ID} .dksm-gn-body { padding: 0 0 8px; }
      #${PANEL_ID} .dksm-gn-text { white-space: pre-wrap; overflow-wrap: anywhere; margin-bottom: 4px; }
      #${PANEL_ID} .dksm-gn-cells { font-size: 12px; opacity: .7; margin-bottom: 6px; }
      #${PANEL_ID} .dksm-gn-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
      #${PANEL_ID} textarea { width: 100%; box-sizing: border-box; font: inherit; font-size: 16px; padding: 6px;
        border-radius: 4px; border: 1px solid rgba(128,128,128,.6); background: transparent; color: inherit; resize: vertical; }
      #${PANEL_ID} .dksm-gn-keep { display: block; margin-top: 6px; font-size: 13px; }
      #${PANEL_ID} .dksm-gn-confirm p { margin: 4px 0 8px; }
      #${PANEL_ID} .dksm-gn-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 10px;
        padding-top: 8px; border-top: 1px solid rgba(128,128,128,.3); font-size: 13px; }
      #${PANEL_ID} .dksm-gn-limit select { font: inherit; color: inherit; background: transparent; }
      html.dark-mode #${PANEL_ID} .dksm-gn-limit select option { background: #212632; }
      #${PANEL_ID} .dksm-gn-head-actions { display: flex; gap: 6px; margin-right: 44px; }
      #${PANEL_ID} .dksm-gn-summary { font-size: 13px; margin-bottom: 8px; }
      #${PANEL_ID} .dksm-gn-totals { font-weight: 700; font-size: 14px; }
      #${PANEL_ID} .dksm-gn-timing { opacity: .75; }
      #${PANEL_ID} .dksm-gn-filter { display: flex; gap: 4px; margin-bottom: 6px; flex-wrap: wrap; }
      #${PANEL_ID} .dksm-gn-bulk { margin: 0 0 6px; }
      #${PANEL_ID} .dksm-gn-prow { border-top: 1px solid rgba(128,128,128,.3); padding: 6px 0; }
      #${PANEL_ID} .dksm-gn-here .dksm-gn-pline b { color: #227832; }
      html.dark-mode #${PANEL_ID} .dksm-gn-here .dksm-gn-pline b { color: #6fdc84; }
      #${PANEL_ID} .dksm-gn-pinfo { opacity: .8; font-size: 13px; }
      #${PANEL_ID} .dksm-gn-prow .dksm-gn-actions { margin-top: 4px; align-items: center; }
      #${PANEL_ID} a.dksm-gn-open { padding: 6px 12px; border-radius: 6px; background: var(--p-btn); color: inherit; text-decoration: none; }
      #${PANEL_ID} .dksm-gn-ask { font-weight: 600; }
      #${PANEL_ID} .dksm-gn-quiet { flex-basis: 100%; }
      #${PANEL_ID} .dksm-gn-tools { margin-top: 0; padding-top: 0; border-top: 0; }
      #${PANEL_ID} .dksm-gn-tools + .dksm-gn-status { margin: 0 0 6px; }
      #${PANEL_ID} .dksm-gn-status { font-size: 13px; min-height: 1.2em; margin-top: 6px; }
      #puzzleCombinations .controls-inner.dksm-has-notes-tab { padding-bottom: 26px; }
      .dksm-tool-tab { position: absolute; bottom: 0; left: 50%; transform: translateX(-50%); z-index: 5; display: inline-flex;
        align-items: center; gap: 3px; padding: 3px 12px 2px; border-radius: 7px 7px 0 0; background: #227832; color: #fff !important;
        font: 600 12px/1.4 system-ui, sans-serif; white-space: nowrap; cursor: pointer; user-select: none; text-decoration: none !important; }
      .dksm-tool-tab:hover { filter: brightness(1.12); }
      #puzzleCombinations .controls-inner.dksm-has-notes-tab:has(> .dksm-tab-row) { padding-bottom: 37px; }
      .dksm-tab-row { position: absolute; left: 0; right: 0; bottom: 0; z-index: 5; display: flex; justify-content: center; align-items: flex-end; gap: 3px; padding: 0 3px; pointer-events: none; }
      .dksm-tab-row > * { position: relative !important; left: auto !important; bottom: auto !important; transform: none !important; pointer-events: auto;
        flex: 1 1 0; max-width: 64px; min-width: 0 !important; height: 33px !important; padding: 0 !important; font-size: 19px !important; border-radius: 8px 8px 0 0 !important; }
      .dksm-tab-row > .dksm-tool-tab { justify-content: center; box-sizing: border-box; }
      #dksm-notes-flash { position: fixed; z-index: 2147483645; left: 50%; top: 18%; transform: translateX(-50%); max-width: 90vw;
        padding: 8px 14px; border-radius: 6px; background: rgba(34,120,50,.95); color: #fff; text-align: center;
        font: 600 15px/1.3 system-ui, sans-serif; pointer-events: none; box-shadow: 0 3px 12px rgba(0,0,0,.3); }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  // ---- Tampermonkey menu: one on/off item, on puzzle pages ----
  if (ON_PUZZLE && typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('Cell notes: on / off', () => {
      settings = Object.assign({}, settings, { enabled: !on() });
      saveSettings();
      applyOnOff();
    });
  }

  // ---- DKS Scripts settings panel (scripts/dks-settings.user.js) ----
  // Scripts can't read each other's Tampermonkey storage, so they talk through the page, two ways at once:
  // attributes on a shared hidden element (#dksm-bus), which every script sees whatever sandbox it runs in,
  // and page events carrying JSON strings. This script announces itself and its settings; the settings
  // script sends back changes, which are saved here and applied at once.
  const HUB_ID = 'cell-notes';
  const HUB_SCHEMA = [
    { key: 'enabled', label: 'On' },
    { key: 'marks', label: 'Show note letters on the grid' },
    { key: 'quietRemoval', label: 'Over the puzzle limit, remove the oldest notes without asking' },
    { key: 'hoverPeek', label: 'Laptop/Desktop: rest the mouse on a letter to see its notes' },
    { key: 'touchPeek', label: 'Touchscreen: select a note\u2019s cells to see it' },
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
    const json = JSON.stringify({ id: HUB_ID, name: 'Cell notes', version, settings: HUB_SCHEMA, values: settings });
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
    if (ON_PUZZLE) applyOnOff();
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
  installHoverPeek();
  let tries = 0;
  const wait = setInterval(() => {
    tries += 1;
    if (install() || tries > 40) clearInterval(wait);
  }, 250);
})();
