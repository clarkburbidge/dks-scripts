# DKS Scripts: every feature

One table of everything the scripts do. It's updated with every change, along with the Instructions text in the Settings panel (`DOCS` in `scripts/dks-settings.user.js`) and the release notes in [CHANGELOG.md](../CHANGELOG.md). The hands-on tests for each feature, on Laptop/Desktop and Touchscreen, are in [manual-tests.md](manual-tests.md).

**Where:** *Touchscreen* means the site's Touchscreen layouts (`/m/puzzle`, and `/k/puzzle` with a keyboard), on phones and on tablets, whose wider screens are tested separately. *Laptop/Desktop* means the site's Laptop/Desktop layout (`/puzzle`). *Both* means every layout.
**Status:** *main* is merged; *PR n* is open; *coming* is built but not yet in a PR.
**Docs:** ✓ means the Settings Instructions cover it; *queued* means it goes in when the feature reaches main.

Every script also has an on/off switch in the DKS Scripts panel (setting `enabled`, on by default) and in the Tampermonkey menu.

## Settings (the DKS Scripts panel) · 0.7.1

| Feature | Where | How you use it | Setting (default) | Status | Docs |
| --- | --- | --- | --- | --- | --- |
| Open the panel | Both | Site menu: DKS Scripts, after Preferences, on every page. Puzzle menu too (Touchscreen: More..., then DKS Scripts; Laptop/Desktop: Puzzle Menu). Tampermonkey menu: "DKS Scripts settings" | | main | ✓ |
| Timer pauses | Both | On a puzzle, the timer pauses while the panel is open and starts again on close | | main | ✓ |
| Switch a script on or off | Both | Tap the switch at the start of its row (green when on) | | main | ✓ |
| Info and Instructions tabs | Both | Tap a script's name: Info has its settings, Instructions explains it | | main | ✓ |
| Install the other scripts | Both | Install link on each missing script; then OK on "Reload to show install status?", and the panel reopens | | main | ✓ |
| Update links | Both | "Update to x.y.z" shows when a newer version is out, and installs exactly that version | | main | ✓ |
| Set-up help | Both | Settings row, Info tab: Tampermonkey, Chrome's "Allow User Scripts", Firefox on Android | | main | ✓ |
| Export and Import settings | Both | Export saves every installed script's settings to a file; Import loads one, here or in another browser | | main | ✓ |
| Show or hide not installed scripts and Update links | Both | Buttons above the list: "Hide/Show not installed (n)" and "Hide/Show updates (n)"; each choice is remembered | | main | ✓ |
| Red marks for what's new | Both | New scripts get a red name, newer versions a red Update link, and the buttons a red dot (even while hidden). "Acknowledge new scripts" / "Acknowledge updates" clear them | | main | ✓ |
| Remove from list | Both | On a page where a script isn't running, its Info tab asks "Not running on this page. Uninstalled it?"; the button takes it off the panel | | main | ✓ |
| Panel width | Both | Touchscreen: follows the screen (80%, at least 360px or 92% on narrow screens, at most 720px), wider on tablets. Laptop/Desktop: 80% of the window, up to 900px | | main | not needed |
| Top and bottom stay in place | Both | Title, notes and show/hide buttons stay at the top; Export, Import and Done at the bottom; only the script list scrolls | | main | ✓ |
| Use at your own risk note | Both | Settings row, Info tab and Instructions: no warranty, install only from these links, read the code first, no data sent | | main | ✓ |
| Unofficial line | Both | Above the Patreon ask: "DKS Scripts are unofficial and not associated with Daily Killer Sudoku, other than as a Patron, admirer and solver!" | | main | not needed |
| Dark scrollbar | Both | Automatic in dark mode | | main | not needed |
| Key list on / | Laptop/Desktop, or Touchscreen with a keyboard | Hold / (with or without Shift) on a puzzle: every key, the site's and each script's that is on; let go to close. Tap / to keep it open (Esc, / again, ✕ or a click closes). In a pop-up its own keys come first; I opens the site's instructions. Fits the window: 3 columns, then smaller text, scroll last | | main | ✓ |
| Panel by keyboard | Laptop/Desktop, or Touchscreen with a keyboard | Alt+/ opens and closes it on every page; up/down move through the scripts, Space switches one, right/left or Enter open and close its row and change tabs; underlined letters press buttons; Esc closes | | main | ✓ |
| Every pop-up by keyboard, one look | Both | Every DKS Scripts pop-up: the keyboard goes inside; arrows and Tab move; Enter or Space presses; underlined letter presses its button; Esc closes one step at a time; nothing reaches the grid; on close the keyboard goes back to the grid with the selection kept. ✕ top right, fixed title, green main button, red deletes that ask first | | main | ✓ |
| Green signs | Both | A "Green signs" row under Settings, on every page: one switch for every script's see-through sign over the grid (a symbol and one line saying what happened; grey and struck through when nothing changed; one at a time). Signs for Undo, Redo, F, C, P, Q, U, W, Space, R/I/B/G, X, ∑F, Alt plus a digit, Alt+N, Alt+Backspace, notes, cage clues, A/S/D modes, Corner clear, Colour clear and P-lock. Kept in this browser; goes with Export and Import. A Touchscreen − or ! tab's pad border stays when off | Green signs (on) | main | ✓ |

## Mobile info bar · 0.4.6

| Feature | Where | How you use it | Setting (default) | Status | Docs |
| --- | --- | --- | --- | --- | --- |
| Bar above the grid: puzzle number, difficulty, average time | Touchscreen | Automatic | | main | ✓ |
| Date | Touchscreen | Automatic | Show the date (on) | main | ✓ |
| Play stats: attempted, solved, solved without hints | Touchscreen | Automatic | Show play stats (on) | main | ✓ |

## Signed-out warning border · 0.3.2

| Feature | Where | How you use it | Setting (default) | Status | Docs |
| --- | --- | --- | --- | --- | --- |
| Red-orange border while signed out | Both | Automatic on every page; checks again when you come back to the tab | | main | ✓ |
| Green border while signed in (puzzles you open go into My Puzzles) | Both | Automatic on every page | Green border while signed in (on) | main | ✓ |

## Combination-aware Fill · 0.4.3

| Feature | Where | How you use it | Setting (default) | Status | Docs |
| --- | --- | --- | --- | --- | --- |
| Fill uses the cage's unfaded combinations | Both | Fade combinations, select cells, Fill (button or F) | | main | ✓ |
| Fill uses the Calculator | Both | Select cells, set the Calculator's size and total, Fill. Counts when its size matches the selection, it's showing, and its total was set (or a combination faded) for these cells | | main | ✓ |
| Green Calculator outline when F will use it | Both | Automatic, once you leave the Sum and Size boxes (Enter or a tap elsewhere); on Laptop/Desktop, once the board has the keyboard | Outline the Calculator green when Fill will use it (on) | main | ✓ |
| F inside the Calculator | Laptop/Desktop, or Touchscreen with a keyboard | F in the Calculator's Sum or Size box or on its combinations fills the selected cells from it (outline green there too); ∑F sign with the count; keyboard back to the grid | | main | ✓ |
| F inside Combinations | Laptop/Desktop, or Touchscreen with a keyboard | After Shortcuts' . key, F fills the selected cells from the unfaded combinations; keyboard back to the grid | | main | ✓ |
| Fill from a cage clue | Both | With Cage clues: Fill or F in a cage with a clue fills from the clue's combinations not faded | | main | ✓ |

## Hide play buttons · 0.3.0

| Feature | Where | How you use it | Setting (default) | Status | Docs |
| --- | --- | --- | --- | --- | --- |
| Hide Hint (both menu items; no hint can be given) | Both | Settings panel, Info tab | Hide Hint (on) | main | ✓ |
| Hide P and ignore the P key | Both | Settings panel | Hide P (on) | main | ✓ |
| Hide Underline and ignore U | Both | Settings panel | Hide Underline (on) | main | ✓ |
| Hide Question mark and ignore Q | Both | Settings panel. On Touchscreen the shared _/? button hides when both are hidden | Hide Question mark (on) | main | ✓ |
| Window by keyboard | Both | The "Hide these play buttons" window (Tampermonkey menu): H, P, U, Q tick or untick; Esc, ✕ or a click outside closes | | main | ✓ |

## Calculator keeps selection · 0.1.6

| Feature | Where | How you use it | Setting (default) | Status | Docs |
| --- | --- | --- | --- | --- | --- |
| Tapping the Calculator keeps your selected cells | Both | Tap its Sum or Size box | | main | ✓ |
| Size fills in from the selection | Both | Tap the Sum box with cells selected; a size you typed is left alone | Fill in the size from the selected cells (on) | main | ✓ |

## Shortcuts · 0.7.1

| Feature | Where | How you use it | Setting (default) | Status | Docs |
| --- | --- | --- | --- | --- | --- |
| Redo | Both | Laptop/Desktop: Shift+Backspace (Backspace is the site's Undo), or Redo in the Puzzle Menu. Touchscreen: Redo at the right of the Undo row in the Menu tab. Shown with the site's Undo icon, mirrored | Redo (on) | main | ✓ |
| Select a row, column, box or cage | Laptop/Desktop, or Touchscreen with a keyboard | R, I, B, G (Touchscreen: the Long-press menu) | Select R row, I column, B box, G cage (on) | main | ✓ |
| Add to the selection | Laptop/Desktop, or Touchscreen with a keyboard | Shift+R, I, B or G (Touchscreen: the Long-press menu) | Add to the selection: Shift+R/I/B/G (on) | main | ✓ |
| Show every cell with a digit | Both | Double-click or double-tap a placed digit, or W at the cursor: thick (4px) dashed magenta ring where placed, dotted where in notes; gone at the next tap or key | Double-tap a digit (on) | main | ✓ |
| Cross-hatch view | Both | With a digit shown (double-click, double-tap or W): a light pink tint and a dotted line through every row and column with it, out to the grid's edges; a little more tint on each box with it. Plain cells are where it can still go | With a digit shown: tint its rows, columns and boxes, with a dotted line through its rows and columns (on) | main | ✓ |
| Fade combinations by key | Laptop/Desktop, or Touchscreen with a keyboard | Alt plus any digit 1 to 9 fades every combination with it; Shift+Alt plus the digit, every one without. Acts on the Calculator when you're using it, otherwise the Combinations panel. Each fade shows a green sign over the grid ("Faded with 9" / "Faded without 9"). Undo reverses it | Fade keys (on) | main | ✓ |
| Button keys | Laptop/Desktop, or Touchscreen with a keyboard | T pause or start the timer, K open the Calculator, Alt+A Start Again (the site still asks) | Button keys (on) | main | ✓ |
| Into the Calculator and Combinations | Laptop/Desktop, or Touchscreen with a keyboard | , (comma) or K into the Calculator, . (full stop) into Combinations: arrows move, Enter or Space fades or unfades, H show/hide, R reset, Esc back; down from Sum or Size, or Tab from Size, goes to the Calculator's first combination | . into Combinations ... (on) | main | ✓ |
| Pick more cells with Space | Laptop/Desktop, or Touchscreen with a keyboard | Space keeps the selection: arrows move a green outline, Space adds or takes out that cell; Esc or a click ends it | Space keeps the selection ... (on) | main | ✓ |
| Puzzle Menu and Preferences keys | Laptop/Desktop, or Touchscreen with a keyboard | Alt+M into the Puzzle Menu (up/down, Enter, Esc), Alt+, (comma) the site's Preferences | Button keys (on) | main | ✓ |
| Arrows start the grid; Esc steps back | Laptop/Desktop, or Touchscreen with a keyboard | An arrow starts on the grid (R1C1 with no cursor). Esc takes one step back and never changes a digit, mark or selection | | main | ✓ |
| Safe Enter on the site's questions | Laptop/Desktop, or Touchscreen with a keyboard | Enter presses the button the keyboard is on, so Tab to No then Enter keeps your grid | | main | ✓ |
| Intro & Shortcuts | Laptop/Desktop | The site's instructions and keyboard list fold under one heading above the puzzle, closed until clicked | Fold the instructions into "Intro & Shortcuts" (on) | main | ✓ |
| Keys listed with the site's own | Laptop/Desktop | In the keyboard list, three columns, for the keys that are switched on | follows each key's setting | main | ✓ |
| − and ! tabs: fade by the next digit | Touchscreen | Tabs on the bottom edge of the Combinations window and of the Calculator window (sharing its width, up to 64px each); each fades that window's combinations. Tap − (or !): the next number-pad digit fades every combination with it (without it) instead of going in; tap again to stop; hold to keep on (lock). While on, the pad's 1 to 9 get a green border and read −1 to −9 (or !1 to !9); each fade shows its sign over the grid | Touchscreen: − and ! tabs in Combinations and the Calculator ... (on) | main | ✓ |
| Show/Hide tab | Touchscreen | Eye tab in Combinations: show or hide the combinations, like the Laptop/Desktop Hide button | Touchscreen: Show/Hide tab in Combinations (on) | main | ✓ |
| Reset tab | Touchscreen | Arrows tab in Combinations or in the Calculator: every combination of that window back, one Undo step each, as the site's Reset | Touchscreen: Reset tab in Combinations and the Calculator (on) | main | ✓ |
| Arrows in Combinations | Laptop/Desktop, or Touchscreen with a keyboard | After ., the arrows move between combinations; Up and Down go to the nearest row first, and move among a cage clue's totals (Cage clues) | | main | ✓ |

## Long-press menu · 0.3.0

Touchscreen, and Laptop/Desktop from 0.2.0. Moved out of Shortcuts in Shortcuts 0.5.0; Cell notes' Notes tab and Magnify's Mag tab need this script.

| Feature | Where | How you use it | Setting (default) | Status | Docs |
| --- | --- | --- | --- | --- | --- |
| Long-press menu | Touchscreen | Long-press a cell: tabs Select, Clear, Notes (with Cell notes), Mag (with Magnify) and ✕; follows light/dark mode; closes on ✕, a tap outside or any key; two fingers on the grid select cells as the site does and never open it | Long-press menu (on) | main | ✓ |
| Select a unit | Touchscreen | Long-press a cell, Select tab: Row, Column, Box, Cage, Band, Stack | same | main | ✓ |
| Grow the selection | Touchscreen | Select tab: + above/below Row adds the next row, + either side of Column the next column, 8 + round Box the box on that side; greyed off the grid; hold to tint; menu stays open | same | main | ✓ |
| Clear tab | Touchscreen | Clear in Row, Column, Box, Cage, Band, Stack, Selection or Grid (red); Clear what Values, Pencil marks, Colours (with Cell colours), Corner marks (with Corner marks) or All; one Undo step | same | main | ✓ |
| Select on release | Touchscreen | A tap selects the cell when you lift your finger (light highlight while down); a long press keeps the selection and the popup opens over it; drags and two fingers as before | A tap selects when you lift your finger, so a long press keeps the selection (on) | main | ✓ |
| Add to the selection | Touchscreen | With cells selected, long-press another cell; the menu's Row, Column, Box and Cage add to the selection (amber dot shows overlap) | With cells selected, the menu's Row, Column, Box and Cage add to the selection (off) | main | ✓ |
| Right-click or L | Laptop/Desktop | Right-click a cell (Ctrl+click on a Mac, two-finger tap on a trackpad), or L at the cursor cell: the same menu; selection kept; hover shows what a button adds or clears | Laptop/Desktop: right-click a cell, or press L, for this menu (on) | main | ✓ |
| Menu by keyboard | Laptop/Desktop, or Touchscreen with a keyboard | 1 to 4 change tab; arrows and Enter; R, C (or I), B, G, N, T pick units; Clear: E selection, D grid, then V, P, S, O, A; Notes tab starts in the note; Esc or L closes | | main | ✓ |

## Snapshots · 0.2.2

| Feature | Where | How you use it | Setting (default) | Status | Docs |
| --- | --- | --- | --- | --- | --- |
| Take a snapshot, roll back, Undo the rollback | Both | Touchscreen: snapshot button at the right of the More... row in the Menu tab. Laptop/Desktop: Snapshots... in the Puzzle Menu. Tampermonkey menu: Snapshots…, Take a snapshot | | main | ✓ |
| Snapshot keys | Laptop/Desktop, or Touchscreen with a keyboard | Z the list (up/down pick, R roll back, D delete, T take; Esc or Z closes), Alt+N take, Alt+Backspace roll back to the newest | Keys (on) | main | ✓ |
| Limits | Both | 10 per puzzle, 30 most recent puzzles, this browser only | | main | ✓ |
| Delete asks first | Both | Deleting a snapshot asks: Yes, delete or Cancel | | main | ✓ |
| Snapshot signs | Both | Alt+N and Alt+Backspace show "Saved" with the snapshot's number, or "Rolled back"; grey with "Nothing new", "Already matches" or "No snapshot" | Green signs (Settings) | main | ✓ |

## Peers and conflicts · 0.2.3

| Feature | Where | How you use it | Setting (default) | Status | Docs |
| --- | --- | --- | --- | --- | --- |
| Tint the cell's row, column, box and cage | Both | Tap a cell | Tint ... (on) | main | ✓ |
| Red repeated digits | Both | Automatic | Red digits where a digit repeats (on) | main | ✓ |
| Red tint on cages that add up wrong | Both | Automatic | Red tint on cages that add up wrong (on) | main | ✓ |
| Red notes that a placed digit rules out | Both | Automatic | Red notes ... (on) | main | ✓ |
| Red notes from a naked set in a cage | Both | Automatic: 2 to 4 cells of one cage noted with only that many digits between them (or a whole cage down to one combination); those digits go red in the rest of the cage and of any row, column or box holding the whole set. Notes only, cells with 4 or fewer notes | Red notes that a naked set in a cage rules out (off) | main | ✓ |
| Red notes from a naked set across cages | Both | Automatic: the same kind of set in a row, column or box with its cells in different cages; its digits go red in the rest of that unit | Red notes that a naked set across cages rules out (off) | main | ✓ |
| X removes red notes | Laptop/Desktop, or Touchscreen with a keyboard | X takes the red note digits out of the cursor cell or the selected cells (up to 9), one Undo step; a last note left becomes the value, unless two selected cells that see each other would get the same digit. No whole-grid version on purpose | X removes the red notes from the selected cells (on) | main | ✓ |
| X sign | Both | Green sign after X; grey when nothing was removed | Green signs (Settings) | main | ✓ |

## Innies and outies · 0.3.0

| Feature | Where | How you use it | Setting (default) | Status | Docs |
| --- | --- | --- | --- | --- | --- |
| Innie and outie sums in the Combinations panel | Both | Select whole rows, columns or boxes that don't overlap | | main | ✓ |
| Outline innies (solid) and outies (dashed) | Both | Automatic with the sums | Outline the innie and outie cells (on) | main | ✓ |
| Innies minus outies with an added cage | Both | Select whole units plus the cells of a cage that pokes out (e.g. row 9 + R8C2): shows "R9C6 − R8C2 = −1"; one cell left gives its value; cells of a cage not wholly selected are listed as left out | | main | ✓ |
| One-innie, one-outie pairs | Both | Select whole units only: each pair is listed under the sums | | main | ✓ |
| Overlap warning | Both | Overlapping units, e.g. row 9 + column 3: says why it can't count | | main | ✓ |
| Cage clues count | Both | With Cage clues: a single-number clue counts as its cage's sum; results using one are orange, with a warning; a cage with no sum or clue still stops the count and is named | | main | ✓ |

## Cell notes · 0.6.4

| Feature | Where | How you use it | Setting (default) | Status | Docs |
| --- | --- | --- | --- | --- | --- |
| Write a note on any group of cells | Both | Select cells, then the green ✎ tab on the bottom edge of the Combinations window (Touchscreen: inside the Comb tab), or N. Touchscreen also: the Notes button in the Menu tab, or Note in the long-press popup | | main | ✓ |
| Start with buttons | Both | Above a new note: A, B: / A + B = / A − B = / A = B + / A = B − / A = B, cells in the order selected; with 3 or more cells the sign goes between each after the first; replaces only the first line; one cell: only A, B: | | main | ✓ |
| Order strip | Both | Under the starters once you pick one: drag a cell onto another, or tap one then the other, to swap them; signs stay put | | main | ✓ |
| Note box above the on-screen keyboard | Touchscreen | Automatic while you type a note | | main | ✓ |
| Notes tab shows the cell's notes | Both | ✎, or ✎2 when the selected cell has two notes, on every layout. Tap to see them | | main | ✓ |
| Notes in the long-press menu | Touchscreen | Long-press, Notes tab: the note holding every selected cell, ready to edit, or a new one; Save (one, at the top under ✕), All notes, Delete | | main | ✓ |
| Notes opens the note you selected | Both | N, the Notes button, the long-press menu's Notes tab or the ✎ tab: if every selected cell is in one note, it opens that note; with no noted cell selected, it starts a new note; a mix of notes, or noted and plain cells, starts a new note. Cancel in a new note goes to the list | | main | ✓ |
| Letter marks on the grid | Both | Automatic: coloured letter in the middle of the top edge of each cell (up to 3, then 2 and +; same spot in every cell, moved right of a cage sum only when the sum would be under them), never reused in a puzzle; colours in turn teal, brown, blue, amber, purple, olive, each most different from the one before | Show note letters on the grid (on) | main | ✓ |
| Note peek (hover) | Laptop/Desktop | Rest the mouse on a cell's letters: a see-through box with that cell's notes just below; never blocks a click | Laptop/Desktop: rest the mouse on a letter to see its notes (on) | main | ✓ |
| Note peek (select) | Touchscreen | Select exactly a note's cells (or one cell with letters): a see-through box with the note; taps go through it | Touchscreen: select a note's cells to see it (on) | main | ✓ |
| Saved and deleted signs | Both | A pencil and "Note saved" for a new note, its letter for a changed one; its letter and "Note deleted" when deleted | Green signs (Settings) | main | ✓ |
| Notes list | Both | Open a note to tint its cells | | main | ✓ |
| Keep the Calculator with a note | Both | Save its size, total and fades in a note, and put them back later | | main | ✓ |
| Saved notes | Both | From the list: every puzzle with notes; open, export, delete, archive solved ones, set the puzzle limit (200) | | main | ✓ |
| Over the puzzle limit | Both | Asks first (with Export), or removes the oldest without asking | Remove the oldest without asking (off) | main | ✓ |
| Start Again wipes the puzzle's notes | Both | Site's Start Again | | main | ✓ |
| Notes by keyboard | Laptop/Desktop, or Touchscreen with a keyboard | N opens the note with the keyboard in it; Ctrl+Enter saves; Alt+1 to 6 picks a starter; order strip: Tab to a cell, left/right moves it; the list and Saved notes have keys; Esc steps back | | main | ✓ |
| Drafts kept | Both | A half-written new note is kept for the next N on the same cells | | main | ✓ |
| Delete asks first | Both | Deleting a note, or a puzzle's notes in Saved notes, asks: Yes, delete or Cancel | | main | ✓ |
| Room for a cage clue | Both | Note letters move over for a Cage clues clue, as for a cage sum; the note box opens below the selection when a clue's tag shows above it | | main | ✓ |
| Letters keep clear of marks | Both | Letters stay in the middle of the top edge and move only when a cage sum, clue or corner mark is under them, just far enough; if still crowded they stack, then show fewer, then shrink | Show note letters on the grid (on) | main | ✓ |

## P-lock · 0.1.8

| Feature | Where | How you use it | Setting (default) | Status | Docs |
| --- | --- | --- | --- | --- | --- |
| Cycle Normal, Value lock, Pencil lock | Both | Alt+P (with a keyboard). Touchscreen: long-press the ↑ promote button (short tap still promotes). Laptop/Desktop: click the "P ↗ P" tab beside ✎ on the Combinations window | Touchscreen: long press on ↑ changes the mode (on) | main | ✓ |
| Value lock | Both | Every digit is a value: marks cleared, same value again removes it, all selected cells get it | | main | ✓ |
| Pencil lock | Both | Every digit is a pencil mark; an empty cell gets a mark; the last mark never turns into a value | | main | ✓ |
| Mode shown | Both | Big P green in Value lock, small p in Pencil lock; ↑ gets a green border when the long press is on; each change shows a green sign over the grid with "Value lock", "Pencil lock" or "Normal" (taps go through) | | main | ✓ |
| Starts at Normal | Both | Every page load | | main | ✓ |
| Listed with the site's keys | Laptop/Desktop | "Alt+P - Toggle entry lock" in the site's keyboard list ("Other keyboard shortcuts:"), with or without Shortcuts | | main | ✓ |

## Site fixes · 0.1.1

Temporary fixes for faults in the site itself; each does nothing once the site fixes its fault.

| Feature | Where | How you use it | Setting (default) | Status | Docs |
| --- | --- | --- | --- | --- | --- |
| Calculator steps by 1 | Both | The Calculator's up and down buttons and arrow keys move by 1, not 0.1 | Calculator up and down buttons move by 1, not 0.1 (on) | main | ✓ |

## Advanced calculator · 0.2.0

| Feature | Where | How you use it | Setting (default) | Status | Docs |
| --- | --- | --- | --- | --- | --- |
| Possible digits for any group of cells | Both | Select any cells (even across cages), then the green ∑+ tab on the bottom edge of the Calculator window (Touchscreen: inside the Calc tab, first in its row), or Shift+K. Digits may repeat between cells that share no row, column, box or cage | | main | ✓ |
| Total | Both | Fills in for whole cages; otherwise type it | | main | ✓ |
| Reads notes and the board | Both | Each cell's digits come from its notes (none: 1 to 9), less digits placed in its row, column, box or cage; partly covered cages count with their other cells' notes and sum. "Ruled out by the board" lists each, with the reason | | main | ✓ |
| Cage digits | Both | A cage whose cells are all noted with exactly one combination (a 17 noted 8 9) keeps those digits out of the rest of its house | Rule out a cage's digits ... (on) | main | ✓ |
| Pairs, triples and quads in your notes | Both | Keep their digits out of the rest of their row, column or box | Rule out pairs, triples and quads ... (off) | main | ✓ |
| Combinations | Both | Each with how many ways it fits; tap to fade | | main | ✓ |
| Fill notes | Both | Writes the digits into the cells as one Undo step; Esc (from anywhere), Shift+K or ✕ closes | | main | ✓ |
| Calculator by keyboard | Laptop/Desktop, or Touchscreen with a keyboard | Starts in the Total box; down goes to the combinations, arrows move, Enter fades, F fills notes, U unfades all | | main | ✓ |
| Touchscreen panel | Touchscreen | Narrow screens: fills the space below the grid, full width, covering the advert only while open (wide screens: over the controls); moves above the keyboard while typing the total | | main | ✓ |
| Time limit | Both | Stops after about 8 seconds with too many empty cells and suggests adding notes | | main | ✓ |

## Cell colours · 0.5.1

Colours go in through Entry modes (below).

| Feature | Where | How you use it | Setting (default) | Status | Docs |
| --- | --- | --- | --- | --- | --- |
| Colours under the grid | Both | Drawn under digits, marks, cage sums and cage lines; light and dark palettes: 1 red, 2 orange, 3 yellow, 4 green, 5 teal, 6 blue, 7 purple, 8 tan, 9 grey | | main | ✓ |
| Several colours in a cell | Both | A colour is added to the selected cells, or taken off when they all have it (as with notes); CLEAR takes all off. Slices from the centre in colour order, clockwise (2: slash from top-left, 4: X) | | main | ✓ |
| Undo | Both | Each change is one Undo step | | main | ✓ |
| Clear takes colours off | Both | The site's Clear (CLEAR on the Touchscreen number pad, C on Laptop/Desktop in number mode) also clears the selected cells' colours, same Undo step | | main | ✓ |
| Selected coloured cells | Both | Colour at 75% under the pink highlight, outline round the selection | | main | ✓ |
| Saved per puzzle | Both | In this browser | | main | ✓ |

## Corner marks · 0.1.9

Corner marks go in through Entry modes (below).

| Feature | Where | How you use it | Setting (default) | Status | Docs |
| --- | --- | --- | --- | --- | --- |
| Corner marks | Both | Small digits in the corners of a cell (Snyder notation); the site's pencil marks stay in the middle. A mark is added to the selected cells, or taken off when they all have it | | main | ✓ |
| Set order | Both | Smallest digit first: top right, bottom right, bottom left, top left (right of the cage sum), middle bottom, middle right, middle left; up to 7 (middle top is kept for Cell notes' letters) | | main | ✓ |
| Hidden under a digit | Both | A placed digit hides the cell's marks; they come back when it goes | | main | ✓ |
| Clear takes them off | Both | The site's Clear (CLEAR, or C) clears the selected cells' corner marks too; long-press Clear tab "Corner marks" (with the Long-press menu); Start Again takes every corner mark off | | main | ✓ |
| Undo and saving | Both | Each change is one Undo step; kept per puzzle in this browser | | main | ✓ |
| Room for a cage clue | Both | The top-left mark moves over for a Cage clues clue, as for a cage sum | | main | ✓ |

## Entry modes · 0.3.0

Offers each mode only when its script (Cell colours, Corner marks) is installed and on. On its own it does nothing.

| Feature | Where | How you use it | Setting (default) | Status | Docs |
| --- | --- | --- | --- | --- | --- |
| Hold flag | Touchscreen | Select cells, hold a number key (the flag stays until a tap outside or its ✕): tap its colour or corner mark to put it in, or the colour wheel or corner pad icon to switch pads. The keys enter digits when you lift your finger; small colour dots show each key's colour | Touchscreen: hold a number key for a flag ... (on) | main | ✓ |
| Colour and corner pads | Touchscreen | A tap puts that colour or corner mark in. These pads always show CLEAR (never FILL), and it takes off only that pad's marks (corner pad: white digits). Hold a key for its digit, the other pad, or the number pad icon | same | main | ✓ |
| Clear flag | Touchscreen | Hold FILL or CLEAR on any pad: a flag below the key, over the number pad, with Digit, Pencil, Corner (with Corner marks), Colour (with Cell colours), and All on the colour and corner pads. Each clears just that from the selected cells, one Undo step; greyed when nothing to clear; stays open until a tap outside, All, a key or nothing left. Number pad CLEAR still takes everything off; a quick tap on FILL still fills | same | main | ✓ |
| Mode keys | Laptop/Desktop | A numbers, S corner marks, D colours (by key position); A goes back to numbers, and Esc never changes the mode. In a mode a digit adds or takes off its mark, C clears them (sign: Corner clear or Colour clear), Backspace still Undo | Laptop/Desktop: A numbers, S corner marks, D colours ... (on) | main | ✓ |
| Mode tab | Laptop/Desktop | Tab beside ✎ and P-lock in Combinations: 123, corner icon or colour wheel; a click moves to the next mode | same | main | ✓ |
| Colour bar | Laptop/Desktop | Colour mode only: a bar under the grid with each number's colour; click to colour the selected cells | same | main | ✓ |
| Mode sign | Both | At each switch, a green sign over the grid: the colour ring and Colours, 1 2 3 4 and Corner marks, or 123 and Numbers; Corner clear and Colour clear grey when nothing was there | | main | ✓ |
| Listed with the site's keys | Laptop/Desktop | "A - Number mode", "S - Corner mark mode", "D - Colour mode" in the keyboard list | same | main | ✓ |

## Magnify · 0.2.0

| Feature | Where | How you use it | Setting (default) | Status | Docs |
| --- | --- | --- | --- | --- | --- |
| Mag close-up | Both | One box and the ring of cells around it (5 by 5) fill the grid's space, about 1.8x; digits, marks, colours, corner marks, notes and the long-press menu all work in it; the grid keeps its place | | main | ✓ |
| Way in | Both | Touchscreen: long-press a cell, then Mag (last tab before ✕; with the Long-press menu). Laptop/Desktop: M at the cursor's box | Laptop/Desktop: M for Mag ... (on) | main | ✓ |
| Edge and corner tabs | Both | R / C one row or column, B a box; corners: B a box diagonally, RC one row and one column; greyed at the grid's edge | | main | ✓ |
| Map | Both | Top right: the whole grid small, cells in view lit; tap (✕ badge) to go back to the whole grid | | main | ✓ |
| Moving by keys and wheel | Laptop/Desktop | Arrows move the cursor and the view follows; Ctrl+Shift+arrows one row or column; Ctrl+arrows a box; Home, Page Up, End, Page Down a box diagonally (Ctrl: one row and column); wheel a row, Shift+wheel a column | same | main | ✓ |
| Escape order | Both | One step at a time, Mag last: an open menu or pop-up, then leaving Combinations, the Calculator or the Puzzle Menu, then Space picking or a digit's rings, then Mag. Esc never changes the entry mode | | main | ✓ |
| Small screen sideways | Touchscreen | The site shows its "turn upright" screen, so no Mag there | | main | ✓ |

## Cage clues · 0.2.1

Greater-Than puzzles only. You type every clue yourself: nothing is worked out.

| Feature | Where | How you use it | Setting (default) | Status | Docs |
| --- | --- | --- | --- | --- | --- |
| Write a clue | Both | In a cage with no sum, a number (16) or a range (7-11). Laptop/Desktop: =, type, Enter. Touchscreen: long-press, then Clue (needs the Long-press menu), its own digits and – for a range. A clue the cage could never have is not accepted | | main | ✓ |
| Take a clue off | Both | =, then C; or Clear in the Clue tab; Start Again takes every clue off | | main | ✓ |
| How it shows | Both | Orange, where a cage sum would be. A number always shows; a range with no room shows as ?; rest the mouse on the cage or select a cell of it to read it in a tag for 3 seconds | | main | ✓ |
| Combinations for a number | Both | Listed as for a cage sum; fade them as usual | Combinations for a single-number clue (on) | main | ✓ |
| Combinations for a range | Both | A row for each total, with its count; one open at a time when they don't all fit; scrolls | Combinations for a range, a row for each total (on) | main | ✓ |
| Keys in Combinations | Laptop/Desktop, or Touchscreen with a keyboard | With Shortcuts: . in, arrows move, Right opens and Left folds a total, Enter opens, folds or fades, Alt+1–9 fades in every total. With Combination-aware Fill: F fills | | main | ✓ |
| Clues in house sums | Both | A single-number clue counts as its cage's sum in Combinations' "Combined sum" (two or more whole cages selected) and in Innies and outies; a sum using one is orange, with a warning. Ranges don't count | Count a single-number clue in house sums (Combined sum, Innies and outies) (on) | main | ✓ |
| Green sign | Both | A clue saved, changed or cleared shows a green sign; grey when nothing changed (the cage has a sum, or had no clue). Off with the Green signs switch in Settings | | main | ✓ |
| Undo and saving | Both | Each clue is one Undo step; clues and fades kept per puzzle in this browser | | main | ✓ |

## Ideas on the roadmap

Not built yet, so not in the docs: signs for hidden button keys, the timer and Start Again keys, and on/off toggles. See [roadmap.md](roadmap.md).

## Not for players

- **Apple check**: a one-off diagnostic for testing on iPhone, iPad or Mac. Not in the panel and not on a gist.

## Documentation queue

Features waiting to go into the docs. Each thread reports new features here; they move into the tables above and the Settings Instructions when they reach main.

| Feature | From | Waiting on |
| --- | --- | --- |
| (empty: everything on main is in the docs) | | |
