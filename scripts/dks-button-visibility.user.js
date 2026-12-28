// ==UserScript==
// @name         DKS Scripts: Hide play buttons
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.3.0
// @description  On Daily Killer Sudoku, hide the play buttons you don't use (Hint, P, Underline, Question mark) and block their keys. Choose them from the Tampermonkey menu.
// @author       Clark Burbidge
// @copyright    2026, Clark Burbidge
// @license      GPL-3.0-only; https://www.gnu.org/licenses/gpl-3.0.html
// @match        https://www.dailykillersudoku.com/*
// @match        https://dailykillersudoku.com/*
// @updateURL    https://gist.github.com/clarkburbidge/cd5b43e45217091c8fe2ecae017daa0d/raw/dks-button-visibility.user.js
// @downloadURL  https://gist.github.com/clarkburbidge/cd5b43e45217091c8fe2ecae017daa0d/raw/dks-button-visibility.user.js
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==

// ============================================================================================
// WHAT THIS SCRIPT DOES
// Hides the play buttons you don't use (Hint, P, Underline, Question mark) and switches off their keys,
// so a stray press does nothing. Each one is a setting; all four are hidden at first.
//
// WHAT IT TOUCHES (a summary for anyone checking the code before installing)
// - Network: none. It never sends or fetches anything.
// - Storage: one Tampermonkey value, 'dksm.buttons', holding its on/off settings.
// - The page: one style that hides the chosen buttons, switched on by classes on the page, and a small
//   "Hide these play buttons" window from the Tampermonkey menu. It also uses the hidden #dksm-bus
//   element that the DKS Scripts settings panel shares.
// - The site's code: it wraps the site's key handling to ignore the P, U and Q keys while their buttons
//   are hidden, and the site's Hint so that it does nothing while Hint is hidden. Every other key goes
//   straight to the site. While its small window is open, that window's own keys (H, P, U, Q, arrows,
//   Space, Esc) stay in it. No key is recorded or saved.
//
// HOW IT WORKS, in more detail
// ============================================================================================

// What "hidden" means for each item:
//   Hint            both menu items are hidden, and DKS.puzzle.hint() does nothing (no hint can be given).
//   P (promote)     the number-pad button is hidden and the P key is ignored.
//   Underline       the "_" button is hidden and the U key is ignored.
//   Question mark   the "?" button is hidden and the Q key is ignored.
// Touchscreen layouts have one button that cycles underline and question mark; it is hidden only when
// both are hidden. Hidden number-pad buttons keep their space, so the rest of the pad doesn't move.
// Notes that already carry an underline or question mark keep showing them.

(function () {
  'use strict';

  // The site's own JS objects (DKS) live on the page window; Tampermonkey may sandbox `window`.
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  // Puzzle pages only. Elsewhere the script just answers the settings panel, so a new install shows there too.
  const ON_PUZZLE = /^\/(?:[mkd]\/)?puzzle\//.test(location.pathname);

  // The one storage key this script uses, and the four buttons it can hide, with their labels.
  const SETTINGS_KEY = 'dksm.buttons';
  // Each has its key in the small window (its underlined letter), kept here so it can be translated later.
  const ITEMS = [
    { key: 'hint', label: 'Hint', letter: 'h' },
    { key: 'promote', label: 'P (move between note and digit)', letter: 'p' },
    { key: 'underline', label: 'Underline', letter: 'u' },
    { key: 'question', label: 'Question mark', letter: 'q' },
  ];
  // Settings when nothing is saved yet, the ids of the style and the small window, and a marker so the
  // site's routines are never wrapped twice.
  const DEFAULTS = { enabled: true, hint: true, promote: true, underline: true, question: true }; // true = hidden
  const STYLE_ID = 'dksm-buttons-style';
  const PANEL_ID = 'dksm-buttons-panel';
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

  // The keys the / list shows while the small window is open.
  const PANEL_KEYS = [['H P U Q', 'Hide or show Hint, P, Underline, Question mark'], ['Up, Down, Space', 'Move and tick'], ['Esc', 'Close']];
  const POP_CSS = `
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
        min-width: 260px; max-width: 90vw; -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
      #${PANEL_ID} .dksm-pop-title { margin: 0 44px 8px 0; }
      #${PANEL_ID} label { display: flex; align-items: center; gap: 8px; padding: 6px 0; cursor: pointer; }
      #${PANEL_ID} input[type=checkbox] { width: 18px; height: 18px; margin: 0; }
      #${PANEL_ID} .dksm-btn-note { font-size: 12px; color: var(--p-mut); margin-top: 6px; }
  `;
  const PATCH_FLAG = '__dksmButtons';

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
  // An item is hidden when the script is on and the item is ticked.
  const hidden = (key) => settings.enabled !== false && !!settings[key];

  // ---- hiding (CSS keyed on classes on <html>, so the site's own show/hide can't undo it) ----
  function applyClasses() {
    const html = document.documentElement;
    for (const { key } of ITEMS) html.classList.toggle('dksm-hide-' + key, hidden(key));
  }

  // Add the hiding style once. `C` is the site's list of button numbers, used to find each button.
  function installStyle(C) {
    if (document.getElementById(STYLE_ID)) return;
    const btn = (id) => '#numberPadButton' + id;
    const U = btn(C.NUMBER_PAD_BUTTON_UNDERLINE);
    const Q = btn(C.NUMBER_PAD_BUTTON_QUESTION_MARK);
    const P = btn(C.NUMBER_PAD_BUTTON_PROMOTE_PENCIL_MARK);
    const hide = 'visibility: hidden !important; pointer-events: none !important;';
    const css = [
      `html.dksm-hide-hint li[onclick*="hint("] { display: none !important; }`,
      `html.dksm-hide-promote ${P} { ${hide} }`,
      // Desktop layouts: separate "_" and "?" buttons.
      `html.dksm-hide-underline:not(.touchscreen-layout) ${U} { ${hide} }`,
      `html.dksm-hide-question:not(.touchscreen-layout) ${Q} { ${hide} }`,
      // Touchscreen layouts: one button cycles both, so hide it only when both are hidden.
      `html.touchscreen-layout.dksm-hide-underline.dksm-hide-question ${U} { ${hide} }`,
    ].join('\n');
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);
  }

  // ---- blocking (keys, and the hint action itself) ----
  function installPatches(dks) {
    const proto = dks.Puzzle && dks.Puzzle.prototype;
    const C = dks.Constants;
    if (!proto || typeof proto._onKeyPressEventWorker !== 'function' || typeof proto.hint !== 'function') return false;
    if (proto._onKeyPressEventWorker[PATCH_FLAG]) return true;

    const keyWorker = proto._onKeyPressEventWorker;
    const blockedKey = (code) => (code === C.KEY_P && hidden('promote'))
      || (code === C.KEY_U && hidden('underline'))
      || (code === C.KEY_Q && hidden('question'));
    const patchedWorker = function (code) {
      if (blockedKey(code)) return false; // not handled: the site does nothing with it
      return keyWorker.apply(this, arguments);
    };
    patchedWorker[PATCH_FLAG] = true;
    proto._onKeyPressEventWorker = patchedWorker;

    const hint = proto.hint;
    const patchedHint = function () {
      if (hidden('hint')) return undefined;
      return hint.apply(this, arguments);
    };
    patchedHint[PATCH_FLAG] = true;
    proto.hint = patchedHint;
    return true;
  }

  // ---- settings panel ----
  // The small window: a tick box per button, the ✕ to close it. The keyboard goes inside; Esc or a click away
  // closes it and the keyboard goes back to the grid.
  function closePanel() {
    const panel = document.getElementById(PANEL_ID);
    if (panel) { popClosed(panel); panel.remove(); }
  }
  let installedKeys = false;
  function openPanel() {
    if (document.getElementById(PANEL_ID)) { closePanel(); return; }
    if (!document.getElementById(STYLE_ID + '-pop')) {
      const st = document.createElement('style');
      st.id = STYLE_ID + '-pop';
      st.textContent = POP_CSS;
      (document.head || document.documentElement).appendChild(st);
    }
    if (!installedKeys) {
      installedKeys = true;
      popEscape((top) => top.id === PANEL_ID, closePanel);
      popKeepFocus();
      document.addEventListener('mousedown', (e) => { const p = document.getElementById(PANEL_ID); if (p && !p.contains(e.target)) closePanel(); }, true);
    }
    popTitleFont();
    const panel = document.createElement('div');
    panel.id = PANEL_ID;
    panel.className = 'dksm-pop';
    panel.setAttribute('role', 'dialog');
    for (const type of ['mousedown', 'touchstart']) panel.addEventListener(type, (e) => e.stopPropagation());
    const title = document.createElement('div');
    title.className = 'dksm-pop-title';
    title.textContent = 'Hide these play buttons';
    panel.appendChild(title);
    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'dksm-pop-x';
    x.textContent = '\u2715';
    x.setAttribute('aria-label', 'Close');
    x.addEventListener('click', closePanel);
    panel.appendChild(x);
    for (const { key, label, letter } of ITEMS) {
      const row = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = !!settings[key];
      box.dataset.key = key;
      box.addEventListener('change', () => {
        settings = Object.assign({}, settings, { [key]: box.checked });
        saveSettings(settings);
        applyClasses();
      });
      row.appendChild(box);
      row.appendChild(keyLabel(document.createElement('span'), label, letter));
      panel.appendChild(row);
    }
    const note = document.createElement('div');
    note.className = 'dksm-btn-note';
    note.textContent = 'Hidden buttons also ignore their keys. Saved in this browser.';
    panel.appendChild(note);
    document.body.appendChild(panel);
    // Up and down move through the tick boxes; Space ticks one.
    kbdPop(panel, { close: closePanel, name: 'Hide play buttons', keys: PANEL_KEYS, arrows: (e) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return false;
      const boxes = [...panel.querySelectorAll('input[type=checkbox]')];
      const at = boxes.indexOf(document.activeElement);
      const to = at < 0 ? 0 : Math.max(0, Math.min(boxes.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)));
      boxes[to].focus();
      return true;
    } });
    popFocus(panel, panel.querySelector('input[type=checkbox]'));
  }

  // Tampermonkey menu: one item that opens the small window, on puzzle pages.
  if (ON_PUZZLE && typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('Hide play buttons: choose…', openPanel);
  }

  // ---- DKS Scripts settings panel (scripts/dks-settings.user.js) ----
  // Scripts can't read each other's Tampermonkey storage, so they talk through the page, two ways at once:
  // attributes on a shared hidden element (#dksm-bus), which every script sees whatever sandbox it runs in,
  // and page events carrying JSON strings. This script announces itself and its settings; the settings
  // script sends back changes, which are saved here and applied at once.
  const HUB_ID = 'button-visibility';
  const HUB_SCHEMA = [
    { key: 'enabled', label: 'On' },
    { key: 'hint', label: 'Hide Hint' },
    { key: 'promote', label: 'Hide P (move between note and digit)' },
    { key: 'underline', label: 'Hide Underline' },
    { key: 'question', label: 'Hide Question mark' },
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
    const json = JSON.stringify({ id: HUB_ID, name: 'Hide play buttons', version, settings: HUB_SCHEMA, values: settings });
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
    if (ON_PUZZLE) applyClasses();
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
  // Hide straight away (the menu items don't need the site's code), then wait up to ~10s for DKS.
  applyClasses();
  let tries = 0;
  const wait = setInterval(() => {
    tries += 1;
    const dks = W.DKS;
    if (dks && dks.Constants && dks.Puzzle) {
      installStyle(dks.Constants);
      installPatches(dks);
      clearInterval(wait);
    } else if (tries > 40) {
      clearInterval(wait);
    }
  }, 250);
})();
