// ==UserScript==
// @name         DKS Scripts: Combination-aware Fill
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.4.3
// @description  On Daily Killer Sudoku, Fill (button or F) only enters digits from the combinations you haven't faded in the Combinations panel, or from the Calculator when you set it for the selected cells (narrowed to each cell's cage). The Calculator is outlined green while Fill will use it.
// @author       KillerFun
// @copyright    2026, Clark Burbidge (KillerFun)
// @license      GPL-3.0-only; https://www.gnu.org/licenses/gpl-3.0.html
// @match        https://www.dailykillersudoku.com/*
// @match        https://dailykillersudoku.com/*
// @updateURL    https://gist.github.com/clarkburbidge/d458088ff72c618f3c66484d6fbba384/raw/dks-combination-fill.user.js
// @downloadURL  https://gist.github.com/clarkburbidge/d458088ff72c618f3c66484d6fbba384/raw/dks-combination-fill.user.js
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==

// ============================================================================================
// WHAT THIS SCRIPT DOES
// The site's Fill (the Fill button, or F) writes every digit a cell's cage could hold, even from
// combinations you have faded in the Combinations panel. With this script, Fill only uses the
// combinations you haven't faded, or the Calculator's combinations when you set it for the
// selected cells. The Calculator gets a green outline while Fill will use it. F also fills from inside
// the Calculator (its boxes or its combinations), and the keyboard goes back to the grid.
//
// WHAT IT TOUCHES (a summary for anyone checking the code before installing)
// - Network: none. It never sends or fetches anything.
// - Storage: one Tampermonkey value, 'dksm.comboFill', holding its two on/off settings. Nothing else.
// - The page: a short green sign over the grid for F in the Calculator or Combinations, one small style (the green outline) and a class on the Calculator to switch it on.
// - Keys: F while the keyboard is in the Calculator fills the selected cells from it (the site's own Fill);
//   F while it is on a combination in Combinations fills them from the combinations not faded.
//   It also uses the hidden #dksm-bus element that the DKS Scripts settings panel shares.
// - The site's code: it wraps the site's own Fill for one cell at a time. The site still does the
//   writing, the Undo record and the redraw; this script only chooses which digits are offered.
// - It reads the puzzle (cages, combinations, the selected cells) and never your account.
//
// HOW IT CHOOSES THE DIGITS, for each selected cell
//   1. The Calculator, when it is showing, it is set for the same number of cells as you selected,
//      and you have either faded one of its combinations or set its total with these cells selected
//      (so an old total left on screen doesn't count). Its digits are narrowed to the ones the
//      cell's own cage still allows.
//   2. Otherwise the cell's own cage, when at least one of its combinations is faded.
//   3. Otherwise nothing changes: the site's normal Fill.
// If no digit is left, Fill leaves that cell alone.
// ============================================================================================

(function () {
  'use strict';

  // The site's own JS objects (DKS) live on the page window; Tampermonkey may sandbox `window`.
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  // Puzzle pages only. Elsewhere the script just answers the settings panel, so a new install shows there too.
  const ON_PUZZLE = /^\/(?:[mkd]\/)?puzzle\//.test(location.pathname);

  // The one storage key this script uses, and its settings when nothing is saved yet:
  // enabled = the script's on/off switch; calcReady = the Calculator's green outline.
  const SETTINGS_KEY = 'dksm.comboFill';
  const DEFAULTS = { enabled: true, calcReady: true };
  // A marker on our wrapped Fill, so the script never wraps it twice.
  const PATCH_FLAG = '__dksmComboFill';

  // ---- settings: saved in Tampermonkey's storage for this script only ----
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

  // ---- reading combinations (read only: nothing here changes the puzzle) ----
  // The list of combinations from a cage or the Calculator, or null if it isn't there.
  const comboArray = (combos) => (combos && Array.isArray(combos.combinations) ? combos.combinations : null);
  // True when at least one combination in the list is faded.
  const anyFaded = (list) => list.some((c) => c && c.isEnabled === false);
  // Every digit that appears in an unfaded combination, smallest first.
  function digitsLeft(list) {
    const set = new Set();
    for (const c of list) if (c && c.isEnabled !== false && Array.isArray(c.values)) c.values.forEach((v) => set.add(v));
    return Array.from(set).sort((a, b) => a - b);
  }

  // True when the Calculator is on screen.
  function calculatorIsOpen(dks) {
    const el = document.getElementById('puzzleCalculator');
    if (!el || !el.getClientRects().length) return false;
    const touch = typeof dks.isTouchscreenLayout === 'function' ? dks.isTouchscreenLayout()
      : document.documentElement.classList.contains('touchscreen-layout');
    // Touch layouts show one panel at a time; desktop shows the Calculator all the time.
    return touch ? dks.idOfTabInFocus === 'puzzleCalculator' : true;
  }

  // Which selection the Calculator's total was set for: whenever its total or fades change, the script
  // notes which cells were selected at that moment. This lives in memory only and is never saved.
  // selectionKey turns the selected cells into a short text such as "1,2;1,3" to compare selections.
  const selectionKey = (cells) => (Array.isArray(cells) ? cells.map((c) => c && c.row + ',' + c.column).sort().join(';') : '');
  let calcSig = null;
  let calcOwner = null;
  // A short text standing for the Calculator's total and faded combinations, to spot when they change.
  function calcSignature(calc) {
    const list = comboArray(calc && calc._combinations && calc._combinations._combinations) || [];
    return String(calc && calc._sum) + '|' + list.filter((c) => c && c.isEnabled === false).map((c) => (c.values || []).join('')).join(',');
  }
  // Run often (see the start of the script): if the Calculator changed, note the cells selected now.
  function watchCalculator() {
    const dks = W.DKS;
    const calc = dks && dks.puzzle && dks.puzzle._calculator;
    if (!calc) return;
    const sig = calcSignature(calc);
    if (calcSig === null) { calcSig = sig; return; } // what was there on load belongs to no selection
    if (sig === calcSig) return;
    calcSig = sig;
    const board = dks.puzzle.board;
    calcOwner = selectionKey(board && board.highlightedCells);
  }

  // The Calculator's combinations, if they apply to the selected cells.
  function calculatorCombos(dks, selected) {
    const calc = dks.puzzle && dks.puzzle._calculator;
    if (!calc || calc._size !== selected.length) return null;
    const list = comboArray(calc._combinations && calc._combinations._combinations);
    if (!list || !list.length || !calculatorIsOpen(dks)) return null;
    watchCalculator();
    const key = selectionKey(selected);
    if (!anyFaded(list) && !(calcOwner !== null && (calcOwner === key || calcOwner === ''))) return null;
    return list;
  }

  // Digits Fill should enter in `cell`, or null for the site's normal Fill. `allPossible` is the site's own
  // list for the cell (every digit of its cage's combinations). Steps 1 to 3 are in the header above.
  function digitsFor(dks, cell, allPossible) {
    const board = dks.puzzle && dks.puzzle.board;
    const selected = board && Array.isArray(board.highlightedCells) ? board.highlightedCells : [cell];
    let list = comboArray(cell.cage && cell.cage.combinations);
    // A cage with no sum but a clue (Cage clues script): its combinations, every total in the clue's range.
    let clued = false;
    if ((!list || !list.length) && cell.cage) {
      try {
        const h = W.__dksmCageClues;
        const c = h && typeof h.combosFor === 'function' ? h.combosFor(cell.cage) : null;
        if (Array.isArray(c) && c.length) { list = c; clued = true; }
      } catch (e) { /* no clues */ }
    }
    const cageFaded = !!(list && list.length && (clued || anyFaded(list)));
    const calc = calculatorCombos(dks, selected);
    if (calc) {
      const own = cageFaded ? digitsLeft(list) : (Array.isArray(allPossible) && allPossible.length ? allPossible : null);
      const fromCalc = digitsLeft(calc);
      return own ? fromCalc.filter((d) => own.includes(d)) : fromCalc;
    }
    if (cageFaded) return digitsLeft(list);
    return null;
  }

  // ---- the Calculator's green outline while Fill will use it ----
  const READY_CLASS = 'dksm-calc-ready';
  // Switch the outline on or off to match whether Fill would use the Calculator right now.
  function updateReady() {
    const el = document.getElementById('puzzleCalculator');
    if (!el) return;
    let ready = false;
    if (settings.enabled && settings.calcReady) {
      const dks = W.DKS;
      const board = dks && dks.puzzle && dks.puzzle.board;
      const selected = board && Array.isArray(board.highlightedCells) ? board.highlightedCells : [];
      // While the cursor is still in the Calculator's Sum or Size box, F and the Fill button go to that box,
      // not the board: no outline until Enter (or a tap elsewhere) takes it out.
      // On the desktop layout F is the only way to Fill, and the site ignores keys until the board has focus
      // (a click on the board or the panels gives it; a click elsewhere on the page takes it away).
      // 0.4.0: F also fills from inside the Calculator (see installCalcF), so the keyboard there counts too.
      const keysOnly = document.documentElement.classList.contains('desktop-layout');
      // On a touch layout with no keyboard, Fill is the button, which a box being typed in still takes.
      const html = document.documentElement.classList;
      const inCalc = keyboardInCalculator() && (keysOnly || html.contains('keyboard-layout') || !typingInCalculator(dks));
      ready = selected.length > 0 && (inCalc || (!typingInCalculator(dks) && !(keysOnly && dks.puzzle._isInFocus === false)))
        && !!calculatorCombos(dks, selected);
    }
    if (el.classList.contains(READY_CLASS) !== ready) el.classList.toggle(READY_CLASS, ready);
  }
  // True while the cursor is in one of the Calculator's boxes (Sum or Size).
  function typingInCalculator(dks) {
    const calc = dks && dks.puzzle && dks.puzzle._calculator;
    try { if (calc && typeof calc.isFocusInInputs === 'function') return !!calc.isFocusInInputs(); } catch (e) { /* fall through */ }
    const el = document.activeElement;
    return !!(el && el.closest && el.closest('#puzzleCalculator') && /^(INPUT|TEXTAREA)$/.test(el.tagName));
  }
  // True while the keyboard is anywhere in the Calculator (its Sum or Size box, or one of its combinations).
  // A fade redraws the combinations, and the one that had the keyboard goes, leaving it on the page itself: until
  // the grid or something else takes it, it still counts as in the Calculator.
  let calcHadKeys = false;
  const inCalcEl = (el) => !!(el && el !== document.body && el.closest && el.closest('#puzzleCalculator'));
  document.addEventListener('focusin', (e) => { calcHadKeys = inCalcEl(e.target); }, true);
  document.addEventListener('mousedown', (e) => { if (!inCalcEl(e.target)) calcHadKeys = false; }, true);
  function keyboardInCalculator() {
    const el = document.activeElement;
    if (inCalcEl(el)) return true;
    const p = W.DKS && W.DKS.puzzle;
    if (!calcHadKeys || (el && el !== document.body) || !p || p._isInFocus !== false) return (calcHadKeys = false);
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
  // F inside the Calculator (Clark, Dec 28): fill the selected cells from it, with no Esc first, and give the grid
  // the keyboard back. A box being typed in is left first, so the site takes in its total or size.
  function fillFromCalculator() {
    const dks = W.DKS;
    const p = dks && dks.puzzle;
    const board = p && p.board;
    const FILL = dks && dks.Constants && dks.Constants.NUMBER_PAD_BUTTON_FILL;
    if (!board || typeof board._toggleValueInHighlightedCells !== 'function' || typeof FILL !== 'number') return;
    watchCalculator();
    const selected = Array.isArray(board.highlightedCells) ? board.highlightedCells : [];
    if (!selected.length) { showSign('\u2211F', 'no cells', true); return; }
    if (!calculatorCombos(dks, selected)) { showSign('\u2211F', 'no combos', true); return; }
    try { if (typeof p.focus === 'function' && !p.hasBeenSolved) p.focus(); } catch (e) { /* ignore */ }
    if ('_isInFocus' in p) p._isInFocus = true;
    board._toggleValueInHighlightedCells(FILL);
    if (typeof p.updateControlsBasedOnHighlightedCells === 'function') p.updateControlsBasedOnHighlightedCells();
    updateReady();
    showSign('\u2211F', selected.length === 1 ? '1 cell' : selected.length + ' cells');
  }
  // F inside Combinations (Clark, Jan 1): while the keyboard is on a combination there (with Shortcuts' . key),
  // fill the selected cells from the combinations not faded, as F on the grid does, and give the grid the keyboard.
  function fillFromCombinations() {
    const dks = W.DKS;
    const p = dks && dks.puzzle;
    const board = p && p.board;
    const FILL = dks && dks.Constants && dks.Constants.NUMBER_PAD_BUTTON_FILL;
    if (!board || typeof board._toggleValueInHighlightedCells !== 'function' || typeof FILL !== 'number') return;
    calcHadKeys = false;
    const selected = Array.isArray(board.highlightedCells) ? board.highlightedCells : [];
    try { if (typeof p.focus === 'function' && !p.hasBeenSolved) p.focus(); } catch (e) { /* ignore */ }
    if ('_isInFocus' in p) p._isInFocus = true;
    if (!selected.length) { showSign('F', 'no cells', true); return; }
    const before = selected.map((c) => c.value + ':' + (c.pencilMarks || []).join('')).join(',');
    board._toggleValueInHighlightedCells(FILL);
    if (typeof p.updateControlsBasedOnHighlightedCells === 'function') p.updateControlsBasedOnHighlightedCells();
    updateReady();
    const after = selected.map((c) => c.value + ':' + (c.pencilMarks || []).join('')).join(',');
    if (after !== before) showSign('F', selected.length === 1 ? '1 cell' : selected.length + ' cells');
    else showSign('F', 'nothing', true);
  }
  const keyboardInCombinations = () => { const a = document.activeElement; return !!(a && a !== document.body && a.closest && a.closest('#puzzleCombinations')); };
  function installCalcF() {
    window.addEventListener('keydown', (e) => {
      if (!settings.enabled || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.repeat) return;
      if (!(e.key === 'f' || e.key === 'F' || e.code === 'KeyF')) return;
      if (keyboardInCombinations() && !keyboardInCalculator()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        try { const a = document.activeElement; if (a && a.blur) a.blur(); fillFromCombinations(); } catch (err) { /* ignore */ }
        return;
      }
      if (!keyboardInCalculator()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const a = document.activeElement;
      const typing = a && /^(INPUT|TEXTAREA)$/.test(a.tagName);
      if (typing) {
        // Leaving the box makes the site take in what was typed; then fill.
        try { a.dispatchEvent(new Event('change', { bubbles: true })); a.blur(); } catch (err) { /* ignore */ }
        setTimeout(() => { try { fillFromCalculator(); } catch (err) { /* ignore */ } }, 0);
      } else {
        try { if (a && a.blur) a.blur(); fillFromCalculator(); } catch (err) { /* ignore */ }
      }
    }, true);
  }
  // Add the outline's style to the page once: 3px of the logo green inside the Calculator's edge.
  function addReadyStyle() {
    if (document.getElementById('dksm-calc-ready-style')) return;
    const s = document.createElement('style');
    s.id = 'dksm-calc-ready-style';
    s.textContent = '#puzzleCalculator.' + READY_CLASS + ' { outline: 3px solid #227832 !important; outline-offset: -3px; }';
    (document.head || document.documentElement).appendChild(s);
  }

  // ---- wrapping the site's Fill ----
  // Put our version of the site's per-cell Fill in place. Returns true once done, or false if the site's
  // code isn't ready yet, or doesn't have what the script expects (then the script does nothing at all).
  function install() {
    const dks = W.DKS;
    const Cell = dks && dks.Cell;
    const FILL = dks && dks.Constants && dks.Constants.NUMBER_PAD_BUTTON_FILL;
    const proto = Cell && Cell.prototype;
    if (!proto || typeof proto.toggleValue !== 'function' || typeof proto._allPossibleValues !== 'function'
      || typeof FILL !== 'number' || !dks.preferences || typeof dks.preferences.get !== 'function') return false;
    if (proto.toggleValue[PATCH_FLAG]) return true;

    const original = proto.toggleValue;
    // Our version: anything that isn't Fill, a fixed (given) cell, or the script switched off goes straight
    // to the site's own code, unchanged. If anything goes wrong while choosing digits, the site's normal Fill runs.
    const patched = function (button) {
      if (button !== FILL || !settings.enabled || this.isValueFixed) return original.apply(this, arguments);
      let digits = null;
      try {
        let all = null;
        try { all = this._allPossibleValues(); } catch (e) { all = null; }
        digits = digitsFor(dks, this, all);
      } catch (e) { digits = null; }
      if (!digits) return original.apply(this, arguments);
      if (!digits.length) return false; // every combination faded: leave the cell as it is

      // For this one call, the site's Fill uses our digits (and its context-sensitive path). Both changes are
      // put back straight after, even if the site's code fails, so nothing stays changed.
      const prefs = dks.preferences;
      const hadOwnGet = Object.prototype.hasOwnProperty.call(prefs, 'get');
      const ownGet = prefs.get;
      const hadOwnValues = Object.prototype.hasOwnProperty.call(this, '_allPossibleValues');
      const ownValues = this._allPossibleValues;
      prefs.get = function (key) { return key === 'ContextSensitiveFill' ? true : ownGet.apply(this, arguments); };
      this._allPossibleValues = () => digits.slice();
      try {
        return original.apply(this, arguments);
      } finally {
        if (hadOwnGet) prefs.get = ownGet; else delete prefs.get;
        if (hadOwnValues) this._allPossibleValues = ownValues; else delete this._allPossibleValues;
      }
    };
    patched[PATCH_FLAG] = true;
    proto.toggleValue = patched;
    return true;
  }

  // ---- Tampermonkey menu: one on/off item, on puzzle pages ----
  if (ON_PUZZLE && typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('Combination-aware Fill: on / off', () => {
      settings = Object.assign({}, settings, { enabled: !settings.enabled });
      saveSettings(settings);
    });
  }

  // ---- DKS Scripts settings panel (scripts/dks-settings.user.js) ----
  // Scripts can't read each other's Tampermonkey storage, so they talk through the page, two ways at once:
  // attributes on a shared hidden element (#dksm-bus), which every script sees whatever sandbox it runs in,
  // and page events carrying JSON strings. This script announces itself and its settings; the settings
  // script sends back changes, which are saved here and applied at once.
  const HUB_ID = 'combination-fill';
  const HUB_SCHEMA = [{ key: 'enabled', label: 'On' }, { key: 'calcReady', label: 'Outline the Calculator green when Fill will use it' }];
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
    const json = JSON.stringify({ id: HUB_ID, name: 'Combination-aware Fill', version, settings: HUB_SCHEMA, values: settings });
    try { hubBus().setAttribute('data-a-' + HUB_ID, json); } catch (err) { /* ignore */ }
    document.dispatchEvent(new CustomEvent('dksm:announce', { detail: json }));
  }
  // A change from the settings panel: take only this script's own on/off values, save them and apply them.
  function hubApply(text) {
    let msg = null;
    try { msg = JSON.parse(text); } catch (err) { return; }
    if (!msg || msg.id !== HUB_ID || !msg.values || typeof msg.values !== 'object') return;
    const next = Object.assign({}, settings);
    for (const { key } of HUB_SCHEMA) if (typeof msg.values[key] === 'boolean') next[key] = msg.values[key];
    settings = next;
    saveSettings(settings);
    hubAnnounce();
    try { updateReady(); } catch (err) { /* ignore */ }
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
  // Wait (up to ~10s) for the site's code; if what we need never appears, do nothing.
  let tries = 0;
  const wait = setInterval(() => {
    tries += 1;
    if (install() || tries > 40) clearInterval(wait);
  }, 250);
  // Note which cells are selected whenever the Calculator's total or fades change, and outline the
  // Calculator green whenever Fill would use it: four times a second, and straight after any tap, click or key.
  // These checks only read the page; the only thing they change is the outline.
  addReadyStyle();
  installCalcF();
  const tick = () => { try { watchCalculator(); updateReady(); } catch (e) { /* ignore */ } };
  setInterval(tick, 250);
  ['input', 'change', 'click', 'keyup', 'touchend', 'mouseup', 'focusin', 'focusout'].forEach((t) => document.addEventListener(t, () => setTimeout(tick, 0), true));
})();
