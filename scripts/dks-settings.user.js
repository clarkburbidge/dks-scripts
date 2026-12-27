// ==UserScript==
// @name         DKS Scripts: Settings
// @namespace    https://github.com/clarkburbidge/dks-scripts
// @version      0.5.40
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
//   'dksm.view' (the panel's list choices) and 'dksm.ack' (which new scripts and updates you have seen).
// - Files: Export saves a .json file of every script's settings to your device; Import reads only a file
//   you choose.
// - Keys: on a Laptop/Desktop puzzle page it listens for ? only (never while you type in a box), to show the
//   list of keys. No key is recorded or saved.
// - The page: the "DKS Scripts" menu items, the panel, the ? key list, and one style. It also uses the hidden #dksm-bus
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
  ];

  // What each script does and how to use it, for the Instructions tab (shown whether installed or not).
  // about: one or two sentences. howto: the steps. subs: [label, what it does] for each sub-setting, by its key
  // (the label as the script's own settings list gives it).
  // Keep these in step with the scripts: a change to a script updates its entry here.
  const DOCS = {
    settings: {
      about: 'One place for all the DKS Scripts: switch each on or off, change its settings, install and update the others, and move your settings to another browser.',
      howto: [
        'Open this panel from DKS Scripts in the main site menu (after Preferences) on any page, or in the puzzle menu (Touchscreen: More..., then DKS Scripts). On a puzzle the timer pauses while the panel is open, and starts again when you close it.',
        'The switch at the start of a row turns that script on or off. Tap a name to open its row: Info has its settings, Instructions explains it.',
        'Install and Update links open Tampermonkey\'s install page; then choose OK on "Reload to show install status?" and this panel opens again.',
        'On Laptop/Desktop, hold ? (Shift and /) on a puzzle to see every key: the site\'s, and those of each script that is on. Let go and it closes; tap ? instead to keep it open until Escape, ? again or a click. The list fits itself to the window: when you zoom in, it goes to three columns, then smaller text, and scrolls only in a very small window.',
        'Export saves every installed script\'s settings to a file; Import loads such a file, here or in another browser. Notes and snapshots are exported from their own scripts.',
        'The two buttons above the list show or hide the scripts not installed and the Update links; each choice is remembered. A red dot on a button, and a red name or Update link, mark something new since you last looked: Acknowledge new scripts or Acknowledge updates clears them.',
        'On a page where a script isn\'t running (off the puzzle, shown from your last puzzle), its Info tab asks "Not running on this page. Uninstalled it?": Remove from list takes it off the panel.',
        'The top of the panel (the buttons above the list) and the bottom (Export, Import, Done) stay in place; only the list of scripts scrolls.',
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
        'The Calculator turns green when F will use it: once you have left its Sum and Size boxes (press Enter or tap elsewhere), and on Laptop/Desktop once the board has the keyboard again.',
        'With nothing faded and no Calculator, Fill is the site\'s own. Undo works as usual.',
      ],
      subs: {
        calcReady: ['Outline the Calculator green when Fill will use it', 'A green outline around the Calculator once Fill will take its digits for the selected cells (after you leave its Sum and Size boxes). Switch it off to keep the Calculator plain; Fill works the same.'],
      },
    },
    'button-visibility': {
      about: 'Hide the play buttons you don\'t use, and switch off their keys, so they can\'t be pressed by mistake.',
      howto: [
        'Tick the buttons to hide on the Info tab.',
        'Hidden number-pad buttons keep their space, so the rest of the pad doesn\'t move.',
        'Notes that already have an underline or a question mark keep showing them.',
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
    'long-press-menu': {
      about: 'Touchscreen: long-press a cell for a menu to select or clear a row, column, box, cage, band or stack. On Laptop/Desktop, right-click a cell or press L for the same menu. Cell notes adds its Notes tab and Magnify its Mag tab, so they need this script for those, not Shortcuts.',
      howto: [
        'Long-press a cell. The menu opens beside it, with tabs: Select, Clear, and Notes and Mag when Cell notes and Magnify are installed.',
        'Select: Row, Column, Box, Cage, Band (the three rows of boxes) or Stack (the three columns of boxes) through that cell. The + above and below Row add the next row up or down, and the + either side of Column the next column; press again for more. The 8 + around Box add the box on that side. A + that would go off the grid is greyed out, and holding a button tints what it would add. The menu stays open so you can keep adding.',
        'Clear: pick Row, Column, Box, Cage, Band or Stack (of that cell), Selection or Grid, and the cells are tinted red; then Values, Pencil marks, Corner marks (with Corner marks), Colours (with Cell colours) or All (all of them) clears them, and one Undo brings them back.',
        'On Laptop/Desktop, right-click a cell (Ctrl and click on a Mac, or tap with two fingers on a trackpad) for the same menu, or press L for the cursor cell. Your selection stays as it was, and left-click and drag select as before. Hover over a button to see what it would add or clear.',
        '✕, a tap or click outside the menu or any key closes it. Two fingers on the grid still select cells as the site does, and never open the menu.',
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
      ],
      subs: {
        redo: ['Redo: Shift+Backspace; Touchscreen: Redo beside Undo', 'Shift+Backspace (Backspace is the site\'s Undo). Touchscreen: Redo at the right of the Undo row in the Menu tab. Laptop/Desktop: Redo in the Puzzle Menu.'],
        selectUnits: ['Select R row, I column, B box, G cage', 'R selects the current cell\'s row, I its column, B its box, G its cage (C stays the site\'s Clear). On Touchscreen, the Long-press menu script selects and clears with a long press on a cell.'],
        addUnits: ['Add to the selection: Shift+R/I/B/G', 'Shift+R, I, B or G adds the row, column, box or cage at the cursor to the cells already selected.'],
        showDigit: ['Double-tap a digit to show every cell with it', 'Double-click or double-tap a placed digit: cells with it placed get a dashed magenta ring, cells with it in their notes a dotted one. The rings go at the next tap or key.'],
        fadeKeys: ['Alt+1 to 9 fades combinations with that digit; Shift+Alt+digit those without', 'Alt plus any digit 1 to 9 fades every combination containing that digit; Shift+Alt plus the digit fades every one without it. It works on the Calculator when you are using it, otherwise on the Combinations panel. Touchscreen: the Calculator counts while its tab is open. Laptop/Desktop: once you type in it or click it, until you select other cells, and while Fill outlines it green. Each fade flashes a green "−9" or "!9" sign for a second, over the number pad when one is on screen, otherwise over the grid; taps go through it. Undo reverses it.'],
        buttonKeys: ['T pause timer, K Calculator, Alt+A Start Again', 'T pauses or starts the timer, K opens the Calculator, Alt+A starts again (the site still asks first).'],
        fadeTabs: ['Touchscreen: − and ! tabs in Combinations and the Calculator: the next digit fades combinations with it (−) or without it (!); hold to keep on', 'The − and ! tabs are in both the Combinations window and the Calculator window, and fade the combinations of the window you tap them in. Tap − and the next digit you tap on the number pad fades every combination containing it, instead of going into the cells; tap ! and it fades every one without it. Tap the tab again to turn it off. Hold the tab to keep it on (a lock shows) until you tap it again. While one is on, a green sign shows over the number pad, and each fade flashes "−9" or "!9".'],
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
        'The big P (or the big digit) is green in Value lock, the small one in Pencil lock. Each change flashes the button over the grid, half the grid\'s size, for a second before it fades; taps still go through it.',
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
      ],
      subs: {
        keys: ['Keys: Alt+N take a snapshot, Alt+Backspace roll back', 'Alt+N takes a snapshot; Alt+Backspace rolls back to the newest one.'],
      },
    },
    'peers-conflicts': {
      about: 'Tints the selected cell\'s row, column, box and cage, and shows rule breaks in your own entries in red. It compares your entries with each other and the givens, never with the solution.',
      howto: [
        'Tap a cell: its row, column and box turn pale green, its cage a little stronger.',
        'Red marks a clash in what you have entered, not whether a digit is right.',
      ],
      subs: {
        peers: ['Tint the selected cell’s row, column, box and cage', 'Pale green on the row, column and box of the last cell tapped, stronger on its cage.'],
        repeats: ['Red digits where a digit repeats', 'A digit placed twice in a row, column, box or cage: both turn red.'],
        cageSums: ['Red tint on cages that add up wrong', 'A cage whose placed digits already go over its total, or are all in and don\'t add up to it, gets a pale red tint.'],
        noteClash: ['Red notes that a placed digit rules out', 'A note digit that a placed digit in the same row, column, box or cage rules out turns red.'],
        cageSets: ['Red notes that a naked set in a cage rules out', 'Off to start. When cells of one cage are noted with only as many digits as cells (two cells noted 2 5, or three noted 1 2, 2 3, 1 3), those digits turn red in the rest of the cage, and in the rest of any row, column or box holding all those cells. A whole cage noted down to one combination counts too, such as a 2-cell 17 noted 8 9. It reads only your notes, as you wrote them, so it trusts them.'],
        houseSets: ['Red notes that a naked set across cages rules out', 'Off to start. The same for cells in one row, column or box but in different cages: two cells noted only 2 5 turn the 2s and 5s red in the rest of that row, column or box. Pairs, triples and quads.'],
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
        'In the long-press menu\'s Notes tab, Save is also at the top, next to the close, so you can save while the on-screen keyboard is up.',
        'Each note gets a letter that is never reused in the puzzle, so "see C" stays true, and one of six colours, each as different as possible from the note before it. Open a note in the list to tint its cells.',
        'A note can keep the Calculator\'s size, total and fades, and put them back later.',
        'Saved notes (from the list) shows every puzzle with notes: open, export or delete them, archive solved ones, and set how many puzzles to keep (200 to start). Start Again wipes the puzzle\'s notes.',
      ],
      subs: {
        marks: ['Show note letters on the grid', 'Each note\'s letter in the middle of the top edge of its cells (up to 3; more show 2 and a +).'],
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
        'Fill notes writes the digits into the cells as notes, as one Undo step. Esc or Close closes the panel.',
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
        'Touchscreen: select cells, then hold a number key. A flag shows that key\'s colour and corner mark (tap one to put it in the selected cells), then the colour wheel and corner pad icon (tap one to turn the number pad into that pad). Each switch shows a sign over the grid for a moment: the colour ring, 1 2 3 4 in the corners, or 123. A button shows only when its script is installed.',
        'On the colour or corner pad a tap puts that colour or corner mark in the selected cells. These pads always show CLEAR (never FILL), and it takes off only the colours, or only the corner marks; digits and pencil marks stay. Hold a key for its digit and the other pads, including the number pad icon to go back.',
        'With Cell colours, small colour dots on the number keys show which colour each key gives. The number keys enter their digit when you lift your finger.',
        'On the number pad, CLEAR takes everything off the selected cells: digit, pencil marks, colours and corner marks. A cell with no digit or pencil marks shows FILL instead, and a quick tap still fills.',
        'Hold FILL or CLEAR for the clear flag, over the number pad: Digit, Pencil, Corner and Colour (and All on the colour and corner pads). Each takes just that off the selected cells, as one Undo step; one with nothing to clear is greyed. The flag stays open for another, until you tap outside it, tap All or press a key. So you can take a digit off and keep its corner marks, or take corner marks off and keep the digit.',
        'Laptop/Desktop: A, S and D pick what the number keys 1 to 9 give: A numbers, S corner marks, D colours (the mode keys sit together, as in SudokuPad). In colour or corner mode a digit adds that colour or corner mark to the selected cells (or takes it off if they all have it), C takes them off, A or Escape goes back to numbers (while Magnify\'s close-up is on, Escape closes that first), and Backspace is still Undo.',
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
        'Laptop/Desktop: M turns Mag on (at the cursor\'s box) and off. Arrow keys move the cursor as always, and the view slides to keep it in sight. Ctrl+arrows move the view a box. Home, Page Up, End and Page Down move it a box up-left, up-right, down-left and down-right; with Ctrl, one row and one column. The tabs can be clicked too, and the mouse wheel over the grid moves a row (Shift+wheel a column).',
        'Escape goes back one step at a time: an open long-press menu closes first, then Mag, then (with Entry modes) the number keys go back to numbers.',
        'On a small screen held sideways the site asks you to turn it upright, so there is no grid to magnify there.',
      ],
      subs: {
        keyboard: ['Laptop/Desktop: M for Mag, keys and mouse wheel to move it', 'M turns Mag on and off; Ctrl+arrows, Home, Page Up, End and Page Down (Ctrl for one row and column) and the mouse wheel move the view. Off: those keys and the wheel are left alone; the tabs and the long-press menu still work.'],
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
      #dksm-keys-list { position: fixed; z-index: 2147483646; left: 50%; top: 12px; transform: translateX(-50%); box-sizing: border-box;
        width: min(820px, calc(100vw - 24px)); max-height: calc(100vh - 24px); overflow: hidden; padding: .95em 1.2em; border-radius: 12px;
        background: rgba(255,255,255,.97); color: #222; box-shadow: 0 10px 40px rgba(0,0,0,.35); font: 17px/1.3 system-ui, sans-serif; }
      #dksm-keys-list.dksm-keys-3 { width: min(1180px, calc(100vw - 24px)); }
      #dksm-keys-list.dksm-keys-3 .dksm-keys-cols { columns: 3; }
      #dksm-keys-list.dksm-keys-scroll { overflow: auto; }
      html.dark-mode #dksm-keys-list { background: rgba(33,38,50,.97); color: #eee; }
      #dksm-keys-list .dksm-keys-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; margin-bottom: .6em; }
      #dksm-keys-list .dksm-keys-head b { font-size: 1.41em; }
      #dksm-keys-list .dksm-keys-head span { font-size: .82em; opacity: .7; }
      #dksm-keys-list .dksm-keys-cols { columns: 2; column-gap: 2em; }
      #dksm-keys-list .dksm-keys-group { break-inside: avoid; margin: 0 0 .95em; }
      #dksm-keys-list h4 { display: flex; align-items: center; gap: .5em; margin: 0 0 .35em; font-size: .94em; color: #227832; text-transform: uppercase; letter-spacing: .03em; }
      html.dark-mode #dksm-keys-list h4 { color: #5fcf72; }
      #dksm-keys-list .dksm-keys-icon { display: inline-flex; align-items: center; justify-content: center; width: 1.73em; height: 1.73em; border-radius: 6px;
        background: #227832; color: #fff; font-size: .94em; text-transform: none; }
      #dksm-keys-list .dksm-keys-row { display: flex; gap: .6em; align-items: center; margin: .3em 0; }
      #dksm-keys-list kbd { flex: 0 0 auto; min-width: 2em; text-align: center; padding: .25em .5em; border: 1px solid #b9c0cf; border-bottom-width: 2px;
        border-radius: 4px; background: #f4f5f8; color: #222; font: 700 .94em system-ui, sans-serif; }
      html.dark-mode #dksm-keys-list kbd { background: #2c3242; border-color: #57627c; color: #fff; }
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
      #${PANEL_ID} { position: fixed; z-index: 2147483646; left: 50%; top: 50%; transform: translate(-50%, -50%);
        width: min(360px, 92vw); max-height: 86vh; overflow: hidden; padding: 14px 16px; border-radius: 8px;
        display: flex; flex-direction: column; box-sizing: border-box;
        font: 15px/1.4 system-ui, sans-serif; background: #fff; color: #222; box-shadow: 0 6px 24px rgba(0,0,0,.35); }
      html.dark-mode #${PANEL_ID} { background: #212632; color: #e8e8e8; color-scheme: dark; scrollbar-color: #5a6375 #212632; }
      #${PANEL_ID} h3 { margin: 0 0 8px; font-size: 17px; }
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
      #${PANEL_ID} button { padding: 6px 12px; font: inherit; cursor: pointer; border-radius: 4px;
        border: 1px solid rgba(128,128,128,.5); background: transparent; color: inherit; }
      #${PANEL_ID} button.dksm-done { margin-left: auto; }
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

  // An on/off switch.
  function checkbox(checked, onChange, key) {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = !!checked;
    if (key) box.dataset.key = key;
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
    if (master) head.appendChild(checkbox(on, (v) => setValues(info.id, { enabled: v }), 'enabled'));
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
          row.appendChild(checkbox(info.values[s.key], (v) => setValues(info.id, { [s.key]: v }), s.key));
          row.appendChild(document.createTextNode(s.label));
          box.appendChild(row);
        }
        return box;
      }, subs));
    }
    panel.appendChild(wrap);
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
      const b = el('button', 'dksm-toggle ' + cls + (view[key] ? ' dksm-shown' : ''), (view[key] ? 'Hide ' : 'Show ') + label + ' (' + count + ')');
      b.type = 'button';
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

  // Draw the panel again from what the scripts announced.
  function renderPanel() {
    const panel = document.getElementById(PANEL_ID);
    if (!panel) return;
    const oldList = panel.querySelector('.dksm-list');
    const scrolled = oldList ? oldList.scrollTop : 0;
    panel.textContent = '';
    const top = el('div', 'dksm-top');
    top.appendChild(el('h3', null, 'DKS Scripts'));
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
    for (const entry of entries) renderScript(list, entry);
    list.scrollTop = scrolled;
    const bottom = el('div', 'dksm-bottom');
    panel.appendChild(bottom);

    const buttons = el('div', 'dksm-buttons');
    const exp = el('button', 'dksm-export', 'Export');
    exp.type = 'button';
    exp.addEventListener('click', exportSettings);
    const imp = el('button', 'dksm-import', 'Import');
    imp.type = 'button';
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = '.json,application/json';
    file.style.display = 'none';
    file.addEventListener('change', () => { if (file.files && file.files[0]) importFile(file.files[0]); });
    imp.addEventListener('click', () => file.click());
    const done = el('button', 'dksm-done', 'Done');
    done.type = 'button';
    done.addEventListener('click', closePanel);
    buttons.appendChild(exp);
    buttons.appendChild(imp);
    buttons.appendChild(file);
    buttons.appendChild(done);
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
      // Keep taps inside the panel from reaching the site's "tap outside the puzzle" handlers.
      ['mousedown', 'touchstart', 'keydown'].forEach((t) => panel.addEventListener(t, (e) => e.stopPropagation()));
      document.body.appendChild(panel);
    }
    status = '';
    reloadPrompt = false;
    readBus();
    renderPanel();
    hello(); // refresh: scripts answer with their current settings
    checkUpdates();
  }

  // Close the panel.
  function closePanel() {
    const panel = document.getElementById(PANEL_ID);
    if (panel) panel.remove();
    resumeTimer();
  }

  // ---- export / import ----
  function exportSettings() {
    const scripts = {};
    for (const [id, info] of Object.entries(installed)) scripts[id] = info.values;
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
    ['The site', '\u25a6', null, [['1\u20139', 'Enter a digit'], ['Arrows', 'Move the cursor'], ['Backspace', 'Undo'], ['C', 'Clear'],
      ['F', 'Fill pencil marks'], ['P', 'Promote a pencil mark'], ['Q / U', 'Question mark / underline']]],
    ['Shortcuts', '\u2328', 'shortcuts', [['R I B G', 'Select row, column, box, cage', 'selectUnits'], ['Shift+R I B G', 'Add to the selection', 'addUnits'],
      ['Alt+1\u20139', 'Fade combinations with it', 'fadeKeys'], ['Shift+Alt+1\u20139', 'Fade combinations without it', 'fadeKeys'],
      ['Shift+Backspace', 'Redo', 'redo'], ['T', 'Pause or start the timer', 'buttonKeys'], ['K', 'Calculator', 'buttonKeys'], ['Alt+A', 'Start again', 'buttonKeys']]],
    ['Entry modes', '\u270e', 'entry-modes', [['A', 'Numbers', 'keyboard'], ['S', 'Corner marks', 'keyboard'], ['D', 'Colours', 'keyboard'], ['Esc', 'Back to numbers', 'keyboard']]],
    ['Long-press menu', '\u2630', 'long-press-menu', [['L', 'Menu for the cursor cell (or right-click a cell)', 'rightClick']]],
    ['Cell notes', '\u2709', 'cell-notes', [['N', 'Notes: the selection\'s note, or a new one']]],
    ['Snapshots', '\u2398', 'snapshots', [['Alt+N', 'Take a snapshot', 'keys'], ['Alt+Backspace', 'Roll back', 'keys']]],
    ['P-lock', '\u{1F512}\ufe0e', 'p-lock', [['Alt+P', 'Lock pencil marks or values']]],
    ['Advanced calculator', '\u2211', 'advanced-calculator', [['Shift+K', 'Open it']]],
    ['Magnify', '\u2315', 'magnify', [['M', 'Mag close-up', 'keyboard'], ['Ctrl+arrows', 'Move Mag one row or column', 'keyboard']]],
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
    const head = document.createElement('div');
    head.className = 'dksm-keys-head';
    const h = document.createElement('b');
    h.textContent = 'Keys';
    const tip = document.createElement('span');
    tip.textContent = 'Hold ? to peek \u00b7 tap ? to keep it open \u00b7 Esc or ? closes';
    head.append(h, tip);
    const cols = document.createElement('div');
    cols.className = 'dksm-keys-cols';
    for (const [name, icon, rows] of keyGroups()) {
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
    box.append(head, cols);
    box.addEventListener('mousedown', (e) => e.stopPropagation());
    document.body.appendChild(box);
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
    box.classList.remove('dksm-keys-3', 'dksm-keys-scroll');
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
    const isQ = (e) => e.key === '?' || (e.shiftKey && (e.code === 'Slash' || (e.keyCode || e.which) === 191));
    window.addEventListener('keydown', (e) => {
      if (document.documentElement.classList.contains('touchscreen-layout')) return;
      const open = !!document.getElementById(KEYS_ID);
      if (open && (e.key === 'Escape' || e.keyCode === 27)) { closeKeys(); pinned = false; e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (!isQ(e) || e.ctrlKey || e.altKey || e.metaKey) return;
      const t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (open && pinned) { closeKeys(); pinned = false; downAt = 0; return; }
      downAt = Date.now();
      showKeys();
    }, true);
    window.addEventListener('keyup', (e) => {
      if (!downAt || !(isQ(e) || e.code === 'Slash' || (e.keyCode || e.which) === 191)) return;
      const held = Date.now() - downAt;
      downAt = 0;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (held >= 400) { closeKeys(); pinned = false; } else pinned = true; // a hold peeks; a tap keeps it open
    }, true);
    document.addEventListener('mousedown', () => { if (document.getElementById(KEYS_ID)) { closeKeys(); pinned = false; } }, true);
    window.addEventListener('resize', fitKeys);
  }
  if (ON_PUZZLE) installKeyList();

  // The site may build its menus late; try again for a few seconds.
  let tries = 0;
  const wait = setInterval(() => {
    tries += 1;
    addMenuItems();
    if (tries > 20) clearInterval(wait);
  }, 250);
})();
