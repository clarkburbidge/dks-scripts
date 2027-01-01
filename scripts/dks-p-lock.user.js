// ==UserScript==
// @name         DKS Scripts: P-lock
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.1.8
// @description  On Daily Killer Sudoku: lock digit entry to values or to pencil marks. Alt+P (phone: long press on the ↑ promote button) cycles Normal, Value lock and Pencil lock.
// @author       KillerFun
// @copyright    2026, Clark Burbidge (KillerFun)
// @license      GPL-3.0-only; https://www.gnu.org/licenses/gpl-3.0.html
// @match        https://www.dailykillersudoku.com/*
// @match        https://dailykillersudoku.com/*
// @updateURL    https://gist.github.com/clarkburbidge/5ef989b5a38ed9e72a4859692ffc4f78/raw/dks-p-lock.user.js
// @downloadURL  https://gist.github.com/clarkburbidge/5ef989b5a38ed9e72a4859692ffc4f78/raw/dks-p-lock.user.js
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==

// ============================================================================================
// WHAT THIS SCRIPT DOES
// Locks digit entry to values or to pencil marks, so a digit can't land as the wrong kind by mistake.
// Alt+P, a long press on the ↑ promote button (Touchscreen) or the "P ↗ P" tab beside ✎ goes to the next
// mode: Normal, Value lock, Pencil lock. A large P ↑ P flashes over the grid when the mode changes.
//
// WHAT IT TOUCHES (a summary for anyone checking the code before installing)
// - Network: none. It never sends or fetches anything.
// - Storage: one Tampermonkey value, 'dksm.plock', holding its two on/off settings. The mode itself is
//   never saved: it starts at Normal on every page load.
// - The page: the tab, a small badge, the flash, one style, and a line in the site's list of keys.
//   It also uses the hidden #dksm-bus element that the DKS Scripts settings panel shares.
// - Keys and taps: it listens for Alt+P, and for a long press on the promote button only. Every other
//   key and tap goes to the site. No key is recorded or saved.
// - The site's code: it wraps the site's routine that enters a digit, telling it to enter a value or a
//   pencil mark while a lock is on. The site still does the entering and the Undo record; in Normal mode
//   the site's routine runs unchanged.
//
// HOW IT WORKS, in more detail
// ============================================================================================

// How the site enters a digit: Board._toggleValueInHighlightedCells(d) records Undo for the cells it will
// change, then calls Cell.toggleValue(d, asPencil) on each. With asPencil false, a digit in an empty cell
// becomes a big value, and taking away the second-last pencil mark turns the last one into a value.
//   - Pencil lock: every digit is a pencil mark. This script hands toggleValue asPencil = true, so marks are
//     added and removed as usual and never turn into a value by themselves.
//   - Value lock: every digit is a value. A cell with marks loses them and gets the value; typing the value a
//     cell already has takes it away, as usual. Several selected cells all get the value.
// Everything else (Clear, Fill, underline, ?, promote, Undo) works as normal. The mode starts at Normal on
// every page load, and goes Normal, Value lock, Pencil lock, Normal.
// Touchscreen: the ↑ promote button gets a green border (when the long press is on) and, when the site
// leaves it blank, shows "P ↑ P"; the big P (or the site's big digit) is green in Value lock, the small P
// (or small digit) in pencil lock. Laptop/Desktop: a "P ↗ P" tab on the Combinations window, beside the Notes tab; click it
// for the next mode (a green P or p badge beside the grid if that window is missing).
// Every change also flashes a large P ↑ P over the grid (half its size, 50% opacity, a green rounded square with no
// fill) that shows for a second, then fades over a second. Taps go straight through it to the grid.

(function () {
  'use strict';

  // The site's own JS objects (DKS) live on the page window; Tampermonkey may sandbox `window`.
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  // Puzzle pages only. Elsewhere the script just answers the settings panel, so a new install shows there too.
  const ON_PUZZLE = /^\/(?:[mkd]\/)?puzzle\//.test(location.pathname);

  // The one storage key this script uses, its settings when nothing is saved yet (enabled = on/off,
  // longPress = the long press on ↑), a marker so site routines are never wrapped twice, the ids of what
  // it adds to the page, the three modes in order, and how long a press counts as a long press (ms).
  const SETTINGS_KEY = 'dksm.plock';
  const DEFAULTS = { enabled: true, longPress: true };
  const PATCH_FLAG = '__dksmPLock';
  const STYLE_ID = 'dksm-plock-style';
  const BADGE_ID = 'dksm-plock';
  const MODES = ['normal', 'value', 'pencil'];
  const TAB_ID = 'dksm-plock-tab';
  const LONG_PRESS_MS = 500;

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
  // True when the script is switched on.
  const on = () => settings.enabled !== false;

  // Firefox: a function handed to the page must be exported to it, or the page can't call it.
  const forPage = (fn) => (typeof exportFunction === 'function' ? exportFunction(fn, W) : fn);

  // ---- the mode ----
  let mode = 'normal';
  const locked = () => (on() ? mode : 'normal');
  // Change the mode and show it: the page attribute that the style keys on, the key list and the badge.
  function setMode(m) {
    mode = MODES.indexOf(m) >= 0 ? m : 'normal';
    const root = document.documentElement;
    root.setAttribute('data-dksm-plock', locked());
    try { updateKeyList(); } catch (e) { /* ignore */ }
    if (on() && settings.longPress) root.setAttribute('data-dksm-plock-pad', '1');
    else root.removeAttribute('data-dksm-plock-pad');
    placeBadge();
  }
  // Go to the next mode and flash it over the grid.
  function cycle() {
    if (!on()) return;
    setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length]);
    flash();
  }

  // ---- the flash over the grid: you can't see the button under your finger ----
  // A copy of the ↑ promote button, P ↑ P in the site's own classes, scaled to half the grid.
  function padLook() {
    const el = promoteContainer();
    const look = { color: '#dddddd', font: 'inherit', ratio: 0.6 };
    if (!el) return look;
    const cs = getComputedStyle(el);
    const h = el.getBoundingClientRect().height;
    return { color: cs.color, font: cs.fontFamily, ratio: h > 0 ? parseFloat(cs.fontSize) / h : look.ratio };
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
  // The green sign for the lock just picked: P ↗ P, the big P lit in Value lock, the small one in Pencil lock,
  // neither in Normal, with the mode's name under it.
  function flash() {
    const m = locked();
    const g = document.createElement('span');
    g.style.cssText = 'display:inline-flex;align-items:flex-start;gap:.06em';
    const part = (t, lit, fs) => { const x = document.createElement('span'); x.textContent = t; x.style.cssText = 'font-size:' + fs + (lit ? '' : ';color:' + SIGN_GREY.ink); return x; };
    const arrow = document.createElement('span');
    arrow.style.cssText = 'font-size:.55em;margin-top:.15em';
    arrow.appendChild(signIcon('arrow'));
    g.append(part('P', m === 'value', '1em'), arrow, part('P', m === 'pencil', '.55em'));
    showSign('', { value: 'Value lock', pencil: 'Pencil lock', normal: 'Normal' }[m], false, g, m);
  }

  // True for a digit key (1 up to the grid's size), not Clear, Fill or the other pad buttons.
  function isDigit(d) {
    const dks = W.DKS;
    const max = (dks && dks.Constants && dks.Constants.NUMBER_PAD_MAX_NUMERIC_VALUE) || 9;
    const size = dks && dks.puzzle && dks.puzzle.board ? dks.puzzle.board.size : 9;
    return typeof d === 'number' && d >= 1 && d <= Math.min(max, size || 9);
  }

  // ---- hooking in ----
  // One key press or tap on several cells: whether any of them will take the value (value lock). Cells that
  // already hold it then keep it, instead of having it taken away.
  let batch = null;
  // Wrap the site's digit entry for the locks. Changes nothing if the site's routines aren't there.
  function patch() {
    const dks = W.DKS;
    const bp = dks.Board && dks.Board.prototype;
    const cp = dks.Cell && dks.Cell.prototype;
    if (!bp || !cp || typeof bp._toggleValueInHighlightedCells !== 'function' || typeof cp.toggleValue !== 'function'
      || typeof cp.wouldGainValueIfToggled !== 'function') return; // the site changed: do nothing
    if (!bp._toggleValueInHighlightedCells[PATCH_FLAG]) {
      const toggleAll = bp._toggleValueInHighlightedCells;
      bp._toggleValueInHighlightedCells = forPage(function (d) {
        if (locked() !== 'value' || !isDigit(d)) return toggleAll.apply(this, arguments);
        let gains = false;
        try {
          const cells = this.highlightedCells || [];
          for (let i = 0; i < cells.length; i++) if (!cells[i].isValueFixed && cells[i].value !== d) gains = true;
        } catch (e) { /* ignore */ }
        batch = { d, gains };
        try { return toggleAll.apply(this, arguments); } finally { batch = null; }
      });
      bp._toggleValueInHighlightedCells[PATCH_FLAG] = true;
    }
    if (!cp.wouldGainValueIfToggled[PATCH_FLAG]) {
      const wouldGain = cp.wouldGainValueIfToggled;
      cp.wouldGainValueIfToggled = forPage(function (d) {
        // Value lock: a cell gains unless it already holds this value (pencil marks don't count).
        if (batch && batch.d === d) return !this.isValueFixed && this.value !== d;
        return wouldGain.apply(this, arguments);
      });
      cp.wouldGainValueIfToggled[PATCH_FLAG] = true;
    }
    if (!cp.toggleValue[PATCH_FLAG]) {
      const toggle = cp.toggleValue;
      cp.toggleValue = forPage(function (d, asPencil) {
        const m = locked();
        if (m === 'normal' || !isDigit(d)) return toggle.apply(this, arguments);
        if (m === 'pencil') return toggle.call(this, d, true);
        // Value lock.
        if (this.isValueFixed) return false;
        if (this.value === d) {
          if (batch && batch.gains) return false; // the other cells are taking it: this one keeps it
          return toggle.call(this, d, false); // takes it away, as usual
        }
        try {
          if (this.pencilMarks && this.pencilMarks.length) this.pencilMarks.length = 0; // emptied in place (Firefox)
          this._underlinePencilMarks = false;
          this._addQuestionMarkToPencilMarks = false;
          this.value = d;
          if (typeof this.removeErrorTint === 'function') this.removeErrorTint();
          if (typeof this.render === 'function') this.render();
          return true;
        } catch (e) {
          return toggle.apply(this, arguments);
        }
      });
      cp.toggleValue[PATCH_FLAG] = true;
    }
  }

  // ---- the green P ----
  function boardRect() {
    const b = W.DKS && W.DKS.puzzle && W.DKS.puzzle.board;
    const el = (b && b._canvas && b._canvas[0]) || document.querySelector('#puzzleBoard canvas') || document.getElementById('puzzleBoard');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? r : null;
  }
  // The small green P or p beside the grid, made the first time it is needed.
  function badge() {
    let el = document.getElementById(BADGE_ID);
    if (!el) {
      el = document.createElement('button');
      el.id = BADGE_ID;
      el.type = 'button';
      el.textContent = 'P';
      el.tabIndex = -1;
      el.addEventListener('mousedown', (e) => e.preventDefault()); // keep the grid's focus
      el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); cycle(); });
      document.body.appendChild(el);
    }
    return el;
  }
  // Where the P goes: on touch layouts, on the number pad's ↑ promote button (the one a long press switches);
  // on desktop, just left of the grid's top corner when there is room, else just right of it, else tucked
  // into the corner.
  function promoteContainer() {
    const id = W.DKS && W.DKS.Constants && W.DKS.Constants.NUMBER_PAD_BUTTON_PROMOTE_PENCIL_MARK;
    return id != null ? document.getElementById('numberPadButton' + id) : null;
  }
  // The ↑ promote button on the number pad, if it is showing.
  function promoteEl() {
    const id = W.DKS && W.DKS.Constants && W.DKS.Constants.NUMBER_PAD_BUTTON_PROMOTE_PENCIL_MARK;
    const el = id != null ? document.getElementById('numberPadButton' + id) : null;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' ? r : null;
  }
  // Desktop layouts: a "P ↗ P" tab on the bottom edge of the Combinations window, just right of the Notes
  // tab (Cell notes) or in the middle without it. It shows the mode in green; click it for the next mode.
  function placeTab() {
    const inner = document.querySelector('#puzzleCombinations .controls-inner');
    let tab = document.getElementById(TAB_ID);
    if (!on() || !inner || document.documentElement.classList.contains('touchscreen-layout')) {
      if (tab) tab.remove();
      if (inner) {
        inner.classList.remove('dksm-has-plock-tab');
        const row = inner.querySelector(':scope > .dksm-tab-row');
        if (row && !row.children.length) row.remove();
      }
      return false;
    }
    if (!tab) {
      tab = document.createElement('a');
      tab.id = TAB_ID;
      tab.setAttribute('role', 'button');
      tab.setAttribute('tabindex', '0');
      tab.title = 'P-lock: Normal, Value lock, Pencil lock. Alt+P';
      const big = document.createElement('span');
      big.className = 'dksm-plock-big';
      big.textContent = 'P';
      const arrow = document.createElement('span');
      arrow.className = 'dksm-plock-arrow';
      arrow.textContent = '\u2192';
      const small = document.createElement('sup');
      small.className = 'dksm-plock-small';
      small.textContent = 'P';
      tab.appendChild(big);
      tab.appendChild(arrow);
      tab.appendChild(small);
      tab.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); }); // keep the grid's focus and selection
      tab.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); cycle(); });
      tab.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); cycle(); } });
    }
    // One row of tabs shared with Cell notes' ✎ and Cell colours, 33px tall, as on Touchscreen.
    let row = inner.querySelector(':scope > .dksm-tab-row');
    if (!row) {
      row = document.createElement('div');
      row.className = 'dksm-tab-row';
      inner.appendChild(row);
    }
    if (tab.parentElement !== row) row.appendChild(tab);
    tab.style.order = '1';
    inner.classList.add('dksm-has-plock-tab');
    const m = locked();
    tab.setAttribute('aria-label', m === 'value' ? 'Value lock' : m === 'pencil' ? 'Pencil lock' : 'P-lock: Normal');
    return true;
  }
  // Place the tab; show the badge beside the grid only while a lock is on and the tab can't be shown.
  function placeBadge() {
    const m = locked();
    const el = document.getElementById(BADGE_ID);
    const hasTab = placeTab();
    if (m === 'normal' || hasTab) { if (el) el.hidden = true; return; }
    const r = boardRect();
    const b = badge();
    if (!r) { b.hidden = true; return; }
    b.hidden = false;
    b.className = m === 'pencil' ? 'dksm-plock-pencil' : 'dksm-plock-value';
    b.textContent = 'P'; // small for pencil lock, big for value lock
    b.title = m === 'pencil' ? 'Pencil lock: digits go in as pencil marks (Alt+P for Normal)' : 'Value lock: digits go in as values (Alt+P for Pencil lock)';
    b.setAttribute('aria-label', m === 'pencil' ? 'Pencil lock' : 'Value lock');
    // Page coordinates (position: absolute), so it scrolls with the grid, also on a desktop page on a phone.
    const size = m === 'pencil' ? 20 : 34;
    const sx = window.pageXOffset || 0;
    const sy = window.pageYOffset || 0;
    let left;
    let top;
    const pad = document.documentElement.classList.contains('touchscreen-layout') ? promoteEl() : null;
    if (pad) { b.hidden = true; return; } // the ↑ button shows the mode itself
    if (pad) {
      const s2 = m === 'pencil' ? Math.min(20, Math.max(14, Math.floor(pad.height * 0.36))) : Math.min(34, Math.max(22, Math.floor(pad.height * 0.6)));
      b.style.width = b.style.height = s2 + 'px';
      b.style.fontSize = Math.round(s2 * (m === 'pencil' ? 0.65 : 0.75)) + 'px';
      left = pad.right + sx - s2 - 3;
      top = pad.top + sy + 3;
    } else {
      b.style.width = b.style.height = b.style.fontSize = '';
      const side = document.getElementById('sidebar');
      const sr = side ? side.getBoundingClientRect() : null;
      const leftEdge = sr && sr.width > 0 && sr.right <= r.left && getComputedStyle(side).visibility !== 'hidden' ? sr.right : 0;
      const pageWidth = Math.max(document.documentElement.clientWidth, document.documentElement.scrollWidth);
      if (r.left - leftEdge >= size + 10) left = r.left + sx - size - 6;
      else if (pageWidth - (r.right + sx) >= size + 6) left = r.right + sx + 4;
      else left = r.right + sx - size - 2;
      top = r.top + sy + 2;
    }
    b.style.left = Math.round(left) + 'px';
    b.style.top = Math.round(top) + 'px';
  }

  // ---- the site's keyboard list ("Other keyboard shortcuts:", desktop) ----
  // P-lock adds its own line while it is on; the Shortcuts script lays the list out in columns if installed.
  const KEY_ITEM_CLASS = 'dksm-plock-key';
  // Add "Alt+P - Toggle entry lock" to the site's key list while the script is on.
  function updateKeyList() {
    const list = document.querySelector('.intro-text ul');
    if (!list) return;
    let li = list.querySelector('li.' + KEY_ITEM_CLASS);
    if (!on()) { if (li) li.remove(); return; }
    if (li) return;
    li = document.createElement('li');
    li.className = KEY_ITEM_CLASS;
    const b = document.createElement('b');
    b.textContent = 'Alt+P';
    li.appendChild(b);
    li.appendChild(document.createTextNode(' - Toggle entry lock'));
    list.appendChild(li);
  }

  // ---- Alt+P ----
  function installKeys() {
    let swallowUp = false;
    window.addEventListener('keydown', (e) => {
      if (!on() || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.keyCode || e.which) !== 80) return;
      const t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (W.DKS.modal && W.DKS.modal.isVisible && W.DKS.modal.isVisible()) return;
      e.preventDefault();
      e.stopImmediatePropagation(); // the site would take P as its promote key
      swallowUp = true;
      if (!e.repeat) cycle();
    }, true);
    window.addEventListener('keyup', (e) => {
      if (swallowUp && (e.keyCode || e.which) === 80) {
        swallowUp = false;
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);
  }

  // ---- phone: long press on the number pad's promote (↑) button ----
  // The site acts on that button as soon as a finger touches it, so this script holds the touch back: a
  // short tap is passed on to the site's button when the finger lifts (it promotes as usual), a long press
  // changes the mode instead.
  function installLongPress() {
    let timer = 0;
    let held = null;
    const promoteButton = () => {
      const p = W.DKS && W.DKS.puzzle;
      const id = W.DKS && W.DKS.Constants && W.DKS.Constants.NUMBER_PAD_BUTTON_PROMOTE_PENCIL_MARK;
      if (!p || id == null || !p._numberPad || !p._numberPad._buttons) return null;
      const btn = p._numberPad._buttons[id];
      const el = document.getElementById('numberPadButton' + id);
      return btn && el && typeof btn._onTouchStarted === 'function' && typeof btn._onTouchEnded === 'function' ? { btn, el } : null;
    };
    document.addEventListener('touchstart', (e) => {
      if (!on() || !settings.longPress || e.touches.length !== 1) return;
      const pb = promoteButton();
      if (!pb || !pb.el.contains(e.target)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      clearTimeout(timer);
      held = { pb, long: false };
      timer = setTimeout(() => {
        if (!held) return;
        held.long = true;
        cycle();
        try { if (navigator.vibrate) navigator.vibrate(25); } catch (err) { /* ignore */ }
      }, LONG_PRESS_MS);
    }, { capture: true, passive: false });
    const end = (e) => {
      if (!held) return;
      const h = held;
      held = null;
      clearTimeout(timer);
      e.preventDefault();
      e.stopImmediatePropagation();
      if (h.long || e.type === 'touchcancel') return;
      try { h.pb.btn._onTouchStarted(); h.pb.btn._onTouchEnded(); } catch (err) { /* ignore */ }
    };
    document.addEventListener('touchend', end, { capture: true, passive: false });
    document.addEventListener('touchcancel', end, { capture: true, passive: false });
  }

  // Start everything once the site is ready. Returns false until it is.
  function install() {
    const dks = W.DKS;
    if (!dks || !dks.Board || !dks.Cell || !dks.puzzle || !dks.puzzle.board) return false;
    patch();
    const pp = dks.Puzzle && dks.Puzzle.prototype;
    if (pp && typeof pp.updateControlsBasedOnHighlightedCells === 'function' && !pp.updateControlsBasedOnHighlightedCells[PATCH_FLAG]) {
      const update = pp.updateControlsBasedOnHighlightedCells;
      pp.updateControlsBasedOnHighlightedCells = forPage(function () {
        const result = update.apply(this, arguments);
        try { setTimeout(placeBadge, 0); } catch (e) { /* never break the site */ }
        return result;
      });
      pp.updateControlsBasedOnHighlightedCells[PATCH_FLAG] = true;
    }
    setMode('normal');
    window.addEventListener('resize', placeBadge);
        if (window.visualViewport) window.visualViewport.addEventListener('resize', placeBadge);
    try {
      const r = boardRect();
      const canvas = document.querySelector('#puzzleBoard canvas') || document.getElementById('puzzleBoard');
      if (r && canvas && typeof ResizeObserver === 'function') new ResizeObserver(placeBadge).observe(canvas);
    } catch (e) { /* ignore */ }
    // The Combinations window is redrawn by the site and by Cell notes: put the tab back when it goes.
    try {
      const combos = document.getElementById('puzzleCombinations');
      let queued = false;
      if (combos) new MutationObserver(() => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => { queued = false; placeBadge(); });
      }).observe(combos, { childList: true, subtree: true });
    } catch (e) { /* ignore */ }
    setInterval(placeBadge, 1500); // phone layouts move the grid when late ads load, without a resize event
    return true;
  }

  // ---- style ----
  function installStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #${BADGE_ID} { position: absolute; z-index: 2147483000; margin: 0; padding: 0; border: 0; cursor: pointer;
        display: flex; align-items: center; justify-content: center; border-radius: 6px;
        background: #227832; color: #fff; font: 700 14px/1 system-ui, sans-serif; box-shadow: 0 1px 4px rgba(0,0,0,.35);
        -webkit-tap-highlight-color: transparent; touch-action: manipulation; user-select: none; }
      #${BADGE_ID}[hidden] { display: none; }
      html:not(.desktop-layout) li.dksm-plock-key { display: none !important; }
      #${BADGE_ID}.dksm-plock-pencil { width: 20px; height: 20px; font-size: 13px; }
      #${BADGE_ID}.dksm-plock-value { width: 34px; height: 34px; font-size: 26px; }
      html.dark-mode #${BADGE_ID} { background: #2e9a44; }
      /* The ↑ promote button: green border; "P ↑ P" when the site leaves it blank; the mode in green. */
      html[data-dksm-plock-pad] .number-pad-button-container:has(> .number-pad-promote-button-contents) { box-shadow: inset 0 0 0 2px #2fa046; }
      html[data-dksm-plock-pad] #promote-button-large-number:not([class*="content-"])::before { content: "P"; }
      html[data-dksm-plock-pad] #promote-button-small-number:not([class*="content-"])::before { content: "P"; }
      html[data-dksm-plock-pad] #promote-button-arrow:not([class*="long-arrow"])::before { content: '\\2192'; display: inline-block; transform: rotate(-45deg); }
      html[data-dksm-plock="value"] #promote-button-large-number, html[data-dksm-plock="pencil"] #promote-button-small-number { color: #3fcf5a; }
      #puzzleCombinations .controls-inner.dksm-has-plock-tab { padding-bottom: 37px; }
      .dksm-tab-row { position: absolute; left: 0; right: 0; bottom: 0; z-index: 5; display: flex; justify-content: center; align-items: flex-end; gap: 3px; padding: 0 3px; pointer-events: none; }
      .dksm-tab-row > * { position: relative !important; left: auto !important; bottom: auto !important; transform: none !important; pointer-events: auto;
        flex: 1 1 0; max-width: 64px; min-width: 0 !important; height: 33px !important; padding: 0 !important; font-size: 19px !important; border-radius: 8px 8px 0 0 !important; }
      .dksm-tab-row > #${TAB_ID} { align-items: center; justify-content: center; box-sizing: border-box; font-size: 21px !important; }
      #${TAB_ID} { position: absolute; bottom: 0; z-index: 5; display: inline-flex; align-items: baseline; padding: 1px 10px 0;
        border-radius: 7px 7px 0 0; background: #2b313c; box-shadow: inset 0 0 0 2px #2fa046; color: #c8ccd4 !important;
        font: 400 17px/1.2 "Source Sans Pro", system-ui, sans-serif; white-space: nowrap; cursor: pointer; user-select: none;
        text-decoration: none !important; }
      #${TAB_ID}:hover { filter: brightness(1.2); }
      #${TAB_ID} .dksm-plock-arrow { font-size: .45em; display: inline-block; transform: rotate(-45deg); margin: 0 1px; position: relative; top: -.5em; }
      #${TAB_ID} .dksm-plock-small { font-size: .6em; position: relative; top: -.2em; }
      html[data-dksm-plock="value"] #${TAB_ID} .dksm-plock-big, html[data-dksm-plock="pencil"] #${TAB_ID} .dksm-plock-small { color: #3fcf5a; }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  // ---- Tampermonkey menu: next mode, and on/off, on puzzle pages ----
  if (ON_PUZZLE && typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('P-lock: next mode (Alt+P)', () => cycle());
    GM_registerMenuCommand('P-lock: on / off', () => {
      settings = Object.assign({}, settings, { enabled: !settings.enabled });
      saveSettings(settings);
      setMode(mode);
    });
  }

  // ---- DKS Scripts settings panel (scripts/dks-settings.user.js) ----
  // Scripts can't read each other's Tampermonkey storage, so they talk through the page, two ways at once:
  // attributes on a shared hidden element (#dksm-bus), which every script sees whatever sandbox it runs in,
  // and page events carrying JSON strings. This script announces itself and its settings; the settings
  // script sends back changes, which are saved here and applied at once.
  const HUB_ID = 'p-lock';
  const HUB_SCHEMA = [
    { key: 'enabled', label: 'On' },
    { key: 'longPress', label: 'Touchscreen: long press on the ↑ promote button changes the mode' },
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
    const json = JSON.stringify({ id: HUB_ID, name: 'P-lock', version, settings: HUB_SCHEMA, values: settings });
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
    if (ON_PUZZLE) setMode(mode);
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
  installKeys();
  installLongPress();
  let tries = 0;
  const wait = setInterval(() => {
    tries += 1;
    if (install() || tries > 40) clearInterval(wait);
  }, 250);
})();
