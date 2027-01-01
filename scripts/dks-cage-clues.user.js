// ==UserScript==
// @name         DKS Scripts: Cage clues
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.2.1
// @description  On Daily Killer Sudoku's Greater-Than puzzles: write your own clue, a number or a range, in a cage that has no sum, and see its combinations. = on Laptop/Desktop, the Clue tab of the long-press menu on Touchscreen.
// @author       Clark Burbidge
// @copyright    2026, Clark Burbidge
// @license      GPL-3.0-only; https://www.gnu.org/licenses/gpl-3.0.html
// @match        https://www.dailykillersudoku.com/*
// @match        https://dailykillersudoku.com/*
// @updateURL    https://gist.github.com/clarkburbidge/af6652ce9226ddcfb3ef91e5848a3b56/raw/dks-cage-clues.user.js
// @downloadURL  https://gist.github.com/clarkburbidge/af6652ce9226ddcfb3ef91e5848a3b56/raw/dks-cage-clues.user.js
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==

// ============================================================================================
// WHAT THIS SCRIPT DOES
// In a Greater-Than puzzle some cages have no sum. This script lets you write your own clue there: a number (16)
// or a range (7-11), shown in orange where the site puts a cage sum. The Combinations window, which the site leaves
// empty for these cages, lists the clue's combinations. You type every clue yourself: nothing is worked out from
// your notes, the greater-than signs or the solution. A single-number clue also counts as its cage's sum in the
// "Combined sum" of the cages you select and in the Innies and outies script, in orange with a warning.
//
// WHAT IT TOUCHES (a summary for anyone checking the code before installing)
// - Network: none. It never sends or fetches anything.
// - Storage: Tampermonkey values only: 'dksm.clues' (its on/off settings) and one value per puzzle with clues,
//   'dksm.clues.puzzle.<puzzle number>', holding each clue and which of its combinations you faded.
// - The page: the clue drawn on the site's grid canvas, a small box to type it in, a Clue tab in the Long-press
//   menu, a short green sign over the grid, a small tag showing a clue that had no room, and the clue's combinations in the Combinations window.
//   Text only, never HTML. It also uses the hidden #dksm-bus element that the DKS Scripts settings panel shares.
// - Keys: = opens the box for the cursor's cage. In Combinations, Right and Left open and fold a total.
// - The site's code: it adds a step to the site's drawing of the cages, to its Combinations window and to Start
//   Again, and puts its changes on the site's Undo list. The site's own cage data is never changed (a sum put there
//   would spoil the site's saved games), and neither are your digits and notes.
// - For the other DKS Scripts it offers W.__dksmCageClues: on(), clueAt(cell), sumFor(cage) and combosFor(cage), and fires the
//   event 'dksm:cage-clues' when a clue or a fade changes.
//
// HOW A CLUE IS SHOWN
// - A number is always shown: it takes the room a cage sum would, and note letters and corner marks move over.
// - A range is wider. With a note letter in the cell, or a corner mark in the top left corner, it becomes a ?.
//   The mouse on that cell shows the range; so does selecting a cell of the cage (for 3 seconds).
// - Combinations: a number's are listed as the site lists a sum's. A range has a row for each total. When they all
//   fit, all are open; else one at a time. The list scrolls inside the window.
// - Start Again takes the puzzle's clues off. Each change of a clue is one step on Undo.
// ============================================================================================

(function () {
  'use strict';

  // The site's own JS objects (DKS) live on the page window; Tampermonkey may sandbox `window`.
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  // Puzzle pages only. Elsewhere the script just answers the settings panel, so a new install shows there too.
  const ON_PUZZLE = /^\/(?:[mkd]\/)?puzzle\//.test(location.pathname);

  const SETTINGS_KEY = 'dksm.clues';
  const DATA_PREFIX = 'dksm.clues.puzzle.';
  const DEFAULTS = { enabled: true, comboNumber: true, comboRange: true, houseSums: true };
  const PATCH_FLAG = '__dksmCageClues';
  const STYLE_ID = 'dksm-clue-style';
  const BOX_ID = 'dksm-clue-box';
  const TAG_ID = 'dksm-clue-tag';
  const MENU_ID = 'dksm-unit-popup'; // the Long-press menu
  const DASH = '\u2013';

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
  const touch = () => document.documentElement.classList.contains('touchscreen-layout');
  const canPlay = () => {
    const p = puzzle();
    return !!(p && p._unpackedOkay && (typeof p.isUserInteractionEnabled !== 'function' || p.isUserInteractionEnabled()));
  };
  // A Greater-Than puzzle, by the site's own type; and a cage in it with no sum.
  function isGreaterThan() {
    const b = board();
    const C = W.DKS && W.DKS.Constants;
    return !!(b && b._cages && C && C.GREATER_THAN_KILLER_SUDOKU !== undefined && b._type === C.GREATER_THAN_KILLER_SUDOKU);
  }
  const takesClue = (cage) => !!(cage && cage.cells && !cage.sum && isGreaterThan());
  const indexOf = (cage) => { const b = board(); return b && b._cages ? b._cages.indexOf(cage) : -1; };
  const homeCell = (cage) => (typeof cage.getCellThatWouldHoldSum === 'function' ? cage.getCellThatWouldHoldSum() : cage._cellThatWouldHoldSum);

  // ---- the clues of this puzzle: { cage index: { lo, hi } }, a number has lo === hi ----
  let clues = {};
  let puzzleKey = null;
  let installed = false;
  const textOf = (c) => (c.lo === c.hi ? String(c.lo) : c.lo + DASH + c.hi);
  const clueOf = (cage) => (on() && takesClue(cage) ? clues[indexOf(cage)] || null : null);
  // The smallest and largest sums a cage of this size can have.
  function limits(cage) {
    const k = cage.cells.length, n = board().size;
    return { min: (k * (k + 1)) / 2, max: (k * (2 * n - k + 1)) / 2 };
  }
  // "16" or "7-11" to { lo, hi }; '' to null; anything a cage of this size can't have to an { error }.
  function parse(text, cage) {
    const t = String(text).trim();
    if (!t) return null;
    const m = /^(\d{1,2})(?:[-\u2013](\d{1,2}))?$/.exec(t);
    const lim = limits(cage);
    const error = `${cage.cells.length} cells: ${lim.min}${DASH}${lim.max}`;
    if (!m) return { error };
    let lo = +m[1], hi = m[2] === undefined ? lo : +m[2];
    if (lo > hi) [lo, hi] = [hi, lo];
    if (lo < lim.min || hi > lim.max) return { error };
    return { lo, hi };
  }

  // ---- the combinations of a clue: the site's own Combination objects, kept so that Undo finds the same ones ----
  const made = new Map(); // "cage index:total" -> an array of the site's Combinations
  const nameOf = (total, combo) => total + ':' + Array.from(combo.values).join('');
  function combosOfTotal(cage, total) {
    const key = indexOf(cage) + ':' + total;
    if (!made.has(key)) made.set(key, Array.from(new W.DKS.Combinations(total, cage.cells.length, board().size).combinations));
    return made.get(key);
  }
  // [[total, [combinations]], ...] for a clue.
  function groups(cage, clue) {
    const out = [];
    for (let t = clue.lo; t <= clue.hi; t++) out.push([t, combosOfTotal(cage, t)]);
    return out;
  }
  const wantsCombos = (clue) => !!clue && (clue.lo === clue.hi ? settings.comboNumber !== false : settings.comboRange !== false);
  function fadedOf(cage, clue) {
    const out = [];
    for (const [t, list] of groups(cage, clue)) for (const c of list) if (!c.isEnabled) out.push(nameOf(t, c));
    return out;
  }
  // Set every combination made for this cage: faded when its name is in the list and its total in the clue.
  function setFaded(cage, clue, faded) {
    const i = indexOf(cage);
    for (const [key, list] of made) {
      const [ci, t] = key.split(':').map(Number);
      if (ci !== i) continue;
      const inside = clue && t >= clue.lo && t <= clue.hi;
      for (const c of list) c.isEnabled = !(inside && faded.indexOf(nameOf(t, c)) >= 0);
    }
  }

  // ---- saving ----
  const stateOf = (cage) => {
    const c = clues[indexOf(cage)];
    return c ? { lo: c.lo, hi: c.hi, faded: fadedOf(cage, c) } : null;
  };
  let savedText = '';
  function save() {
    if (!puzzleKey) return;
    const all = {};
    for (const i of Object.keys(clues)) all[i] = stateOf(board()._cages[i]);
    const text = JSON.stringify(all);
    if (text === savedText) return;
    savedText = text;
    gmSet(puzzleKey, Object.keys(all).length ? all : null);
    document.dispatchEvent(new CustomEvent('dksm:cage-clues'));
  }
  function applyState(cage, s) {
    const i = indexOf(cage);
    const lim = limits(cage);
    const ok = s && s.lo >= lim.min && s.hi <= lim.max && s.lo <= s.hi && Math.floor(s.lo) === s.lo && Math.floor(s.hi) === s.hi;
    if (ok) clues[i] = { lo: s.lo, hi: s.hi }; else delete clues[i];
    if (ok) groups(cage, clues[i]);
    setFaded(cage, clues[i], (ok && Array.isArray(s.faded) && s.faded) || []);
  }
  function load() {
    const p = puzzle();
    let id = null;
    try { id = p && typeof p.id === 'function' ? String(p.id()) : null; } catch (e) { /* ignore */ }
    puzzleKey = id ? DATA_PREFIX + id : null;
    clues = {};
    const saved = puzzleKey ? gmGet(puzzleKey, null) : null;
    if (saved && typeof saved === 'object') {
      for (const i of Object.keys(saved)) {
        const cage = board()._cages[i];
        if (takesClue(cage)) applyState(cage, saved[i]);
      }
    }
    savedText = JSON.stringify(Object.fromEntries(Object.keys(clues).map((i) => [i, stateOf(board()._cages[i])])));
  }

  // ---- Undo: one site Undo step per change of a clue ----
  // The site's Undo restores a cell from what Cell.toUndoListEntry() recorded: it sets entry.cell.value and calls
  // entry.cell.render(). A stand-in "cell" here holds the cage's clue (and its fades) as its value, and puts it back
  // when the site renders it. Redo asks the same stand-in how things are now.
  function recordUndo(cage) {
    const p = puzzle();
    if (!p || typeof p.addCellsToUndoList !== 'function') return;
    try {
      let value = JSON.stringify(stateOf(cage));
      const stand = new W.Object();
      stand.value = value;
      stand.row = -1;
      stand.column = -1;
      stand.toUndoListEntry = forPage(() => {
        const e = new W.Object();
        e.cell = stand;
        e.value = value;
        e.pencilMarks = new W.Array();
        e.underlinePencilMarks = false;
        e.addQuestionMarkToPencilMarks = false;
        return e;
      });
      stand.removeErrorTint = forPage(() => {});
      stand.render = forPage(() => {
        applyState(cage, JSON.parse(String(stand.value)));
        value = JSON.stringify(stateOf(cage));
        save();
        redraw();
        showCombos();
      });
      const list = new W.Array();
      list.push(stand);
      p.addCellsToUndoList(list);
      // From here on the stand-in answers with how the clue is now (Redo reads it before putting things back).
      stand.toUndoListEntry = forPage(() => {
        const e = new W.Object();
        e.cell = stand;
        e.value = JSON.stringify(stateOf(cage));
        e.pencilMarks = new W.Array();
        e.underlinePencilMarks = false;
        e.addQuestionMarkToPencilMarks = false;
        return e;
      });
    } catch (e) { /* the clue still changes, without an Undo step */ }
  }

  // Write, change or (clue null) take off a cage's clue.
  function setClue(cage, clue) {
    if (!takesClue(cage) || !canPlay()) return false;
    const was = clues[indexOf(cage)];
    if (!was && !clue) return false;
    if (was && clue && was.lo === clue.lo && was.hi === clue.hi) return false;
    recordUndo(cage);
    applyState(cage, clue ? { lo: clue.lo, hi: clue.hi, faded: was ? fadedOf(cage, was) : [] } : null);
    const p = puzzle();
    if (p) p._hasChangedSinceLastSave = true;
    save();
    redraw();
    showCombos();
    return true;
  }

  // ---- drawing on the grid ----
  // The clue goes on the site's canvas inside its own drawing of the cages, so Mag's close-up has it too. The cage
  // line leaves a gap for it, as it does for a sum: the gap is left out of the area the site may draw in.
  const isDark = () => document.documentElement.classList.contains('dark-mode');
  // A range has no room with a note letter in the cell or a mark in the top left corner (the 4th corner mark).
  function crowded(cage) {
    const c = homeCell(cage);
    const el = c && c.element && c.element[0];
    return !!el && (!!el.querySelector('.dksm-gn-marks > *') || el.querySelectorAll('.dksm-cm').length >= 4);
  }
  const shownText = (cage, clue) => (clue.lo !== clue.hi && crowded(cage) ? '?' : textOf(clue));
  const ruler = document.createElement('canvas').getContext('2d');
  // { text, px, width } of a clue as drawn, in the site's canvas units.
  function measure(cage, clue, given) {
    const text = given || shownText(cage, clue);
    const H = W.DKS.Constants.PUZZLE_CAGE_SUM_HEIGHT;
    const px = text.indexOf(DASH) > 0 ? Math.round(H * 0.8) : Math.floor(H);
    ruler.font = '600 ' + px + 'px sans-serif';
    return { text, px, width: ruler.measureText(text).width };
  }
  function drawWithClues(b, ctx, original) {
    const C = W.DKS.Constants;
    const spots = [];
    if (on() && isGreaterThan()) {
      for (const cage of b._cages) {
        const clue = clueOf(cage);
        if (!clue) continue;
        const c = homeCell(cage);
        const m = measure(cage, clue);
        spots.push({ m, x: C.PUZZLE_BORDER_SIZE + c.column * b._cellSize + C.PUZZLE_CAGE_MARGIN, y: C.PUZZLE_BORDER_SIZE + c.row * b._cellSize + C.PUZZLE_CAGE_MARGIN });
      }
    }
    if (!spots.length) return original();
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, C.PUZZLE_CANVAS_SIZE, C.PUZZLE_CANVAS_SIZE);
    for (const s of spots) ctx.rect(s.x - 2, s.y - 2, s.m.width + 5, s.m.px + 2);
    ctx.clip('evenodd');
    const result = original();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = isDark() ? '#ffa94d' : '#b84e00';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    for (const s of spots) {
      ctx.font = '600 ' + s.m.px + 'px sans-serif';
      ctx.fillText(s.m.text, s.x - (s.m.text[0] === '1' ? 1 : 0), s.y + s.m.px);
    }
    ctx.restore();
    return result;
  }
  // Draw the canvas again as the site does (lines, given digits, cages, signs), without touching the cells.
  let drawn = '';
  const look = () => (on() && isGreaterThan() ? board()._cages.map((g) => { const c = clueOf(g); return c ? shownText(g, c) : ''; }).join('|') : '');
  function redraw() {
    const b = board();
    if (!b || !b._ctx || !isGreaterThan()) return;
    const CS = W.DKS.Constants.PUZZLE_CANVAS_SIZE;
    drawn = look();
    b._ctx.clearRect(0, 0, CS, CS);
    b._drawGridlines(b._ctx);
    b._drawFixedNumbers(b._ctx);
    b._drawCages(b._ctx);
    b._drawRelationships(b._ctx);
    document.dispatchEvent(new CustomEvent('dksm:cage-clues'));
    updateTag();
  }
  // The clue as it stands on the grid now. Not worked out afresh: another script may ask while it has a cell's
  // letters or marks off to draw them again, and a ? would look like a range with room.
  function drawnText(cage, clue) {
    const t = drawn.split('|')[indexOf(cage)];
    return t === '?' || t === textOf(clue) ? t : '';
  }
  // Note letters and corner marks come and go in the cells: when that changes what a clue looks like, draw again.
  function watchCells() {
    let queued = false;
    new MutationObserver(() => {
      if (queued || !Object.keys(clues).length) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; try { if (look() !== drawn) redraw(); } catch (e) { /* ignore */ } });
    }).observe(board()._element[0], { childList: true, subtree: true });
  }

  // ---- the tag: a clue that had no room ----
  // The mouse on a cell with a ? shows its range while it stays there. Selecting a cell of the cage (Touchscreen, and
  // the arrow keys) shows it for 3 seconds, so it doesn't stay in the way. It never takes a tap or a click.
  let hovered = null;
  let selectedShown = null;
  let tagTimer = 0;
  const hideTag = () => { const e = document.getElementById(TAG_ID); if (e) e.remove(); };
  function showTag(cage) {
    hideTag();
    const clue = clueOf(cage);
    if (!clue || shownText(cage, clue) !== '?') return;
    const c = homeCell(cage);
    const el = c.element && c.element[0];
    const host = board()._element[0].parentElement.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (r.right <= host.left || r.left >= host.right || r.bottom <= host.top || r.top >= host.bottom) return; // out of Mag's view
    const tag = document.createElement('div');
    tag.id = TAG_ID;
    tag.className = 'dksm-clue-tag'; // Cell notes keeps its peek clear of it
    tag.textContent = textOf(clue);
    document.body.appendChild(tag);
    const t = tag.getBoundingClientRect();
    // Above the cell; in the top row below it, so it never leaves the grid (the site's adverts stay clear).
    const top = r.top - t.height - 3 >= host.top ? r.top - t.height - 3 : r.bottom + 3;
    const left = Math.max(host.left + 2, Math.min(host.right - t.width - 2, r.left + r.width / 2 - t.width / 2));
    tag.style.left = left + window.scrollX + 'px';
    tag.style.top = top + window.scrollY + 'px';
  }
  function updateTag() {
    if (hovered) showTag(hovered);
    else if (selectedShown && tagTimer) showTag(selectedShown);
    else hideTag();
  }
  function selectedCage() {
    const b = board();
    const cells = (b && b.highlightedCells) || [];
    if (!cells.length) return null;
    const cage = cells[0].cage;
    for (let i = 1; i < cells.length; i++) if (cells[i].cage !== cage) return null;
    return cage || null;
  }
  function onSelection() {
    const cage = selectedCage();
    if (cage === selectedShown) return;
    selectedShown = cage;
    clearTimeout(tagTimer);
    tagTimer = 0;
    if (cage && clueOf(cage)) tagTimer = setTimeout(() => { tagTimer = 0; updateTag(); }, 3000);
    updateTag();
  }
  function installHover() {
    document.addEventListener('mousemove', (e) => {
      if (touch()) return;
      let cage = null;
      const b = board();
      if (b && Object.keys(clues).length && e.target && e.target.closest && b._element[0].contains(e.target)) {
        const c = b._getCellFromPosition({ x: e.clientX, y: e.clientY });
        if (c && c.cage && homeCell(c.cage) === c && clueOf(c.cage)) cage = c.cage;
      }
      if (cage !== hovered) { hovered = cage; updateTag(); }
    }, { passive: true });
    document.documentElement.addEventListener('mouseleave', () => { if (hovered) { hovered = null; updateTag(); } });
    window.addEventListener('resize', updateTag);
  }

  // ---- the Combinations window ----
  // The site hands the window the selected cage's list. For a cage with a clue it gets the clue's own, one flat list
  // of the site's Combinations, so fading, Undo, Reset and the other scripts' keys and tabs work as with a sum.
  let shown = null; // { cage, clue, list } while a clue's combinations are in the window
  const openTotal = {}; // cage index -> the total last opened
  function listFor(cage, clue) {
    const list = new W.DKS.Combinations(0, 0, board().size);
    const flat = new W.Array();
    for (const [, combos] of groups(cage, clue)) for (const c of combos) flat.push(c);
    list.combinations = flat;
    return list;
  }
  // After the site chose what the window shows.
  function showCombos() {
    const p = puzzle();
    const w = p && p._combinations;
    if (!w) return;
    const cage = selectedCage();
    const clue = cage && clueOf(cage);
    if (wantsCombos(clue)) {
      shown = { cage, clue, list: listFor(cage, clue) };
      w.setCombinations(shown.list);
    } else if (shown && w._combinations === shown.list) {
      shown = null;
      w.clear();
    } else shown = null;
    combinedSum(w);
  }

  // ---- a single-number clue in the house sums ----
  // It counts as the cage's sum in the site's "Combined sum" line, and in Innies and outies (through sumFor below).
  // The site's own cage.sum is never written.
  const sumOfClue = (cage) => {
    const c = settings.houseSums !== false && clueOf(cage);
    return c && c.lo === c.hi ? c.lo : 0;
  };
  const sumWarning = (n) => (n > 1 ? 'This uses cage clues you entered. If a clue isn\u2019t correct, ' : 'This uses a cage clue you entered. If the clue isn\u2019t correct, ');
  let combined = null; // the "Combined sum" shown now, when a clue is in it: { sum, cells, clues }
  let siteUpdate = null; // the site's own update of the window
  // The site's rule with clues counted: every cage wholly selected gives its sum, and any other selected cell its
  // digit; with no whole cage, or a cell left empty, there is no sum. Null when no clue is in it.
  function sumWithClues() {
    const cells = Array.from(board().highlightedCells || []);
    const cages = Array.from(new Set(cells.map((c) => c.cage)));
    if (cages.length < 2) return null;
    const whole = new Set();
    let sum = 0, used = 0, loose = false;
    for (const cage of cages) {
      if (!cage || cells.filter((c) => c.cage === cage).length !== cage.cells.length) continue;
      const own = cage.sum || sumOfClue(cage);
      if (!own) continue;
      if (!cage.sum) used++;
      whole.add(cage);
      sum += own;
    }
    if (!used) return null;
    for (const c of cells) {
      if (whole.has(c.cage)) continue;
      if (!c.value) return null;
      sum += c.value;
      loose = true;
    }
    return { sum, cells: loose, clues: used };
  }
  function combinedSum(w) {
    const now = sumWithClues();
    if (now) {
      combined = now;
      w.displaySum(now.sum, now.cells);
    } else if (combined) {
      combined = null;
      if (siteUpdate) siteUpdate.call(puzzle());
    }
  }
  // The site drew the sum: in the clue's orange, with the warning under it (once in the window).
  function markCombined(w) {
    const root = w._element && w._element[0];
    const box = root && root.querySelector(':scope > .combinations-sum-container');
    if (!box || !combined || w._sum !== combined.sum) return;
    box.classList.add('dksm-clue-sum');
    if (root.querySelector('.dksm-clue-warn')) return;
    const warn = document.createElement('div');
    warn.className = 'dksm-clue-warn';
    warn.textContent = sumWarning(combined.clues) + 'this sum won\u2019t be either.';
    (box.firstElementChild || box).appendChild(warn);
  }
  // The site drew the window: a range's rows go under their totals.
  function arrange() {
    const p = puzzle();
    const w = p && p._combinations;
    const root = w && w._element && w._element[0];
    if (!root) return;
    for (const old of root.querySelectorAll(':scope > .dksm-clue-list')) old.remove();
    if (!shown || w._combinations !== shown.list || shown.clue.lo === shown.clue.hi) return;
    const rows = new Map();
    for (const r of root.querySelectorAll(':scope > .combination-container')) rows.set(r.combination, r);
    if (!rows.size) return; // hidden by the site's Hide
    const box = document.createElement('div');
    box.className = 'dksm-clue-list';
    const tall = root.clientHeight;
    box.style.setProperty('--dksm-clue-row', Math.max(24, Math.min(40, Math.round(tall * 0.13))) + 'px');
    for (const [total, combos] of groups(shown.cage, shown.clue)) {
      const head = document.createElement('div');
      head.className = 'dksm-clue-total';
      head.tabIndex = -1;
      head.setAttribute('role', 'button');
      head.dataset.total = total;
      const mark = document.createElement('i');
      const num = document.createElement('b');
      num.textContent = total;
      const count = document.createElement('span');
      head.append(mark, num, count);
      const body = document.createElement('div');
      body.className = 'dksm-clue-combos';
      for (const c of combos) { const r = rows.get(c); if (r) { r.style.width = ''; body.appendChild(r); } }
      head.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); toggleTotal(box, total); });
      box.append(head, body);
    }
    root.insertBefore(box, root.firstChild);
    counts(box);
    fold(box);
  }
  // How many combinations each total has left: "4", or "3 of 4" after a fade.
  function counts(box) {
    if (!shown || !box) return;
    for (const [total, combos] of groups(shown.cage, shown.clue)) {
      const head = box.querySelector('[data-total="' + total + '"]');
      if (!head) continue;
      const left = combos.filter((c) => c.isEnabled).length;
      head.lastChild.textContent = left === combos.length ? String(left) : left + ' of ' + combos.length;
      head.classList.toggle('dksm-clue-out', !left);
    }
  }
  const heads = (box) => [...box.querySelectorAll('.dksm-clue-total')];
  function setOpen(head, open) {
    head.classList.toggle('dksm-clue-open', open);
    head.setAttribute('aria-expanded', String(open));
    head.firstChild.textContent = open ? '\u25bc' : '\u25b6';
    head.nextSibling.hidden = !open;
  }
  // Every total open when they all fit; else the one last opened (the first to start with; none if you folded it).
  function fold(box) {
    const list = heads(box);
    for (const h of list) setOpen(h, true);
    box.dataset.fits = box.clientHeight > 0 && box.scrollHeight <= box.clientHeight + 1 ? '1' : '';
    if (box.dataset.fits) return;
    const i = indexOf(shown.cage);
    let want = openTotal[i];
    if (want === undefined || (want !== null && (want < shown.clue.lo || want > shown.clue.hi))) want = shown.clue.lo;
    for (const h of list) setOpen(h, +h.dataset.total === want);
    const open = list.find((h) => +h.dataset.total === want);
    if (open) bringIn(box, open);
  }
  // Scroll the list (never the page) so an opened total and its combinations show.
  function bringIn(box, head) {
    const top = head.offsetTop, end = head.nextSibling.offsetTop + head.nextSibling.offsetHeight;
    if (end > box.scrollTop + box.clientHeight) box.scrollTop = Math.min(top, end - box.clientHeight);
    if (top < box.scrollTop) box.scrollTop = top;
  }
  function toggleTotal(box, total, want) {
    const head = box.querySelector('[data-total="' + total + '"]');
    if (!head || !shown) return;
    const open = want === undefined ? !head.classList.contains('dksm-clue-open') : want;
    if (!box.dataset.fits) {
      for (const h of heads(box)) if (h !== head) setOpen(h, false);
      openTotal[indexOf(shown.cage)] = open ? total : null;
    }
    setOpen(head, open);
    if (open) bringIn(box, head);
  }
  function fadesChanged() {
    const p = puzzle();
    const root = p && p._combinations && p._combinations._element && p._combinations._element[0];
    counts(root && root.querySelector('.dksm-clue-list'));
    save();
  }
  function installCombos() {
    const p = puzzle();
    const pp = W.DKS.Puzzle && W.DKS.Puzzle.prototype;
    const lp = W.DKS.CombinationsList && W.DKS.CombinationsList.prototype;
    if (pp && typeof pp._updateCombinationsListBasedOnHighlightedCells === 'function') {
      const update = pp._updateCombinationsListBasedOnHighlightedCells;
      siteUpdate = update;
      pp._updateCombinationsListBasedOnHighlightedCells = forPage(function () {
        if (this === puzzle()) combined = null; // the site works its sum out afresh
        const result = update.apply(this, arguments);
        try { if (this === puzzle()) { showCombos(); onSelection(); } } catch (e) { /* never break the site */ }
        return result;
      });
    }
    if (lp && typeof lp._render === 'function') {
      const render = lp._render;
      lp._render = forPage(function () {
        const result = render.apply(this, arguments);
        try { if (this === p._combinations) { arrange(); markCombined(this); if (shown) save(); } } catch (e) { /* never break the site */ }
        return result;
      });
    }
    const root = document.getElementById('puzzleCombinations');
    if (!root) return;
    // A click on a combination fades it without drawing the window again.
    root.addEventListener('click', () => { if (shown) setTimeout(fadesChanged, 0); }, true);
    // Right opens a total and Left folds it, when the keyboard is on one (Enter and Space press it). Down from an
    // open total goes to its first combination, wherever that is on the row; the other moves are Shortcuts'.
    window.addEventListener('keydown', (e) => {
      const h = document.activeElement;
      if (!h || !h.classList || !h.classList.contains('dksm-clue-total') || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      let first = null;
      if (e.key === 'ArrowDown') {
        const next = h.nextElementSibling;
        first = next && next.classList.contains('dksm-clue-combos') ? [...next.querySelectorAll('.combination-container')].find((x) => x.getClientRects().length) : null;
        if (!first) return;
      } else if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (first) {
        if (!first.hasAttribute('tabindex')) first.setAttribute('tabindex', '-1');
        first.focus({ preventScroll: true });
        first.scrollIntoView({ block: 'nearest' });
        return;
      }
      toggleTotal(h.parentElement, +h.dataset.total, e.key === 'ArrowRight');
    }, true);
    // The window changes size (or its tab opens on a phone): work out again what fits.
    try {
      let last = 0;
      new ResizeObserver(() => {
        const w = puzzle()._combinations._element[0];
        if (w.clientHeight !== last) { last = w.clientHeight; if (shown && w.querySelector('.dksm-clue-list')) arrangeAgain(w); }
      }).observe(p._combinations._element[0]);
    } catch (e) { /* ignore */ }
  }
  function arrangeAgain(root) {
    const box = root.querySelector('.dksm-clue-list');
    box.style.setProperty('--dksm-clue-row', Math.max(24, Math.min(40, Math.round(root.clientHeight * 0.13))) + 'px');
    fold(box);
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

  // ---- writing a clue ----
  // The same field in the box (=) and in the Long-press menu's Clue tab. It is not a text box, so a phone's own
  // keyboard stays down: the tab has its own digits, and keys typed on a real keyboard go in too.
  function clueEntry(cage, withPad, done) {
    const old = clues[indexOf(cage)];
    let text = old ? textOf(old) : '';
    let fresh = true; // the first digit replaces the old clue
    const wrap = document.createElement('div');
    wrap.className = 'dksm-clue-entry';
    const line = document.createElement('div');
    line.className = 'dksm-clue-line';
    const field = document.createElement('div');
    field.className = 'dksm-clue-field';
    field.tabIndex = 0;
    field.setAttribute('role', 'textbox');
    field.setAttribute('aria-label', 'Cage clue');
    const info = document.createElement('div');
    info.className = 'dksm-clue-info';
    line.append(field, info);
    wrap.appendChild(line);
    const show = (error) => {
      field.textContent = text;
      field.classList.toggle('dksm-clue-bad', !!error);
      info.textContent = error || 'A number, or a range ';
      if (!error) {
        const ex = document.createElement('span');
        ex.style.whiteSpace = 'nowrap';
        ex.textContent = 'like 13' + DASH + '17';
        info.appendChild(ex);
      }
    };
    const put = (ch) => {
      if (fresh && ch !== DASH) text = '';
      fresh = false;
      if (ch === DASH) { if (!text || text.indexOf(DASH) >= 0) return; text += DASH; } else {
        const last = text.split(DASH).pop();
        if (last.length >= 2 || (!last && ch === '0')) return;
        text += ch;
      }
      show();
    };
    const back = () => { fresh = false; text = text.slice(0, -1); show(); };
    const saveIt = () => {
      const clue = parse(text.replace(/\u2013$/, ''), cage);
      if (clue && clue.error) { show(clue.error); return; }
      if (!clue) { clearIt(); return; }
      setClue(cage, clue);
      done();
      const now = clueOf(cage);
      if (now) showSign('=', 'Clue ' + textOf(now));
    };
    const clearIt = () => {
      const gone = setClue(cage, null);
      done();
      if (gone) showSign('=', 'Clue removed'); else showSign('=', 'No clue', true);
    };
    const button = (label, act, cls, letter) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'dksm-clue-b' + (cls ? ' ' + cls : '');
      if (letter) keyLabel(b, label, letter); else b.textContent = label;
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); act(); });
      return b;
    };
    if (withPad) {
      const pad = document.createElement('div');
      pad.className = 'dksm-clue-pad';
      for (const d of '1234567890') pad.appendChild(button(d, () => put(d)));
      wrap.appendChild(pad);
    }
    const row = document.createElement('div');
    row.className = 'dksm-clue-row';
    if (withPad) {
      const dash = button(DASH, () => put(DASH));
      dash.setAttribute('aria-label', 'To (for a range)');
      const del = button('\u232b', back);
      del.setAttribute('aria-label', 'Delete');
      row.append(dash, del);
    }
    row.append(button('Clear', clearIt, 'dksm-pop-red', 'c'), button('Save', saveIt, 'dksm-pop-main', 's'));
    wrap.appendChild(row);
    // Typed keys, wherever the keyboard is in the entry. Arrows, Tab and Esc stay with the pop-up.
    wrap.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      let used = true;
      if (/^[0-9]$/.test(e.key)) put(e.key);
      else if (e.key === '-' || e.key === DASH) put(DASH);
      else if (e.key === 'Backspace' || e.key === 'Delete') back();
      else if (e.key === 'Enter' && e.target === field) saveIt();
      else if (/^c$/i.test(e.key)) clearIt();
      else if (/^s$/i.test(e.key)) saveIt();
      else used = false;
      if (used) { e.preventDefault(); e.stopPropagation(); }
    });
    show();
    return { wrap, field };
  }

  // The box for = : beside the cage, in the grid's own space.
  function closeBox() {
    const e = document.getElementById(BOX_ID);
    if (!e) return;
    popClosed(e);
    e.remove();
    const p = puzzle();
    if (p && typeof p.focus === 'function' && !newestPop()) p.focus();
  }
  function openBox(cage) {
    closeBox();
    const box = document.createElement('div');
    box.id = BOX_ID;
    box.className = 'dksm-pop';
    const title = document.createElement('div');
    title.className = 'dksm-pop-title';
    title.textContent = 'Cage clue';
    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'dksm-pop-x';
    x.textContent = '\u2715';
    x.setAttribute('aria-label', 'Close');
    x.addEventListener('click', closeBox);
    const entry = clueEntry(cage, touch(), closeBox);
    box.append(title, x, entry.wrap);
    for (const t of ['mousedown', 'touchstart']) box.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
    document.body.appendChild(box);
    // Below the cage when there is room in the grid, else above it; never outside the grid's width.
    const host = board()._element[0].parentElement.getBoundingClientRect();
    const rects = Array.from(cage.cells).map((c) => c.element[0].getBoundingClientRect());
    const top = Math.min(...rects.map((r) => r.top)), bottom = Math.max(...rects.map((r) => r.bottom)), left = Math.min(...rects.map((r) => r.left));
    const r = box.getBoundingClientRect();
    const y = bottom + 8 + r.height <= host.bottom ? bottom + 8 : Math.max(host.top, top - 8 - r.height);
    box.style.left = Math.max(4, Math.min(host.right - r.width, left)) + window.scrollX + 'px';
    box.style.top = y + window.scrollY + 'px';
    kbdPop(box, {
      close: closeBox, name: 'Cage clue',
      keys: [['0' + DASH + '9 and -', 'A number, or a range'], ['Enter or S', 'Save'], ['C', 'Clear'], ['Esc', 'Close']],
    });
    popFocus(box, entry.field);
  }
  function installKeys() {
    window.addEventListener('keydown', (e) => {
      if (e.key !== '=' || e.ctrlKey || e.altKey || e.metaKey || !on() || !canPlay()) return;
      if (isTyping(e.target) || newestPop()) return;
      if (W.DKS.modal && W.DKS.modal.isVisible && W.DKS.modal.isVisible()) return;
      const b = board();
      const cage = selectedCage() || (b && b._currentCursor && b._currentCursor.cage);
      if (!takesClue(cage)) {
        if (cage && cage.sum && isGreaterThan()) showSign('=', 'Has a sum', true);
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      openBox(cage);
    }, true);
    document.addEventListener('mousedown', (e) => { if (document.getElementById(BOX_ID) && !inPop(e)) closeBox(); }, true);
    document.addEventListener('touchstart', (e) => { if (document.getElementById(BOX_ID) && !inPop(e)) closeBox(); }, { capture: true, passive: true });
    popKeepFocus();
    popTitleFont();
    popEscape((top) => top.id === BOX_ID, closeBox);
  }

  // ---- the Long-press menu's Clue tab (only on a cage without a sum) ----
  function pressedCell() {
    const b = board();
    for (const row of b._cells) for (const c of row) {
      const el = c.element && c.element[0];
      if (el && el.classList.contains('dksm-add-pressed')) return c;
    }
    return b._currentCursor || null;
  }
  function watchMenu() {
    new MutationObserver(() => {
      const pop = document.getElementById(MENU_ID);
      if (!pop || !on() || !canPlay() || pop.querySelector('[data-tab="clue"]')) return;
      const tabs = pop.querySelector('.dksm-unit-tabs');
      const cell = tabs && pressedCell();
      if (!cell || !takesClue(cell.cage)) return;
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'dksm-unit-tab';
      tab.dataset.tab = 'clue';
      tab.textContent = 'Clue';
      const pane = document.createElement('div');
      pane.className = 'dksm-unit-pane';
      pane.dataset.pane = 'clue';
      pane.hidden = true;
      const close = tabs.querySelector('.dksm-unit-close');
      // Runs before the menu's own tab handler (on the row), which then shows the pane.
      tab.addEventListener('click', () => {
        const entry = clueEntry(cell.cage, true, () => { if (close) close.click(); else pop.remove(); });
        pane.textContent = '';
        pane.appendChild(entry.wrap);
        setTimeout(() => { if (pop.isConnected && !pane.hidden) entry.field.focus({ preventScroll: true }); }, 0);
      });
      pop.classList.add('dksm-clue-tabs');
      pop.appendChild(pane);
      // Last before the ✕, after the other scripts' tabs, whichever comes first.
      const place = () => { if (pop.isConnected && tab.nextSibling !== close) tabs.insertBefore(tab, close || null); };
      tabs.insertBefore(tab, close || null);
      setTimeout(place, 0);
    }).observe(document.body, { childList: true });
  }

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

  // ---- for the other DKS Scripts ----
  function installApi() {
    const api = {
      on: () => on(),
      // The clue as drawn in this cell, and how far it reaches across it (0 to 1); null when there is none.
      clueAt: (cell) => {
        try {
          const cage = cell && cell.cage;
          const clue = cage && homeCell(cage) === cell ? clueOf(cage) : null;
          if (!clue) return null;
          const m = measure(cage, clue, drawnText(cage, clue));
          const o = new W.Object();
          o.text = m.text;
          o.reach = Math.min(1, (W.DKS.Constants.PUZZLE_CAGE_MARGIN + m.width) / board()._cellSize);
          return o;
        } catch (e) { return null; }
      },
      // The cage's clue when it is a single number and counts in the house sums, else 0.
      sumFor: (cage) => { try { return sumOfClue(cage); } catch (e) { return 0; } },
      // Every combination of the cage's clue (the site's own objects; isEnabled false = faded), or null.
      combosFor: (cage) => {
        try {
          const clue = clueOf(cage);
          return wantsCombos(clue) ? listFor(cage, clue).combinations : null;
        } catch (e) { return null; }
      },
    };
    try { W.__dksmCageClues = typeof cloneInto === 'function' ? cloneInto(api, W, { cloneFunctions: true }) : api; } catch (e) { /* ignore */ }
  }

  // ---- hooks into the site ----
  function install() {
    const dks = W.DKS;
    const b = board();
    if (!dks || !dks.Board || !dks.Combinations || !b || !b._cells || !b._cages || !b._element || !b._ctx) return false;
    installed = true;
    if (!isGreaterThan()) return true; // every cage has its sum: nothing to do here
    const bp = dks.Board.prototype;
    if (typeof bp._drawCages !== 'function' || bp._drawCages[PATCH_FLAG]) return true;
    const cages = bp._drawCages;
    bp._drawCages = forPage(function (ctx) {
      const original = () => cages.call(this, ctx);
      if (this !== board()) return original();
      let ran = false;
      try { return drawWithClues(this, ctx, () => { ran = true; return original(); }); } catch (e) { return ran ? undefined : original(); }
    });
    bp._drawCages[PATCH_FLAG] = true;
    // Start Again (the site's "Yes" after "Are you sure?") empties the grid and the Undo list: the clues go too.
    if (typeof bp.startAgain === 'function') {
      const again = bp.startAgain;
      bp.startAgain = forPage(function () {
        const result = again.apply(this, arguments);
        try {
          if (this === board() && Object.keys(clues).length) {
            for (const i of Object.keys(clues)) applyState(this._cages[i], null);
            save();
            redraw();
            showCombos();
          }
        } catch (e) { /* ignore */ }
        return result;
      });
    }
    load();
    installCombos();
    installHover();
    installKeys();
    watchMenu();
    watchCells();
    redraw();
    showCombos();
    return true;
  }
  // Show or take away everything when a setting changes.
  function applySettings() {
    if (!installed || !isGreaterThan()) return;
    if (!on()) closeBox();
    redraw();
    showCombos();
  }

  // ---- style ----
  function installStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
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
      #${BOX_ID} { position: absolute; z-index: 2147483640; width: 270px; max-width: calc(100vw - 8px); text-align: left; }
      .dksm-clue-line { display: flex; align-items: center; gap: 12px; margin: 2px 0 10px; }
      .dksm-clue-field { box-sizing: border-box; flex: 0 0 104px; height: 44px; border: 2px solid #227832; border-radius: 6px; background: #fff; color: #b84e00;
        font: 700 24px/40px system-ui, sans-serif; text-align: center; white-space: nowrap; }
      html.dark-mode .dksm-clue-field { background: #181c26; color: #ffa94d; }
      .dksm-clue-field.dksm-clue-bad { border-color: #b3261e; }
      .dksm-clue-field:empty::before { content: "\\200b"; }
      .dksm-clue-field:focus::after { content: ""; display: inline-block; width: 2px; height: 24px; margin-left: 2px; vertical-align: middle; background: currentColor; animation: dksm-clue-blink 1s steps(1) infinite; }
      @keyframes dksm-clue-blink { 50% { opacity: 0; } }
      .dksm-clue-info { font-size: 14px; line-height: 1.35; }
      .dksm-clue-pad { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin-bottom: 8px; }
      .dksm-pop .dksm-clue-pad button { min-height: 42px; padding: 0; font-size: 19px; }
      .dksm-clue-row { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 6px; }
      .dksm-pop .dksm-clue-row button { padding: 4px 2px; }
      #${MENU_ID}.dksm-clue-tabs .dksm-unit-tab { font-size: 14px; padding: 4px 1px; }
      #${TAG_ID} { position: absolute; z-index: 2147483000; padding: 3px 8px; border-radius: 7px; border: 1px solid #b9bfcc; background: #fff; color: #b84e00;
        box-shadow: 0 2px 8px rgba(0,0,0,.35); font: 700 16px/1.25 system-ui, sans-serif; white-space: nowrap; pointer-events: none; }
      html.dark-mode #${TAG_ID} { background: #212632; color: #ffa94d; border-color: #55607a; }
      /* A range in Combinations: a row for each total, scrolling inside the window. */
      .dksm-clue-list { position: relative; height: 100%; overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #8b95ad #262d3c; touch-action: pan-y; }
      .dksm-clue-total { display: flex; align-items: center; gap: 7px; box-sizing: border-box; height: 27px; margin: 0 0 2px; padding: 0 9px; border-radius: 5px; background: #3a445c; cursor: pointer; user-select: none; -webkit-user-select: none; }
      html.touchscreen-layout .dksm-clue-total { height: 31px; }
      .dksm-clue-sum > div:first-child > div:nth-child(2) { color: #ffb35c !important; }
      .dksm-clue-sum .dksm-clue-warn { font-size: 12px; line-height: 1.3; color: #ffb35c; padding: 2px 8px 34px; }
      .dksm-clue-total i { flex: 0 0 10px; font: 700 10px/1 system-ui, sans-serif; color: #c9d0e0; }
      .dksm-clue-total b { font: 700 15px/1 system-ui, sans-serif !important; color: #ffb35c !important; text-shadow: none !important; }
      .dksm-clue-total span { margin-left: auto; font: 500 12.5px/1 system-ui, sans-serif; color: #c9d0e0; }
      .dksm-clue-total.dksm-clue-out { opacity: .5; }
      .dksm-clue-total.dksm-clue-out b { text-decoration: line-through; }
      .dksm-clue-combos { overflow: hidden; margin: 0 0 3px; }
      .dksm-clue-combos[hidden] { display: none !important; }
      .dksm-clue-combos .combination-container { width: 50%; height: var(--dksm-clue-row, 28px); }
      #puzzleCombinations .dksm-clue-total:focus { outline: 3px solid #5b8def; outline-offset: -2px; }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  // ---- menu ----
  if (ON_PUZZLE && typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('Cage clues: on / off', () => {
      settings = Object.assign({}, settings, { enabled: !on() });
      saveSettings();
      applySettings();
      hubAnnounce();
    });
  }

  // ---- DKS Scripts settings panel (scripts/dks-settings.user.js) ----
  // Scripts can't read each other's Tampermonkey storage, so they talk through the page, two ways at once:
  // attributes on a shared hidden element (#dksm-bus), which every script sees whatever sandbox it runs in,
  // and page events carrying JSON strings. This script announces itself and its settings; the settings
  // script sends back changes, which are saved here and applied at once.
  const HUB_ID = 'cage-clues';
  const HUB_SCHEMA = [
    { key: 'enabled', label: 'On' },
    { key: 'comboNumber', label: 'Combinations for a single-number clue' },
    { key: 'comboRange', label: 'Combinations for a range, a row for each total' },
    { key: 'houseSums', label: 'Count a single-number clue in house sums (Combined sum, Innies and outies)' },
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
    const json = JSON.stringify({ id: HUB_ID, name: 'Cage clues', version, settings: HUB_SCHEMA, values: settings });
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
    if (ON_PUZZLE) { try { applySettings(); } catch (err) { /* ignore */ } }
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
