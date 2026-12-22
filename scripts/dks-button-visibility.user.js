// ==UserScript==
// @name         DKS Scripts: Hide play buttons
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.2.5
// @description  On Daily Killer Sudoku, hide the play buttons you don't use (Hint, P, Underline, Question mark) and block their keys. Choose them from the Tampermonkey menu.
// @author       KillerFun
// @copyright    2026, Clark Burbidge (KillerFun)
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
//   straight to the site. No key is recorded or saved.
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
  const ITEMS = [
    { key: 'hint', label: 'Hint' },
    { key: 'promote', label: 'P (move between note and digit)' },
    { key: 'underline', label: 'Underline' },
    { key: 'question', label: 'Question mark' },
  ];
  // Settings when nothing is saved yet, the ids of the style and the small window, and a marker so the
  // site's routines are never wrapped twice.
  const DEFAULTS = { enabled: true, hint: true, promote: true, underline: true, question: true }; // true = hidden
  const STYLE_ID = 'dksm-buttons-style';
  const PANEL_ID = 'dksm-buttons-panel';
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
  function openPanel() {
    let panel = document.getElementById(PANEL_ID);
    if (panel) { panel.remove(); return; }
    const dark = document.documentElement.classList.contains('dark-mode');
    panel = document.createElement('div');
    panel.id = PANEL_ID;
    panel.setAttribute('role', 'dialog');
    panel.style.cssText = [
      'position:fixed', 'z-index:2147483646', 'left:50%', 'top:50%', 'transform:translate(-50%,-50%)',
      'min-width:240px', 'max-width:90vw', 'padding:14px 16px', 'border-radius:8px',
      'font:15px/1.4 system-ui,sans-serif', 'box-shadow:0 6px 24px rgba(0,0,0,.35)',
      dark ? 'background:#212632;color:#e8e8e8' : 'background:#fff;color:#222',
    ].join(';');
    const title = document.createElement('div');
    title.textContent = 'Hide these play buttons';
    title.style.cssText = 'font-weight:600;margin-bottom:8px';
    panel.appendChild(title);
    for (const { key, label } of ITEMS) {
      const row = document.createElement('label');
      row.style.cssText = 'display:flex;align-items:center;gap:8px;padding:6px 0;cursor:pointer';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = !!settings[key];
      box.dataset.key = key;
      box.style.cssText = 'width:18px;height:18px';
      box.addEventListener('change', () => {
        settings = Object.assign({}, settings, { [key]: box.checked });
        saveSettings(settings);
        applyClasses();
      });
      row.appendChild(box);
      row.appendChild(document.createTextNode(label));
      panel.appendChild(row);
    }
    const note = document.createElement('div');
    note.textContent = 'Hidden buttons also ignore their keys. Saved in this browser.';
    note.style.cssText = 'font-size:12px;opacity:.75;margin-top:6px';
    panel.appendChild(note);
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Done';
    close.style.cssText = 'margin-top:10px;padding:6px 14px;font:inherit;cursor:pointer';
    close.addEventListener('click', () => panel.remove());
    panel.appendChild(close);
    document.body.appendChild(panel);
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
