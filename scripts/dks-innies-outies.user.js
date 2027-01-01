// ==UserScript==
// @name         DKS Scripts: Innies and outies
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.3.0
// @description  On Daily Killer Sudoku: select whole rows, columns or boxes and the Combinations panel shows what the innie and outie cells must add up to (the 45 rule), with those cells outlined on the grid.
// @author       Clark Burbidge
// @copyright    2026, Clark Burbidge
// @license      GPL-3.0-only; https://www.gnu.org/licenses/gpl-3.0.html
// @match        https://www.dailykillersudoku.com/*
// @match        https://dailykillersudoku.com/*
// @updateURL    https://gist.github.com/clarkburbidge/3d2419ff0ebc32339a31ebcefa76f0b7/raw/dks-innies-outies.user.js
// @downloadURL  https://gist.github.com/clarkburbidge/3d2419ff0ebc32339a31ebcefa76f0b7/raw/dks-innies-outies.user.js
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==

// ============================================================================================
// WHAT THIS SCRIPT DOES
// When you select whole rows, columns or boxes, shows the innie and outie sums for them (the 45 rule)
// in the Combinations panel and outlines those cells on the grid. It works the sums out only from the
// cage totals and the digits you have placed, never from the solution, and only for the region you
// selected yourself. In a Greater-Than puzzle with the Cage clues script, a single-number clue you wrote
// counts as its cage's total; sums that use one are orange, with a warning.
//
// WHAT IT TOUCHES (a summary for anyone checking the code before installing)
// - Network: none. It never sends or fetches anything.
// - Storage: one Tampermonkey value, 'dksm.innies', holding its two on/off settings.
// - The page: a few lines under the Combinations panel's own "Combined sum", outline classes on the
//   grid's cells, and one style. It also uses the hidden #dksm-bus element that the DKS Scripts
//   settings panel shares.
// - The site's code: it adds a step after two site routines (drawing the Combinations panel, updating
//   the controls), so the sums and outlines follow your selection. The site's routines still run first,
//   unchanged, and an error in this script can't stop them.
// - It reads the grid but never changes it.
//
// HOW IT WORKS, in more detail
// ============================================================================================

// The 45 rule, for a region you choose. Select whole rows, columns or boxes (any mix that doesn't overlap,
// e.g. rows 1 to 3, or box 5 and column 9 when they don't share a cell); the Shortcuts script's R, I and B
// keys, or a long-press on a phone, select one quickly. Then:
//   - innies: cells inside the region whose cage pokes out of it. They add up to 45 per unit, minus the
//     cages lying wholly inside;
//   - outies: cells outside the region whose cage pokes into it. They add up to the cages poking in, minus
//     the innies.
// The totals appear in the Combinations panel, under the site's own "Combined sum" line, and the cells get an
// outline on the grid (innies solid, outies dashed). Digits already placed are counted: the panel says how
// much is left for the empty cells. Nothing is shown until you select a region yourself, and nothing is
// worked out beyond this one sum.
//
// Innies and outies together: add whole cages that poke out of the units to the selection (row 9 plus the
// cell of a cage that pokes up into row 8). The cells you added are outies, the cells of cages that still
// poke out are innies, and the panel shows innies minus outies: "R9C6 − R8C2 = −1", so R8C2 is 1 more than
// R9C6. An added cell whose cage isn't wholly selected is left out of the sum, and the panel says so.

(function () {
  'use strict';

  // The site's own JS objects (DKS) live on the page window; Tampermonkey may sandbox `window`.
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  // Puzzle pages only. Elsewhere the script just answers the settings panel, so a new install shows there too.
  const ON_PUZZLE = /^\/(?:[mkd]\/)?puzzle\//.test(location.pathname);

  // The one storage key this script uses, its settings when nothing is saved yet (enabled = on/off,
  // outline = the outlines on the grid), a marker so site routines are never wrapped twice, the ids of its
  // style and its lines in the panel, and the two outline classes.
  const SETTINGS_KEY = 'dksm.innies';
  const DEFAULTS = { enabled: true, outline: true };
  const PATCH_FLAG = '__dksmInnies';
  const STYLE_ID = 'dksm-innies-style';
  const BOX_ID = 'dksm-innies';
  const CLASSES = ['dksm-innie', 'dksm-outie'];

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

  // Firefox: a function handed to the page must be exported to it, or the page can't call it.
  const forPage = (fn) => (typeof exportFunction === 'function' ? exportFunction(fn, W) : fn);

  // ---- a cage's total: the puzzle's own, or the single number you wrote as its clue (Cage clues script) ----
  function clueSum(cage) {
    try {
      const api = W.__dksmCageClues;
      return !cage.sum && api && typeof api.sumFor === 'function' ? Number(api.sumFor(cage)) || 0 : 0;
    } catch (e) { return 0; }
  }
  const sumOf = (cage) => cage.sum || clueSum(cage);
  const clued = (cages) => cages.filter((g) => !g.sum).length; // how many of these totals are clues

  // ---- the region: the selection, if it is whole units that don't overlap ----
  function units(board) {
    const n = board.size;
    const rows = Math.floor(Math.sqrt(n));
    const cols = n / rows;
    const all = [];
    for (let i = 0; i < n; i++) {
      all.push({ name: 'row ' + (i + 1), cells: board._cells[i].slice() });
      all.push({ name: 'column ' + (i + 1), cells: board._cells.map((r) => r[i]) });
    }
    if (rows * cols === n && rows > 1) {
      for (let br = 0; br < n / rows; br++) {
        for (let bc = 0; bc < n / cols; bc++) {
          const cells = [];
          for (let r = br * rows; r < (br + 1) * rows; r++) for (let c = bc * cols; c < (bc + 1) * cols; c++) cells.push(board._cells[r][c]);
          all.push({ name: 'box ' + (br * (n / cols) + bc + 1), cells });
        }
      }
    }
    return all;
  }

  // The units that exactly tile the selection, or null. A small exact-cover search over the units that lie
  // wholly inside it (at most 27).
  function tile(board, selected) {
    const n = board.size;
    if (!selected.size || selected.size % n) return null;
    const inside = units(board).filter((u) => u.cells.every((c) => selected.has(c)));
    const used = new Set();
    const chosen = [];
    const order = [].concat(...board._cells).filter((c) => selected.has(c));
    let steps = 0;
    const search = () => {
      if (++steps > 20000) return false;
      const first = order.find((c) => !used.has(c));
      if (!first) return true;
      for (const u of inside) {
        if (u.cells.indexOf(first) === -1 || u.cells.some((c) => used.has(c))) continue;
        for (const c of u.cells) used.add(c);
        chosen.push(u);
        if (search()) return true;
        chosen.pop();
        for (const c of u.cells) used.delete(c);
      }
      return false;
    };
    return search() ? chosen : null;
  }

  // When the selection isn't exactly whole units: the most cells that whole units inside it can cover without
  // overlapping (at least one unit), or null. The cells left over are the ones the player added.
  function pack(board, selected) {
    const inside = units(board).filter((u) => u.cells.every((c) => selected.has(c)));
    if (!inside.length) return null;
    const used = new Set();
    const chosen = [];
    let best = [];
    let bestCells = 0;
    let steps = 0;
    const search = (i, covered) => {
      if (++steps > 20000) return;
      if (covered > bestCells) { bestCells = covered; best = chosen.slice(); }
      for (let j = i; j < inside.length; j++) {
        const u = inside[j];
        if (u.cells.some((c) => used.has(c))) continue;
        for (const c of u.cells) used.add(c);
        chosen.push(u);
        search(j + 1, covered + u.cells.length);
        chosen.pop();
        for (const c of u.cells) used.delete(c);
      }
    };
    search(0, 0);
    return best.length ? best : null;
  }

  // A cell's name as players write it, e.g. R9C6.
  const label = (c) => 'R' + (c.row + 1) + 'C' + (c.column + 1);

  // Work out innies and outies for the current selection, or null when there is nothing to say.
  function compute() {
    const dks = W.DKS;
    const board = dks && dks.puzzle && dks.puzzle.board;
    if (!board || !board._cells || !board._cages || !board._cages.length) return null;
    if (!board._cages.some((c) => c && sumOf(c))) return null; // no cage has a sum or a single-number clue
    const selected = new Set(board.highlightedCells || []);
    const n = board.size;
    const unitSum = (n * (n + 1)) / 2;
    const region = tile(board, selected);
    if (!region) return mixed(board, selected, unitSum);
    let whole = 0;
    let crossing = 0;
    const innies = [];
    const outies = [];
    const crossingCages = new Set();
    for (const cell of selected) if (cell.cage) crossingCages.add(cell.cage);
    const none = missing(crossingCages);
    if (none.length) return { unknown: true, cages: none };
    const inside = [], across = [];
    for (const cage of crossingCages) {
      const inCells = cage.cells.filter((c) => selected.has(c));
      if (inCells.length === cage.cells.length) { whole += sumOf(cage); inside.push(cage); }
      else {
        crossing += sumOf(cage);
        across.push(cage);
        innies.push(...inCells);
        outies.push(...cage.cells.filter((c) => !selected.has(c)));
      }
    }
    if (!innies.length) return null; // the region is made of whole cages: the site already shows that sum
    const byPlace = (a, b) => a.row - b.row || a.column - b.column;
    innies.sort(byPlace);
    outies.sort(byPlace);
    const innieSum = region.length * unitSum - whole;
    const outieSum = crossing - innieSum;
    // When every cell of the region pokes out, "innies = 45" says nothing new: only the outies are shown.
    const allInnies = innies.length === selected.size;
    return { region: region.map((u) => u.name), innies: allInnies ? [] : innies, outies, innieSum, outieSum,
      innieClues: clued(inside), outieClues: clued(inside) + clued(across),
      pairs: pairs(selected, crossingCages, innieSum, clued(inside)) };
  }

  // The cages with no total to count, by place.
  function missing(cages) {
    return Array.from(cages).filter((g) => !g.cells || !sumOf(g)).map(firstCell).sort((a, b) => a.row - b.row || a.column - b.column);
  }
  const firstCell = (cage) => Array.from(cage.cells).sort((a, b) => a.row - b.row || a.column - b.column)[0];

  // One innie and one outie from the same region: count some poking-out cages as wholly inside (their outies
  // join the region), and when exactly one innie and one outie are left, innie − outie = innie sum − those
  // cages. Row 9 with cages 22 (R9C1, R9C2, R8C2) and 9 (R9C6, R8C5, R8C6): R9C6 − R8C2 = 21 − 22 = −1.
  function pairs(selected, cages, innieSum, clues) {
    const parts = [];
    for (const cage of cages) {
      const inCells = cage.cells.filter((c) => selected.has(c));
      if (inCells.length < cage.cells.length) parts.push({ cage, inCells, outCells: cage.cells.filter((c) => !selected.has(c)) });
    }
    if (parts.length < 2 || parts.length > 12) return [];
    const found = [];
    for (let mask = 1; mask < (1 << parts.length) - 1; mask++) {
      let ins = [], outs = [], absorbed = 0, used = clues;
      for (let i = 0; i < parts.length; i++) {
        if (mask & (1 << i)) { outs = outs.concat(parts[i].outCells); absorbed += sumOf(parts[i].cage); used += clued([parts[i].cage]); }
        else ins = ins.concat(parts[i].inCells);
        if (ins.length > 1 || outs.length > 1) break;
      }
      if (ins.length === 1 && outs.length === 1) found.push({ innie: ins[0], outie: outs[0], diff: innieSum - absorbed, clues: used });
    }
    return found;
  }

  // Whole units plus extra cells: the extras in cages wholly selected are outies, the unit cells in cages that
  // poke out of the selection are innies, and innies − outies = the units' total − the cages wholly selected.
  function mixed(board, selected, unitSum) {
    const region = pack(board, selected);
    if (!region) return null;
    const inUnits = new Set();
    for (const u of region) for (const c of u.cells) inUnits.add(c);
    // A whole unit selected that overlaps the ones used: its shared cells would count twice.
    const fullUnits = units(board).filter((u) => u.cells.every((c) => selected.has(c)));
    for (const u of fullUnits) {
      if (region.some((r) => r.name === u.name)) continue;
      const shared = u.cells.filter((c) => inUnits.has(c));
      if (!shared.length) continue;
      const other = region.find((r) => r.cells.indexOf(shared[0]) !== -1);
      return { overlap: true, cells: shared, text: (shared.length === 1 ? label(shared[0]) + ' is' : shared.slice(0, 3).map(label).join(', ') + (shared.length > 3 ? '…' : '') + ' are')
        + ' in both ' + other.name + ' and ' + u.name + ', so innies and outies can\u2019t be counted.' };
    }
    const cages = new Set();
    for (const cell of selected) if (cell.cage) cages.add(cell.cage);
    let whole = 0;
    const innies = [];
    const outies = [];
    const loose = [];
    const none = missing(cages);
    if (none.length) return { unknown: true, cages: none };
    const inside = [];
    for (const cage of cages) {
      const inCells = cage.cells.filter((c) => selected.has(c));
      if (inCells.length === cage.cells.length) {
        whole += sumOf(cage);
        inside.push(cage);
        outies.push(...inCells.filter((c) => !inUnits.has(c)));
      } else {
        innies.push(...inCells.filter((c) => inUnits.has(c)));
        loose.push(...inCells.filter((c) => !inUnits.has(c)));
      }
    }
    if (!innies.length && !outies.length) return null;
    const byPlace = (a, b) => a.row - b.row || a.column - b.column;
    innies.sort(byPlace);
    outies.sort(byPlace);
    loose.sort(byPlace);
    const extra = selected.size - inUnits.size;
    const name = region.length > 3 ? region.length + ' units' : region.map((u) => u.name).join(' + ');
    return {
      mixed: true,
      region: [name + ' + ' + extra + (extra === 1 ? ' cell' : ' cells')],
      innies, outies, loose,
      diff: region.length * unitSum - whole,
      clues: clued(inside),
    };
  }

  // ---- showing it ----
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  // One line: "Innies (3 cells): 17", or for one cell "Innie R4C3 = 6"; then what is left after placed digits.
  // clues: how many of your cage clues are in the sum (it is orange then).
  function line(kind, cells, sum, clues) {
    const row = el('div', 'dksm-innies-line dksm-innies-' + kind + (clues ? ' dksm-innies-clue' : ''));
    const name = kind === 'in' ? 'Innie' : 'Outie';
    const head = el('div', 'dksm-innies-head');
    head.appendChild(el('span', 'dksm-innies-mark'));
    head.appendChild(el('span', null, cells.length === 1 ? name + ' ' + label(cells[0]) : name + 's (' + cells.length + ' cells)'));
    row.appendChild(head);
    row.appendChild(el('div', 'dksm-innies-sum', cells.length === 1 ? '= ' + sum : String(sum)));
    const placed = cells.filter((c) => c.value);
    if (placed.length && placed.length < cells.length) {
      const got = placed.reduce((t, c) => t + c.value, 0);
      const left = cells.length - placed.length;
      row.appendChild(el('div', 'dksm-innies-left', got + ' placed; ' + (sum - got) + ' left in ' + left + (left === 1 ? ' cell' : ' cells')));
    }
    if (cells.length > 1 && cells.length <= 6) row.title = cells.map(label).join(', ');
    return row;
  }

  // A number with a proper minus sign.
  const minus = (v) => (v < 0 ? '\u2212' + -v : String(v));

  // Innies − outies, for a mixed selection. One of each: "R9C6 − R8C2 = −1" and "R8C2 is 1 more than R9C6".
  function mixedLines(box, info) {
    const { innies, outies, diff } = info;
    const row = el('div', 'dksm-innies-line dksm-innies-diff' + (info.clues ? ' dksm-innies-clue' : ''));
    const head = el('div', 'dksm-innies-head');
    const part = (kind, cells, word) => {
      const s = el('span', 'dksm-innies-part dksm-innies-' + kind);
      s.appendChild(el('span', 'dksm-innies-mark'));
      s.appendChild(el('span', null, cells.length === 1 ? label(cells[0]) : word + ' (' + cells.length + ' cells)'));
      return s;
    };
    if (innies.length) head.appendChild(part('in', innies, 'Innies'));
    if (outies.length) {
      head.appendChild(el('span', null, '\u2212'));
      head.appendChild(part('out', outies, 'outies'));
    }
    row.appendChild(head);
    row.appendChild(el('div', 'dksm-innies-sum', '= ' + minus(diff)));
    if (innies.length === 1 && outies.length === 1) {
      const a = label(innies[0]);
      const b = label(outies[0]);
      row.appendChild(el('div', 'dksm-innies-left', diff === 0 ? a + ' and ' + b + ' are the same digit'
        : diff > 0 ? a + ' is ' + diff + ' more than ' + b : b + ' is ' + -diff + ' more than ' + a));
    }
    // Placed digits: when one cell is left, say what it must be.
    const all = innies.map((c) => [c, 1]).concat(outies.map((c) => [c, -1]));
    const open = all.filter(([c]) => !c.value);
    if (open.length === 1 && all.length > 1) {
      const known = all.filter(([c]) => c.value).reduce((t, [c, k]) => t + k * c.value, 0);
      const [c, k] = open[0];
      row.appendChild(el('div', 'dksm-innies-left', 'With the digits placed, ' + label(c) + ' = ' + (diff - known) * k));
    }
    const cells = innies.concat(outies);
    if (cells.length > 2 && cells.length <= 6) row.title = cells.map(label).join(', ');
    box.appendChild(row);
    if (info.loose.length) {
      box.appendChild(el('div', 'dksm-innies-region', 'Left out (cage not wholly selected): ' + info.loose.map(label).join(', ')));
    }
  }

  // Added to the site's Combinations panel after it draws itself (it empties the panel each time).
  function drawPanel(list) {
    const old = document.getElementById(BOX_ID);
    if (old) old.remove();
    if (settings.enabled === false || !list || !list._isVisible || !list._element) return;
    if (list._combinations && list._combinations.length && list._combinations.length()) return; // one cage: its list wins
    const info = compute();
    if (!info) return;
    const host = list._element[0] || list._element;
    if (!host || !host.appendChild) return;
    const box = el('div');
    box.id = BOX_ID;
    if (info.overlap) {
      box.appendChild(el('div', 'dksm-innies-region dksm-innies-warn', info.text));
    } else if (info.unknown) {
      box.appendChild(el('div', 'dksm-innies-region', noSum(info.cages)));
    } else {
      box.appendChild(el('div', 'dksm-innies-region', info.region.length > 3 ? info.region.length + ' units' : info.region.join(' + ')));
      if (info.mixed) mixedLines(box, info);
      else if (info.innies.length) box.appendChild(line('in', info.innies, info.innieSum, info.innieClues));
      if (!info.mixed && info.outies.length) box.appendChild(line('out', info.outies, info.outieSum, info.outieClues));
      if (!info.mixed && info.pairs && info.pairs.length) {
        for (const pr of info.pairs) {
          mixedLines(box, { innies: [pr.innie], outies: [pr.outie], diff: pr.diff, clues: pr.clues, loose: [] });
          box.lastChild.classList.add('dksm-innies-pair');
        }
      }
    }
    // One warning in the window: Cage clues puts its own under "Combined sum".
    const clues = Math.max(info.clues || 0, info.innies && info.innies.length && !info.mixed ? info.innieClues : 0,
      info.outies && info.outies.length && !info.mixed ? info.outieClues : 0);
    if (clues && !host.querySelector('.dksm-clue-warn')) {
      box.appendChild(el('div', 'dksm-clue-warn', clues > 1
        ? 'This uses cage clues you entered. If a clue isn\u2019t correct, these sums won\u2019t be either.'
        : 'This uses a cage clue you entered. If the clue isn\u2019t correct, these sums won\u2019t be either.'));
    }
    host.appendChild(box);
    // A small window (a phone), or a long list: each sum beside its name instead of under it; what still doesn't
    // fit scrolls, clear of the tabs other scripts put on the window's bottom edge.
    if (box.scrollHeight > box.clientHeight + 1) box.classList.add('dksm-innies-tight');
  }
  // "The cage at R4C6 has no sum, ..."; with Cage clues counting, what would help.
  function noSum(cells) {
    const names = cells.slice(0, 3).map(label);
    const more = cells.length - names.length;
    const list = more ? names.join(', ') + ' and ' + more + ' more' : names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
    let helps = false;
    try { const api = W.__dksmCageClues; helps = !!(api && api.sumFor && api.on()); } catch (e) { /* ignore */ }
    return (cells.length > 1 ? 'The cages at ' + list + ' have' : 'The cage at ' + list + ' has') + ' no sum, so innies and outies can\u2019t be added up.'
      + (helps ? ' A single-number cage clue counts as the sum.' : '');
  }

  // Put the innie and outie outlines on the grid's cells, or take them off.
  function outline() {
    const want = new Map();
    if (settings.enabled !== false && settings.outline) {
      const info = compute();
      if (info && !info.unknown && !info.overlap) {
        for (const c of info.innies) want.set(c, 'dksm-innie');
        for (const c of info.outies) want.set(c, 'dksm-outie');
      }
    }
    const board = W.DKS && W.DKS.puzzle && W.DKS.puzzle.board;
    if (!board || !board._cells) return;
    for (const c of [].concat(...board._cells)) {
      const e = c.element && c.element[0];
      if (!e) continue;
      for (const cls of CLASSES) e.classList.toggle(cls, want.get(c) === cls);
    }
  }

  // Draw the panel lines and the outlines again (after a setting changes).
  function refresh() {
    try {
      const p = W.DKS && W.DKS.puzzle;
      if (p && p._combinations && p._combinations._render) p._combinations._render();
      else drawPanel(null);
    } catch (e) { /* ignore */ }
    try { outline(); } catch (e) { /* ignore */ }
  }

  // A cage clue changed: the sums may too. Only this script's lines are drawn again, not the site's window.
  function cluesChanged() {
    try { const p = W.DKS && W.DKS.puzzle; if (p && p._combinations) drawPanel(p._combinations); outline(); } catch (e) { /* ignore */ }
  }

  // ---- hooking in ----
  function install() {
    const dks = W.DKS;
    if (!dks || !dks.Puzzle || !dks.CombinationsList || !dks.puzzle || !dks.puzzle.board) return false;
    const lp = dks.CombinationsList.prototype;
    if (typeof lp._render !== 'function') return true; // the site changed: do nothing
    if (!lp._render[PATCH_FLAG]) {
      const render = lp._render;
      lp._render = forPage(function () {
        const result = render.apply(this, arguments);
        // Only the main Combinations panel, not the Calculator's list.
        try { if (W.DKS.puzzle && this === W.DKS.puzzle._combinations) drawPanel(this); } catch (e) { /* never break the site */ }
        return result;
      });
      lp._render[PATCH_FLAG] = true;
    }
    const pp = dks.Puzzle.prototype;
    if (!pp.updateControlsBasedOnHighlightedCells[PATCH_FLAG]) {
      const update = pp.updateControlsBasedOnHighlightedCells;
      pp.updateControlsBasedOnHighlightedCells = forPage(function () {
        const result = update.apply(this, arguments);
        try { outline(); } catch (e) { /* never break the site */ }
        return result;
      });
      pp.updateControlsBasedOnHighlightedCells[PATCH_FLAG] = true;
    }
    document.addEventListener('dksm:cage-clues', cluesChanged);
    refresh();
    return true;
  }

  // ---- style ----
  function installStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    // Outlines sit inside the cell, so they don't clash with the tints other scripts draw as shadows.
    style.textContent = `
      .dksm-innie { outline: 3px solid #1e63d6 !important; outline-offset: -4px; }
      .dksm-outie { outline: 3px dashed #c25e00 !important; outline-offset: -4px; }
      html.dark-mode .dksm-innie { outline-color: #6ea8ff !important; }
      html.dark-mode .dksm-outie { outline-color: #ffaa55 !important; }
      #${BOX_ID} { text-align: center; padding: 6px 4px; font-size: 14px; line-height: 1.3; }
      #${BOX_ID} { box-sizing: border-box; max-height: calc(100% - 38px); overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #8b95ad transparent; touch-action: pan-y; }
      #${BOX_ID}.dksm-innies-tight { padding-top: 2px; }
      #${BOX_ID}.dksm-innies-tight .dksm-innies-line { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; column-gap: 7px; margin: 2px 0; }
      #${BOX_ID}.dksm-innies-tight .dksm-innies-sum { font-size: 18px; }
      #${BOX_ID}.dksm-innies-tight .dksm-innies-left { flex: 0 0 100%; }
      #${BOX_ID} .dksm-innies-region { opacity: .75; font-size: 12px; margin-bottom: 4px; }
      #${BOX_ID} .dksm-innies-line { margin: 4px 0; }
      #${BOX_ID} .dksm-innies-head { display: inline-flex; align-items: center; gap: 6px; }
      #${BOX_ID} .dksm-innies-part { display: inline-flex; align-items: center; gap: 4px; }
      #${BOX_ID} .dksm-innies-mark { display: inline-block; width: 12px; height: 12px; box-sizing: border-box; }
      #${BOX_ID} .dksm-innies-in .dksm-innies-mark { border: 2px solid #1e63d6; }
      #${BOX_ID} .dksm-innies-out .dksm-innies-mark { border: 2px dashed #c25e00; }
      html.dark-mode #${BOX_ID} .dksm-innies-in .dksm-innies-mark { border-color: #6ea8ff; }
      html.dark-mode #${BOX_ID} .dksm-innies-out .dksm-innies-mark { border-color: #ffaa55; }
      #${BOX_ID} .dksm-innies-sum { font-size: 22px; font-weight: 700; }
      #${BOX_ID} .dksm-innies-clue .dksm-innies-sum { color: #ffb35c; }
      #${BOX_ID} .dksm-clue-warn { color: #ffb35c; font-size: 12px; line-height: 1.3; margin-top: 4px; }
      #${BOX_ID} .dksm-innies-left { font-size: 12px; opacity: .8; }
      #${BOX_ID} .dksm-innies-pair { border-top: 1px solid rgba(128,128,128,.35); padding-top: 4px; }
      #${BOX_ID} .dksm-innies-pair .dksm-innies-sum { font-size: 17px; }
      #${BOX_ID} .dksm-innies-warn { color: #b86a00; opacity: 1; font-size: 13px; }
      html.dark-mode #${BOX_ID} .dksm-innies-warn { color: #ffb020; }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  // ---- Tampermonkey menu: one on/off item, on puzzle pages ----
  if (ON_PUZZLE && typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('Innies and outies: on / off', () => {
      settings = Object.assign({}, settings, { enabled: !settings.enabled });
      saveSettings(settings);
      refresh();
    });
  }

  // ---- DKS Scripts settings panel (scripts/dks-settings.user.js) ----
  // Scripts can't read each other's Tampermonkey storage, so they talk through the page, two ways at once:
  // attributes on a shared hidden element (#dksm-bus), which every script sees whatever sandbox it runs in,
  // and page events carrying JSON strings. This script announces itself and its settings; the settings
  // script sends back changes, which are saved here and applied at once.
  const HUB_ID = 'innies-outies';
  const HUB_SCHEMA = [
    { key: 'enabled', label: 'On' },
    { key: 'outline', label: 'Outline the innie and outie cells on the grid' },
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
    const json = JSON.stringify({ id: HUB_ID, name: 'Innies and outies', version, settings: HUB_SCHEMA, values: settings });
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
    if (ON_PUZZLE) refresh();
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
  let tries = 0;
  const wait = setInterval(() => {
    tries += 1;
    if (install() || tries > 40) clearInterval(wait);
  }, 250);
})();
