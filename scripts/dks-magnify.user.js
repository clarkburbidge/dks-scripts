// ==UserScript==
// @name         DKS Scripts: Magnify
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.2.0
// @description  On Daily Killer Sudoku: Mag, a close-up of the grid. One box and a ring of cells round it fill the grid's space, about 1.8 times bigger, and everything still works in it. Touchscreen: long-press a cell, then Mag (with Shortcuts). Laptop/Desktop: M.
// @author       Clark Burbidge
// @copyright    2026, Clark Burbidge
// @license      GPL-3.0-only; https://www.gnu.org/licenses/gpl-3.0.html
// @match        https://www.dailykillersudoku.com/*
// @match        https://dailykillersudoku.com/*
// @updateURL    https://gist.github.com/clarkburbidge/56788b4dafc7454c6700ad1b228e46e0/raw/dks-magnify.user.js
// @downloadURL  https://gist.github.com/clarkburbidge/56788b4dafc7454c6700ad1b228e46e0/raw/dks-magnify.user.js
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==

// ============================================================================================
// WHAT THIS SCRIPT DOES
// Mag: the grid's space shows one box and the ring of cells round it (5 x 5 cells), about 1.8 times bigger.
// Digits, pencil marks, colours, corner marks, notes letters, the selection and the long-press menu all work in it.
// Tabs on the edges move the view a box (B) or a row or column (R / C); corner tabs move it diagonally; the map in
// the top right shows where you are, and a tap on it goes back to the whole grid. The grid keeps its size and place
// on the page, so nothing else moves, ads included.
//
// WHAT IT TOUCHES (a summary for anyone checking the code before installing)
// - Network: none. It never sends or fetches anything.
// - Storage: Tampermonkey value 'dksm.mag' (its on/off settings) only.
// - The page: while Mag is on, a zoom (a CSS transform) on the grid, the grid's box clipped to its own size, the
//   edge tabs and map over the grid, and one style. The grid is drawn sharper (a bigger canvas) from the first
//   Mag on. It also uses the hidden #dksm-bus element that the DKS Scripts settings panel shares.
// - Keys and taps: Laptop/Desktop M, Escape, Ctrl+arrows, Ctrl+Shift+arrows, Home, Page Up, End and Page Down (with or without Ctrl),
//   and the mouse wheel over the grid, only while Mag is on (M also turns it on). Arrow keys stay the site's.
//   Touchscreen: a Mag tab in Shortcuts' long-press menu, and the tabs over the grid.
// - The site's code: it wraps the grid's "which cell is at this point" (so taps and clicks find the right cell in
//   the close-up), the cursor's arrow-key moves (so the view follows the cursor) and the grid's redraw (so the
//   close-up keeps fitting). It never changes your digits, notes or settings.
//
// HOW IT WORKS, in more detail
// ============================================================================================

// The grid is a canvas (lines, cages, sums) with a small element over each cell (digits, marks, colours). One
// transform on their shared box scales and shifts all of it together, and the box round it clips what falls
// outside. The site finds a tapped cell from the canvas's place on screen, so that routine is wrapped to take the
// zoom off first. The canvas is redrawn at 3 times its size (once) so lines and sums stay sharp when zoomed.
// The site's pause/solved overlay sits over the grid; with the zoom the grid is drawn under it, so while Mag is on
// taps pass through the overlay (but not through its message box).
// Moves: B tabs and Ctrl+arrows move the view 3 cells (a box), R / C tabs and Ctrl+Shift+arrows one row or column,
// the corner tabs diagonally (B: Home, Page Up, End, Page Down; RC: the same with Ctrl). The view stops at the grid's
// edges, where the tabs that can't move are greyed. Arrow keys move the cursor as always, and the view slides to keep
// it in sight. Escape goes back one step at a time, and Mag closes last: an open pop-up, menu or flag first, then the
// keyboard leaving the Calculator, Combinations or Puzzle Menu, then picking cells or a shown digit's rings.

(function () {
  'use strict';

  // The site's own JS objects (DKS) live on the page window; Tampermonkey may sandbox `window`.
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  // Puzzle pages only. Elsewhere the script just answers the settings panel, so a new install shows there too.
  const ON_PUZZLE = /^\/(?:[mkd]\/)?puzzle\//.test(location.pathname);

  // Storage key, defaults (enabled = on/off, keyboard = Laptop/Desktop keys and wheel), patch marker, ids.
  const SETTINGS_KEY = 'dksm.mag';
  const DEFAULTS = { enabled: true, keyboard: true };
  const PATCH_FLAG = '__dksmMag';
  const STYLE_ID = 'dksm-mag-style';
  const UI_CLASS = 'dksm-mag-ui';
  const ON_CLASS = 'dksm-mag'; // on <html> while Mag is on
  const POPUP_ID = 'dksm-unit-popup'; // Shortcuts' long-press menu
  const VIEW = 5; // cells across the close-up: a box and one ring
  const SHARP = 3; // the canvas is drawn this many times bigger once Mag has been on

  // ---- settings: saved in Tampermonkey's storage for this script only ----
  const gmGet = (k, d) => { try { return typeof GM_getValue === 'function' ? GM_getValue(k, d) : d; } catch (e) { return d; } };
  const gmSet = (k, v) => { try { if (typeof GM_setValue === 'function') GM_setValue(k, v); } catch (e) { /* ignore */ } };
  let settings = Object.assign({}, DEFAULTS, gmGet(SETTINGS_KEY, {}) || {});
  const saveSettings = () => gmSet(SETTINGS_KEY, settings);
  const on = () => settings.enabled !== false;
  const keysOn = () => on() && settings.keyboard !== false;

  // Firefox: a function handed to the page must be exported to it, or the page can't call it.
  const forPage = (fn) => (typeof exportFunction === 'function' ? exportFunction(fn, W) : fn);

  const puzzle = () => W.DKS && W.DKS.puzzle;
  const board = () => { const p = puzzle(); return p && p.board; };
  const K = () => (W.DKS && W.DKS.Constants) || {};

  // ---- the view: null when off, else { r0, c0 } (top-left cell shown) and k (the zoom) ----
  let view = null;
  // Sizes of the grid in page pixels: its box, the border, a cell, the number of cells across.
  function geom() {
    const b = board();
    const el = b && b._element && b._element[0];
    if (!el || !el.parentElement || !b.size) return null;
    const S = el.clientWidth;
    const f = S / (K().PUZZLE_CANVAS_SIZE || S);
    return { b, el, host: el.parentElement, S, B: (K().PUZZLE_BORDER_SIZE || 0) * f, cs: ((K().PUZZLE_BOARD_SIZE || S) * f) / b.size, n: b.size };
  }
  // The first row/column shown for box index i: the box with a ring round it, stopped at the grid's edge.
  const startFor = (i, n) => Math.max(0, Math.min(n - VIEW, i * 3 - (VIEW - 3) / 2));

  // Draw the canvas 3 times bigger (once), so the zoomed lines and sums stay sharp. The site draws in its own
  // canvas units, so a scale on the drawing context is all it needs; then draw it again as the site does.
  function sharpen(b) {
    const cv = b._canvas, ctx = b._ctx, CS = K().PUZZLE_CANVAS_SIZE;
    if (!cv || !ctx || !CS || cv.width !== CS) return;
    try {
      cv.width = cv.height = CS * SHARP;
      ctx.setTransform(SHARP, 0, 0, SHARP, 0, 0);
      ctx.clearRect(0, 0, CS, CS);
      b._drawGridlines(ctx);
      b._drawFixedNumbers(ctx);
      const C = K();
      if (b._type === C.KILLER_SUDOKU || b._type === C.GREATER_THAN_KILLER_SUDOKU) b._drawCages(ctx);
      if (b._type === C.GREATER_THAN_KILLER_SUDOKU) b._drawRelationships(ctx);
    } catch (e) { /* the grid still works, just softer */ }
  }

  // Put the view on screen: the zoom, the clip, the tabs.
  function apply() {
    const g = geom();
    if (!g || !view) return;
    const max = g.n - VIEW;
    view.r0 = Math.max(0, Math.min(max, view.r0));
    view.c0 = Math.max(0, Math.min(max, view.c0));
    view.k = g.S / (VIEW * g.cs + 2 * g.B);
    sharpen(g.b);
    document.documentElement.classList.add(ON_CLASS);
    g.host.classList.add('dksm-mag-host');
    g.el.style.transformOrigin = '0 0';
    g.el.style.transform = `translate(${-view.k * view.c0 * g.cs}px, ${-view.k * view.r0 * g.cs}px) scale(${view.k})`;
    drawTabs(g);
  }

  // Mag on, showing box (br, bc).
  function open(br, bc) {
    const g = geom();
    if (!g || !on()) return;
    view = { r0: startFor(br, g.n), c0: startFor(bc, g.n), k: 1 };
    apply();
  }
  // Mag on, at the box of a cell (the cursor's, else the middle box).
  function openAt(cell) {
    const g = geom();
    if (!g) return;
    const boxes = Math.round(g.n / 3);
    const mid = Math.floor(boxes / 2);
    open(cell ? Math.floor(cell.row / 3) : mid, cell ? Math.floor(cell.column / 3) : mid);
  }
  // Back to the whole grid.
  function close() {
    const g = geom();
    view = null;
    document.documentElement.classList.remove(ON_CLASS);
    if (!g) return;
    g.el.style.transform = '';
    g.el.style.transformOrigin = '';
    g.host.classList.remove('dksm-mag-host');
    for (const e of g.host.querySelectorAll('.' + UI_CLASS)) e.remove();
  }
  // Move the view dr rows and dc columns (stopped at the edges).
  function move(dr, dc) {
    if (!view) return;
    view.r0 += dr;
    view.c0 += dc;
    apply();
  }
  // What a move would do: true when it shifts the view at all on both of its axes.
  function canMove(dr, dc) {
    const g = geom();
    if (!g || !view) return false;
    const max = g.n - VIEW;
    const ok = (v, d) => d === 0 || (d < 0 ? v > 0 : v < max);
    return ok(view.r0, dr) && ok(view.c0, dc);
  }
  // Slide the view the least it takes to show a cell (after an arrow-key move).
  function follow(cell) {
    if (!view || !cell) return;
    let { r0, c0 } = view;
    if (cell.row < r0) r0 = cell.row; else if (cell.row >= r0 + VIEW) r0 = cell.row - VIEW + 1;
    if (cell.column < c0) c0 = cell.column; else if (cell.column >= c0 + VIEW) c0 = cell.column - VIEW + 1;
    if (r0 !== view.r0 || c0 !== view.c0) { view.r0 = r0; view.c0 = c0; apply(); }
  }

  // ---- the tabs over the close-up ----
  const DIAG = { ul: ['↖', '⇖'], ur: ['↗', '⇗'], dl: ['↙', '⇙'], dr: ['↘', '⇘'] };
  const TURN = { up: -90, down: 90, left: 180, right: 0 };
  // A tab's arrow: one chevron (a row or column), two (a box), or a diagonal arrow.
  function arrow(dir, box) {
    if (DIAG[dir]) return `<span class="dksm-mag-diag">${DIAG[dir][box ? 1 : 0]}</span>`;
    const p = box ? 'M5 5l6 7-6 7M12 5l6 7-6 7' : 'M9 5l7 7-7 7';
    return `<svg viewBox="0 0 24 24" style="transform:rotate(${TURN[dir]}deg)"><path d="${p}"/></svg>`;
  }
  // Draw the edge and corner tabs and the map for the current view.
  function drawTabs(g) {
    for (const e of g.host.querySelectorAll('.' + UI_CLASS)) e.remove();
    const u = Math.round(Math.max(24, Math.min(32, g.S * 0.066))); // tab thickness
    const L = Math.round(u * 1.6); // edge tab length
    const c = Math.round(u * 1.3); // corner B tab
    const m = Math.round(u * 1.55); // map
    g.host.style.setProperty('--dksm-mag-u', u + 'px');
    const add = (cls, css, html, dr, dc, act) => {
      const d = document.createElement('div');
      d.className = UI_CLASS + ' ' + cls;
      d.setAttribute('role', 'button');
      d.style.cssText = css;
      d.innerHTML = html;
      if (act) {
        const ok = canMove(dr, dc);
        if (!ok) d.classList.add('dksm-mag-off');
        d.setAttribute('aria-label', cls);
        d.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (canMove(dr, dc)) act(); });
      }
      for (const t of ['mousedown', 'touchstart']) d.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
      g.host.appendChild(d);
      return d;
    };
    const label = (t, dir, box) => `<span class="dksm-mag-l">${t}</span>${arrow(dir, box)}`;
    const half = (L + 1.5), r = Math.round(u / 2);
    // Edges: the R / C tab and the B tab side by side at the middle of each side.
    const edges = [
      ['up', 'R', -1, 0, `top:0;width:${L}px;height:${u}px;border-radius:0 0 ${r}px ${r}px;`, (o) => `left:calc(50% ${o})`],
      ['down', 'R', 1, 0, `bottom:0;width:${L}px;height:${u}px;border-radius:${r}px ${r}px 0 0;`, (o) => `left:calc(50% ${o})`],
      ['left', 'C', 0, -1, `left:0;width:${u}px;height:${L}px;border-radius:0 ${r}px ${r}px 0;flex-direction:column;`, (o) => `top:calc(50% ${o})`],
      ['right', 'C', 0, 1, `right:0;width:${u}px;height:${L}px;border-radius:${r}px 0 0 ${r}px;flex-direction:column;`, (o) => `top:calc(50% ${o})`],
    ];
    for (const [dir, rc, dr, dc, css, at] of edges) {
      add('dksm-mag-rc-' + dir, css + at(`- ${half}px`) + ';', label(rc, dir, false), dr, dc, () => move(dr, dc));
      add('dksm-mag-b-' + dir, css + at(`+ 1.5px`) + ';', label('B', dir, true), dr * 3, dc * 3, () => move(dr * 3, dc * 3));
    }
    // Corners: the B tab (a box diagonally) in the corner, the RC tab (one row and one column) beside it.
    for (const [dir, v, h, dr, dc] of [['ul', 'top', 'left', -1, -1], ['ur', 'top', 'right', -1, 1], ['dl', 'bottom', 'left', 1, -1], ['dr', 'bottom', 'right', 1, 1]]) {
      add('dksm-mag-b-' + dir + ' dksm-mag-round', `${v}:0;${h}:0;width:${c}px;height:${c}px;border-${v}-${h}-radius:3px;`, label('B', dir, true), dr * 3, dc * 3, () => move(dr * 3, dc * 3));
      add('dksm-mag-rc-' + dir + ' dksm-mag-round dksm-mag-small', `${v}:${c + 1}px;${h}:${c + 1}px;width:${u}px;height:${u}px;`, label('RC', dir, false), dr, dc, () => move(dr, dc));
    }
    // The map: the whole grid small, the cells in view lit; a tap goes back to the whole grid (✕ badge).
    let cells = '';
    for (let row = 0; row < g.n; row++) {
      for (let col = 0; col < g.n; col++) {
        const lit = row >= view.r0 && row < view.r0 + VIEW && col >= view.c0 && col < view.c0 + VIEW;
        const gapT = row % 3 === 0 && row ? 1 : 0, gapL = col % 3 === 0 && col ? 1 : 0;
        cells += `<span${lit ? ' class="dksm-mag-lit"' : ''} style="margin:${gapT}px 0 0 ${gapL}px"></span>`;
      }
    }
    const map = add('dksm-mag-map', `top:0;right:${c + u + 8}px;width:${m}px;height:${m}px;grid-template-columns:repeat(${g.n},1fr);grid-template-rows:repeat(${g.n},1fr);`,
      cells + `<b class="dksm-mag-x" style="width:${Math.round(u * 0.62)}px;height:${Math.round(u * 0.62)}px;font-size:${Math.round(u * 0.38)}px">✕</b>`);
    map.setAttribute('aria-label', 'Whole grid');
    map.title = 'Whole grid';
    map.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); close(); });
  }

  // ---- hooks into the site ----
  function install() {
    const dks = W.DKS;
    const b = board();
    if (!dks || !dks.Board || !b || !b._cells || !b._canvas || !b._element) return false;
    const bp = dks.Board.prototype;
    // Taps and clicks: take the zoom off a point before the site works out its cell; points off the close-up
    // (outside the grid's box) find no cell.
    if (typeof bp._getCellFromPosition === 'function' && !bp._getCellFromPosition[PATCH_FLAG]) {
      const orig = bp._getCellFromPosition;
      const wrapped = forPage(function (p) {
        if (view && p && this._canvas && this._element && this._element[0]) {
          const r = this._canvas.getBoundingClientRect();
          const h = this._element[0].parentElement.getBoundingClientRect();
          if (p.x < h.left || p.x > h.right || p.y < h.top || p.y > h.bottom) return null;
          p = { x: r.left + (p.x - r.left) / view.k, y: r.top + (p.y - r.top) / view.k };
        }
        return orig.call(this, p);
      });
      wrapped[PATCH_FLAG] = true;
      bp._getCellFromPosition = wrapped;
    }
    // Arrow keys: the cursor moves as always, then the view follows it.
    for (const name of ['moveCursorLeft', 'moveCursorRight', 'moveCursorUp', 'moveCursorDown']) {
      if (typeof bp[name] !== 'function' || bp[name][PATCH_FLAG]) continue;
      const orig = bp[name];
      const wrapped = forPage(function () {
        const res = orig.apply(this, arguments);
        if (view) { try { follow(this._currentCursor); } catch (e) { /* ignore */ } }
        return res;
      });
      wrapped[PATCH_FLAG] = true;
      bp[name] = wrapped;
    }
    // The site redraws (and resizes) the grid when the page changes size: fit the close-up again.
    if (typeof bp._render === 'function' && !bp._render[PATCH_FLAG]) {
      const orig = bp._render;
      const wrapped = forPage(function () {
        const res = orig.apply(this, arguments);
        if (view) requestAnimationFrame(apply);
        return res;
      });
      wrapped[PATCH_FLAG] = true;
      bp._render = wrapped;
    }
    try { new ResizeObserver(() => { if (view) apply(); }).observe(b._element[0]); } catch (e) { /* ignore */ }
    installKeys(b);
    watchUnitPopup();
    return true;
  }

  // ---- Shortcuts' long-press menu: a Mag tab, which opens Mag on the pressed cell's box (or closes it) ----
  let popupGoneAt = 0;
  function watchUnitPopup() {
    let had = false;
    new MutationObserver(() => {
      const pop = document.getElementById(POPUP_ID);
      if (had && !pop) popupGoneAt = Date.now();
      had = !!pop;
      if (!pop || !on() || pop.querySelector('[data-tab="mag"]')) return;
      const tabs = pop.querySelector('.dksm-unit-tabs');
      if (!tabs) return;
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'dksm-unit-tab dksm-mag-tab' + (view ? ' dksm-mag-tab-on' : '');
      tab.dataset.tab = 'mag';
      tab.textContent = 'Mag';
      tab.title = view ? 'Back to the whole grid' : 'Close-up of this box';
      tab.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const cell = pressedCell();
        const x = pop.querySelector('.dksm-unit-close');
        if (x) x.click(); else pop.remove();
        if (view) close(); else openAt(cell);
      });
      // Last before ✕, after the other scripts' tabs (Cell notes' Notes may come in after this one).
      const place = () => { const x = tabs.querySelector('.dksm-unit-close'); if (tab.nextSibling !== x) tabs.insertBefore(tab, x || null); };
      place();
      setTimeout(place, 0);
    }).observe(document.body, { childList: true });
  }
  // The long-pressed cell (Shortcuts marks it), else the cursor.
  function pressedCell() {
    const b = board();
    if (!b) return null;
    for (const row of b._cells) for (const c of row) {
      const el = c.element && c.element[0];
      if (el && el.classList.contains('dksm-add-pressed')) return c;
    }
    return b._currentCursor || null;
  }

  // ---- Laptop/Desktop keys and the mouse wheel ----
  function installKeys(b) {
    const typing = (t) => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    const swallowed = new Set();
    // Home, Page Up, End, Page Down: up-left, up-right, down-left, down-right.
    const DIAGS = { Home: [-1, -1], PageUp: [-1, 1], End: [1, -1], PageDown: [1, 1] };
    const ARROWS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    window.addEventListener('keydown', (e) => {
      if (!on() || e.altKey || e.metaKey || typing(e.target)) return;
      if (e.target && e.target.closest && e.target.closest('[data-dksm-pop]')) return; // a pop-up's own keys
      if (W.DKS && W.DKS.modal && typeof W.DKS.modal.isVisible === 'function' && W.DKS.modal.isVisible()) return;
      const p = puzzle();
      if (p && p._isInCalculatorMode) return;
      let act = null;
      if (e.key === 'Escape' && view && !e.ctrlKey && !e.shiftKey) {
        // One step back at a time: an open long-press menu closes first (Shortcuts does that).
        if (document.getElementById(POPUP_ID) || Date.now() - popupGoneAt < 80) return;
        // Mag closes last: after any pop-up or flag, the keyboard leaving the Calculator, Combinations or Puzzle Menu,
        // and picking cells or the rings around a shown digit (Shortcuts).
        const html = document.documentElement;
        const a = document.activeElement;
        if (document.querySelector('[data-dksm-pop]') || document.getElementById('dksm-cc-flag')) return;
        if (a && a.closest && a.closest('#puzzleCombinations, #puzzleCalculator, #puzzleMenu')) return;
        if (html.dataset.dksmDigit || html.dataset.dksmPicking) return;
        act = close;
      } else if (keysOn() && e.code === 'KeyM' && !e.ctrlKey && !e.shiftKey) {
        act = () => { if (!e.repeat) { if (view) close(); else openAt(b._currentCursor); } };
      } else if (keysOn() && view && e.ctrlKey && ARROWS[e.key]) {
        // Ctrl+arrows: a box; Ctrl+Shift+arrows: one row or column.
        const [dr, dc] = ARROWS[e.key];
        const step = e.shiftKey ? 1 : 3;
        act = () => move(dr * step, dc * step);
      } else if (keysOn() && view && !e.shiftKey && DIAGS[e.key]) {
        const [dr, dc] = DIAGS[e.key];
        const step = e.ctrlKey ? 1 : 3;
        act = () => move(dr * step, dc * step);
      }
      if (!act) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      swallowed.add(e.code || e.key);
      act();
    }, true);
    window.addEventListener('keyup', (e) => {
      if (!swallowed.delete(e.code || e.key)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    }, true);
    // Wheel over the grid: a row up or down; with Shift (or a sideways wheel) a column left or right.
    let last = 0;
    const host = b._element[0].parentElement;
    host.addEventListener('wheel', (e) => {
      if (!view || !keysOn()) return;
      e.preventDefault();
      const now = Date.now();
      if (now - last < 90) return;
      const side = e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY);
      const d = Math.sign(side ? (e.deltaX || e.deltaY) : e.deltaY);
      if (!d) return;
      last = now;
      if (side) move(0, d); else move(d, 0);
    }, { passive: false });
  }

  // ---- style ----
  function installStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .dksm-mag-host { overflow: hidden !important; position: relative; }
      html.${ON_CLASS} .puzzle-overlay { pointer-events: none; }
      html.${ON_CLASS} .puzzle-overlay-contents { pointer-events: auto; }
      .${UI_CLASS} { position: absolute; z-index: 30; display: flex; align-items: center; justify-content: center; gap: 1px;
        box-sizing: border-box; color: #fff; background: rgba(34, 120, 50, 0.72); border: 1.5px solid rgba(255, 255, 255, 0.75);
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3); font: 700 calc(var(--dksm-mag-u, 26px) * 0.5)/1 system-ui, sans-serif;
        cursor: pointer; user-select: none; -webkit-user-select: none; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
      html.dark-mode .${UI_CLASS} { background: rgba(34, 120, 50, 0.8); }
      .${UI_CLASS}.dksm-mag-off { opacity: 0.35; cursor: default; }
      .${UI_CLASS} .dksm-mag-l { font-size: 0.8em; }
      .${UI_CLASS} svg { width: 1em; height: 1em; }
      .${UI_CLASS} svg path { fill: none; stroke: currentColor; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
      .${UI_CLASS} .dksm-mag-diag { font-size: 1.25em; line-height: 1; }
      .${UI_CLASS}.dksm-mag-round { border-radius: 50%; }
      .${UI_CLASS}.dksm-mag-small { font-size: calc(var(--dksm-mag-u, 26px) * 0.42); }
      .${UI_CLASS}.dksm-mag-map { display: grid; align-items: stretch; justify-content: stretch; gap: 0; padding: 3px;
        border-radius: 0 0 5px 5px; background: rgba(20, 70, 30, 0.9); overflow: visible; }
      .dksm-mag-map > span { background: rgba(255, 255, 255, 0.3); }
      .dksm-mag-map > span.dksm-mag-lit { background: #fff; }
      .dksm-mag-map .dksm-mag-x { position: absolute; left: 0; bottom: 0; transform: translate(-45%, 45%); display: flex; align-items: center;
        justify-content: center; border-radius: 50%; background: #fff; color: #227832; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35); }
      #${POPUP_ID} .dksm-mag-tab.dksm-mag-tab-on { color: #227832; }
      html.dark-mode #${POPUP_ID} .dksm-mag-tab.dksm-mag-tab-on { color: #7fd08c; }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  // ---- DKS Scripts settings panel (scripts/dks-settings.user.js) ----
  // Scripts can't read each other's Tampermonkey storage, so they talk through the page, two ways at once:
  // attributes on a shared hidden element (#dksm-bus), which every script sees whatever sandbox it runs in,
  // and page events carrying JSON strings. This script announces itself and its settings; the settings
  // script sends back changes, which are saved here and applied at once.
  const HUB_ID = 'magnify';
  const HUB_SCHEMA = [
    { key: 'enabled', label: 'On' },
    { key: 'keyboard', label: 'Laptop/Desktop: M for Mag, keys and mouse wheel to move it' },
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
    const json = JSON.stringify({ id: HUB_ID, name: 'Magnify', version, settings: HUB_SCHEMA, values: settings });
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
    if (ON_PUZZLE && !on() && view) { try { close(); } catch (err) { /* ignore */ } }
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
  // Tampermonkey menu: Mag on/off for the cursor's box.
  try {
    if (typeof GM_registerMenuCommand === 'function') {
      GM_registerMenuCommand('Mag on/off', () => { const b = board(); if (view) close(); else if (b) openAt(b._currentCursor); });
    }
  } catch (e) { /* ignore */ }
  // Wait (up to ~10s) for the site's puzzle; if it never appears, do nothing.
  installStyle();
  let tries = 0;
  const wait = setInterval(() => {
    tries += 1;
    if (install() || tries > 40) clearInterval(wait);
  }, 250);
})();
