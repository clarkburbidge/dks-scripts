// ==UserScript==
// @name         DKS Scripts: Site fixes
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.1.1
// @description  On Daily Killer Sudoku: small, temporary fixes for faults in the site itself. Now: the Calculator's up and down buttons move by 1, not 0.1. Delete it once the site is fixed.
// @author       Clark Burbidge
// @copyright    2026, Clark Burbidge
// @license      GPL-3.0-only; https://www.gnu.org/licenses/gpl-3.0.html
// @match        https://www.dailykillersudoku.com/*
// @match        https://dailykillersudoku.com/*
// @updateURL    https://gist.github.com/clarkburbidge/c879d173d6c0e383010cba51f14e27f6/raw/dks-site-fixes.user.js
// @downloadURL  https://gist.github.com/clarkburbidge/c879d173d6c0e383010cba51f14e27f6/raw/dks-site-fixes.user.js
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==

// ============================================================================================
// WHAT THIS SCRIPT DOES
// Small fixes for faults in the site's own page, each one temporary: when the site fixes a fault, its fix
// here does nothing, and once all of them do, the whole script can be deleted. Each fix is a setting.
//   - calcStep (Dec 28): the site's Calculator Sum and Size boxes are set to go up and down in steps of 0.1
//     (step="0.1"), so their up and down buttons and the arrow keys give 8.1, 8.2 and so on. This sets them
//     to steps of 1. If the site's step is already a whole number (or not set), nothing is changed.
//
// WHAT IT TOUCHES (a summary for anyone checking the code before installing)
// - Network: none. It never sends or fetches anything.
// - Storage: one Tampermonkey value, 'dksm.siteFixes', holding its on/off settings.
// - The page: the step attribute of the Calculator's two boxes (#calculatorSumInput, #calculatorSizeInput).
//   Switched off, the site's own step goes back.
//   It also uses the hidden #dksm-bus element that the DKS Scripts settings panel shares.
// - The site's code: none of it is changed.
// ============================================================================================

(function () {
  'use strict';

  // The site's own JS objects (DKS) live on the page window; Tampermonkey may sandbox `window`.
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  // Puzzle pages only. Elsewhere the script just answers the settings panel, so a new install shows there too.
  const ON_PUZZLE = /^\/(?:[mkd]\/)?puzzle\//.test(location.pathname);

  // The one storage key this script uses, and its settings when nothing is saved yet: enabled = on/off,
  // then one switch per fix.
  const SETTINGS_KEY = 'dksm.siteFixes';
  const DEFAULTS = { enabled: true, calcStep: true };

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
  // True when the script is on and this fix is switched on.
  const on = (key) => settings.enabled !== false && !!settings[key];

  // ---- calcStep: the Calculator's boxes go up and down by 1 ----
  const CALC_BOXES = ['calculatorSumInput', 'calculatorSizeInput'];
  const SITE_STEP = 'data-dksm-site-step'; // the site's own step, kept so switching off puts it back
  // A step the site got wrong: a number that isn't whole, such as 0.1.
  const wrongStep = (v) => v !== null && v !== '' && v !== 'any' && isFinite(Number(v)) && !Number.isInteger(Number(v));
  function applyCalcStep() {
    for (const id of CALC_BOXES) {
      const box = document.getElementById(id);
      if (!box) continue;
      if (on('calcStep')) {
        const step = box.getAttribute('step');
        if (box.hasAttribute(SITE_STEP) || !wrongStep(step)) continue; // fixed already, or nothing to fix
        box.setAttribute(SITE_STEP, step);
        box.setAttribute('step', '1');
      } else if (box.hasAttribute(SITE_STEP)) {
        box.setAttribute('step', box.getAttribute(SITE_STEP));
        box.removeAttribute(SITE_STEP);
      }
    }
  }
  function applyAll() {
    try { applyCalcStep(); } catch (e) { /* never break the site */ }
  }

  // ---- Tampermonkey menu: one on/off item, on puzzle pages ----
  if (ON_PUZZLE && typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('Site fixes: on / off', () => {
      settings = Object.assign({}, settings, { enabled: !settings.enabled });
      saveSettings(settings);
      applyAll();
    });
  }

  // ---- DKS Scripts settings panel (scripts/dks-settings.user.js) ----
  // Scripts can't read each other's Tampermonkey storage, so they talk through the page, two ways at once:
  // attributes on a shared hidden element (#dksm-bus), which every script sees whatever sandbox it runs in,
  // and page events carrying JSON strings. This script announces itself and its settings; the settings
  // script sends back changes, which are saved here and applied at once.
  const HUB_ID = 'site-fixes';
  const HUB_SCHEMA = [
    { key: 'enabled', label: 'On' },
    { key: 'calcStep', label: 'Calculator up and down buttons move by 1, not 0.1' },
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
    const json = JSON.stringify({ id: HUB_ID, name: 'Site fixes', version, settings: HUB_SCHEMA, values: settings });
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
    if (ON_PUZZLE) applyAll();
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
  if (!ON_PUZZLE) return; // the rest is the fixes themselves

  // ---- start ----
  // Now, and for a while after (the site may draw the Calculator late, or again): a light check every second.
  applyAll();
  let tries = 0;
  const wait = setInterval(() => {
    tries += 1;
    applyAll();
    if (tries > 30) clearInterval(wait);
  }, 1000);
  // Before any use of a box, in case it was drawn again since.
  document.addEventListener('focusin', (e) => { if (e.target && CALC_BOXES.includes(e.target.id)) applyAll(); }, true);
  document.addEventListener('pointerdown', (e) => { if (e.target && CALC_BOXES.includes(e.target.id)) applyAll(); }, true);
})();
