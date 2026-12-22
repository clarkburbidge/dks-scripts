// ==UserScript==
// @name         DKS Scripts: Snapshots
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.1.5
// @description  On Daily Killer Sudoku, save the grid before a guess and roll back to it in one tap. Rolling back is one step on the Undo list. Saved per puzzle in this browser.
// @author       KillerFun
// @copyright    2026, Clark Burbidge (KillerFun)
// @license      GPL-3.0-only; https://www.gnu.org/licenses/gpl-3.0.html
// @match        https://www.dailykillersudoku.com/*
// @match        https://dailykillersudoku.com/*
// @updateURL    https://gist.github.com/clarkburbidge/3afdce4f92ea278ede985279c70c89f2/raw/dks-snapshots.user.js
// @downloadURL  https://gist.github.com/clarkburbidge/3afdce4f92ea278ede985279c70c89f2/raw/dks-snapshots.user.js
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// ==/UserScript==

// ============================================================================================
// WHAT THIS SCRIPT DOES
// Saves the grid as it is now (a snapshot) before you try a guess, and rolls back to it in one tap.
// Undo reverses a rollback. Alt+N takes a snapshot and Alt+Backspace rolls back to the newest (a setting).
//
// WHAT IT TOUCHES (a summary for anyone checking the code before installing)
// - Network: none. It never sends or fetches anything.
// - Storage: two Tampermonkey values: 'dksm.snapshots.settings' (its on/off settings) and
//   'dksm.snapshots' (the snapshots: up to 10 per puzzle, for the 30 puzzles used most recently).
//   A snapshot holds the grid in the site's own saved-game form, the time it was taken, and how many
//   digits and notes it had. Nothing about you or your account.
// - The page: a Snapshots button or menu item, its panel, a short message over the grid, and one style.
//   It also uses the hidden #dksm-bus element that the DKS Scripts settings panel shares.
// - Keys: it listens for Alt+N and Alt+Backspace only (and not while you type in a box); every other
//   key goes to the site. No key is recorded or saved.
// - The site's code: it uses the site's own routines to read the grid and load it back, and adds the
//   rollback to the site's Undo list. The timer and the hint count are never touched.
//
// HOW IT WORKS, in more detail
// ============================================================================================

// A snapshot is the site's own saved-game code for the grid (DKS.puzzle.board.getStateBase64): every
// digit, note, underline and question mark, and every cage's faded combinations. Rolling back loads it with
// the site's own loader (setStateBase64), after noting each cell and combination it changes, and puts those
// notes on the Undo list as one step, so Undo reverses a rollback. The timer and hint count are not touched.
//
// Where: Touchscreen, the right of the "More..." row in the Menu tab; Laptop/Desktop, "Snapshots..." in the Puzzle Menu;
// the Tampermonkey menu. Keys: Alt+N takes a snapshot, Alt+Backspace rolls back to the newest one.
// Kept: 10 per puzzle, for the 30 puzzles used most recently, in this browser only (export/import in the
// DKS Scripts panel moves settings, not snapshots).

(function () {
  'use strict';

  // The site's own JS objects (DKS) live on the page window; Tampermonkey may sandbox `window`.
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  // Puzzle pages only. Elsewhere the script just answers the settings panel, so a new install shows there too.
  const ON_PUZZLE = /^\/(?:[mkd]\/)?puzzle\//.test(location.pathname);

  // The two storage keys this script uses, its settings when nothing is saved yet (enabled = on/off,
  // keys = Alt+N and Alt+Backspace), how many snapshots are kept, and the ids of its panel and style.
  const SETTINGS_KEY = 'dksm.snapshots.settings';
  const STORE_KEY = 'dksm.snapshots';
  const DEFAULTS = { enabled: true, keys: true };
  const PER_PUZZLE = 10;
  const PUZZLES_KEPT = 30;
  const PANEL_ID = 'dksm-snapshots-panel';
  const STYLE_ID = 'dksm-snapshots-style';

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

  // ---- snapshot storage: { [puzzleId]: { used: ms, list: [{ id, at, state, digits, notes }] } } ----
  function loadStore() {
    try {
      const s = typeof GM_getValue === 'function' ? GM_getValue(STORE_KEY, {}) : {};
      return s && typeof s === 'object' ? s : {};
    } catch (e) {
      return {};
    }
  }
  // Save the snapshots, keeping only the 30 puzzles used most recently.
  function saveStore(store) {
    // Keep only the most recently used puzzles.
    const ids = Object.keys(store).sort((a, b) => (store[b].used || 0) - (store[a].used || 0));
    for (const id of ids.slice(PUZZLES_KEPT)) delete store[id];
    try { if (typeof GM_setValue === 'function') GM_setValue(STORE_KEY, store); } catch (e) { /* ignore */ }
  }

  // The site's puzzle, and its number (read only).
  const puzzle = () => W.DKS && W.DKS.puzzle;
  const puzzleId = () => { try { return String(puzzle().id()); } catch (e) { return null; } };
  // This puzzle's snapshots, newest first.
  function snapshots() {
    const id = puzzleId();
    const entry = id && loadStore()[id];
    return entry && Array.isArray(entry.list) ? entry.list : [];
  }
  // True while the site lets you play the grid (the puzzle is loaded and open for entries).
  function playable() {
    const p = puzzle();
    return !!(p && p._unpackedOkay && p.board && (typeof p.isUserInteractionEnabled !== 'function' || p.isUserInteractionEnabled()));
  }
  // How many digits and noted cells you have entered (givens don't count), shown beside each snapshot.
  function countCells() {
    let digits = 0;
    let notes = 0;
    for (const c of [].concat(...puzzle().board._cells)) {
      if (c.isValueFixed) continue;
      if (c.value) digits += 1;
      else if (c.pencilMarks.length) notes += 1;
    }
    return { digits, notes };
  }

  // ---- take / roll back / delete ----
  let status = '';

  // Save the grid as it is now as this puzzle's newest snapshot.
  function takeSnapshot() {
    const p = puzzle();
    const id = puzzleId();
    if (!p || !id || !p.board || typeof p.board.getStateBase64 !== 'function') return false;
    const state = p.board.getStateBase64();
    const store = loadStore();
    const entry = store[id] || { list: [] };
    const list = Array.isArray(entry.list) ? entry.list : [];
    if (list.length && list[0].state === state) {
      status = 'Nothing has changed since snapshot ' + list[0].id + '.';
      renderPanel();
      return false;
    }
    const n = list.reduce((m, s) => Math.max(m, s.id || 0), 0) + 1;
    list.unshift(Object.assign({ id: n, at: Date.now(), state }, countCells()));
    entry.list = list.slice(0, PER_PUZZLE);
    entry.used = Date.now();
    store[id] = entry;
    saveStore(store);
    status = 'Saved snapshot ' + n + '.';
    renderPanel();
    updateButtons();
    flash('Snapshot ' + n + ' saved');
    return true;
  }

  // Load a snapshot back onto the grid, as one step that Undo can reverse.
  function rollBack(snapId) {
    const p = puzzle();
    const id = puzzleId();
    const snap = snapshots().find((s) => s.id === snapId);
    if (!p || !snap || !playable()) return false;
    const DKS = W.DKS;
    const b = p.board;
    const cells = [].concat(...b._cells).filter((c) => !c.isValueFixed);
    const combos = [];
    for (const cage of b._cages || []) {
      if (cage.combinations && cage.combinations.combinations) combos.push(...cage.combinations.combinations);
    }
    const cellsBefore = cells.map((c) => c.toUndoListEntry());
    const combosBefore = combos.map((c) => c.toUndoListEntry());
    if (!b.setStateBase64(snap.state)) {
      status = 'That snapshot could not be loaded.';
      renderPanel();
      return false;
    }
    const same = (a, c) => a.value === c.value && a.underlinePencilMarks === c._underlinePencilMarks
      && a.addQuestionMarkToPencilMarks === c._addQuestionMarkToPencilMarks
      && a.pencilMarks.join() === c.pencilMarks.join();
    const changedCells = [];
    cells.forEach((c, i) => {
      if (!same(cellsBefore[i], c)) changedCells.push(i);
    });
    const changedCombos = [];
    combos.forEach((c, i) => {
      if (combosBefore[i].isEnabled !== c.isEnabled) changedCombos.push(i);
    });
    // One Undo step: combination changes first, then the cells as one group (the site's Undo takes a cell
    // group and the combination entries next to it). addCellsToUndoList([]) adds nothing, but tells other
    // scripts (Shortcuts' Redo) that the grid changed.
    p.addCellsToUndoList([]);
    for (const i of changedCombos) p._undoList.push(new DKS.UndoListEntry(DKS.UndoListEntry.COMBINATION, 1, combosBefore[i]));
    for (const i of changedCells) p._undoList.push(new DKS.UndoListEntry(DKS.UndoListEntry.CELL, changedCells.length, cellsBefore[i]));
    if (typeof p._keepUndoListWithinMaxSize === 'function') p._keepUndoListWithinMaxSize();
    p._hasChangedSinceLastSave = true;
    for (const i of changedCells) { cells[i].removeErrorTint(); cells[i].render(); }
    p.updateControlsBasedOnHighlightedCells();
    if (typeof b.checkIfSolved === 'function') b.checkIfSolved(true);
    const store = loadStore();
    if (store[id]) { store[id].used = Date.now(); saveStore(store); }
    status = changedCells.length || changedCombos.length
      ? 'Rolled back to snapshot ' + snap.id + ' (' + changedCells.length + ' cells). Undo reverses it.'
      : 'The grid already matches snapshot ' + snap.id + '.';
    renderPanel();
    flash('Rolled back to snapshot ' + snap.id);
    return true;
  }

  // Remove one snapshot.
  function deleteSnapshot(snapId) {
    const id = puzzleId();
    const store = loadStore();
    if (!id || !store[id]) return;
    store[id].list = (store[id].list || []).filter((s) => s.id !== snapId);
    if (!store[id].list.length) delete store[id];
    saveStore(store);
    status = 'Deleted snapshot ' + snapId + '.';
    renderPanel();
    updateButtons();
  }

  // ---- a short message over the grid ----
  function flash(text) {
    const old = document.getElementById('dksm-snapshots-flash');
    if (old) old.remove();
    const el = document.createElement('div');
    el.id = 'dksm-snapshots-flash';
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1600);
  }

  // ---- panel ----
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  // Make a button with its text and what it does when pressed.
  function button(text, cls, onClick) {
    const b = el('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); onClick(); });
    return b;
  }
  // When a snapshot was taken: the time of day, with the date in front if it was not today.
  function timeText(ms) {
    const d = new Date(ms);
    const sameDay = d.toDateString() === new Date().toDateString();
    const hm = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return sameDay ? hm : d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + hm;
  }

  // Open the Snapshots panel.
  function openPanel() {
    if (document.getElementById(PANEL_ID)) { closePanel(); return; }
    const panel = el('div');
    panel.id = PANEL_ID;
    panel.setAttribute('role', 'dialog');
    // Taps in the panel must not reach the site, which would take focus away from the puzzle.
    for (const type of ['mousedown', 'touchstart']) panel.addEventListener(type, (e) => e.stopPropagation());
    document.body.appendChild(panel);
    status = '';
    renderPanel();
  }
  // Close the Snapshots panel.
  function closePanel() {
    const panel = document.getElementById(PANEL_ID);
    if (panel) panel.remove();
  }
  // Fill the panel: Take snapshot, then each snapshot with Roll back and Delete.
  function renderPanel() {
    const panel = document.getElementById(PANEL_ID);
    if (!panel) return;
    panel.textContent = '';
    panel.appendChild(el('h3', null, 'Snapshots'));
    panel.appendChild(button('Take snapshot', 'dksm-take', takeSnapshot));
    const list = snapshots();
    if (!list.length) panel.appendChild(el('p', 'dksm-empty', 'No snapshots for this puzzle yet. Take one before a guess; roll back if it goes wrong.'));
    for (const s of list) {
      const row = el('div', 'dksm-snap');
      row.dataset.snap = String(s.id);
      const text = el('div', 'dksm-snap-text');
      text.appendChild(el('b', null, 'Snapshot ' + s.id));
      text.appendChild(el('span', null, ' · ' + timeText(s.at) + ' · ' + s.digits + ' digits, ' + s.notes + ' notes'));
      row.appendChild(text);
      row.appendChild(button('Roll back', 'dksm-rollback', () => rollBack(s.id)));
      const del = button('×', 'dksm-delete', () => deleteSnapshot(s.id));
      del.title = 'Delete';
      del.setAttribute('aria-label', 'Delete snapshot ' + s.id);
      row.appendChild(del);
      panel.appendChild(row);
    }
    if (settings.keys) panel.appendChild(el('p', 'dksm-keys', 'Keys: Alt+N take a snapshot, Alt+Backspace roll back to the newest.'));
    panel.appendChild(el('div', 'dksm-status', status));
    const foot = el('div', 'dksm-foot');
    foot.appendChild(button('Done', 'dksm-done', closePanel));
    panel.appendChild(foot);
  }

  // ---- menu entries ----
  function installButtons() {
    // Phone: the right part of the "More..." row on the first page of the Menu tab.
    const more = document.querySelector('#puzzleSmallMenu li.sm-menu-more');
    if (more && !more.querySelector('.dksm-snap-button')) {
      const b = el('span', 'dksm-snap-button');
      b.setAttribute('role', 'button');
      b.appendChild(el('span', 'dksm-snap-label', 'Snapshots'));
      b.appendChild(el('span', 'dksm-snap-count'));
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); openPanel(); });
      more.appendChild(b);
    }
    // Desktop: an item in the Puzzle Menu, after Undo (and Redo, if the Shortcuts script added it).
    const menu = document.querySelector('#puzzleMenu ul');
    if (menu && !menu.querySelector('li.dksm-snap-item')) {
      const li = el('li', 'dksm-snap-item');
      li.appendChild(el('span', 'dksm-snap-icon', '⎘'));
      li.appendChild(el('span', null, 'Snapshots…'));
      li.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); openPanel(); });
      const items = [...menu.children];
      const after = items.find((x) => x.classList.contains('dksm-redo-item'))
        || items.find((x) => /undo\(/.test(x.getAttribute('onclick') || ''));
      if (after) after.after(li);
      else menu.appendChild(li);
    }
    updateButtons();
  }
  // Show or hide the Snapshots buttons with the on/off switch, and show how many snapshots there are.
  function updateButtons() {
    const show = settings.enabled !== false;
    const n = show ? snapshots().length : 0;
    for (const e of document.querySelectorAll('.dksm-snap-button, .dksm-snap-item')) e.style.display = show ? '' : 'none';
    for (const e of document.querySelectorAll('.dksm-snap-count')) e.textContent = n ? String(n) : '';
    if (!show) closePanel();
  }

  // ---- keys ----
  function installKeys() {
    let swallowUp = 0;
    window.addEventListener('keydown', (e) => {
      if (settings.enabled === false || !settings.keys || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (W.DKS.modal && W.DKS.modal.isVisible && W.DKS.modal.isVisible()) return;
      const code = e.keyCode || e.which;
      if (code === 78) takeSnapshot(); // Alt+N
      else if (code === 8) { const s = snapshots()[0]; if (s) rollBack(s.id); } // Alt+Backspace
      else return;
      swallowUp = code;
      e.preventDefault();
      e.stopImmediatePropagation(); // the site would treat Backspace as Undo
    }, true);
    window.addEventListener('keyup', (e) => {
      if (swallowUp && (e.keyCode || e.which) === swallowUp) {
        swallowUp = 0;
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);
  }

  // ---- style ----
  function installStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #puzzleSmallMenu li.sm-menu-more { position: relative; }
      #puzzleSmallMenu li.sm-menu-more .dksm-snap-button { position: absolute; top: 0; right: 0; bottom: 0; width: 46%;
        display: flex; align-items: center; justify-content: center; gap: .3em; font-size: .9em;
        border-left: 1px solid rgba(255,255,255,.18); }
      #puzzleSmallMenu li.sm-menu-more .dksm-snap-count:not(:empty) { min-width: 1.4em; padding: 0 .3em; border-radius: .7em;
        background: #227832; color: #fff; font-size: .8em; line-height: 1.4em; text-align: center; }
      #puzzleSmallMenu ul.second-page li.sm-menu-more .dksm-snap-button { display: none !important; }
      #puzzleMenu li.dksm-snap-item { cursor: pointer; }
      #puzzleMenu li.dksm-snap-item .dksm-snap-icon { display: inline-block; width: 1.25em; text-align: center; margin-right: 1em; }
      #${PANEL_ID} { position: fixed; z-index: 2147483646; left: 50%; top: 50%; transform: translate(-50%, -50%);
        width: min(360px, 92vw); max-height: 86vh; overflow: auto; padding: 14px 16px; border-radius: 8px;
        font: 15px/1.4 system-ui, sans-serif; background: #fff; color: #222; box-shadow: 0 6px 24px rgba(0,0,0,.35); }
      html.dark-mode #${PANEL_ID} { background: #212632; color: #e8e8e8; }
      #${PANEL_ID} h3 { margin: 0 0 10px; font-size: 17px; }
      #${PANEL_ID} button { padding: 6px 12px; font: inherit; cursor: pointer; border-radius: 4px;
        border: 1px solid rgba(128,128,128,.5); background: transparent; color: inherit; }
      #${PANEL_ID} button.dksm-take { width: 100%; padding: 10px; margin-bottom: 8px; background: #227832; border-color: #227832; color: #fff; font-weight: 600; }
      #${PANEL_ID} .dksm-snap { display: flex; align-items: center; gap: 8px; padding: 8px 0; border-top: 1px solid rgba(128,128,128,.3); }
      #${PANEL_ID} .dksm-snap-text { flex: 1; font-size: 14px; }
      #${PANEL_ID} .dksm-snap-text span { opacity: .75; }
      #${PANEL_ID} button.dksm-delete { padding: 4px 9px; font-size: 18px; line-height: 1; }
      #${PANEL_ID} .dksm-empty, #${PANEL_ID} .dksm-keys { font-size: 13px; opacity: .75; margin: 8px 0; }
      #${PANEL_ID} .dksm-status { font-size: 13px; min-height: 1.4em; margin-top: 6px; }
      #${PANEL_ID} .dksm-foot { display: flex; justify-content: flex-end; margin-top: 8px; }
      #dksm-snapshots-flash { position: fixed; z-index: 2147483645; left: 50%; top: 18%; transform: translateX(-50%);
        padding: 8px 14px; border-radius: 6px; background: rgba(34,120,50,.95); color: #fff;
        font: 600 15px/1.3 system-ui, sans-serif; pointer-events: none; box-shadow: 0 3px 12px rgba(0,0,0,.3); }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  // ---- Tampermonkey menu ----
  if (ON_PUZZLE && typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('Snapshots…', openPanel);
    GM_registerMenuCommand('Take a snapshot', takeSnapshot);
  }

  // ---- DKS Scripts settings panel (scripts/dks-settings.user.js) ----
  // Scripts can't read each other's Tampermonkey storage, so they talk through the page, two ways at once:
  // attributes on a shared hidden element (#dksm-bus), which every script sees whatever sandbox it runs in,
  // and page events carrying JSON strings. This script announces itself and its settings; the settings
  // script sends back changes, which are saved here and applied at once.
  const HUB_ID = 'snapshots';
  const HUB_SCHEMA = [
    { key: 'enabled', label: 'On' },
    { key: 'keys', label: 'Keys: Alt+N take a snapshot, Alt+Backspace roll back' },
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
    const json = JSON.stringify({ id: HUB_ID, name: 'Snapshots', version, settings: HUB_SCHEMA, values: settings });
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
    if (ON_PUZZLE) updateButtons();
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
  // Wait (up to ~10s) for the site's puzzle; if it never appears, do nothing. Menus are added a little later
  // too, so another script's Redo item is already in place.
  let tries = 0;
  const wait = setInterval(() => {
    tries += 1;
    const dks = W.DKS;
    const ready = dks && dks.puzzle && dks.puzzle.board && typeof dks.puzzle.board.getStateBase64 === 'function' && dks.UndoListEntry;
    if (ready) {
      clearInterval(wait);
      installStyle();
      installKeys();
      setTimeout(installButtons, 300);
    } else if (tries > 40) {
      clearInterval(wait);
    }
  }, 250);
})();
