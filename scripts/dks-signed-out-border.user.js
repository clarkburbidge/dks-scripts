// ==UserScript==
// @name         DKS Scripts: Signed-out warning border
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.3.2
// @description  On every Daily Killer Sudoku page, a bright orange border around the screen while you are signed out (progress is saved only in this browser), and a green one while signed in (a puzzle you open goes into My Puzzles).
// @author       KillerFun
// @copyright    2026, Clark Burbidge (KillerFun)
// @license      GPL-3.0-only; https://www.gnu.org/licenses/gpl-3.0.html
// @match        https://www.dailykillersudoku.com/*
// @match        https://dailykillersudoku.com/*
// @updateURL    https://gist.github.com/clarkburbidge/16151dbabb464f0f49609d1620b71e22/raw/dks-signed-out-border.user.js
// @downloadURL  https://gist.github.com/clarkburbidge/16151dbabb464f0f49609d1620b71e22/raw/dks-signed-out-border.user.js
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==

// ============================================================================================
// WHAT THIS SCRIPT DOES
// Draws a thin red-orange border round the whole page while you are signed out of the site, so you
// know your progress is saved only in this browser. While you are signed in the border is green
// (a setting). It works on every page of the site.
//
// WHAT IT TOUCHES (a summary for anyone checking the code before installing)
// - Network: none. It never sends or fetches anything.
// - Storage: one Tampermonkey value, 'dksm.signedOutBorder', holding its two on/off settings.
// - The page: one border element laid over the edges, which lets every tap and click through.
//   It also uses the hidden #dksm-bus element that the DKS Scripts settings panel shares.
// - The site: it only reads whether you are signed in (the site's own flag, or its Sign in / Sign out
//   link). It never reads or changes your account, and it never touches the puzzle.
// ============================================================================================

(function () {
  'use strict';

  // The site's own JS objects (DKS) live on the page window; Tampermonkey may sandbox `window`.
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  // This script works on every page of the site: opening a puzzle while signed in adds it to My Puzzles, so
  // the signed-in state matters before you reach a puzzle, too.

  // The border element's id, the one storage key this script uses, and the settings when nothing is saved:
  // enabled = the script's on/off switch; signedIn = the green border while signed in.
  const BORDER_ID = 'dksm-signed-out-border';
  const SETTINGS_KEY = 'dksm.signedOutBorder';
  const DEFAULTS = { enabled: true, signedIn: true };
  // Red-orange: stands out on the light and the dark theme alike. Signed in: the site's logo green.
  const COLOR = '#ff4f1f';
  const SIGNED_IN_COLOR = '#227832';
  const WIDTH_PX = 4;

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

  // ---- signed-in state ----
  // true / false, or null when it can't be told (then nothing is drawn).
  function signedIn() {
    const dks = W.DKS;
    if (dks && typeof dks.isUserSignedIn === 'boolean') return dks.isUserSignedIn;
    // Fallback: the header shows a "Sign in" link only while signed out.
    if (document.querySelector('a[href$="/account/sign_in"]')) return false;
    if (document.querySelector('a[href$="/account/sign_out"], a[href*="/account/sign_out"]')) return true;
    return null;
  }

  // ---- drawing ----
  function render() {
    let el = document.getElementById(BORDER_ID);
    const state = signedIn();
    const show = settings.enabled && (state === false || (state === true && settings.signedIn));
    if (!show) {
      if (el) el.remove();
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.id = BORDER_ID;
      el.setAttribute('aria-hidden', 'true');
      (document.body || document.documentElement).appendChild(el);
    }
    const color = state ? SIGNED_IN_COLOR : COLOR;
    el.dataset.state = state ? 'signed-in' : 'signed-out';
    el.title = state ? 'Signed in: a puzzle you open goes into My Puzzles' : 'Signed out: progress is saved only in this browser';
    el.style.cssText = [
      'position:fixed', 'inset:0', 'margin:0', 'padding:0',
      'box-sizing:border-box', `border:${WIDTH_PX}px solid ${color}`,
      'background:transparent', 'pointer-events:none',
      'z-index:2147483647',
    ].join(';');
  }

  // ---- Tampermonkey menu: one on/off item ----
  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('Signed-out border: on / off', () => {
      settings = Object.assign({}, settings, { enabled: !settings.enabled });
      saveSettings(settings);
      render();
    });
  }

  // ---- DKS Scripts settings panel (scripts/dks-settings.user.js) ----
  // Scripts can't read each other's Tampermonkey storage, so they talk through the page, two ways at once:
  // attributes on a shared hidden element (#dksm-bus), which every script sees whatever sandbox it runs in,
  // and page events carrying JSON strings. This script announces itself and its settings; the settings
  // script sends back changes, which are saved here and applied at once.
  const HUB_ID = 'signed-out-border';
  const HUB_SCHEMA = [{ key: 'enabled', label: 'On' }, { key: 'signedIn', label: 'Green border while signed in' }];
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
    const json = JSON.stringify({ id: HUB_ID, name: 'Signed-out warning border', version, settings: HUB_SCHEMA, values: settings });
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
    render();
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

  // ---- start ----
  // Check on load (waiting up to ~5s for the site's DKS object) and whenever the tab is shown again.
  let tries = 0;
  const wait = setInterval(() => {
    tries += 1;
    if ((W.DKS && typeof W.DKS.isUserSignedIn === 'boolean') || tries > 20) {
      clearInterval(wait);
      render();
    }
  }, 250);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') render();
  });
  W.addEventListener('pageshow', render); // back/forward cache restores
})();
