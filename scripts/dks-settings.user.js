// ==UserScript==
// @name         DKS Scripts: Settings
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.7.1
// @description  One place for all DKS Scripts scripts on Daily Killer Sudoku: a "DKS Scripts" item in the main site menu on every page, and in the puzzle menu (under More... on phones), opens a panel to switch scripts on or off, change their settings, and export or import them.
// @author       Clark Burbidge
// @copyright    2026, Clark Burbidge
// @license      GPL-3.0-only; https://www.gnu.org/licenses/gpl-3.0.html
// @match        https://www.dailykillersudoku.com/*
// @match        https://dailykillersudoku.com/*
// @updateURL    https://gist.github.com/clarkburbidge/81d5926eccc92b696bbbacb552ab05d7/raw/dks-settings.user.js
// @downloadURL  https://gist.github.com/clarkburbidge/81d5926eccc92b696bbbacb552ab05d7/raw/dks-settings.user.js
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @connect      gist.github.com
// @connect      gist.githubusercontent.com
// ==/UserScript==

// ============================================================================================
// WHAT THIS SCRIPT DOES
// Adds "DKS Scripts" to the site's menus. It opens a panel where you switch each DKS Scripts script on or
// off, change its settings, read its Info and Instructions, install the others, see when an update is out,
// and export or import every script's settings.
//
// WHAT IT TOUCHES (a summary for anyone checking the code before installing)
// - Network: the only DKS Scripts script that uses it, and only to read. Each time the panel opens, it
//   reads each script's install file from its gist on gist.github.com, to find the newest version number.
//   It sends nothing about you: just the request for that file. Tampermonkey allows it only those two
//   GitHub addresses (the @connect lines above).
// - Storage: Tampermonkey values only: 'dksm.seen' (what each script last told the panel), 'dksm.pending'
//   (changes waiting for a script to next run), 'dksm.reopen' (reopen the panel after an install reload),
//   'dksm.view' (the panel's list choices), 'dksm.ack' (which new scripts and updates you have seen) and
//   'dksm.signs' (the Green signs switch).
// - Files: Export saves a .json file of every script's settings to your device; Import reads only a file
//   you choose.
// - Keys: on a Laptop/Desktop puzzle page it listens for ? only (never while you type in a box), to show the
//   list of keys. No key is recorded or saved.
// - The page: the "DKS Scripts" menu items, the panel, the ? key list, one style, and data-dksm-signs="off" on the page's <html>
//   while the Green signs switch is off (every script's sign reads it). It also uses the hidden #dksm-bus
//   element that every DKS Scripts script shares. It reloads the page only when you press OK after an install.
// - The site: it adds its menu items, and on a puzzle page pauses the timer while the panel is open (through the
//   site's own pause), starting it again on close if it paused it. It doesn't otherwise touch the puzzle.
// - Install and Update links open the script's gist, where Tampermonkey asks you before installing.
//
// HOW IT WORKS, in more detail
// ============================================================================================

// How it works: Tampermonkey keeps each script's storage separate, so each script stores its own settings.
// Each DKS Scripts script announces itself (id, name, version, settings, values); this script asks for
// announcements, shows them in a panel, and sends changes back; the owning script saves and applies them.
// Messages go two ways at once, both JSON strings: attributes on a shared hidden element #dksm-bus
// (data-a-<id> announcements, data-hello, data-s-<id> changes), which every script sees whatever
// sandbox Tampermonkey runs it in, and page events (dksm:announce, dksm:hello, dksm:set).
// Every script loads on every page of the site (off puzzle pages they only answer this panel), so the panel
// works the same everywhere. Older versions of the scripts ran on puzzle pages only: for those, this script
// remembers what they announced on the last puzzle page, and keeps changes made elsewhere until they next run.
// Settings itself is the panel's first row: its version, an Update link when its gist has a newer one, and
// (opened) how installing works. Each time the panel opens it reads every script's version from its gist.

(function () {
  'use strict';

  // The site's own JS objects (DKS) live on the page window; Tampermonkey may sandbox `window`. Used only to pause
  // the puzzle's timer while the panel is open.
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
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

  // Ids and classes of what this script adds, the export file's format name, and where the gists live.
  const PANEL_ID = 'dksm-settings-panel';
  const STYLE_ID = 'dksm-settings-style';
  const ITEM_CLASS = 'dksm-settings-item';
  const EXPORT_FORMAT = 'dks-monkey-settings'; // kept from the old name, so earlier exports still import
  const GIST = 'https://gist.github.com/clarkburbidge/';

  // This script, shown as the first row. It is installed in Tampermonkey by hand; the rest from the panel.
  const SELF = { id: 'settings', name: 'Settings', url: GIST + '81d5926eccc92b696bbbacb552ab05d7/raw/dks-settings.user.js' };
  // Full set-up instructions on GitHub, linked from the Settings row once the repository is public.
  const HELP_URL = '';

  // Every DKS Scripts script, so the panel can offer the ones not installed yet.
  const CATALOG = [
    { id: 'info-bar', name: 'Mobile info bar', url: GIST + '2df6ec73fdebf04153574560f85188d7/raw/dks-mobile-info-bar.user.js' },
    { id: 'signed-out-border', name: 'Signed-out warning border', url: GIST + '16151dbabb464f0f49609d1620b71e22/raw/dks-signed-out-border.user.js' },
    { id: 'combination-fill', name: 'Combination-aware Fill', url: GIST + 'd458088ff72c618f3c66484d6fbba384/raw/dks-combination-fill.user.js' },
    { id: 'button-visibility', name: 'Hide play buttons', url: GIST + 'cd5b43e45217091c8fe2ecae017daa0d/raw/dks-button-visibility.user.js' },
    { id: 'calculator-keeps-selection', name: 'Calculator keeps selection', url: GIST + 'c81ec8b2b1933cef27ff1677e227179d/raw/dks-calculator-keeps-selection.user.js' },
    { id: 'shortcuts', name: 'Shortcuts', url: GIST + 'd014744fcc30b0a8cd69f2b28c352f1e/raw/dks-shortcuts.user.js' },
    { id: 'long-press-menu', name: 'Long-press menu', url: GIST + '291d9b529766b4dc8ff853be4db4f611/raw/dks-long-press-menu.user.js' },
    { id: 'p-lock', name: 'P-lock', url: GIST + '5ef989b5a38ed9e72a4859692ffc4f78/raw/dks-p-lock.user.js' },
    { id: 'snapshots', name: 'Snapshots', url: GIST + '3afdce4f92ea278ede985279c70c89f2/raw/dks-snapshots.user.js' },
    { id: 'peers-conflicts', name: 'Peers and conflicts', url: GIST + '97de7f9d9f777b61213378f17cf985d2/raw/dks-peers-conflicts.user.js' },
    { id: 'innies-outies', name: 'Innies and outies', url: GIST + '3d2419ff0ebc32339a31ebcefa76f0b7/raw/dks-innies-outies.user.js' },
    { id: 'cell-notes', name: 'Cell notes', url: GIST + '15208ae2d3c1bc8eeb9ec2ea8b5f489d/raw/dks-cell-notes.user.js' },
    { id: 'advanced-calculator', name: 'Advanced calculator', url: GIST + 'a29909f58558e4881f704f7d187d892d/raw/dks-advanced-calculator.user.js' },
    { id: 'cell-colours', name: 'Cell colours', url: GIST + 'd3e98f3016eab38bc47284351d3d818d/raw/dks-cell-colours.user.js' },
    { id: 'corner-marks', name: 'Corner marks', url: GIST + '6311cd09c98c0e142b5cdda6132ae7a7/raw/dks-corner-marks.user.js' },
    { id: 'entry-modes', name: 'Entry modes', url: GIST + 'e63edd6c4cdc7752190ccd6416d1a7c3/raw/dks-entry-modes.user.js' },
    { id: 'magnify', name: 'Magnify', url: GIST + '56788b4dafc7454c6700ad1b228e46e0/raw/dks-magnify.user.js' },
    { id: 'cage-clues', name: 'Cage clues', url: GIST + 'af6652ce9226ddcfb3ef91e5848a3b56/raw/dks-cage-clues.user.js' },
    { id: 'site-fixes', name: 'Site fixes', url: GIST + 'c879d173d6c0e383010cba51f14e27f6/raw/dks-site-fixes.user.js' },
  ];

  // What each script does and how to use it, for the Instructions tab (shown whether installed or not).
  // about: one or two sentences. howto: the steps. subs: [label, what it does] for each sub-setting, by its key
  // (the label as the script's own settings list gives it).
  // Keep these in step with the scripts: a change to a script updates its entry here.
  const DOCS = {
    signs: {
      about: 'Every added key or action shows what it did in a see-through green sign over the middle of the grid, like the A, S and D signs, and it fades after a second. When it did nothing, the sign is grey and struck through, with why. One switch here turns every script\u2019s signs on or off.',
      howto: [
        'The keys and actions with a sign: Undo, Shift+Backspace Redo, F, C, P, Q, U, W, Space, R/I/B/G, X, F in the Calculator, Alt plus a digit, Alt+N, Alt+Backspace, a saved or deleted note, a cage clue, the A, S and D modes, C in corner or colour mode (Corner clear, Colour clear) and P-lock.',
        'Every sign has the same look: a symbol, and one line under it that says what happened, such as \u201cFaded with 5\u201d, \u201cRolled back\u201d or \u201cPick cells\u201d. Only one sign shows at a time.',
        'Switch Green signs off to stop every sign: shortcuts, actions, A, S and D modes, fades, snapshots, notes, cage clues and P-lock.',
        'The switch is kept in this browser, and it goes with your other settings when you export them.',
        'While a Touchscreen \u2212 or ! tab is on, the number pad shows it with a green border and keys that read \u22121 to \u22129 or !1 to !9. That stays with the signs off, as it shows a mode you are in.',
      ],
    },
    settings: {
      about: 'One place for all the DKS Scripts: switch each on or off, change its settings, install and update the others, and move your settings to another browser.',
      howto: [
        'Open this panel from DKS Scripts in the main site menu (after Preferences) on any page, or in the puzzle menu (Touchscreen: More..., then DKS Scripts). On a puzzle the timer pauses while the panel is open, and starts again when you close it.',
        'The switch at the start of a row turns that script on or off. Tap a name to open its row: Info has its settings, Instructions explains it.',
        'Install and Update links open Tampermonkey\'s install page; then choose OK on "Reload to show install status?" and this panel opens again.',
        'Hold / (with or without Shift) on a puzzle to see every key: the site\'s, and those of each script that is on. Let go and it closes; tap / instead to keep it open until Esc, / again, its \u2715 or a click. In a pop-up, its own keys come first, and Esc closes only the list. In the list, I opens the site\'s own instructions above the puzzle. The list fits itself to the window: when you zoom in, it goes to three columns, then smaller text, and scrolls only in a very small window.',
        'Alt+/ opens and closes this panel on every page of the site. The keyboard goes inside: the up and down arrows move through the scripts, Space switches one on or off, the right and left arrows (or Enter) open and close its row, and on its tabs change between Info and Instructions. Each button\'s underlined letter presses it. Esc closes the panel, and the keyboard goes back to the grid.',
        'Every DKS Scripts pop-up works the same way: the keyboard goes inside when it opens; the arrows and Tab move; Enter or Space presses; an underlined letter presses its button; Esc closes it, one step at a time, wherever the keyboard is; and nothing you press inside reaches the grid.',
        'Export saves every installed script\'s settings to a file; Import loads such a file, here or in another browser. Notes and snapshots are exported from their own scripts.',
        'The two buttons above the list show or hide the scripts not installed and the Update links; each choice is remembered. A red dot on a button, and a red name or Update link, mark something new since you last looked: Acknowledge new scripts or Acknowledge updates clears them.',
        'On a page where a script isn\'t running (off the puzzle, shown from your last puzzle), its Info tab asks "Not running on this page. Uninstalled it?": Remove from list takes it off the panel.',
        'The top of the panel (its title, ✕ and the buttons above the list) and the bottom (Export, Import) stay in place; only the list of scripts scrolls, and it stays where you leave it, right down to the end.',
        'Settings are kept in this browser only.',
        'Use at your own risk: DKS Scripts are free, unofficial userscripts, given as they are, with no warranty. Like any Tampermonkey script, they run inside the site with full access to its pages, so install them only from these links, and read the code first if you can (Tampermonkey shows it before you install, and in its Dashboard). The scripts take or send no personal data. Everything stays in your browser unless you export your settings; Settings only reads each script\'s version from its install link.',
      ],
    },
    'info-bar': {
      about: 'On the site\'s Touchscreen layout, a slim bar above the grid shows the puzzle number, difficulty, date, average solving time and play stats, which the site otherwise hides there.',
      howto: [
        'Nothing to do: open a puzzle in the touchscreen layout and the bar is above the grid.',
        'Turn off the date or the play stats on the Info tab for a shorter bar.',
      ],
      subs: {
        showDate: ['Show the date', 'The puzzle\'s date.'],
        showStats: ['Show play stats', 'How many players attempted the puzzle, solved it, and solved it without hints.'],
      },
    },
    'signed-out-border': {
      about: 'A border around the screen on every page that shows whether you are signed in: bright red-orange while you are signed out, as a reminder that your progress is only saved in this browser, and green while you are signed in, so the puzzles you open go into My Puzzles.',
      howto: [
        'Nothing to do: the border shows on every page of the site and changes colour when you sign in or out.',
      ],
      subs: {
        signedIn: ['Green border while signed in', 'The green border while you are signed in. Switch it off to see a border only while you are signed out.'],
      },
    },
    'combination-fill': {
      about: 'Fill (the Fill button, or F) enters only the digits that are still possible: those in the combinations you haven\'t faded, or the Calculator\'s.',
      howto: [
        'Cages: fade combinations in the Combinations panel by tapping them, select cells, then Fill. Each cell gets the digits left in its own cage.',
        'Calculator: select the cells, set the Calculator\'s size and total, then Fill. Each cell gets the Calculator\'s digits that its own cage allows; fading Calculator combinations narrows them further.',
        'The Calculator only counts when its size matches the number of selected cells, it is showing (Touchscreen: its tab is open), and its total was set (or a combination faded) for these cells. A total left from other cells is ignored.',
        'The Calculator turns green when F will use it. On Laptop/Desktop you can press F right there, in its Sum or Size box or on its combinations: it fills the selected cells and the keyboard goes back to the grid. On Touchscreen, leave its boxes first (press Enter or tap elsewhere), then Fill. A green \u2211F sign shows how many cells it filled.',
        'With Shortcuts\' . key the keyboard goes into Combinations: press F there to fill the selected cells from the combinations you have not faded, and the keyboard goes back to the grid.',
        'With nothing faded and no Calculator, Fill is the site\'s own. Undo works as usual.',
      ],
      subs: {
        calcReady: ['Outline the Calculator green when Fill will use it', 'A green outline around the Calculator once Fill will take its digits for the selected cells. Switch it off to keep the Calculator plain; Fill works the same.'],
      },
    },
    'button-visibility': {
      about: 'Hide the play buttons you don\'t use, and switch off their keys, so they can\'t be pressed by mistake.',
      howto: [
        'Tick the buttons to hide on the Info tab.',
        'Hidden number-pad buttons keep their space, so the rest of the pad doesn\'t move.',
        'Notes that already have an underline or a question mark keep showing them.',
        'The small "Hide these play buttons" window from the Tampermonkey menu takes the keyboard: H, P, U and Q tick or untick each, and Esc, ✕ or a click outside closes it.',
      ],
      subs: {
        hint: ['Hide Hint', 'Hides both Hint menu items, and no hint can be given.'],
        promote: ['Hide P (move between note and digit)', 'Hides the P button, which moves a note to a digit and back, and ignores the P key.'],
        underline: ['Hide Underline', 'Hides the _ button and ignores the U key.'],
        question: ['Hide Question mark', 'Hides the ? button and ignores the Q key. On Touchscreen, the one button for underline and question mark hides when both are ticked.'],
      },
    },
    'calculator-keeps-selection': {
      about: 'Tapping into the Calculator no longer clears your selected cells, and its size box fills in with how many cells are selected.',
      howto: [
        'Select the cells, then tap the Calculator\'s total box and type the total. The cells stay selected, ready for Fill.',
        'Every other way of clearing the selection works as before.',
      ],
      subs: {
        autoSize: ['Fill in the size from the selected cells', 'Tapping the total box with cells selected puts their number in the size box, if it is empty or was filled in this way. A size you typed yourself is left alone.'],
      },
    },
    'cage-clues': {
      about: 'Greater-Than puzzles: write your own clue, a number or a range, in a cage that has no sum. It shows in orange where a cage sum would be, and Combinations lists its combinations. You type every clue yourself: nothing is worked out from your notes, the signs or the solution.',
      howto: [
        'Laptop/Desktop: put the cursor in a cage with no sum and press =. Type a number (16) or a range (7-11) and press Enter. To take a clue off, press =, then C (Clear).',
        'Touchscreen, with the Long-press menu: long-press a cell of the cage, then Clue, and use its own digits. The \u2013 button makes a range, and Clear takes the clue off.',
        'A clue the cage could never have, such as 30 in two cells, is not accepted.',
        'A number always shows. A range that has no room shows as ?. Rest the mouse on the cage to read it, or select a cell of the cage; the small tag goes again after 3 seconds.',
        'Combinations shows a range with a row for each total and how many combinations it has. When they don\'t all fit, one total is open at a time: click or tap a total to open it, and scroll with the mouse wheel, the scroll bar or a finger.',
        'Keys in Combinations, with Shortcuts: . goes in; the arrows move; Right opens a total and Left folds it; Enter opens or folds a total, or fades a combination. Alt+1\u20139 fades in every total at once. With Combination-aware Fill, F fills from the combinations not faded.',
        'Saving, changing or clearing a clue shows a green sign over the grid. A grey one means nothing changed: the cage has a sum, or had no clue. The Green signs switch turns them off.',
        'A single-number clue counts as its cage\'s sum: select two or more whole cages for their "Combined sum", or whole rows, columns or boxes with Innies and outies. A sum that uses a clue is orange, with a warning: if your clue isn\'t correct, the sum won\'t be either. A range doesn\'t count.',
        'Each clue is one step on Undo. Start Again takes every clue off the puzzle. Clues and their fades are kept for each puzzle in this browser.',
      ],
      subs: {
        comboNumber: ['Combinations for a single-number clue', 'Combinations lists the combinations of a clue that is one number, as it does for a cage sum. Off: it stays empty for those cages.'],
        comboRange: ['Combinations for a range, a row for each total', 'Combinations lists every total in the range, each with its own combinations to open and fold. Off: it stays empty for ranges.'],
        houseSums: ['Count a single-number clue in house sums (Combined sum, Innies and outies)', 'A clue that is one number counts as its cage\'s sum when Combinations adds up whole cages, and in Innies and outies. Off: only the puzzle\'s own sums count.'],
      },
    },
    'site-fixes': {
      about: 'Small, temporary fixes for faults in the site itself. When the site fixes one, its fix here stops doing anything; once they all have, you can delete this script.',
      howto: [
        'Install it and leave it on: each fix acts only while the site still has that fault.',
        'Switch a fix off below to see the site as it is without it.',
      ],
      subs: {
        calcStep: ['Calculator up and down buttons move by 1, not 0.1', 'The site sets the Calculator\'s total and size boxes to go up and down in steps of 0.1, so the up and down buttons and arrow keys give 8.1, 8.2 and so on. This makes them go by 1. If the site already steps by whole numbers, it changes nothing.'],
      },
    },
    'long-press-menu': {
      about: 'Touchscreen: long-press a cell for a menu to select or clear a row, column, box, cage, band or stack. On Laptop/Desktop, right-click a cell or press L for the same menu. Cell notes adds its Notes tab and Magnify its Mag tab, so they need this script for those, not Shortcuts.',
      howto: [
        'Long-press a cell. The menu opens beside it, with tabs: Select, Clear, and Notes and Mag when Cell notes and Magnify are installed.',
        'Select: Row, Column, Box, Cage, Band (the three rows of boxes) or Stack (the three columns of boxes) through that cell. The + above and below Row add the next row up or down, and the + either side of Column the next column; press again for more. The 8 + around Box add the box on that side. A + that would go off the grid is greyed out, and holding a button tints what it would add. The menu stays open so you can keep adding.',
        'Clear: pick Row, Column, Box, Cage, Band or Stack (of that cell), Selection or Grid, and the cells are tinted red; then Values, Pencil marks, Corner marks (with Corner marks), Colours (with Cell colours) or All (all of them) clears them, and one Undo brings them back.',
        'On Laptop/Desktop, right-click a cell (Ctrl and click on a Mac, or tap with two fingers on a trackpad) for the same menu, or press L for the cursor cell. Your selection stays as it was, and left-click and drag select as before. Hover over a button to see what it would add or clear.',
        '✕, a tap or click outside the menu, Esc or L closes it. Two fingers on the grid still select cells as the site does, and never open the menu.',
        'With a keyboard, the menu takes the keys while it is open: 1 to 4 change tab; the arrows move and Enter presses (the highlighted button shows what it would add or clear); R, C (or I), B, G pick row, column, box, cage, N and T band and stack; in Clear, E and D pick the selection and the grid, then V values, P pencil marks, S corner marks, O colours and A all. In the Notes tab the keyboard starts in the note, and Ctrl+Enter saves.',
        'Shortcuts keeps the keys (R, I, B, G and the rest). Use Shortcuts 0.5.0 or later with this script: older versions have their own copy of the menu.',
      ],
      subs: {
        holdKeeps: ['A tap selects when you lift your finger, so a long press keeps the selection', 'A tap on the grid selects the cell when you lift your finger, not when it lands; while your finger is down the cell shows a light highlight. So a long press leaves your selection as it was while the menu is open, ready for Clear or a note. Dragging still selects as before: it starts from the first cell as soon as your finger reaches the next one. Off: the site selects the cell as your finger lands, so a long press selects just that cell.'],
        rightClick: ['Laptop/Desktop: right-click a cell, or press L, for this menu', 'Right-click a cell on the grid for this menu, or press L to open it at the cursor cell. The right-click never reaches the site, so your selection stays as it was, and the browser\'s own right-click menu is kept off the grid only. Off: a right-click selects the cell, as the site does.'],
        addUnits: ['With cells selected, the menu\'s Row, Column, Box and Cage add to the selection', 'With cells selected, long-press another cell; your selection stays, and the menu\'s Row, Column, Box and Cage add the one through that cell instead of replacing the selection. Holding one tints what it adds; a greyed one adds nothing; an amber dot means it overlaps a selected row, column or box, which stops Innies and outies counting.'],
      },
    },
    shortcuts: {
      about: 'Keys and taps for things the site has no shortcut for. Switch off any part on the Info tab.',
      howto: [
        'Keys never act while you are typing in a box or a site dialog is open.',
        'Undo stays the site\'s own; Redo, fades and selections work with it.',
        'On Touchscreen, a row of tabs on the bottom edge of the Combinations window: ✎ (Cell notes), − and ! to fade by the next digit, Show/Hide and Reset. The Calculator window has its own row: ∑+ (Advanced calculator), −, ! and Reset, which act on the Calculator\'s combinations.',
        'On Laptop/Desktop, the site\'s instructions and keyboard list fold under "Intro & Shortcuts" above the puzzle, closed until you click it. The keys that are switched on are listed there with the site\'s own, in three columns.',
        'Any arrow key starts on the grid when nothing has the keyboard yet, at R1C1 if there is no cursor.',
        'On the site\'s questions (Start Again and the rest), Enter presses the button the keyboard is on, so Tab to No then Enter keeps your grid.',
        'Esc takes one step back at a time: the keyboard leaves Combinations, the Calculator or the Puzzle Menu, then picking with Space or a shown digit\'s rings end. It never changes a digit, a mark or your selection.',
      ],
      subs: {
        redo: ['Redo: Shift+Backspace; Touchscreen: Redo beside Undo', 'Shift+Backspace (Backspace is the site\'s Undo). Touchscreen: Redo at the right of the Undo row in the Menu tab. Laptop/Desktop: Redo in the Puzzle Menu.'],
        selectUnits: ['Select R row, I column, B box, G cage', 'R selects the current cell\'s row, I its column, B its box, G its cage (C stays the site\'s Clear). On Touchscreen, the Long-press menu script selects and clears with a long press on a cell.'],
        addUnits: ['Add to the selection: Shift+R/I/B/G', 'Shift+R, I, B or G adds the row, column, box or cage at the cursor to the cells already selected. On from the start.'],
        showDigit: ['Double-tap a digit, or W at the cursor, to show every cell with it', 'Double-click or double-tap a placed digit, or press W on it: cells with it placed get a thick dashed magenta ring, cells with it in their notes a dotted one as thick. The rings go at the next tap or key (W again, or Esc).'],
        scanLines: ['With a digit shown: tint its rows, columns and boxes, with a dotted line through its rows and columns', 'When a digit is shown (double-click or double-tap it, or W), every row and column with that digit gets a light pink tint and a dotted line through its middle, running out from the digit to the edges of the grid; each box with the digit gets a little more tint. The cells left plain are the ones where the digit can still go, as when you cross-hatch by eye. The rings stay as they were.'],
        pickKeys: ['Space keeps the selection: arrows move an outline, Space adds or takes out a cell', 'Press Space and your selection stays, with a green outline on the cursor\'s cell. The arrows move the outline; Space adds that cell to the selection, or takes it out. The next digit or command uses all the selected cells. Esc or a click ends it.'],
        fadeKeys: ['Alt+1 to 9 fades combinations with that digit; Shift+Alt+digit those without', 'Alt plus any digit 1 to 9 fades every combination containing that digit; Shift+Alt plus the digit fades every one without it. It works on the Calculator when you are using it, otherwise on the Combinations panel. Touchscreen: the Calculator counts while its tab is open. Laptop/Desktop: once you type in it or click it, until you select other cells, and while Fill outlines it green. Each fade flashes a green "−9" or "!9" sign for a second, over the number pad when one is on screen, otherwise over the grid; taps go through it. Undo reverses it.'],
        buttonKeys: ['T pause timer, K or , Calculator, Alt+A Start Again, Alt+M Puzzle Menu, Alt+, Preferences', 'T pauses or starts the timer, K or , (comma) goes into the Calculator, Alt+A starts again (the site still asks first), Alt+M goes into the Puzzle Menu (the up and down arrows move, Enter presses, Esc goes back) and Alt+, (comma) opens the site\'s Preferences.'],
        panelKeys: ['. into Combinations; there and in the Calculator: arrows, Enter fades, H show/hide, R reset, Esc back', '. (full stop) goes into the Combinations panel: the arrows move between the combinations, Enter or Space fades or unfades one, H shows or hides them, R resets them, and Esc goes back to the grid. In the Calculator, the down arrow from Sum or Size, or Tab from Size, goes to its first combination, with the same keys.'],
        fadeTabs: ['Touchscreen: − and ! tabs in Combinations and the Calculator: the next digit fades combinations with it (−) or without it (!); hold to keep on', 'The − and ! tabs are in both the Combinations window and the Calculator window, and fade the combinations of the window you tap them in. Tap − and the next digit you tap on the number pad fades every combination containing it, instead of going into the cells; tap ! and it fades every one without it. Tap the tab again to turn it off. Hold the tab to keep it on (a lock shows) until you tap it again. While one is on, the number pad\'s 1 to 9 get a green border and read −1 to −9 (or !1 to !9), so you can see what they do; the lock stays on the tab. Each fade shows "−9" or "!9" over the grid, with what it did.'],
        hideTab: ['Touchscreen: Show/Hide tab in Combinations', 'The eye tab shows or hides the combinations, like the Hide button on Laptop/Desktop.'],
        resetTab: ['Touchscreen: Reset tab in Combinations and the Calculator', 'The arrows tab, in the Combinations window and in the Calculator window, brings every faded combination of that window back. Undo brings the fades back one at a time, as with the site\'s own Reset.'],
        foldIntro: ['Laptop/Desktop: fold the instructions above the puzzle into "Intro & Shortcuts", closed until clicked', 'The site\'s instructions and keyboard list fold under one "Intro & Shortcuts" heading, closed each time a puzzle opens. Click the heading to open or close it.'],
      },
    },
    'p-lock': {
      about: 'Lock digit entry to values or to pencil marks, so every digit you type goes in the way you mean it.',
      howto: [
        'Alt+P, or a long press on the ↑ promote button on Touchscreen, goes Normal, then Value lock, then Pencil lock, then back to Normal. A short tap on ↑ still promotes.',
        'Laptop/Desktop: click the "P ↗ P" tab beside ✎ on the Combinations window for the next mode. The site\'s keyboard list shows "Alt+P - Toggle entry lock".',
        'Value lock: every digit is a value. Marks in the cell are cleared and the value goes in; the same value again takes it away. Several selected cells all get it.',
        'Pencil lock: every digit is a pencil mark, added or removed as usual. An empty cell gets a mark, and removing marks never turns the last one into a value.',
        'The big P (or the big digit) is green in Value lock, the small one in Pencil lock. Each change shows the lock over the grid in a green sign, with \u201cValue lock\u201d, \u201cPencil lock\u201d or \u201cNormal\u201d under it; taps still go through it.',
        'The mode starts at Normal each time a page opens. Clear, Fill, underline, question mark, promote and Undo work as usual.',
      ],
      subs: {
        longPress: ['Touchscreen: long press on the ↑ promote button changes the mode', 'A long press on ↑ moves to the next mode, and the button gets a green border. A short tap still promotes.'],
      },
    },
    snapshots: {
      about: 'Save the grid before a guess and roll back to it in one tap. A rollback is one step on the Undo list.',
      howto: [
        'Touchscreen: the snapshot button at the right of the More... row in the Menu tab. Laptop/Desktop: Snapshots... in the Puzzle Menu.',
        'Take a snapshot before trying a guess; roll back to return to it. Undo reverses a rollback.',
        'A snapshot keeps every digit, note, underline, question mark and faded combination. The timer is not touched.',
        'Up to 10 snapshots per puzzle, for the 30 puzzles used most recently, in this browser only.',
        'Delete asks first: Yes, delete or Cancel.',
        'Alt+N and Alt+Backspace show a green sign over the grid: \u201cSaved\u201d with the snapshot\'s number, or \u201cRolled back\u201d. It is grey when nothing changed since the last snapshot, the grid already matches, or there is no snapshot.',
        'Z opens the list with the keyboard inside: the up and down arrows pick a snapshot, R rolls back to it, D deletes it (Y yes, C cancel), T takes a new one. Esc, Z, ✕ or a click outside closes it.',
      ],
      subs: {
        keys: ['Keys: Z the list, Alt+N take a snapshot, Alt+Backspace roll back', 'Z opens the list; Alt+N takes a snapshot; Alt+Backspace rolls back to the newest one.'],
      },
    },
    'peers-conflicts': {
      about: 'Tints the selected cell\'s row, column, box and cage, and shows rule breaks in your own entries in red. It compares your entries with each other and the givens, never with the solution.',
      howto: [
        'Tap a cell: its row, column and box turn pale green, its cage a little stronger.',
        'Red marks a clash in what you have entered, not whether a digit is right.',
        'With a keyboard, press X to remove the red notes from the cell you are on (or the selected cells); a last note left becomes the value. Then move on with the arrows.',
      ],
      subs: {
        peers: ['Tint the selected cell’s row, column, box and cage', 'Pale green on the row, column and box of the last cell tapped, stronger on its cage.'],
        repeats: ['Red digits where a digit repeats', 'A digit placed twice in a row, column, box or cage: both turn red.'],
        cageSums: ['Red tint on cages that add up wrong', 'A cage whose placed digits already go over its total, or are all in and don\'t add up to it, gets a pale red tint.'],
        noteClash: ['Red notes that a placed digit rules out', 'A note digit that a placed digit in the same row, column, box or cage rules out turns red.'],
        cageSets: ['Red notes that a naked set in a cage rules out', 'Off to start. When cells of one cage are noted with only as many digits as cells (two cells noted 2 5, or three noted 1 2, 2 3, 1 3), those digits turn red in the rest of the cage, and in the rest of any row, column or box holding all those cells. A whole cage noted down to one combination counts too, such as a 2-cell 17 noted 8 9. It reads only your notes, as you wrote them, so it trusts them.'],
        houseSets: ['Red notes that a naked set across cages rules out', 'Off to start. The same for cells in one row, column or box but in different cages: two cells noted only 2 5 turn the 2s and 5s red in the rest of that row, column or box. Pairs, triples and quads.'],
        zapKey: ['X removes the red notes from the selected cells', 'On Laptop/Desktop (or with a keyboard): press X to take the red note digits out of the cell you are on, or out of the selected cells, and leave the other notes alone. If one note is left, it becomes the cell\'s value (a cell with just one note gets it too), unless two selected cells that see each other would get the same digit. Near the end of a puzzle, move with the arrows and press X in each cell. It works on up to 9 cells at a time, so it never clears the whole grid in one press. Undo puts them back. A green sign shows how many red notes went, or the value a cell got.'],
      },
    },
    'innies-outies': {
      about: 'Select whole rows, columns or boxes, and the Combinations panel shows what the innie and outie cells must add up to (the 45 rule), with those cells outlined.',
      howto: [
        'Select whole rows, columns or boxes that don\'t overlap, such as rows 1 to 3. Shortcuts\' R, I and B keys, or a long-press with the Long-press menu on Touchscreen, select one quickly.',
        'Innies are cells inside the region whose cage pokes out of it; outies are cells outside whose cage pokes in.',
        'The totals appear in the Combinations panel under the site\'s "Combined sum". Digits already placed are counted, so it shows what is left for the empty cells.',
        'With whole units only, each one-innie, one-outie pair is listed under the sums, such as "R9C6 − R8C2 = −1".',
        'Innies and outies together: also select the cells of a cage that pokes out, such as row 9 plus R8C2. The added cells are outies, cells of cages that still poke out are innies, and the panel shows innies minus outies, such as "R9C6 − R8C2 = −1" (R8C2 is 1 more than R9C6). If one cell is left after the placed digits, it gives that cell\'s value. An added cell whose cage isn\'t wholly selected is left out, and the panel says so.',
        'A cage with no sum (Greater-Than puzzles) stops the count, and the panel names it. With Cage clues, write a single-number clue there and it counts as the sum: results that use one are orange, with a warning that they are only as right as your clue.',
        'If the units overlap, such as row 9 and column 3, the panel says which cell they share and counts nothing.',
      ],
      subs: {
        outline: ['Outline the innie and outie cells on the grid', 'Innies get a solid outline, outies a dashed one.'],
      },
    },
    'cell-notes': {
      about: 'Write a note about any group of cells, marked on the grid with a coloured letter, and optionally keep the Calculator with it. Notes are kept per puzzle in this browser.',
      howto: [
        'Select cells, then the green ✎ tab on the bottom edge of the Combinations window (Touchscreen: inside the Comb tab), or N. On Touchscreen, the Notes button in the Menu tab and the Notes tab in the long-press menu (with the Long-press menu script) work too.',
        'If every selected cell is in one note, Notes opens that note. With no noted cell selected, or a mix, it starts a new one. Cancel in a new note goes to the list.',
        'The tab reads ✎2 when the selected cell has two notes; tap it to see them.',
        'A note starts with its cells, such as "R4C3, R5C3: "; write the rest. On Touchscreen the note box moves up above the on-screen keyboard.',
        'Or tap a "Start with" button above a new note to begin it another way, with the cells in the order you selected them: A, B: (the usual start), A + B =, A − B =, A = B +, A = B − or A = B. With three or more cells the sign goes between each cell after the first, such as "R5C4 = R5C5 + R5C6 +". The rest of the note is kept.',
        'To change the order, use the strip of cells under the starters: drag a cell onto another, or tap one and then the other, to swap them. The signs stay where they are.',
        'In the long-press menu\'s Notes tab, Save is at the top, under the ✕, so you can save while the on-screen keyboard is up. On Laptop/Desktop the new note\'s Cancel and Save sit under its title and stay in view.',
        'Deleting a note asks first: Yes, delete or Cancel. Saved notes asks the same before deleting a puzzle\'s notes.',
        'Saving a note shows a green sign over the grid: a pencil and Note saved for a new note, or its letter for a changed one. Deleting shows its letter and Note deleted.',
        'With a keyboard: N opens the note with the keyboard in it, Ctrl+Enter saves, and Alt plus 1 to 6 picks a Start with button. In the order strip, Tab to a cell, then the left or right arrow moves it. Esc goes back one step at a time: from a note to the list (a half-written new note is kept for the next N on those cells), from Saved notes to Notes, then closes. In the list, the up and down arrows and Enter open a note; N new note, E edit, D delete, S select its cells, U use the selected cells, R restore the Calculator, A Saved notes.',
        'Each note gets a letter that is never reused in the puzzle, so "see C" stays true, and one of six colours, each as different as possible from the note before it. Open a note in the list to tint its cells.',
        'A note can keep the Calculator\'s size, total and fades, and put them back later.',
        'Saved notes (from the list) shows every puzzle with notes: open, export or delete them, archive solved ones, and set how many puzzles to keep (200 to start). Start Again wipes the puzzle\'s notes.',
      ],
      subs: {
        marks: ['Show note letters on the grid', 'Each note\'s letter in the middle of the top edge of its cells (up to 3; more show 2 and a +), in the same spot in every cell. They move only when a cage sum, a cage clue or a corner mark would be under them, and then just far enough.'],
        hoverPeek: ['Laptop/Desktop: rest the mouse on a letter to see its notes', 'Rest the mouse on a cell\'s letters for a moment and a see-through box shows that cell\'s notes just below them. It goes when the mouse moves on, and never gets in the way of a click.'],
        touchPeek: ['Touchscreen: select a note\u2019s cells to see it', 'Select exactly a note\'s cells (or one cell with letters) and a see-through box shows the note above them, or below near the top of the grid. Taps go straight through it; it goes when the selection changes.'],
        quietRemoval: ['Over the puzzle limit, remove the oldest notes without asking', 'Past the puzzle limit, the notes of the puzzle opened longest ago go without asking. Otherwise you are asked first, with an Export button.'],
      },
    },
    'advanced-calculator': {
      about: 'Works out the possible digits for any group of cells, even across cages, where digits may repeat between cells that share no row, column, box or cage. It reads your notes and the board, and can write the result back as notes.',
      howto: [
        'Select any cells, then the green ∑+ tab on the bottom edge of the Calculator window (Touchscreen: inside the Calc tab, first in its row of tabs), or Shift+K.',
        'When the selection is whole cages, the Total fills in by itself; otherwise type it, such as an innie sum.',
        'Each cell\'s digits come from its notes (no notes: 1 to 9), less what the board settles: digits placed in its row, column, box or cage, and the switches below. "Ruled out by the board" lists each, with the reason.',
        'It shows each cell\'s possible digits, in board order, and the combinations, each with how many ways it fits. Tap a combination to fade it; the digits follow.',
        'Fill notes writes the digits into the cells as notes, as one Undo step. Esc (from anywhere), Shift+K or ✕ closes the panel.',
        'With a keyboard, it starts in the Total box; the down arrow goes to the combinations, the arrows move and Enter fades one, F fills notes and U unfades all.',
        'With too many empty cells it stops after about 8 seconds and suggests adding notes first.',
        'On a narrow Touchscreen it fills the space below the grid, covering the advert only while it is open, and moves up above the on-screen keyboard while you type the total.',
      ],
      subs: {
        cageSets: ['Rule out a cage\'s digits from the rest of its row, column or box when its notes leave it one combination (a 2-cell 17 noted 8 9)', 'Only when every cell of the cage is noted and the notes leave exactly one combination: a 17 noted 8 9, or a 15 noted only 6 9. A 15 noted with both 6 9 and 7 8 rules out nothing.'],
        noteSets: ['Rule out pairs, triples and quads in your notes from the rest of their row, column or box', 'Strict pairs, triples and quads in your own notes keep their digits out of the other cells of that row, column or box.'],
      },
    },
    'entry-modes': {
      about: 'Switch what the number keys give: digits, colours (with Cell colours) or corner marks (with Corner marks). It is the way in for both, so either works without the other. On its own it does nothing.',
      howto: [
        'Touchscreen: select cells, then hold a number key. A flag (it stays until you tap outside it or its ✕) shows that key\'s colour and corner mark (tap one to put it in the selected cells), then the colour wheel and corner pad icon (tap one to turn the number pad into that pad). Each switch shows a green sign over the grid for a moment: the colour ring and Colours, 1 2 3 4 in the corners and Corner marks, or 123 and Numbers. A button shows only when its script is installed.',
        'On the colour or corner pad a tap puts that colour or corner mark in the selected cells. These pads always show CLEAR (never FILL), and it takes off only the colours, or only the corner marks; digits and pencil marks stay. Hold a key for its digit and the other pads, including the number pad icon to go back.',
        'With Cell colours, small colour dots on the number keys show which colour each key gives. The number keys enter their digit when you lift your finger.',
        'On the number pad, CLEAR takes everything off the selected cells: digit, pencil marks, colours and corner marks. A cell with no digit or pencil marks shows FILL instead, and a quick tap still fills.',
        'Hold FILL or CLEAR for the clear flag, over the number pad: Digit, Pencil, Corner and Colour (and All on the colour and corner pads). Each takes just that off the selected cells, as one Undo step; one with nothing to clear is greyed. The flag stays open for another, until you tap outside it or its ✕, tap All or press a key. So you can take a digit off and keep its corner marks, or take corner marks off and keep the digit.',
        'Laptop/Desktop: A, S and D pick what the number keys 1 to 9 give: A numbers, S corner marks, D colours (the mode keys sit together, as in SudokuPad). In colour or corner mode a digit adds that colour or corner mark to the selected cells (or takes it off if they all have it), C takes them off, A goes back to numbers, and Backspace is still Undo. Esc never changes the mode. In corner mode C clears only the corner marks, in colour mode only the colours, and the sign says Corner clear or Colour clear (grey when there was nothing to clear).',
        'Laptop/Desktop: the tab beside ✎ and P-lock in the Combinations window shows 123, the corner icon or the colour wheel (green border); click it for the next mode. In colour mode a colour bar under the grid shows each number\'s colour; click one to colour the selected cells. The site\'s keyboard list shows "A - Number mode", "S - Corner mark mode" and "D - Colour mode".',
      ],
      subs: {
        holdPad: ['Touchscreen: hold a number key for a flag with its colour and corner mark, and the colour and corner pads (the keys enter digits when you lift your finger)', 'Holding a number key shows the flag. Off: the number pad works as the site\'s own, and colours and corner marks can\'t be put in on Touchscreen.'],
        keyboard: ['Laptop/Desktop: A numbers, S corner marks, D colours, shown by a tab in Combinations (and a colour bar under the grid in colour mode)', 'A, S and D, or the tab in Combinations, pick what the number keys give. Off: those keys do nothing and the tab and colour bar are gone.'],
      },
    },
    'cell-colours': {
      about: 'Colour any cells, to mark ideas while you solve. The colour sits under the digits, pencil marks, cage sums and cage lines, with palettes tuned for light and dark mode. Colours go in through Entry modes.',
      howto: [
        'Each number key has a colour: 1 red, 2 orange, 3 yellow, 4 green, 5 teal, 6 blue, 7 purple, 8 tan, 9 grey.',
        'With Entry modes: Touchscreen, hold a number key and tap its colour, or tap the colour wheel for the colour pad. Laptop/Desktop: D switches the number keys to colours (A back to numbers), or click a colour in the bar under the grid.',
        'A cell can hold several colours at once: a colour is added to the selected cells, or taken off when they all have it already, as with notes. Each change is one step on Undo.',
        'Several colours split the cell from its centre into equal slices, in colour order, clockwise: 2 make a slash from the top-left corner, 4 an X.',
        'The site\'s Clear takes the colours off too: CLEAR on the number pad (Touchscreen) or C (Laptop/Desktop, when the keys give numbers) clears the selected cells\' digits, marks and colours in one Undo step.',
        'A selected coloured cell shows its colour under the pink highlight, with an outline around the whole selection.',
        'Touchscreen, with the Long-press menu: long-press a cell, then Clear, to take the colours off a row, column, box, cage, band, stack, the selection or the whole grid. Colours clears just them; All clears values, pencil marks, corner marks and colours together. One Undo brings them back.',
        'Colours are kept for each puzzle in this browser.',
      ],
      subs: {},
    },
    'corner-marks': {
      about: 'Corner pencil marks, as in Snyder notation: small digits in the corners of a cell, such as a digit that can only go in two cells of a box. The site\'s own pencil marks stay in the middle of the cell. Corner marks go in through Entry modes.',
      howto: [
        'With Entry modes: Touchscreen, hold a number key and tap its corner mark, or tap the corner pad icon for the corner pad (1 2 3 4 shows over the grid). Laptop/Desktop: S switches the number keys to corner marks (A back to numbers), and the tab in Combinations shows the corner icon.',
        'A corner mark is added to the selected cells, or taken off when they all have it already, as with notes.',
        'The marks go in a set order, smallest digit first: top right, bottom right, bottom left, top left (right of the cage sum), then middle bottom, middle right and middle left. Up to 7 in a cell: the middle of the top edge is kept for Cell notes\' letters.',
        'A cell with a digit hides its corner marks; they come back when the digit goes. The site\'s Clear (CLEAR, or C) takes the corner marks off the selected cells too.',
        'Start Again takes every corner mark off the puzzle as well.',
        'Touchscreen, with the Long-press menu: long-press a cell, then Clear, then Corner marks to take them off a row, column, box, cage, band, stack, the selection or the whole grid. All clears them too. One Undo brings them back.',
        'Each change is one step on Undo. Corner marks are kept for each puzzle in this browser.',
      ],
      subs: {},
    },
    magnify: {
      about: 'Mag: a close-up of the grid. One box and the ring of cells around it fill the grid\'s space, about 1.8 times bigger, and everything still works in it: digits, pencil marks, colours, corner marks, notes and the long-press menu. The grid keeps its place on the page, so nothing else moves.',
      howto: [
        'Touchscreen, with the Long-press menu: long-press a cell, then Mag. That cell\'s box shows close up, with a ring of cells around it (at the grid\'s edge the view stops at the edge).',
        'Tabs on the edges move the view: R (top and bottom) or C (left and right) one row or column, B a whole box. In each corner, B moves a box diagonally and RC one row and one column. A tab that can\'t move (at the grid\'s edge) is greyed.',
        'The map at the top right shows the whole grid small, with the cells in view lit. Tap it (it has a small ✕) to go back to the whole grid. Long-press, then Mag again, does the same.',
        'Laptop/Desktop: M turns Mag on (at the cursor\'s box) and off. Arrow keys move the cursor as always, and the view slides to keep it in sight. Ctrl+arrows move the view a box, Ctrl+Shift+arrows one row or column. Home, Page Up, End and Page Down move it a box up-left, up-right, down-left and down-right; with Ctrl, one row and one column. The tabs can be clicked too, and the mouse wheel over the grid moves a row (Shift+wheel a column).',
        'Esc goes back one step at a time, and Mag closes last: an open menu or pop-up first, then the keyboard leaving Combinations, the Calculator or the Puzzle Menu, then picking with Space or a shown digit\'s rings, then Mag.',
        'On a small screen held sideways the site asks you to turn it upright, so there is no grid to magnify there.',
      ],
      subs: {
        keyboard: ['Laptop/Desktop: M for Mag, keys and mouse wheel to move it', 'M turns Mag on and off; Ctrl+arrows (a box), Ctrl+Shift+arrows (a row or column), Home, Page Up, End and Page Down (Ctrl for one row and column) and the mouse wheel move the view. Off: those keys and the wheel are left alone; the tabs and the long-press menu still work.'],
      },
    },
  };

  // ---- talking to the scripts ----
  const ON_PUZZLE = /^\/(?:[mkd]\/)?puzzle\//.test(location.pathname);
  const SEEN_KEY = 'dksm.seen'; // id -> the script's last announcement on a puzzle page
  const PENDING_KEY = 'dksm.pending'; // id -> values changed while the script was not running here
  // Read a saved value (an empty one if there is none, or storage fails), and save a value.
  const load = (k) => { try { const v = typeof GM_getValue === 'function' ? GM_getValue(k, null) : null; return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } };
  const save = (k, v) => { try { if (typeof GM_setValue === 'function') GM_setValue(k, v); } catch (e) { /* ignore */ } };
  const REOPEN_KEY = 'dksm.reopen'; // set just before the install reload, so the panel comes back up
  // What the scripts last announced, changes still waiting, and the scripts heard from on this page.
  const seen = load(SEEN_KEY);
  const pending = load(PENDING_KEY);
  const installed = {}; // id -> { id, name, version, settings: [{key, label}], values }
  const live = new Set(); // scripts running on this page, which take changes straight away
  // The green signs switch (Clark, Jan 1 2027): one switch here, for every script's see-through sign, on every
  // page. It sets html[data-dksm-signs="off"], which each script's showSign reads. It used to be Shortcuts'
  // own `signs` setting: an "off" there carries over once.
  const SIGNS_KEY = 'dksm.signs'; // { on: true or false }
  function signsOn() {
    const v = load(SIGNS_KEY);
    if (typeof v.on === 'boolean') return v.on;
    const sc = seen.shortcuts;
    const on = !(sc && sc.values && sc.values.signs === false);
    save(SIGNS_KEY, { on });
    return on;
  }
  function applySigns(on) {
    const h = document.documentElement;
    if (on) h.removeAttribute('data-dksm-signs'); else h.setAttribute('data-dksm-signs', 'off');
  }
  applySigns(signsOn());
  if (!ON_PUZZLE) {
    // Off puzzle pages, show what was last seen, with any changes still waiting.
    for (const [id, info] of Object.entries(seen)) {
      if (info && typeof info === 'object' && Array.isArray(info.settings)) installed[id] = Object.assign({}, info, { values: Object.assign({}, info.values, pending[id]) });
    }
  }
  // Change the stored list as it is now, not this page's copy from when it loaded: another tab may have changed it since.
  function rememberSeen(change) {
    const s = load(SEEN_KEY);
    change(s);
    save(SEEN_KEY, s);
  }
  // Forget a script that no longer answers (it was uninstalled).
  function forget(id) {
    delete installed[id];
    delete seen[id];
    rememberSeen((s) => { delete s[id]; });
    if (pending[id]) { delete pending[id]; save(PENDING_KEY, pending); }
  }
  // The shared hidden element, made if no script has made it yet.
  function bus() {
    let b = document.getElementById('dksm-bus');
    if (!b) {
      b = document.createElement('div');
      b.id = 'dksm-bus';
      b.hidden = true;
      (document.body || document.documentElement).appendChild(b);
    }
    return b;
  }
  // A script's announcement: its name, version, settings and their values. Anything that isn't one is ignored.
  function receive(text) {
    let info = null;
    try { info = JSON.parse(text); } catch (err) { return; }
    if (!info || typeof info.id !== 'string' || !Array.isArray(info.settings)) return;
    installed[info.id] = info;
    live.add(info.id);
    seen[info.id] = info;
    rememberSeen((s) => { s[info.id] = info; });
    if (pending[info.id]) {
      const values = pending[info.id];
      delete pending[info.id];
      save(PENDING_KEY, pending);
      setValues(info.id, values); // the script applies them and announces again
    }
    if (document.getElementById(PANEL_ID)) renderPanel();
  }
  // Read every announcement already on the shared element.
  function readBus() {
    for (const a of Array.from(bus().attributes)) if (a.name.startsWith('data-a-')) receive(a.value);
  }
  document.addEventListener('dksm:announce', (e) => receive(e.detail));
  try {
    new MutationObserver((records) => {
      for (const r of records) if (r.attributeName && r.attributeName.startsWith('data-a-')) receive(bus().getAttribute(r.attributeName));
    }).observe(bus(), { attributes: true });
  } catch (err) { /* ignore */ }
  let nonce = 0;
  // Send a message to the scripts as a page event.
  const send = (type, msg) => document.dispatchEvent(new CustomEvent(type, { detail: JSON.stringify(msg || {}) }));
  // Ask every script to announce itself.
  function hello() {
    bus().setAttribute('data-hello', String(Date.now()) + '-' + (++nonce));
    send('dksm:hello');
  }
  // Send a script its changed settings, or keep them until it next runs.
  function setValues(id, values) {
    if (!live.has(id)) {
      // Not running on this page: keep the change for the next puzzle page, and show it now.
      pending[id] = Object.assign({}, pending[id], values);
      save(PENDING_KEY, pending);
      if (installed[id]) installed[id] = Object.assign({}, installed[id], { values: Object.assign({}, installed[id].values, values) });
      if (document.getElementById(PANEL_ID)) renderPanel();
      return;
    }
    bus().setAttribute('data-s-' + id, JSON.stringify({ id, values, n: ++nonce }));
    send('dksm:set', { id, values });
  }

  // ---- update check: the newest version of each script, read from its gist ----
  const latest = {}; // id -> version in the gist
  // id -> the URL that served that version. GitHub caches a gist's /raw/ link for a few minutes, so a plain
  // link can still install the old version just after a gist edit. The check uses a cache-busting URL, and the
  // Update link opens the copy the check actually read: the commit-pinned URL GitHub redirected to, or else
  // the gist link with the new version added, which is a URL GitHub hasn't cached yet.
  const latestUrl = {};
  const freshUrl = (entry) => latestUrl[entry.id] || entry.url;
  // Compare version numbers: true when a is newer than b.
  const versionParts = (v) => String(v || '').split('.').map((n) => parseInt(n, 10) || 0);
  function isNewer(a, b) {
    if (!a || !b) return false;
    const x = versionParts(a), y = versionParts(b);
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
  }
  // This script's own version, as Tampermonkey reports it.
  const ownVersion = () => (typeof GM_info !== 'undefined' && GM_info.script ? GM_info.script.version : '');
  // Read each script's newest version from its gist (read only: nothing is sent).
  function checkUpdates() {
    if (typeof GM_xmlhttpRequest !== 'function') return;
    for (const entry of [SELF].concat(CATALOG)) {
      if (!entry.url) continue;
      try {
        GM_xmlhttpRequest({
          method: 'GET',
          url: entry.url + '?t=' + Date.now(),
          timeout: 15000,
          onload: (r) => {
            const m = r && r.status === 200 && /@version\s+(\S+)/.exec(String(r.responseText || ''));
            if (!m || latest[entry.id] === m[1]) return;
            latest[entry.id] = m[1];
            const final = String((r && r.finalUrl) || '');
            latestUrl[entry.id] = /^https:\/\/gist\.githubusercontent\.com\/[^?#]*\/raw\/[0-9a-f]{7,}\/[^?#]+\.user\.js$/.test(final.replace(/[?#].*$/, ''))
              ? final.replace(/[?#].*$/, '') : entry.url + '?v=' + encodeURIComponent(m[1]);
            if (document.getElementById(PANEL_ID)) renderPanel();
          },
        });
      } catch (err) { /* ignore */ }
    }
  }
  // A link that opens the script's gist in Tampermonkey's install page, then offers the reload.
  function installLink(text, url, cls) {
    const a = el('a', cls || null, text);
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener';
    // A new or updated script only starts when a page loads, so offer a reload.
    a.addEventListener('click', () => {
      reloadPrompt = true;
      status = '';
      renderPanel();
    });
    return a;
  }

  // ---- styles ----
  function installStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const css = `
      /* The / key list: the shared pop-up look (.dksm-pop, below), solid like the others, with its own layout. */
      #dksm-keys-list { position: fixed; z-index: 2147483646; left: 50%; top: 12px; transform: translateX(-50%); box-sizing: border-box;
        width: min(820px, calc(100vw - 24px)); max-height: calc(100vh - 24px); overflow: hidden; padding: 12px 14px 14px 16px; font: 17px/1.3 system-ui, sans-serif; }
      #dksm-keys-list.dksm-keys-3 { width: min(1180px, calc(100vw - 24px)); }
      #dksm-keys-list.dksm-keys-3 .dksm-keys-cols { columns: 3; }
      #dksm-keys-list.dksm-keys-scroll { overflow: auto; }
      #dksm-keys-list .dksm-keys-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: .4em; padding-right: 44px; }
      #dksm-keys-list .dksm-keys-head .dksm-pop-title { margin: 0; padding: 0; }
      #dksm-keys-list .dksm-keys-head span { font-size: .82em; color: var(--p-mut); }
      #dksm-keys-list .dksm-keys-cols { columns: 2; column-gap: 2em; }
      #dksm-keys-list .dksm-keys-group { break-inside: avoid; margin: 0 0 .95em; }
      #dksm-keys-list h4 { display: flex; align-items: center; gap: .5em; margin: 0 0 .35em; font-size: .94em; color: var(--p-mut); text-transform: uppercase; letter-spacing: .03em; }
      #dksm-keys-list .dksm-keys-icon { display: inline-flex; align-items: center; justify-content: center; width: 1.73em; height: 1.73em; border-radius: 6px;
        background: #227832; color: #fff; font-size: .94em; text-transform: none; }
      #dksm-keys-list .dksm-keys-row { display: flex; gap: .6em; align-items: center; margin: .3em 0; }
      #dksm-keys-list kbd { flex: 0 0 auto; min-width: 2em; text-align: center; padding: .25em .5em; border: 0; border-bottom: 2px solid rgba(0,0,0,.25);
        border-radius: 4px; background: var(--p-btn); color: var(--p-ink); font: 700 .94em system-ui, sans-serif; }
      /* Phone menu: our item shows on the second page (after More...), like Preferences. */
      html.touchscreen-layout .sm-puzzle-menu ul li.${ITEM_CLASS} { display: none; }
      html.touchscreen-layout .sm-puzzle-menu ul.second-page li.${ITEM_CLASS} { display: list-item; }
      /* The gear stands where the site's own icons do (they are 1.25em wide, with half-em margins). */
      li.${ITEM_CLASS} .dksm-gear { display: inline-block; width: 1.25em; text-align: center; font-weight: normal; }
      html.touchscreen-layout .sm-puzzle-menu li.${ITEM_CLASS} .dksm-gear { margin: 0 .5em; }
      #puzzleMenu li.${ITEM_CLASS} .dksm-gear { margin-right: 1em; }
      /* Five items on the second page (Start Again, Hint, Preferences, DKS Scripts, Back); four if Hint is hidden. */
      html.touchscreen-layout .sm-puzzle-menu ul.second-page li { height: 20%; }
      html.touchscreen-layout.dksm-hide-hint .sm-puzzle-menu ul.second-page li { height: 25%; }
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
        width: min(360px, 92vw); max-height: 86vh; overflow: hidden; display: flex; flex-direction: column; }
      html.dark-mode #${PANEL_ID} { color-scheme: dark; scrollbar-color: #5a6375 #212632; }
      #${PANEL_ID} .dksm-head[tabindex] { border-radius: 6px; }
      #${PANEL_ID} .dksm-head:focus-visible { outline: 3px solid #5b8def; outline-offset: 1px; }
      #${PANEL_ID} .dksm-script { border-top: 1px solid rgba(128,128,128,.3); padding: 8px 0; }
      #${PANEL_ID} .dksm-head { display: flex; align-items: center; gap: 8px; }
      #${PANEL_ID} .dksm-name { flex: 1; font-weight: 600; }
      #${PANEL_ID} .dksm-ver { font-weight: 400; opacity: .65; font-size: 13px; white-space: nowrap; }
      #${PANEL_ID} .dksm-chev { width: 22px; flex: none; text-align: center; font-size: 28px; line-height: 20px; font-weight: 400; opacity: .75; transition: transform .15s; }
      #${PANEL_ID} .dksm-chev.dksm-open { transform: rotate(90deg); }
      #${PANEL_ID} .dksm-expandable .dksm-name, #${PANEL_ID} .dksm-expandable .dksm-ver, #${PANEL_ID} .dksm-expandable .dksm-chev { cursor: pointer; }
      #${PANEL_ID} .dksm-missing .dksm-name { font-weight: 400; opacity: .6; }
      #${PANEL_ID} .dksm-subs { padding: 4px 0 0 26px; }
      #${PANEL_ID} .dksm-subs.dksm-off { opacity: .5; }
      #${PANEL_ID} label.dksm-row { display: flex; align-items: center; gap: 8px; padding: 4px 0; cursor: pointer; }
      #${PANEL_ID} input[type=checkbox] { width: 18px; height: 18px; margin: 0; flex: none; accent-color: #227832; }
      #${PANEL_ID} a { color: #1e88e5; }
      /* Top (title, notes, view buttons) and bottom (Export, Import, Done) stay put; only the list scrolls. */
      #${PANEL_ID} .dksm-top, #${PANEL_ID} .dksm-bottom { flex: none; }
      #${PANEL_ID} .dksm-list { flex: 1 1 auto; min-height: 60px; overflow-y: auto; overscroll-behavior: contain; margin: 0 -16px; padding: 0 16px; }
      #${PANEL_ID} .dksm-bottom { border-top: 1px solid rgba(128,128,128,.3); }
      #${PANEL_ID} .dksm-disclaimer { font-size: 13px; line-height: 1.45; margin: 0 0 6px; font-weight: 500; }
      #${PANEL_ID} .dksm-support { font-size: 13px; line-height: 1.45; opacity: .85; margin: 0 0 10px; }
      #${PANEL_ID} .dksm-buttons { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
      #${PANEL_ID} button { padding: 4px 12px; cursor: pointer; }
      #${PANEL_ID} .dksm-status { font-size: 13px; margin-top: 8px; min-height: 1em; }
      #${PANEL_ID} .dksm-main { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: baseline; column-gap: 8px; }
      #${PANEL_ID} .dksm-main .dksm-name { flex: 1 1 auto; }
      #${PANEL_ID} .dksm-meta { display: flex; align-items: baseline; gap: 8px; white-space: nowrap; }
      #${PANEL_ID} .dksm-tabs { padding: 6px 0 0 26px; }
      #${PANEL_ID} .dksm-tabbar { display: flex; gap: 4px; border-bottom: 1px solid rgba(128,128,128,.35); margin-bottom: 6px; }
      #${PANEL_ID} .dksm-tabbar button.dksm-tab { border: 1px solid transparent; border-bottom: none; border-radius: 4px 4px 0 0; padding: 3px 10px; font-size: 13px; opacity: .7; margin-bottom: -1px; }
      #${PANEL_ID} .dksm-tabbar button.dksm-tab-on { opacity: 1; font-weight: 600; border-color: rgba(128,128,128,.35); background: inherit; }
      html:not(.dark-mode) #${PANEL_ID} .dksm-tabbar button.dksm-tab-on { background: #fff; }
      html.dark-mode #${PANEL_ID} .dksm-tabbar button.dksm-tab-on { background: #212632; }
      #${PANEL_ID} .dksm-tabs .dksm-subs, #${PANEL_ID} .dksm-tabs .dksm-help { padding-left: 0; }
      #${PANEL_ID} .dksm-tabnote { margin: 2px 0 4px; font-size: 13px; opacity: .8; }
      #${PANEL_ID} .dksm-howto .dksm-about { font-weight: 500; }
      #${PANEL_ID} .dksm-howto .dksm-subhead { margin: 6px 0 2px; font-weight: 600; }
      #${PANEL_ID} .dksm-howto dl { margin: 0; }
      #${PANEL_ID} .dksm-howto dt { font-weight: 500; margin-top: 4px; }
      #${PANEL_ID} .dksm-howto dd { margin: 0 0 2px 12px; }
      /* A desktop browser: up to 80% of the screen width (wide enough to read the instructions comfortably). */
      @media (min-width: 700px) { html:not(.touchscreen-layout) #${PANEL_ID} { width: min(80vw, 900px); } }
      /* Touchscreen: phones as before (360px, or 92% if smaller); tablets get 80% of the width, up to 720px. */
      html.touchscreen-layout #${PANEL_ID} { width: min(92vw, max(360px, 80vw), 720px); }
      #${PANEL_ID} .dksm-nobox { width: 18px; flex: none; }
      #${PANEL_ID} a.dksm-update { font-size: 13px; white-space: nowrap; }
      #${PANEL_ID} .dksm-viewwrap { margin: 0 0 8px; }
      #${PANEL_ID} .dksm-view, #${PANEL_ID} .dksm-acks { display: flex; flex-wrap: wrap; gap: 6px; }
      #${PANEL_ID} .dksm-acks { margin-top: 6px; }
      #${PANEL_ID} .dksm-forget-btn { padding: 2px 8px; font-size: 13px; margin-left: 4px; }
      #${PANEL_ID} .dksm-view button, #${PANEL_ID} .dksm-acks button { position: relative; padding: 3px 10px; font-size: 13px; }
      #${PANEL_ID} .dksm-dot { position: absolute; top: -4px; right: -4px; width: 10px; height: 10px; border-radius: 50%; background: #d32f2f; box-shadow: 0 0 0 2px #fff; }
      html.dark-mode #${PANEL_ID} .dksm-dot { box-shadow: 0 0 0 2px #212632; }
      #${PANEL_ID} .dksm-name.dksm-new, #${PANEL_ID} a.dksm-update.dksm-new { color: #d32f2f; }
      html.dark-mode #${PANEL_ID} .dksm-name.dksm-new, html.dark-mode #${PANEL_ID} a.dksm-update.dksm-new { color: #ff6b6b; }
      #${PANEL_ID} .dksm-help { font-size: 13px; line-height: 1.45; padding: 4px 0 0 26px; }
      #${PANEL_ID} .dksm-help p { margin: 0 0 6px; }
      #${PANEL_ID} .dksm-help ul { margin: 0 0 6px; padding-left: 18px; }
      #${PANEL_ID} .dksm-status button.dksm-reload { padding: 2px 12px; margin-left: 4px; }
      #${PANEL_ID} .dksm-away { font-size: 13px; line-height: 1.45; margin: 0 0 10px; font-style: italic; opacity: .85; }
    `;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);
  }

  // ---- menu items in the site's own menus ----
  function menuItem(extraClass) {
    const li = document.createElement('li');
    li.className = ITEM_CLASS + (extraClass ? ' ' + extraClass : '');
    li.setAttribute('role', 'button');
    // The site's menu rows are an icon then a label; a gear character needs no icon font.
    const icon = document.createElement('b');
    icon.className = 'dksm-gear';
    icon.textContent = '⚙';
    const span = document.createElement('span');
    span.textContent = 'DKS Scripts';
    li.appendChild(icon);
    li.appendChild(span);
    li.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); openPanel(); });
    return li;
  }

  // Put "DKS Scripts" in the site's menus, on every layout.
  function addMenuItems() {
    // Phone menu (touchscreen layouts): after Preferences, before Back.
    const smallList = document.querySelector('#puzzleSmallMenu ul');
    if (smallList && !smallList.querySelector('.' + ITEM_CLASS)) {
      const back = smallList.querySelector('li.sm-menu-back');
      smallList.insertBefore(menuItem(), back || null);
    }
    // Desktop puzzle menu (side bar): at the end.
    const sideList = document.querySelector('#puzzleMenu ul');
    if (sideList && !sideList.querySelector('.' + ITEM_CLASS)) sideList.appendChild(menuItem());
    // Main site menu (Daily Puzzles, Preferences, Rules...): right after Preferences, as plain text like its items.
    const navList = document.querySelector('#nav ul');
    if (navList && !navList.querySelector('.' + ITEM_CLASS)) {
      const li = document.createElement('li');
      li.className = ITEM_CLASS + ' dksm-nav-item';
      li.setAttribute('role', 'button');
      li.appendChild(el('span', null, 'DKS Scripts'));
      li.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); openPanel(); });
      const prefs = Array.from(navList.children).find((x) => /preferences\.display/.test(x.getAttribute('onclick') || ''));
      navList.insertBefore(li, prefs ? prefs.nextSibling : null);
    }
  }

  // ---- the panel ----
  let expanded = {};
  let status = '';
  let reloadPrompt = false;

  // ---- what the list shows, and what's new ----
  // view: whether scripts not installed, and Update links, are shown (both by default). ack: the catalog and
  // the update versions already acknowledged; anything newer is new: red text, and a red dot on its button.
  const VIEW_KEY = 'dksm.view';
  const ACK_KEY = 'dksm.ack';
  const view = Object.assign({ missing: true, updates: true }, load(VIEW_KEY));
  const ack = load(ACK_KEY);
  if (!Array.isArray(ack.catalog)) { ack.catalog = CATALOG.map((c) => c.id); save(ACK_KEY, ack); } // first run: nothing is new yet
  if (!ack.updates || typeof ack.updates !== 'object') ack.updates = {};
  // True for a script you haven't installed or seen offered before, and the update on offer for a script.
  const isNewScript = (entry) => !installed[entry.id] && ack.catalog.indexOf(entry.id) === -1;
  const updateFor = (id, version) => (isNewer(latest[id], version) ? latest[id] : null);
  const isNewUpdate = (id, version) => { const u = updateFor(id, version); return !!u && isNewer(u, ack.updates[id] || '0'); };

  // Make one element with a class and text (text only: nothing is read as HTML).
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  // The Green signs row, just under Settings: its switch turns every script's signs on or off.
  function renderSigns(panel) {
    const wrap = el('div', 'dksm-script dksm-expandable');
    wrap.dataset.switch = 'signs'; // not a script: the panel's lists and tests leave it out
    const head = el('div', 'dksm-head');
    const open = !!expanded.signs;
    const name = el('span', 'dksm-name', 'Green signs');
    const chev = el('span', 'dksm-chev' + (open ? ' dksm-open' : ''), '\u203a');
    chev.setAttribute('aria-hidden', 'true');
    const toggle = () => { expanded.signs = !open; renderPanel(); };
    rowKeys(head, 'signs', toggle);
    for (const part of [name, chev]) part.addEventListener('click', toggle);
    head.appendChild(checkbox(signsOn(), (v) => { save(SIGNS_KEY, { on: v }); applySigns(v); }, 'enabled', 'c:signs:enabled'));
    head.appendChild(nameLine(name, [el('span', 'dksm-ver', 'every script')]));
    head.appendChild(chev);
    wrap.appendChild(head);
    if (open) wrap.appendChild(tabs('signs', () => {
      const box = el('div', 'dksm-subs');
      box.appendChild(el('p', 'dksm-tabnote', 'The switch turns every script\u2019s green signs on or off, on this browser.'));
      return box;
    }, null));
    panel.appendChild(wrap);
  }

  // An on/off switch.
  function checkbox(checked, onChange, key, fk) {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = !!checked;
    if (key) box.dataset.key = key;
    if (fk) box.dataset.fk = fk;
    box.addEventListener('change', () => onChange(box.checked));
    return box;
  }

  // One script's row: its name, version, switch, Install or Update link, and its tabs when opened.
  function renderScript(panel, entry) {
    const info = installed[entry.id];
    if (!info && !view.missing) return;
    const wrap = el('div', 'dksm-script dksm-expandable' + (info ? '' : ' dksm-missing'));
    wrap.dataset.script = entry.id;
    const head = el('div', 'dksm-head');
    const open = !!expanded[entry.id];
    const name = el('span', 'dksm-name' + (isNewScript(entry) ? ' dksm-new' : ''), (info && info.name) || entry.name);
    const chev = el('span', 'dksm-chev' + (open ? ' dksm-open' : ''), '›');
    chev.setAttribute('aria-hidden', 'true');
    const toggle = () => { expanded[entry.id] = !open; renderPanel(); };
    rowKeys(head, entry.id, toggle);
    if (!info) {
      // Not installed: open it to read what it does before installing.
      head.appendChild(el('span', 'dksm-nobox'));
      for (const part of [name, chev]) part.addEventListener('click', toggle);
      head.appendChild(nameLine(name, [entry.url ? installLink('Install', entry.url) : el('span', null, 'Not installed')]));
      head.appendChild(chev);
      wrap.appendChild(head);
      if (open) {
        wrap.appendChild(tabs(entry.id, () => {
          const box = el('div', 'dksm-subs');
          box.appendChild(el('p', 'dksm-tabnote', entry.url ? 'Not installed yet. Install opens Tampermonkey\'s install page; then reload to use it.' : 'Not installed yet.'));
          return box;
        }, null));
      }
      panel.appendChild(wrap);
      return;
    }
    const master = info.settings.find((s) => s.key === 'enabled');
    const subs = info.settings.filter((s) => s.key !== 'enabled');
    const on = !master || info.values.enabled !== false;
    if (master) head.appendChild(checkbox(on, (v) => setValues(info.id, { enabled: v }), 'enabled', 'c:' + info.id + ':enabled'));
    else head.appendChild(el('span', 'dksm-nobox'));
    // Name, then (version) and any Update link, then a large chevron at the end of the line that turns down when open.
    const ver = el('span', 'dksm-ver', info.version ? '(' + info.version + ')' : '');
    for (const part of [name, ver, chev]) part.addEventListener('click', toggle);
    const upd = entry.url && view.updates && updateFor(entry.id, info.version);
    head.appendChild(nameLine(name, [ver].concat(upd ? [installLink('Update to ' + upd, freshUrl(entry), 'dksm-update' + (isNewUpdate(entry.id, info.version) ? ' dksm-new' : ''))] : [])));
    head.appendChild(chev);
    wrap.appendChild(head);
    if (open) {
      wrap.appendChild(tabs(info.id, () => {
        const box = el('div', 'dksm-subs' + (on ? '' : ' dksm-off'));
        if (!subs.length) box.appendChild(el('p', 'dksm-tabnote', 'No other settings: the switch turns it on or off.'));
        if (!live.has(info.id) && info.id !== SELF.id) {
          // Listed from the last puzzle, not running here: if it was uninstalled since, take it off the list.
          const gone = el('p', 'dksm-tabnote dksm-forget', 'Not running on this page. Uninstalled it? ');
          const b = el('button', 'dksm-forget-btn', 'Remove from list');
          b.type = 'button';
          b.addEventListener('click', () => { forget(info.id); delete expanded[info.id]; renderPanel(); });
          gone.appendChild(b);
          box.appendChild(gone);
        }
        for (const s of subs) {
          const row = el('label', 'dksm-row');
          row.appendChild(checkbox(info.values[s.key], (v) => setValues(info.id, { [s.key]: v }), s.key, 'c:' + info.id + ':' + s.key));
          row.appendChild(document.createTextNode(s.label));
          box.appendChild(row);
        }
        return box;
      }, subs));
    }
    panel.appendChild(wrap);
  }

  // A script's row takes the keyboard: up and down arrows move through the rows, Space switches the script on or off,
  // right and left arrows (or Enter) open and close its row.
  function rowKeys(head, id, toggle) {
    head.tabIndex = 0;
    head.dataset.fk = 'h:' + id;
    head.__dksmToggle = toggle;
  }
  // Which element had the keyboard, so it gets it back after the panel is drawn again.
  const focusKeyOf = (panel) => { const a = document.activeElement; return a && panel.contains(a) && a.dataset ? a.dataset.fk || '' : ''; };
  // The panel's own keys, for the / list.
  const PANEL_KEYS = [['Up, Down', 'Move through the scripts'], ['Space', 'Switch a script on or off'], ['Right, Left or Enter', 'Open or close a script\'s row; change tab'],
    ['Tab', 'Go round the buttons'], ['H or S, U', 'Hide or show scripts not installed, updates'], ['E, I', 'Export, import'], ['Esc', 'Close']];
  function panelArrows(panel, e) {
    const a = document.activeElement;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const items = [...panel.querySelectorAll('.dksm-list .dksm-head[tabindex], .dksm-list .dksm-tabbar .dksm-tab-on, .dksm-list .dksm-subs input[type=checkbox]')];
      if (!items.length) return true;
      let i = items.indexOf(a);
      if (i < 0) { const head = a && a.closest && a.closest('.dksm-head'); i = head ? items.indexOf(head) : -1; }
      const next = items[i < 0 ? 0 : Math.max(0, Math.min(items.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
      next.focus();
      next.scrollIntoView({ block: 'nearest' });
      return true;
    }
    const head = a && a.closest && a.closest('.dksm-head[tabindex]');
    if (head && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      const open = !!head.querySelector('.dksm-chev.dksm-open');
      if ((e.key === 'ArrowRight') !== open && head.__dksmToggle) head.__dksmToggle();
      return true;
    }
    if (a && a.classList && a.classList.contains('dksm-tab') && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      const other = [...a.parentNode.querySelectorAll('.dksm-tab')].find((b) => b !== a);
      if (other) { const fk = other.dataset.fk; other.click(); const again = panel.querySelector('[data-fk="' + fk + '"]'); if (again) again.focus(); }
      return true;
    }
    return false;
  }
  function panelKey(panel, e, typing) {
    if (typing) return false;
    const a = document.activeElement;
    const head = a && a.classList && a.classList.contains('dksm-head') ? a : null;
    if (!head) return false;
    if (e.key === 'Enter') { if (head.__dksmToggle) head.__dksmToggle(); return true; }
    if (e.key === ' ') { const box = head.querySelector('input[type=checkbox]'); if (box) box.click(); return true; }
    return false;
  }

  // An open row: Info (settings, or for Settings itself how installing works) and Instructions tabs.
  const tabOf = {}; // id -> 'info' or 'howto'
  // The Info and Instructions tabs of an opened row.
  function tabs(id, infoBody, subs) {
    const box = el('div', 'dksm-tabs');
    const bar = el('div', 'dksm-tabbar');
    bar.setAttribute('role', 'tablist');
    const current = tabOf[id] || 'info';
    for (const [key, label] of [['info', 'Info'], ['howto', 'Instructions']]) {
      const b = el('button', 'dksm-tab' + (current === key ? ' dksm-tab-on' : ''), label);
      b.type = 'button';
      b.dataset.tab = key;
      b.dataset.fk = 't:' + id + ':' + key;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(current === key));
      b.addEventListener('click', () => { tabOf[id] = key; renderPanel(); });
      bar.appendChild(b);
    }
    box.appendChild(bar);
    box.appendChild(current === 'info' ? infoBody() : instructions(id, subs));
    return box;
  }
  // A script's Instructions tab, from DOCS.
  function instructions(id, subs) {
    const doc = DOCS[id];
    const body = el('div', 'dksm-help dksm-howto');
    if (!doc) { body.appendChild(el('p', null, 'No instructions yet.')); return body; }
    body.appendChild(el('p', 'dksm-about', doc.about));
    if (doc.howto && doc.howto.length) {
      const ul = el('ul');
      doc.howto.forEach((t) => ul.appendChild(el('li', null, t)));
      body.appendChild(ul);
    }
    // Each setting: its label (as the installed script gives it, if it does), then what it does.
    const keys = Object.keys(doc.subs || {});
    if (keys.length) {
      body.appendChild(el('p', 'dksm-subhead', 'Settings'));
      const dl = el('dl');
      for (const k of keys) {
        const s = (subs || []).find((x) => x.key === k);
        dl.appendChild(el('dt', null, s ? s.label : doc.subs[k][0]));
        dl.appendChild(el('dd', null, doc.subs[k][1]));
      }
      body.appendChild(dl);
    }
    return body;
  }

  // The name, then its version and links. They share the name's line when they fit; otherwise they move,
  // together, to the line below the name rather than squeezing it.
  function nameLine(name, extras) {
    const line = el('span', 'dksm-main');
    const meta = el('span', 'dksm-meta');
    extras.forEach((x) => meta.appendChild(x));
    line.appendChild(name);
    line.appendChild(meta);
    return line;
  }

  // The first row: Settings itself, with how it all works when opened.
  function renderSelf(panel) {
    const wrap = el('div', 'dksm-script dksm-self dksm-expandable');
    wrap.dataset.script = SELF.id;
    const head = el('div', 'dksm-head');
    const version = ownVersion();
    const name = el('span', 'dksm-name', SELF.name);
    const ver = el('span', 'dksm-ver', version ? '(' + version + ')' : '');
    const chev = el('span', 'dksm-chev' + (expanded[SELF.id] ? ' dksm-open' : ''), '›');
    chev.setAttribute('aria-hidden', 'true');
    const toggle = () => { expanded[SELF.id] = !expanded[SELF.id]; renderPanel(); };
    rowKeys(head, SELF.id, toggle);
    for (const part of [name, ver, chev]) part.addEventListener('click', toggle);
    // No switch: this script is the panel itself.
    head.appendChild(el('span', 'dksm-nobox'));
    // Settings' own update shows even with updates hidden: this panel is what tells you about the rest.
    const upd = updateFor(SELF.id, version);
    head.appendChild(nameLine(name, [ver].concat(upd ? [installLink('Update to ' + upd, freshUrl(SELF), 'dksm-update' + (isNewUpdate(SELF.id, version) ? ' dksm-new' : ''))] : [])));
    head.appendChild(chev);
    wrap.appendChild(head);
    if (expanded[SELF.id]) wrap.appendChild(tabs(SELF.id, installHelp, null));
    panel.appendChild(wrap);
  }

  // Settings' Info tab: how installing works.
  function installHelp() {
    const help = el('div', 'dksm-help');
    const p = (text) => help.appendChild(el('p', null, text));
    p('Settings is the only script you install in Tampermonkey yourself. Install the others with their Install links below: each opens Tampermonkey\'s install page, then reload this page to see it here.');
    p('When a newer version of a script is out, an Update link shows next to it. Tampermonkey also checks for updates by itself, about once a day.');
    p('Use at your own risk: DKS Scripts are free, unofficial userscripts, given as they are, with no warranty. Like any Tampermonkey script, they run inside the site with full access to its pages, so install them only from these links, and read the code first if you can (Tampermonkey shows it before you install, and in its Dashboard). The scripts take or send no personal data. Everything stays in your browser unless you export your settings; Settings only reads each script\'s version from its install link.');
    p('Set-up, once per browser:');
    const ul = el('ul');
    [
      'Install the Tampermonkey extension in your browser.',
      'Chrome or Edge on Laptop/Desktop: open the browser\'s Extensions page, then Tampermonkey\'s Details, and turn on "Allow User Scripts". (Older versions: turn on Developer mode on the Extensions page instead.)',
      'Android: use Firefox, which can add Tampermonkey from its Add-ons menu.',
      'Then open the Settings install link once, choose Install in Tampermonkey, and reload Daily Killer Sudoku.',
    ].forEach((t) => ul.appendChild(el('li', null, t)));
    help.appendChild(ul);
    if (HELP_URL) {
      const a = el('a', null, 'Full instructions on GitHub');
      a.href = HELP_URL;
      a.target = '_blank';
      a.rel = 'noopener';
      help.appendChild(a);
    }
    return help;
  }

  // The owner's note, shown at the top of the panel, with links that open in a new tab.
  const PATREON_URL = 'https://www.dailykillersudoku.com/patron';
  const YOUTUBE_URL = 'https://www.youtube.com/@KillerFundoku';
  // The note at the bottom of the panel, with its links.
  function supportNote() {
    const p = el('p', 'dksm-support');
    const link = (text, href) => {
      const a = el('a', null, text);
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener';
      return a;
    };
    p.append(
      'If you appreciate these scripts please consider subscribing to the ',
      link('Daily Killer Sudoku Patreon', PATREON_URL),
      ', or if you have already subscribed, or are not able to do so, you could also subscribe to my YouTube channel ',
      link('@KillerFundoku', YOUTUBE_URL),
      ' to watch my new Killer Sudoku based videos and playlists.',
    );
    return p;
  }

  // Buttons above the list: show or hide scripts not installed, and Update links. A red dot on a button means
  // something new there; Acknowledge clears it (and the red text) until the next new script or version.
  function viewBar(entries) {
    const bar = el('div', 'dksm-view');
    const missing = entries.filter((e) => !installed[e.id]);
    const ups = [SELF].concat(entries).filter((e) => installed[e.id] || e === SELF)
      .map((e) => ({ id: e.id, version: e === SELF ? ownVersion() : installed[e.id].version }))
      .filter((u) => (u.id === SELF.id || CATALOG.some((c) => c.id === u.id && c.url)) && updateFor(u.id, u.version));
    const newScripts = missing.filter(isNewScript);
    const newUps = ups.filter((u) => isNewUpdate(u.id, u.version));
    const toggle = (cls, label, count, key, dot) => {
      const text = (view[key] ? 'Hide ' : 'Show ') + label + ' (' + count + ')';
      const b = keyLabel(el('button', 'dksm-toggle ' + cls + (view[key] ? ' dksm-shown' : '')), text, key === 'updates' ? 'u' : text[0]);
      b.type = 'button';
      b.dataset.fk = 'view-' + key;
      b.setAttribute('aria-pressed', view[key] ? 'true' : 'false');
      if (dot) { const d = el('span', 'dksm-dot'); d.title = 'New since you last acknowledged'; b.appendChild(d); }
      b.addEventListener('click', () => { view[key] = !view[key]; save(VIEW_KEY, view); renderPanel(); });
      return b;
    };
    bar.appendChild(toggle('dksm-toggle-missing', 'not installed', missing.length, 'missing', newScripts.length > 0));
    bar.appendChild(toggle('dksm-toggle-updates', 'updates', ups.length, 'updates', newUps.length > 0));
    const acks = el('div', 'dksm-acks');
    if (newScripts.length) {
      const a = el('button', 'dksm-ack-scripts', 'Acknowledge new scripts');
      a.type = 'button';
      a.addEventListener('click', () => { ack.catalog = Array.from(new Set(ack.catalog.concat(CATALOG.map((c) => c.id)))); save(ACK_KEY, ack); renderPanel(); });
      acks.appendChild(a);
    }
    if (newUps.length) {
      const a = el('button', 'dksm-ack-updates', 'Acknowledge updates');
      a.type = 'button';
      a.addEventListener('click', () => { for (const u of ups) ack.updates[u.id] = updateFor(u.id, u.version); save(ACK_KEY, ack); renderPanel(); });
      acks.appendChild(a);
    }
    const wrap = el('div', 'dksm-viewwrap');
    wrap.appendChild(bar);
    if (acks.childNodes.length) wrap.appendChild(acks);
    return wrap;
  }

  // While a finger or mouse button is held on the list (dragging its scroll bar, or a touch scroll), a redraw would
  // drop the drag, so it waits until the hold ends (or 10 s at most).
  let listHeldAt = 0;
  let redrawWaiting = false;
  function holdList() { listHeldAt = Date.now(); }
  function releaseList() {
    if (!listHeldAt) return;
    listHeldAt = 0;
    if (redrawWaiting) { redrawWaiting = false; renderPanel(); }
  }
  ['mouseup', 'pointerup', 'pointercancel', 'touchend', 'touchcancel'].forEach((t) => window.addEventListener(t, releaseList, true));
  window.addEventListener('blur', (e) => { if (e.target === window) releaseList(); }); // the window itself, not a button in it

  // Draw the panel again from what the scripts announced.
  function renderPanel() {
    const panel = document.getElementById(PANEL_ID);
    if (!panel) return;
    if (listHeldAt && Date.now() - listHeldAt < 10000) { redrawWaiting = true; return; }
    listHeldAt = 0;
    redrawWaiting = false;
    const oldList = panel.querySelector('.dksm-list');
    const scrolled = oldList ? oldList.scrollTop : 0;
    const fk = focusKeyOf(panel);
    panel.textContent = '';
    const top = el('div', 'dksm-top');
    top.appendChild(el('h3', 'dksm-pop-title', 'DKS Scripts'));
    const x = el('button', 'dksm-pop-x dksm-close', '\u2715');
    x.type = 'button';
    x.dataset.fk = 'close';
    x.setAttribute('aria-label', 'Close');
    x.addEventListener('click', closePanel);
    top.appendChild(x);
    top.appendChild(el('p', 'dksm-disclaimer', 'DKS Scripts are unofficial and not associated with Daily Killer Sudoku, other than as a Patron, admirer and solver!'));
    top.appendChild(supportNote());
    if (Object.keys(installed).some((id) => !live.has(id))) {
      // Older script versions that only run on puzzles: shown from the last puzzle page.
      top.appendChild(el('p', 'dksm-away', 'Some scripts here need updating to show on this page: they are shown as seen on your last puzzle, and changes to them apply when you next open a puzzle.'));
    }
    const known = new Set(CATALOG.map((c) => c.id));
    const entries = CATALOG.concat(Object.values(installed).filter((i) => !known.has(i.id)).map((i) => ({ id: i.id, name: i.name })));
    top.appendChild(viewBar(entries));
    panel.appendChild(top);
    const list = el('div', 'dksm-list');
    panel.appendChild(list);
    renderSelf(list);
    renderSigns(list);
    for (const entry of entries) renderScript(list, entry);
    ['mousedown', 'pointerdown', 'touchstart'].forEach((t) => list.addEventListener(t, holdList, { passive: true }));
    const bottom = el('div', 'dksm-bottom');
    panel.appendChild(bottom);

    const buttons = el('div', 'dksm-buttons');
    const exp = keyLabel(el('button', 'dksm-export'), 'Export', 'e');
    exp.type = 'button';
    exp.dataset.fk = 'export';
    exp.addEventListener('click', exportSettings);
    const imp = keyLabel(el('button', 'dksm-import'), 'Import', 'i');
    imp.type = 'button';
    imp.dataset.fk = 'import';
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = '.json,application/json';
    file.style.display = 'none';
    file.addEventListener('change', () => { if (file.files && file.files[0]) importFile(file.files[0]); });
    imp.addEventListener('click', () => file.click());
    buttons.appendChild(exp);
    buttons.appendChild(imp);
    buttons.appendChild(file);
    bottom.appendChild(buttons);
    const st = el('div', 'dksm-status', status);
    if (reloadPrompt) {
      st.textContent = 'Reload to show install status? ';
      const ok = el('button', 'dksm-reload', 'OK');
      ok.type = 'button';
      ok.addEventListener('click', () => { save(REOPEN_KEY, Date.now()); location.reload(); });
      st.appendChild(ok);
    }
    bottom.appendChild(st);
    // Back to where the list was, once the bottom bar is in: set before it, the list is still taller, and a list
    // scrolled to the end would be pulled up by the bar's height.
    list.scrollTop = scrolled;
    if (fk) { const again = panel.querySelector('[data-fk="' + fk + '"]'); if (again) { try { again.focus({ preventScroll: true }); } catch (e) { /* ignore */ } } }
  }

  // Open the panel, ask every script to announce itself, and check for updates.
  // While the panel is open on a puzzle page the puzzle's timer is paused, and it starts again on close (only when
  // the panel paused it).
  let pausedByPanel = false;
  function pauseTimer() {
    try {
      const p = W.DKS && W.DKS.puzzle;
      const tm = p && p._timer;
      if (!p || !tm || typeof p.toggleTimer !== 'function' || !tm._isRunning || p.hasBeenSolved) return;
      p.toggleTimer();
      pausedByPanel = !tm._isRunning;
    } catch (e) { /* the timer keeps going */ }
  }
  function resumeTimer() {
    if (!pausedByPanel) return;
    pausedByPanel = false;
    try {
      const p = W.DKS && W.DKS.puzzle;
      if (p && p._timer && !p._timer._isRunning && typeof p.toggleTimer === 'function') p.toggleTimer();
    } catch (e) { /* ignore */ }
  }
  function openPanel() {
    installStyle();
    if (ON_PUZZLE) pauseTimer();
    let panel = document.getElementById(PANEL_ID);
    if (!panel) {
      panel = document.createElement('div');
      panel.id = PANEL_ID;
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-label', 'DKS Scripts settings');
      panel.className = 'dksm-pop';
      // Keep taps inside the panel from reaching the site's "tap outside the puzzle" handlers.
      ['mousedown', 'touchstart'].forEach((t) => panel.addEventListener(t, (e) => e.stopPropagation()));
      kbdPop(panel, { close: closePanel, name: 'DKS Scripts settings', keys: PANEL_KEYS, arrows: (e) => panelArrows(panel, e), onKey: (e, typing) => panelKey(panel, e, typing) });
      document.body.appendChild(panel);
      popTitleFont();
      var fresh = true;
    }
    status = '';
    reloadPrompt = false;
    readBus();
    renderPanel();
    hello(); // refresh: scripts answer with their current settings
    checkUpdates();
    if (fresh) popFocus(panel, panel.querySelector('.dksm-list .dksm-head[tabindex]'));
  }

  // Close the panel.
  function closePanel() {
    const panel = document.getElementById(PANEL_ID);
    if (panel) { popClosed(panel); panel.remove(); }
    resumeTimer();
  }

  // ---- export / import ----
  function exportSettings() {
    const scripts = {};
    for (const [id, info] of Object.entries(installed)) scripts[id] = info.values;
    scripts.signs = { enabled: signsOn() }; // the Green signs switch, which Settings keeps itself
    const data = { format: EXPORT_FORMAT, version: 1, exported: new Date().toISOString(), scripts };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'dks-scripts-settings.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    status = `Exported settings for ${Object.keys(scripts).length} script(s).`;
    renderPanel();
  }

  // Import a settings file: each script installed here gets its own settings; anything else is ignored.
  function importText(text) {
    let data = null;
    try { data = JSON.parse(text); } catch (e) { data = null; }
    if (!data || data.format !== EXPORT_FORMAT || !data.scripts || typeof data.scripts !== 'object') {
      status = 'That file is not a DKS Scripts settings export.';
      renderPanel();
      return;
    }
    let applied = 0;
    const skipped = [];
    for (const [id, values] of Object.entries(data.scripts)) {
      if (!values || typeof values !== 'object') continue;
      if (id === 'signs') { if (typeof values.enabled === 'boolean') { save(SIGNS_KEY, { on: values.enabled }); applySigns(values.enabled); } continue; }
      if (id === 'shortcuts' && 'signs' in values && !data.scripts.signs && values.signs === false) { save(SIGNS_KEY, { on: false }); applySigns(false); } // an export from before the switch moved here
      if (installed[id]) { setValues(id, values); applied += 1; } else skipped.push(id);
    }
    status = `Imported settings for ${applied} script(s).` + (skipped.length ? ` Not installed here: ${skipped.length}.` : '')
      + (Object.keys(data.scripts).some((id) => installed[id] && !live.has(id)) ? ' They apply when you next open a puzzle.' : '');
    renderPanel();
  }

  // Read the file you chose, then import it.
  function importFile(f) {
    const reader = new FileReader();
    reader.onload = () => importText(String(reader.result || ''));
    reader.onerror = () => { status = 'Could not read that file.'; renderPanel(); };
    reader.readAsText(f);
  }

  // ---- start ----
  if (typeof GM_registerMenuCommand === 'function') GM_registerMenuCommand('DKS Scripts settings', openPanel);
  installStyle();
  addMenuItems();
  readBus();
  hello();
  // On a puzzle page every installed script announces within moments; forget any that no longer do (uninstalled).
  if (ON_PUZZLE) {
    setTimeout(() => {
      for (const id of Object.keys(seen)) if (!live.has(id)) delete seen[id];
      rememberSeen((s) => { for (const id of Object.keys(s)) if (!live.has(id)) delete s[id]; });
    }, 6000);
  }
  // Back from the reload after an install: open the panel again, so the new script shows as installed.
  let reopenAt = 0;
  try { reopenAt = typeof GM_getValue === 'function' ? Number(GM_getValue(REOPEN_KEY, 0)) || 0 : 0; } catch (e) { reopenAt = 0; }
  if (reopenAt) {
    save(REOPEN_KEY, 0);
    if (Date.now() - reopenAt < 60000) setTimeout(openPanel, 300);
  }
  // ---- the ? key list (Laptop/Desktop puzzle pages; Clark, Dec 27) ----
  // Hold ? (Shift+/) to peek at every key of the site and of the scripts switched on here; tap it to keep the
  // list open until Escape, ? or a click. Each script's keys show only while it, and the setting its keys
  // belong to, are on. [keys, what they do, the script's setting they need (none: always)].
  const KEY_LIST = [
    ['The site', '\u25a6', null, [['1\u20139', 'Enter a digit'], ['Arrows', 'Move the cursor'], ['Shift+arrows', 'Select touching cells'], ['Backspace', 'Undo'],
      ['C', 'Clear'], ['F', 'Fill pencil marks'], ['P', 'Promote a pencil mark'], ['Q / U', 'Question mark / underline']]],
    ['DKS Scripts', '\u2699', null, [['/', 'This list (I: the site\'s instructions)'], ['Alt+/', 'DKS Scripts settings'], ['Esc', 'One step back, everywhere']]],
    ['Shortcuts', '\u2328', 'shortcuts', [['R I B G', 'Select row, column, box, cage', 'selectUnits'], ['Shift+R I B G', 'Add to the selection', 'addUnits'],
      ['Space', 'Keep the cells and pick more', 'pickKeys'], ['W', 'Show every cell with this digit', 'showDigit'],
      ['Alt+1\u20139', 'Fade combinations with it', 'fadeKeys'], ['Shift+Alt+1\u20139', 'Fade combinations without it', 'fadeKeys'],
      ['.', 'Into Combinations (Enter fades, H, R)', 'panelKeys'], ['K or ,', 'Calculator', 'buttonKeys'],
      ['Shift+Backspace', 'Redo', 'redo'], ['T', 'Pause or start the timer', 'buttonKeys'], ['Alt+A', 'Start again', 'buttonKeys'],
      ['Alt+M', 'Puzzle Menu', 'buttonKeys'], ['Alt+,', 'Preferences', 'buttonKeys']]],
    ['Entry modes', '\u270e', 'entry-modes', [['A', 'Numbers', 'keyboard'], ['S', 'Corner marks', 'keyboard'], ['D', 'Colours', 'keyboard']]],
    ['Long-press menu', '\u2630', 'long-press-menu', [['L', 'Menu for the cursor cell (or right-click a cell)', 'rightClick']]],
    ['Cell notes', '\u2709', 'cell-notes', [['N', 'Notes: the selection\'s note, or a new one']]],
    ['Combination-aware Fill', '\u2713', 'combination-fill', [['F', 'In the Calculator: fill the selected cells from it'], ['F', 'In Combinations: fill the selected cells from the combinations not faded']]],
    ['Cage clues', '=', 'cage-clues', [['=', 'Write a clue in a cage with no sum (Greater-Than puzzles)'], ['Right / Left', 'In Combinations: open or fold a total']]],
    ['Peers and conflicts', '\u25ce', 'peers-conflicts', [['X', 'Remove the red notes; a last note becomes the value', 'zapKey']]],
    ['Snapshots', '\u2398', 'snapshots', [['Z', 'The list', 'keys'], ['Alt+N', 'Take a snapshot', 'keys'], ['Alt+Backspace', 'Roll back', 'keys']]],
    ['P-lock', '\u{1F512}\ufe0e', 'p-lock', [['Alt+P', 'Lock pencil marks or values']]],
    ['Advanced calculator', '\u2211', 'advanced-calculator', [['Shift+K', 'Open it']]],
    ['Magnify', '\u2315', 'magnify', [['M', 'Mag close-up', 'keyboard'], ['Ctrl+arrows', 'Move Mag a box', 'keyboard'], ['Ctrl+Shift+arrows', 'Move Mag one row or column', 'keyboard']]],
  ];
  const KEYS_ID = 'dksm-keys-list';
  // The groups to show: the site's, then each script that announced here and is on, with its switched-on keys.
  function keyGroups() {
    const out = [];
    for (const [name, icon, id, rows] of KEY_LIST) {
      let values = null;
      if (id) {
        const info = installed[id];
        if (!info || !live.has(id) || !info.values || info.values.enabled === false) continue;
        values = info.values;
      }
      const shown = rows.filter((r) => !r[2] || !values || values[r[2]] !== false);
      if (shown.length) out.push([name, icon, shown]);
    }
    return out;
  }
  function closeKeys() { const k = document.getElementById(KEYS_ID); if (k) k.remove(); }
  function showKeys() {
    closeKeys();
    const box = document.createElement('div');
    box.id = KEYS_ID;
    box.className = 'dksm-pop';
    const head = document.createElement('div');
    head.className = 'dksm-keys-head';
    const h = document.createElement('div');
    h.className = 'dksm-pop-title';
    h.textContent = 'Keys';
    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'dksm-pop-x';
    x.tabIndex = -1;
    x.title = 'Close (Esc)';
    x.textContent = '\u2715'; // a mousedown anywhere closes the list (installKeyList), the ✕ included
    const tip = document.createElement('span');
    tip.textContent = 'Hold / to peek \u00b7 tap / to keep it open \u00b7 Esc or / closes';
    head.append(h, tip);
    const cols = document.createElement('div');
    cols.className = 'dksm-keys-cols';
    // In a pop-up, its own keys come first.
    const groups = keyGroups();
    const top = newestPop();
    if (top) {
      try {
        const own = JSON.parse(top.getAttribute('data-dksm-keys') || 'null');
        if (own && own.rows && own.rows.length) groups.unshift([own.name || 'This window', '\u2605', own.rows]);
      } catch (e) { /* ignore */ }
    }
    for (const [name, icon, rows] of groups) {
      const g = document.createElement('div');
      g.className = 'dksm-keys-group';
      const t = document.createElement('h4');
      const ic = document.createElement('span');
      ic.className = 'dksm-keys-icon';
      ic.textContent = icon;
      t.append(ic, document.createTextNode(name));
      g.appendChild(t);
      for (const [k, what] of rows) {
        const r = document.createElement('div');
        r.className = 'dksm-keys-row';
        const kb = document.createElement('kbd');
        kb.textContent = k;
        const w = document.createElement('span');
        w.textContent = what;
        r.append(kb, w);
        g.appendChild(r);
      }
      cols.appendChild(g);
    }
    box.append(head, cols, x);
    box.addEventListener('mousedown', (e) => e.stopPropagation());
    document.body.appendChild(box);
    box.setAttribute('data-dksm-pop', String(Date.now() + 0.999)); // newest, so Esc closes it first
    popTitleFont();
    fitKeys();
  }
  // Fit the list to the window without a scrollbar: two columns at full size; if too tall, three columns when the
  // window is wide enough; then smaller text and icons, down to a size still easy to read; only then a scrollbar.
  // Worked out on each open, and again on a resize or zoom while it is open.
  const KEYS_FONT = 17, KEYS_MIN_FONT = 11;
  function fitKeys() {
    const box = document.getElementById(KEYS_ID);
    if (!box) return;
    const fits = () => box.scrollHeight <= box.clientHeight + 1;
    box.classList.remove('dksm-keys-3', 'dksm-keys-scroll'); // keeps dksm-pop
    box.style.fontSize = KEYS_FONT + 'px';
    if (fits()) return;
    if (window.innerWidth >= 900) {
      box.classList.add('dksm-keys-3');
      if (fits()) return;
    }
    for (let f = KEYS_FONT - 1; f >= KEYS_MIN_FONT; f -= 1) {
      box.style.fontSize = f + 'px';
      if (fits()) return;
    }
    box.classList.add('dksm-keys-scroll');
  }
  function installKeyList() {
    let downAt = 0;
    let pinned = false;
    // / with or without Shift; also the character ? on keyboards that have it on another key.
    const isSlash = (e) => e.key === '/' || e.key === '?' || e.code === 'Slash' || (e.keyCode || e.which) === 191;
    const shut = () => { const k = document.getElementById(KEYS_ID); if (k) popClosed(k); closeKeys(); pinned = false; downAt = 0; };
    window.addEventListener('keydown', (e) => {
      const open = !!document.getElementById(KEYS_ID);
      if (!isSlash(e) || e.ctrlKey || e.altKey || e.metaKey) {
        // While the list is open, other keys are held back from the grid and pop-ups behind it (Esc closes it, below).
        if (open && !/^(Shift|Control|Alt|Meta|Escape|CapsLock)$/.test(e.key)) {
          e.preventDefault();
          e.stopImmediatePropagation();
          // I: the site's own instructions above the grid (opened out of Shortcuts' "Intro & Shortcuts" fold).
          if ((e.key === 'i' || e.key === 'I') && !e.ctrlKey && !e.altKey && !e.metaKey && ![...document.querySelectorAll(POP_SEL)].some((x) => x.id !== KEYS_ID)) { shut(); showInstructions(); }
        }
        return;
      }
      if (isTyping(e.target)) return; // in a text box, / types
      e.preventDefault(); // also keeps Firefox's quick find shut
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (open && pinned) { shut(); return; }
      downAt = Date.now();
      showKeys();
    }, true);
    window.addEventListener('keyup', (e) => {
      if (!downAt || !isSlash(e)) return;
      const held = Date.now() - downAt;
      downAt = 0;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (held >= 400) shut(); else pinned = true; // a hold peeks; a tap keeps it open
    }, true);
    popEscape((top) => top.id === KEYS_ID, shut);
    document.addEventListener('mousedown', () => { if (document.getElementById(KEYS_ID)) shut(); }, true);
    window.addEventListener('resize', fitKeys);
    popKeepFocus();
  }
  function showInstructions() {
    const intro = document.querySelector('.intro-text');
    if (!intro) return;
    const fold = document.getElementById('dksm-intro-fold');
    if (fold && intro.classList.contains('dksm-intro-folded')) fold.click();
    try { (fold || intro).scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { /* ignore */ }
  }
  if (ON_PUZZLE) installKeyList();
  // Alt+/ opens and closes the DKS Scripts panel, on every page of the site; Esc closes it.
  window.addEventListener('keydown', (e) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || !(e.code === 'Slash' || e.key === '/' || e.key === '?' || (e.keyCode || e.which) === 191)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    if (document.getElementById(PANEL_ID)) closePanel(); else openPanel();
  }, true);
  popEscape((top) => top.id === PANEL_ID, closePanel);

  // The site may build its menus late; try again for a few seconds.
  let tries = 0;
  const wait = setInterval(() => {
    tries += 1;
    addMenuItems();
    if (tries > 20) clearInterval(wait);
  }, 250);
})();
