# DKS Scripts: hands-on tests

Tests to do by hand on a real device, for every feature marked ✓ in [features.md](features.md). Each test has a box for each layout it applies to: **Laptop/Desktop** (the site's Laptop/Desktop layout) and **Touchscreen**, tested twice: on a phone and on a tablet, because a tablet gives the Touchscreen layout a much wider screen. A dash means the feature isn't in that layout.

This list is updated with every new feature or change, at the same time as the features table and the release notes. Rows marked **(new in x.y.z)** changed most recently, so test those first after an update.

**Versions covered:** Settings 0.7.1 · Mobile info bar 0.4.6 · Signed-out warning border 0.3.2 · Combination-aware Fill 0.4.3 · Hide play buttons 0.3.0 · Calculator keeps selection 0.1.6 · Shortcuts 0.7.1 · Long-press menu 0.3.0 · Snapshots 0.2.2 · Peers and conflicts 0.2.3 · Innies and outies 0.3.0 · Cell notes 0.6.4 · P-lock 0.1.8 · Advanced calculator 0.2.0 · Cell colours 0.5.1 · Corner marks 0.1.9 · Entry modes 0.3.0 · Magnify 0.2.0 · Site fixes 0.1.1 · Cage clues 0.2.1

## Before you start

- Install every script, and make sure each is the version above (DKS Scripts panel: the version shows on each row).
- Use a puzzle you don't mind changing, such as an old one or one you've already solved. Start Again it first.
- Switch layouts from the site's left menu, "I'm using:": **Laptop/Desktop** or **Touchscreen**.
- Tick a box with an x (`[x]`) when the test passes. When one fails, note the browser, the layout and what you saw, and send it to the feedback thread.
- Every script's switch is on, with its settings at their defaults, unless a test says otherwise.
- On the tablet, check each Touchscreen test held upright and sideways: the wider screen changes where windows, tabs and panels sit. Look out for anything stretched, cut off, or covering the ad.

## Settings (the DKS Scripts panel)

| # | Test | Do this | You should see | Laptop/Desktop | Touchscreen phone | Touchscreen tablet |
| --- | --- | --- | --- | --- | --- | --- |
| S1 | Open the panel | Open DKS Scripts from the site's left menu (after Preferences) on the home page, then on a puzzle from the puzzle menu (Touchscreen: More..., then DKS Scripts) | The panel opens both ways | [ ] | [ ] | [ ] |
| S2 | Switch a script off and on | Turn Peers and conflicts off, close the panel, tap a cell; then turn it back on | No tints while off; tints again once on | [ ] | [ ] | [ ] |
| S3 | Info and Instructions | Tap a script's name, then Instructions | Info shows its settings; Instructions explains it | [ ] | [ ] | [ ] |
| S4 | Install link | Uninstall one script in Tampermonkey, reload, open the panel, tap its Install link, install, choose OK on "Reload to show install status?" | Tampermonkey's install page; after the reload the panel opens again and shows it installed | [ ] | [ ] | [ ] |
| S5 | Update link | When a script shows "Update to x.y.z", tap it | Tampermonkey offers exactly that version | [ ] | [ ] | [ ] |
| S6 | Set-up help | Open the Settings row, Info tab | Tampermonkey, "Allow User Scripts" and Firefox on Android help | [ ] | [ ] | [ ] |
| S7 | Export and Import | Change one setting, Export, change it back, Import the file | The setting comes back as exported | [ ] | [ ] | [ ] |
| S8 | Show/Hide buttons | Tap "Hide not installed" and "Hide updates", close, reopen | The choice is remembered | [ ] | [ ] | [ ] |
| S9 | Red marks | When a new script or update appears, look at the buttons; tap Acknowledge | Red name, red Update link and red dot; Acknowledge clears them | [ ] | [ ] | [ ] |
| S10 | Remove from list | Uninstall a script, open the panel on the home page, open its Info tab | "Not running on this page. Uninstalled it?"; Remove from list takes it off | [ ] | [ ] | [ ] |
| S11 | Top and bottom stay in place | Open the panel and scroll the list | The title, notes and buttons stay at the top, Export, Import and Done at the bottom; only the list moves | [ ] | [ ] | [ ] |
| S14 | Panel width (new in 0.5.17) | Open the panel; on the tablet, upright then sideways | Phone: as before. Tablet: a wider panel (about 614px upright, 720px sideways), nothing cut off. Laptop/Desktop: up to 900px | [ ] | [ ] | [ ] |
| S12 | Dark mode | Turn on dark mode in Preferences, open the panel | Dark panel and dark scrollbar | [ ] | [ ] | [ ] |
| S13 | Use at your own risk (new in 0.5.9) | Open the Settings row, Info tab, then Instructions | The "Use at your own risk" note on both | [ ] | [ ] | [ ] |
| S15 | Timer pauses (new in 0.5.24) | On a puzzle with the timer running, open the panel; wait a few seconds; close it | The timer stops while the panel is open, and runs again from where it was when you close it | [ ] | [ ] | [ ] |
| S16 | Key list on / (new in 0.6.3) | On a puzzle, hold /, then let go; tap /; press Esc. Then open a pop-up (such as Z) and tap /; press I in the list | Held: every key, the site's and each script's, then it closes; tapped: it stays until Esc. In a pop-up its own keys come first; I opens the site's instructions | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| S17 | Key list fits (new in 0.6.3) | Tap /, then zoom the page in and out | Three columns, then smaller text; it scrolls only when nothing else fits; solid, with a title and ✕ | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| S18 | Panel by keyboard (new in 0.6.3) | On any page press Alt+/. Up and down arrows, Space on a script, right arrow, left and right on its tabs, an underlined letter, then Esc | The panel opens with the keyboard inside; Space switches the script; right opens its row; the tabs change; the letter presses its button; Esc closes, and the keyboard is back on the grid | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| S19 | Every pop-up the same (new in 0.6.3) | Open Notes, Snapshots (Z), the long-press menu and the Advanced calculator in turn; use arrows, Tab, Enter and Esc in each; delete something in one | Each has a ✕ top right, a title and a green main button; the keyboard is inside; Esc steps back one at a time; on close your selection is unchanged; a delete asks first | [ ] | [ ] | [ ] |
| S20 | List stays where you leave it (new in 0.6.7) | Open the DKS Scripts panel, drag the list's scroll bar (or swipe it) right to the bottom, and wait a few seconds | The list stays at the end and doesn't jump back up | [ ] | [ ] | [ ] |
| S21 | Green signs row (new in 0.7.0) | Open the panel on any page: find "Green signs" under Settings, open its Instructions; turn it off, then on a puzzle press Undo, X, Alt+N, A then S, Alt+5, Alt+P, save a note and write a cage clue | The row sits just under Settings; with it off, no sign from any script | [ ] | [ ] | [ ] |
| S22 | Green signs kept (new in 0.7.0) | With Green signs off, switch Shortcuts off and on, reload, then Export and Import in another browser | Signs stay off through all of it, and come across with the import; turning Shortcuts off no longer turns signs off | [ ] | [ ] | [ ] |
| S23 | Pad border stays (new in 0.7.0) | With Green signs off, on Touchscreen tap the − tab in Combinations | The pad still gets its green border and −1 to −9, as it shows a mode you are in | – | [ ] | [ ] |

## Mobile info bar

| # | Test | Do this | You should see | Laptop/Desktop | Touchscreen phone | Touchscreen tablet |
| --- | --- | --- | --- | --- | --- | --- |
| M1 | The bar | Open a puzzle | A slim bar above the grid: puzzle number, difficulty, average time | – | [ ] | [ ] |
| M2 | Date | Turn "Show the date" off, then on | The date goes and comes back | – | [ ] | [ ] |
| M3 | Play stats | Turn "Show play stats" off, then on | Attempted, solved and solved without hints go and come back | – | [ ] | [ ] |

## Signed-out warning border

| # | Test | Do this | You should see | Laptop/Desktop | Touchscreen phone | Touchscreen tablet |
| --- | --- | --- | --- | --- | --- | --- |
| B1 | Signed out | Sign out, open any page | A red-orange border around the screen | [ ] | [ ] | [ ] |
| B2 | Back to the tab | Sign out in another tab, come back to the first | The border turns red-orange without a reload | [ ] | [ ] | [ ] |
| B3 | Signed in | Sign in, open any page; then turn "Green border while signed in" off | A green border; no border once the setting is off | [ ] | [ ] | [ ] |

## Combination-aware Fill

| # | Test | Do this | You should see | Laptop/Desktop | Touchscreen phone | Touchscreen tablet |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | Fill from the cage | Fade some combinations of a cage, select its cells, Fill (button, or F) | Only the digits of the unfaded combinations go in as notes | [ ] | [ ] | [ ] |
| F2 | Fill from the Calculator | Select cells, set the Calculator's size and total, Fill | Only the Calculator's possible digits go in | [ ] | [ ] | [ ] |
| F3 | Calculator ignored | Set a Calculator total for other cells, then select a cage and Fill | The cage's combinations are used, not the old total | [ ] | [ ] | [ ] |
| F4 | Green outline | Set the Calculator's size and total, press Enter or tap elsewhere (Laptop/Desktop: click the board too) | The Calculator gets a green outline | [ ] | [ ] | [ ] |
| F5 | F inside the Calculator (new in 0.4.1) | Select cells, type the Calculator's total and size, and press F while still in the Size box; then again from one of its combinations | The Calculator turns green; F fills the selected cells from it; a ∑F sign shows the count; the keyboard is back on the grid | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| F6 | F inside Combinations (new in 0.4.1) | Select a cage, fade a combination, press . then F | The cells fill from the unfaded combinations only; the keyboard is back on the grid | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| F7 | Fill from a cage clue (new in 0.4.2) | With Cage clues, on a Greater-Than puzzle: give a cage with no sum a clue, fade a combination, then press Fill (or F) | The cells fill from the clue's unfaded combinations only | [ ] | [ ] | [ ] |

## Hide play buttons

| # | Test | Do this | You should see | Laptop/Desktop | Touchscreen phone | Touchscreen tablet |
| --- | --- | --- | --- | --- | --- | --- |
| H1 | Hint | Look at the menus | No Hint item anywhere | [ ] | [ ] | [ ] |
| H2 | P | Look at the number pad; press P | No P button; the key does nothing | [ ] | [ ] | [ ] |
| H3 | Underline | Look for Underline; press U | Hidden; U does nothing | [ ] | [ ] | [ ] |
| H4 | Question mark | Look for ?; press Q | Hidden; Q does nothing. Touchscreen: the shared _/? button is gone when both are hidden | [ ] | [ ] | [ ] |
| H5 | Pad keeps its shape | Turn each Hide setting off and on | The number pad doesn't move | [ ] | [ ] | [ ] |
| H6 | Window by keyboard (new in 0.3.0) | Open "Hide these play buttons" from the Tampermonkey menu; press H, P, U, Q; then Esc | Each key ticks or unticks its button; Esc closes the window | [ ] | – | – |

## Calculator keeps selection

| # | Test | Do this | You should see | Laptop/Desktop | Touchscreen phone | Touchscreen tablet |
| --- | --- | --- | --- | --- | --- | --- |
| K1 | Selection kept | Select three cells, tap the Calculator's Sum box | The cells stay selected | [ ] | [ ] | [ ] |
| K2 | Size fills in | Select three cells, tap the Sum box | Size shows 3; a size you typed yourself is left alone | [ ] | [ ] | [ ] |

## Shortcuts

| # | Test | Do this | You should see | Laptop/Desktop | Touchscreen phone | Touchscreen tablet |
| --- | --- | --- | --- | --- | --- | --- |
| C1 | Redo | Enter a digit, Undo (Backspace), then Shift+Backspace or Redo (Laptop/Desktop: Puzzle Menu; Touchscreen: right of the Undo row in the Menu tab) | The digit comes back; Redo shows the Undo icon mirrored | [ ] | [ ] | [ ] |
| C2 | Select a unit | R, I, B, G on a cell | The row, column, box or cage is selected | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| C3 | Add to the selection | Turn the setting on. Shift+R/I/B/G | The unit is added to the selection | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| C4 | Show every cell with a digit | Double-click or double-tap a placed digit; then tap anywhere | Magenta dashed rings where it's placed, dotted where it's in notes; gone at the next tap | [ ] | [ ] | [ ] |
| C5 | Fade keys | Select a cage; Alt plus a digit, then Shift+Alt plus a digit; then Undo | Combinations with (then without) that digit fade; Undo brings them back | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| C6 | Fade keys on the Calculator | Use the Calculator, then Alt plus a digit | Its combinations fade, not the cage's | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| C7 | Button keys | T, then T; K; Alt+A, then cancel | Timer pauses and starts; Calculator opens; the site asks before Start Again | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| C8 | Intro & Shortcuts | Open a puzzle; click the "Intro & Shortcuts" heading | Closed at first; opens and closes on a click | [ ] | – | – |
| C9 | Keys in the site's list | Open Intro & Shortcuts | Our switched-on keys listed with the site's, in three columns | [ ] | – | – |
| C10 | − and ! tabs (new in 0.7.1) | Select a cage; tap −, then a digit on the number pad; tap !, then a digit; tap the tab again | The digit isn't entered; combinations with it (−) or without it (!) fade; while on, the pad's 1 to 9 have a green border and read −1 to −9 (or !1 to !9), with no sign over the pad; tapping again turns it off | – | [ ] | [ ] |
| C11 | Hold − or ! (new in 0.2.7) | Hold − until a lock shows; tap two digits; tap − again | Both digits fade; the lock shows on the tab; the pad keeps its green border until the tap turns it off | – | [ ] | [ ] |
| C12 | Show/Hide tab (new in 0.2.7) | Tap the eye tab twice | Combinations hide, then show | – | [ ] | [ ] |
| C13 | Reset tab (new in 0.2.7) | Fade two combinations, tap the arrows tab, then Undo twice | All come back; each Undo fades one again | – | [ ] | [ ] |
| C14 | Tab settings (new in 0.2.7) | Turn off each of the three tab settings in turn | Only that tab goes, in Combinations and in the Calculator; the rest share the window's width | – | [ ] | [ ] |
| C15 | Fade sign (new in 0.7.1) | Select a cage; Alt+9, then Shift+Alt+9; tap the grid while the sign shows | "Faded with 9", then "Faded without 9", in a green sign over the grid for a second. The tap reaches the grid | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| C16 | Fade sign from a tab (new in 0.7.1) | Tap − in Combinations, then 9 on the number pad | "Faded with 9" shows over the grid, not over the pad | – | [ ] | [ ] |
| C17 | Calculator − and ! (new in 0.2.9) | Open the Calculator (Calc tab), set a size and total; tap − then a digit, ! then a digit; hold − to lock | The Calculator's combinations fade, not the cage's; the sign and lock as in Combinations | – | [ ] | [ ] |
| C18 | Calculator Reset (new in 0.2.9) | Fade two Calculator combinations, tap the Calculator's Reset tab | The Calculator's combinations come back; the Combinations window is unchanged | – | [ ] | [ ] |
| C19 | Calculator tab row (new in 0.2.9) | Open the Calc tab | Tabs in order: ∑+, −, !, Reset | – | [ ] | [ ] |
| C27 | , and . (new in 0.6.0) | Select a cage; press . then the arrows, Enter, H, R, Esc; press , and type a total, then the down arrow | . goes into Combinations: arrows move, Enter fades, H hides, R resets, Esc goes back; , goes into the Calculator, and down goes to its combinations | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| C28 | W shows a digit (new in 0.6.0) | Put the cursor on a placed digit, press W, then W again | Its rings show, then go | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| C29 | Space picks cells (new in 0.6.0) | Select two cells; press Space, move with the arrows, Space on a third cell, then type a digit | The two stay selected with a green outline on the cursor; Space adds the third; the digit goes in all three | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| C30 | Alt+M and Alt+, (new in 0.6.0) | Press Alt+M, move with the arrows, Esc; then Alt+, | The Puzzle Menu takes the keyboard and Esc goes back; Alt+, opens Preferences | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| C31 | Arrow starts at R1C1 (new in 0.6.0) | Reload a puzzle, click outside the grid, press an arrow | The cursor starts at R1C1 | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| C32 | Safe Enter (new in 0.6.0) | Alt+A, Tab to No, Enter | The question closes and the grid is unchanged | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| C33 | Esc never changes the grid (new in 0.6.0) | With cells selected, press Esc several times | Each press steps back one thing; digits, marks and your selection stay | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| C34 | Green signs (new in 0.7.1) | Press Backspace (Undo), Shift+Backspace, F, C, W, Space and R in turn; then press Shift+Backspace with nothing to redo | Each shows a see-through square, half the grid wide, with a symbol and a line under it (icons for Undo and Redo, "Pick cells" for Space), one at a time; the Redo with nothing to redo is grey and struck through | [ ] | [ ] | [ ] |
| C36 | Tab to the first combination (new in 0.6.4) | Type a Calculator total and size, then Tab from the Size box | The keyboard goes to the Calculator's first combination | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| C37 | Thicker rings (new in 0.6.4) | Double-tap or W on a placed digit that is also in some notes | Thick dashed rings where it's placed, thick dotted where it's in notes | [ ] | [ ] | [ ] |
| C38 | Arrows in Combinations (new in 0.6.5) | Select a cage, press ., then the arrows up, down, left and right | The keyboard moves between the combinations, the nearest row first | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| C40 | Cross-hatch view (new in 0.7.0) | Double-click (or double-tap) a placed digit that is in a few rows and boxes, or press W | Light pink tint and a dotted line through each row and column with the digit, out to the edges; a little more tint on each box with it; the rings as before | [ ] | [ ] | [ ] |
| C41 | Cross-hatch off (new in 0.7.0) | Turn off "With a digit shown: tint its rows, columns and boxes, with a dotted line through its rows and columns"; double-click the digit again | Only the rings | [ ] | [ ] | [ ] |

## Long-press menu (new in 0.1.0)

Touchscreen only. Until Shortcuts 0.5.0 these were Shortcuts tests (C20 to C26).

| # | Test | Do this | You should see | Laptop/Desktop | Touchscreen phone | Touchscreen tablet |
| --- | --- | --- | --- | --- | --- | --- |
| U1 | Long-press menu | Select cells, long-press another cell; switch tabs; then close with ✕, a tap outside, and a key, in turn; repeat in dark mode | Tabs Select, Clear, Notes and ✕; the selection stays; closes each way; dark in dark mode. Tablet: the menu sits well on the wider screen, upright and sideways | – | [ ] | [ ] |
| U2 | Select a unit | Long-press a cell, Select tab, then Row, Column, Box, Cage, Band, Stack | The row, column, box, cage, band (three rows of boxes) or stack (three columns of boxes) is selected | – | [ ] | [ ] |
| U3 | Grow the selection | Long-press a cell in row 1, Select tab: + below Row twice; + right of Column; a + round Box; hold a + before letting go; try a + at the grid's edge | Rows 2 and 3 added one at a time, then a column, then a box; holding tints what it adds; the edge + is greyed; the menu stays open | – | [ ] | [ ] |
| U4 | Add to the selection | Turn on "With cells selected, the menu's Row, Column, Box and Cage add to the selection". With cells selected, long-press another cell, Select tab, Row (then Column, Box, Cage) | The unit is added to the selection; an amber dot shows an overlap | – | [ ] | [ ] |
| U5 | Clear tab | Fill a box with values, marks and colours; long-press in it, Clear tab: Box, then Values; then Pencil marks; Colours; then Grid, All; then Undo | Each clears only what it names; Grid is red; Colours shows only with Cell colours installed; each Clear is one Undo step | – | [ ] | [ ] |
| U6 | Clear corner marks | Give a box some corner marks; long-press in it, Clear tab: Box, then Corner marks; then All; then Undo | Corner marks offered (with Corner marks installed); each clears the box's corner marks; All clears them with everything else; one Undo brings them back | – | [ ] | [ ] |
| U7 | Select on release | Select three cells. Put a finger on another cell and hold; then lift. Then tap a cell; then drag across three cells | While held: a light highlight, the three cells stay selected and the popup opens over them. A tap selects on lift. A drag selects from the first cell as before | – | [ ] | [ ] |
| U8 | Select on release off | Turn off "A tap selects when you lift your finger, so a long press keeps the selection"; long-press a cell | The site selects the pressed cell as your finger lands | – | [ ] | [ ] |
| U9 | Two fingers never open the menu | Put two fingers on the grid, the second a moment after the first, and hold them still for a second; then use two fingers to select as you usually do | No long-press menu opens; two fingers select cells just as the site does without the scripts | – | [ ] | [ ] |
| U10 | Without Shortcuts (new in 0.1.0) | Turn Shortcuts off in the DKS Scripts panel; long-press a cell; open the Notes and Mag tabs | The menu still opens with Select, Clear, Notes (with Cell notes) and Mag (with Magnify), and each works | – | [ ] | [ ] |
| U11 | Right-click or L (new in 0.2.0) | Select two cells; right-click a third; close; press L; hover over the menu's buttons | The menu opens at the cell and your selection stays; L opens it at the cursor; hovering shows what a button would add or clear | [ ] | – | – |
| U12 | Menu by keyboard (new in 0.3.0) | Open the menu with L; press 1 to 4; in Select press R, then B; in Clear press E, then V; open Notes; then Esc | 1 to 4 change tab; R and B select; E then V clears the selection's values; in Notes the keyboard is in the note; Esc closes | [ ] | – | – |
| U13 | Right-click off (new in 0.2.0) | Turn off "Laptop/Desktop: right-click a cell, or press L, for this menu"; right-click a cell | The site selects the cell; no menu | [ ] | – | – |

## Snapshots

| # | Test | Do this | You should see | Laptop/Desktop | Touchscreen phone | Touchscreen tablet |
| --- | --- | --- | --- | --- | --- | --- |
| N1 | Take and roll back | Enter some digits and notes, take a snapshot (Laptop/Desktop: Puzzle Menu, Snapshots...; Touchscreen: right of the More... row), change the grid, roll back | The grid is back as it was; the timer isn't changed | [ ] | [ ] | [ ] |
| N2 | Undo a rollback | Right after N1, Undo | The changes after the snapshot come back | [ ] | [ ] | [ ] |
| N3 | Keys | Alt+N, change something, Alt+Backspace | Snapshot taken; rolled back to it | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| N4 | Limit | Take 11 snapshots | Only 10 are kept | [ ] | [ ] | [ ] |
| N5 | Z list (new in 0.2.0) | Take two snapshots; press Z; up and down; R; Z, D, then C; D then Y; T; Esc | The list opens with the keyboard in it; R rolls back; D asks first (C cancels, Y deletes); T takes one; Esc closes | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| N6 | Delete asks first (new in 0.2.0) | In the snapshot list, tap a delete | It asks: Yes, delete or Cancel | [ ] | [ ] | [ ] |
| N7 | Snapshot signs (new in 0.2.2) | Press Alt+Backspace with no snapshots; Alt+N; Alt+N again with no change; change a cell, Alt+Backspace, then Alt+Backspace again | Grey "No snapshot"; "Saved" with its number; grey "Nothing new"; "Rolled back"; grey "Already matches" | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |

## Peers and conflicts

| # | Test | Do this | You should see | Laptop/Desktop | Touchscreen phone | Touchscreen tablet |
| --- | --- | --- | --- | --- | --- | --- |
| P1 | Tints | Tap a cell | Its row, column, box and cage are tinted | [ ] | [ ] | [ ] |
| P2 | Repeated digit | Put the same digit twice in a row | Both in red | [ ] | [ ] | [ ] |
| P3 | Cage adds up wrong | Fill a cage with digits that don't add up to its total | The cage tints red | [ ] | [ ] | [ ] |
| P4 | Ruled-out notes | Note 5 in a cell, place 5 in its row | The note 5 turns red | [ ] | [ ] | [ ] |
| P5 | Naked set in a cage (new in 0.1.6) | Turn on "Red notes that a naked set in a cage rules out". In a cage of 3 or more cells, note 2 5 in two cells and 2 5 7 in a third; then do the same with two cells in one row of the cage | The 2 and 5 in the third cell turn red; with the pair in one row, 2 and 5 also turn red in notes elsewhere in that row | [ ] | [ ] | [ ] |
| P6 | Three-cell set and a whole cage (new in 0.1.6) | Note 1 2, 2 3 and 1 3 in three cells of a 4-cell cage, and 1 4 in the fourth; then in a 2-cell 17 cage note 8 9 in both cells | The 1 in the fourth cell turns red; 8 and 9 turn red in other notes of any row, column or box holding the whole 17 cage | [ ] | [ ] | [ ] |
| P7 | Naked set across cages (new in 0.1.6) | Turn on "Red notes that a naked set across cages rules out". In one row, note 3 6 in two cells of different cages, and 3 6 8 in another cell of the row | The 3 and 6 in the other cell turn red | [ ] | [ ] | [ ] |
| P8 | What doesn't count (new in 0.1.6) | With both on: put a pair in corner marks only, not notes; then make a set in notes and turn both switches off | Corner marks make nothing red; switched off, the red notes from sets go | [ ] | [ ] | [ ] |
| P9 | X removes red notes (new in 0.2.1) | Note 3 5 in a cell, place 5 in its row; with the cursor on the cell press X; then Undo | The red 5 goes; 3 is left as the only note, so it goes in as the value; one Undo brings back both notes | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| P10 | X on a selection (new in 0.2.1) | Make red notes in several cells, select up to 9 of them, press X. Then select two cells that see each other, each left with only the same digit, press X | The red digits go from all of them; the two cells that would get the same digit stay notes | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| P11 | X off (new in 0.2.1) | Turn off "X removes the red notes from the selected cells"; press X on a red note | Nothing changes | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| P12 | X sign (new in 0.2.2) | Press X on a cell with red notes; then on a cell without | A green sign, then a grey one | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |

## Innies and outies

| # | Test | Do this | You should see | Laptop/Desktop | Touchscreen phone | Touchscreen tablet |
| --- | --- | --- | --- | --- | --- | --- |
| I1 | Sums | Select rows 1 to 3 | The Combinations panel shows the innie and outie sums | [ ] | [ ] | [ ] |
| I2 | Outlines | As I1 | Innies outlined solid, outies dashed | [ ] | [ ] | [ ] |
| I3 | Added cage | Select row 9 plus the cells of a cage poking out of it | "R9C6 − R8C2 = −1" style line; left-out cells listed | [ ] | [ ] | [ ] |
| I4 | Pairs | Select whole units with one innie and one outie | The pair is listed under the sums | [ ] | [ ] | [ ] |
| I5 | Overlap | Select row 9 and column 3 | A note saying why it can't count | [ ] | [ ] | [ ] |
| I6 | Cage clues count (new in 0.3.0) | With Cage clues, on Greater-Than puzzle 1832: write 16 in the cage at R4C3 and 9 in the one at R4C6, then select row 4 | Innies 17 and R5C1 = 4, in orange, with a warning that they use your clues. Take one clue off: the panel names that cage ("The cage at R4C6 has no sum") | [ ] | [ ] | [ ] |
| I7 | Small window (new in 0.3.0) | On a phone, select several rows so the list is long | Each sum sits beside its name, and the list scrolls | | [ ] | [ ] |

## Cell notes

| # | Test | Do this | You should see | Laptop/Desktop | Touchscreen phone | Touchscreen tablet |
| --- | --- | --- | --- | --- | --- | --- |
| E1 | Write a note | Select two cells, tap the Notes tab (or N; Touchscreen also: the Notes button or the Notes tab in the long-press menu), write, save | The note box starts "R4C3, R5C3: "; a coloured letter shows on both cells | [ ] | [ ] | [ ] |
| E11 | Notes in the long-press menu (new in 0.4.7) | Select two noted cells in one note, long-press, Notes tab; edit, Save. Then on plain cells: write, Save; All notes; Delete | Opens that note ready to edit; a new note for plain cells; All notes opens the Notes panel; Delete removes it | – | [ ] | [ ] |
| E12 | Notes box in dark mode (new in 0.4.8) | Turn on dark mode in Preferences, select a cell, long-press, Notes tab | The Notes box has a dark background and white text | – | [ ] | [ ] |
| E13 | Letter place (new in 0.4.10) | Put four notes on one cell; put a note on a cell with a cage sum; add corner marks to a noted cell | Letters in the middle of the top edge: 2 letters and a + for four notes; in the sum cell one letter right of the sum; corner marks stay clear of the letters | [ ] | [ ] | [ ] |
| E14 | Start with (new in 0.4.12) | Select R5C4 then R5C5, open a new note; tap each Start with button in turn; then type a second line and tap A + B = again. Test upright and sideways | "R5C4, R5C5:", "R5C4 + R5C5 =", "R5C4 − R5C5 =", "R5C4 = R5C5 +", "R5C4 = R5C5 −", "R5C4 = R5C5"; each tap changes only the first line, so the second line stays | [ ] | [ ] | [ ] |
| E15 | Start with three cells (new in 0.4.12) | Select R5C4, R5C5, R5C6 in that order, new note, tap A = B + | "R5C4 = R5C5 + R5C6 +" | [ ] | [ ] | [ ] |
| E16 | Start with one cell (new in 0.4.12) | Select one cell, new note, tap each Start with button | Only A, B: works; the others do nothing | [ ] | [ ] | [ ] |
| E17 | Order strip (new in 0.4.13) | After E15, drag R5C6 onto R5C4 in the strip; then tap R5C5 and then R5C6. Test upright and sideways | The strip shows under the starters; the cells swap each time and the first line follows, with the signs where they were | [ ] | [ ] | [ ] |
| E18 | Save at the top (new in 0.4.13) | Long-press a cell, Notes tab, type a note with the on-screen keyboard up; tap Save beside ✕ | The note is saved without closing the keyboard first | – | [ ] | [ ] |
| E19 | Note colours (new in 0.4.14) | On a puzzle with no notes, write six notes on different cells | Letters A to F come out teal, brown, blue, amber, purple, olive; each easy to tell from the one before | [ ] | [ ] | [ ] |
| E20 | Notes by keyboard (new in 0.5.0) | Select two cells, press N, press Alt+2, type, then Ctrl+Enter. Open the note again, Tab to the order strip, press the right arrow | Alt+2 puts in the second starter; Ctrl+Enter saves; the right arrow moves the cell in the strip | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| E21 | Draft kept (new in 0.5.0) | Start a new note, type a few words, press Esc twice; then N on the same cells | The half-written note is still there | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| E22 | Delete asks first (new in 0.5.0) | Delete a note; then delete a puzzle's notes in Saved notes | Each asks: Yes, delete or Cancel | [ ] | [ ] | [ ] |
| E23 | One Save at the top (new in 0.5.0) | Long-press a cell, Notes tab, type with the on-screen keyboard up | One Save, at the top under ✕ | – | [ ] | [ ] |
| E24 | Peek by hover (new in 0.6.1) | Rest the mouse on a cell's note letters for a moment; then click the cell | A see-through box with that cell's notes shows below the letters; the click still selects the cell | [ ] | – | – |
| E25 | Peek by selecting (new in 0.6.1) | Select exactly a note's cells; then tap a cell under the box; upright and sideways | A see-through box with the note shows; the tap goes through it to the grid | – | [ ] | [ ] |
| E26 | Peek settings (new in 0.6.1) | Turn off "Laptop/Desktop: rest the mouse on a letter to see its notes" and "Touchscreen: select a note's cells to see it"; repeat E24 and E25 | No peek boxes | [ ] | [ ] | [ ] |
| E27 | Letters keep their spot (new in 0.6.1) | Put a note on a cell with a cage sum and on one without, in the same row | The letter sits in the same spot in both, moved right only where the cage sum would be under it | [ ] | [ ] | [ ] |
| E28 | Saved and deleted signs (new in 0.6.3) | Save a new note, change it and save, then delete it | A pencil and "Note saved"; its letter; its letter and "Note deleted" | [ ] | [ ] | [ ] |
| E2 | Note box and keyboard | Write a note | The box moves above the on-screen keyboard | – | [ ] | [ ] |
| E3 | Tab shows the count (new in 0.4.5) | Select a cell with two notes, then a plain cell | ✎2, then ✎, on both layouts; the tabs are one 33px row | [ ] | [ ] | [ ] |
| E4 | Opens the note you selected | Select a noted cell, tap the tab; then select a noted and a plain cell | Opens that note; a mix starts a new note | [ ] | [ ] | [ ] |
| E5 | Tab stays | Select nothing, then change the Combinations view a few times | The Notes tab is always there | [ ] | [ ] | [ ] |
| E6 | Notes list | Open the list, open a note | Its cells are tinted | [ ] | [ ] | [ ] |
| E7 | Keep the Calculator | Set the Calculator, save it in a note, clear it, put it back from the note | Size, total and fades come back | [ ] | [ ] | [ ] |
| E8 | Saved notes | Open Saved notes | Every puzzle with notes; open, export, delete, archive work | [ ] | [ ] | [ ] |
| E9 | Export and import notes | Export notes, delete one, import | It comes back | [ ] | [ ] | [ ] |
| E10 | Start Again | Start Again on a puzzle with notes | Its notes are gone | [ ] | [ ] | [ ] |
| E29 | Room for a clue (new in 0.6.2) | With Cage clues, on a Greater-Than puzzle: put a note on a cell that has a clue, then select a cell whose clue tag shows | The note letter moves right of the clue; the note box opens below the selection, not over the tag | [ ] | [ ] | [ ] |
| E30 | Letters and corner marks (new in 0.6.4) | Put a note on a few cells; add corner marks to one of them (top right, then middle), then take them off | The letter stays in the middle of the top edge until a mark would be under it, then moves just far enough; it never overlaps a mark, and goes back when the marks go | [ ] | [ ] | [ ] |
| E31 | Letter beside a ? (new in 0.6.4) | With Cage clues, on a Greater-Than puzzle: in a corner cell, put a note and a range clue that shows as ?, then add four corner marks | The letter stays in the middle beside the ?; nothing overlaps | [ ] | [ ] | [ ] |

## P-lock

| # | Test | Do this | You should see | Laptop/Desktop | Touchscreen phone | Touchscreen tablet |
| --- | --- | --- | --- | --- | --- | --- |
| L1 | Change the mode | Alt+P three times (Touchscreen: long-press ↑; Laptop/Desktop: also click the "P ↗ P" tab beside ✎) | Normal, Value lock, Pencil lock, Normal | [ ] | [ ] | [ ] |
| L2 | Short tap still promotes | Touchscreen: short tap on ↑ | It promotes as usual, no mode change | – | [ ] | [ ] |
| L3 | Value lock | In Value lock, type a digit in a cell with marks; type it again | Marks cleared, value in; again removes it | [ ] | [ ] | [ ] |
| L4 | Pencil lock | In Pencil lock, type digits in an empty cell; remove all but one | Marks only; the last mark stays a mark | [ ] | [ ] | [ ] |
| L5 | Mode shown and sign (new in 0.1.8) | Change the mode three times; tap the grid during the sign | Green big P (Value) or small P (Pencil); a green sign over the grid saying "Value lock", "Pencil lock", then "Normal"; the tap goes through | [ ] | [ ] | [ ] |
| L6 | Starts at Normal | Reload the page | Normal | [ ] | [ ] | [ ] |
| L7 | In the site's key list | Open "Other keyboard shortcuts" | "Alt+P - Toggle entry lock" | [ ] | – | – |

## Advanced calculator

| # | Test | Do this | You should see | Laptop/Desktop | Touchscreen phone | Touchscreen tablet |
| --- | --- | --- | --- | --- | --- | --- |
| A1 | Open it | Select cells across two cages, then the ∑+ tab (Touchscreen: in the Calc tab, first in its row) (new in 0.1.10) or Shift+K | The panel opens with the cells | [ ] | [ ] | [ ] |
| A2 | Total | Select a whole cage; then a part cage | The total fills in; for the part cage you type it | [ ] | [ ] | [ ] |
| A3 | Reads notes and the board | Note some cells, place a digit in a row, open it | Digits follow the notes, less placed digits; "Ruled out by the board" lists each with its reason | [ ] | [ ] | [ ] |
| A4 | Cage digits | Note a 17 cage 8 9 in both cells; open it on other cells of that row | 8 and 9 ruled out; off when the setting is off | [ ] | [ ] | [ ] |
| A5 | Pairs, triples and quads | Turn the setting on; make a pair in your notes | Its digits are ruled out in the rest of the row, column or box | [ ] | [ ] | [ ] |
| A6 | Combinations | Tap a combination | It fades; ways counts show | [ ] | [ ] | [ ] |
| A7 | Fill notes | Fill notes, then Undo | Digits written as notes; one Undo removes them all | [ ] | [ ] | [ ] |
| A8 | Panel on Touchscreen | Open it, then type the total | Phone: fills the space below the grid, covers the ad only while open, moves above the on-screen keyboard. Tablet: stays over the controls | – | [ ] | [ ] |
| A9 | Time limit | Select many empty cells with no notes | Stops after about 8 seconds and suggests adding notes | [ ] | [ ] | [ ] |
| A10 | Calculator by keyboard (new in 0.2.0) | Select cells, Shift+K; type a total; down arrow; arrows and Enter; F; U; open it again and press Esc from the combinations | It starts in the Total box; Enter fades a combination; F fills notes; U unfades all; Esc closes from anywhere, and Shift doesn't stick | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |

## Cell colours (new in 0.1.1, several colours new in 0.2.0, colours only from 0.5.0)

Colours go in through Entry modes (Y tests). On Laptop/Desktop, D gives colours and A numbers.

| # | Test | Do this | You should see | Laptop/Desktop | Touchscreen phone | Touchscreen tablet |
| --- | --- | --- | --- | --- | --- | --- |
| O1 | Colour from a key | Select two cells, hold 4, tap the green flag | Both cells turn green, under the digits, marks and cage lines | – | [ ] | [ ] |
| O2 | Digits on lift | Tap and lift 5 on a cell | 5 goes in when you lift your finger | – | [ ] | [ ] |
| O3 | Colour dots | Look at the number pad | A small dot of each key's colour | – | [ ] | [ ] |
| O4 | Colour pad | Hold a key, tap the colour wheel; tap 6; then CLEAR | The pad shows colours; the cells turn blue; CLEAR takes the colour off | – | [ ] | [ ] |
| O5 | Back to numbers | On the colour pad, hold a key; tap its digit, then the number pad icon | The digit goes in; the number pad comes back | – | [ ] | [ ] |
| O6 | Same colour removes it | Colour cells red, then red again | Red comes off | – | [ ] | [ ] |
| O12 | Several colours (new in 0.2.0) | Colour a cell red, then blue; then add green and yellow | 2 colours: a slash from the top-left corner; 4: an X; slices in colour order, clockwise | – | [ ] | [ ] |
| O14 | Add or take off (new in 0.2.0) | Select a red cell and a plain cell, give them red; then give both red again | First red is added to the plain cell; then both lose red | – | [ ] | [ ] |
| O13 | CLEAR (new in 0.2.0) | On the colour pad, select a multi-colour cell, CLEAR; then Undo | Every colour comes off; one Undo puts them all back | – | [ ] | [ ] |
| O7 | Undo | Colour cells, then Undo | The colour change is undone in one step | – | [ ] | [ ] |
| O8 | Selection | Select coloured cells | Colour at 75% under the pink highlight, outline round the selection | [ ] | [ ] | [ ] |
| O9 | Dark mode | Turn on dark mode | The dark palette, easy to read | [ ] | [ ] | [ ] |
| O10 | Saved | Reload the puzzle; open it on the other layout | Colours come back on both layouts | [ ] | [ ] | [ ] |
| O23 | Clear takes colours off (new in 0.3.2) | Colour two cells that have digits or marks, select them, then CLEAR (Touchscreen) or C in number mode (Laptop/Desktop); then Undo | Digits, marks and colours all go; one Undo brings all of them back | [ ] | [ ] | [ ] |

## Corner marks (new in 0.1.5)

Corner marks go in through Entry modes: on Laptop/Desktop S, on Touchscreen hold a number key and tap its corner mark, or use the corner pad.

| # | Test | Do this | You should see | Laptop/Desktop | Touchscreen phone | Touchscreen tablet |
| --- | --- | --- | --- | --- | --- | --- |
| X1 | Put a mark | Select two cells, put in corner mark 7 | 7 in the top-right corner of both, small, clear of the site's own marks | [ ] | [ ] | [ ] |
| X2 | Add or take off | Select a cell with 7 and one without, put in 7; then 7 again | First 7 is added to the plain cell; then both lose it | [ ] | [ ] | [ ] |
| X3 | Order | In one cell put 9, 1, 5, 3, 2, 8, 4 | 1 top right, 2 bottom right, 3 bottom left, 4 top left, 5 middle bottom, 8 middle right, 9 middle left | [ ] | [ ] | [ ] |
| X4 | Up to 7 | Try an eighth mark in the same cell | No eighth mark; the middle of the top edge stays free | [ ] | [ ] | [ ] |
| X5 | Cage sum cell | Put 4 corner marks in a cell with a cage sum | The top-left mark sits right of the sum, not over it | [ ] | [ ] | [ ] |
| X6 | Hidden under a digit | Place a digit in a cell with marks; then take it out | The marks hide, then come back | [ ] | [ ] | [ ] |
| X7 | Clear | Select cells with digits and corner marks, CLEAR (Touchscreen) or C in number mode (Laptop/Desktop); then Undo | Digits and corner marks go; one Undo brings them all back | [ ] | [ ] | [ ] |
| X8 | Undo | Put in a mark, then Undo | Undone in one step | [ ] | [ ] | [ ] |
| X9 | Saved | Reload the puzzle; open it on the other layout | The marks come back on both layouts | [ ] | [ ] | [ ] |
| X10 | Dark mode | Turn on dark mode | Marks easy to read | [ ] | [ ] | [ ] |
| X11 | In Mag (new in 0.1.6) | Put corner marks in a cell, open Mag on its box | The marks keep their size, in their corners | [ ] | [ ] | [ ] |
| X12 | Start Again (new in 0.1.8) | Put corner marks in a few cells; Start Again and confirm | Every corner mark is gone | [ ] | [ ] | [ ] |
| X13 | Room for a clue (new in 0.1.9) | With Cage clues: put a corner mark in the top left of a cell holding a number clue | The mark sits right of the clue, not over it | [ ] | [ ] | [ ] |

## Entry modes (new in 0.1.0)

Install Cell colours and Corner marks too, unless a test says otherwise.

| # | Test | Do this | You should see | Laptop/Desktop | Touchscreen phone | Touchscreen tablet |
| --- | --- | --- | --- | --- | --- | --- |
| Y1 | Hold flag | Select cells, hold 4 | A flag with the green colour and corner mark 4, then the colour wheel and the corner pad icon; tap the colour, then the corner mark: each goes in | – | [ ] | [ ] |
| Y2 | Digits on lift | Tap and lift 5 on a cell | 5 goes in when you lift your finger; small colour dots on the keys | – | [ ] | [ ] |
| Y3 | Corner pad | Hold a key, tap the corner pad icon; tap 3; then CLEAR | 1 2 3 4 over the grid; the pad's digits are white; 3 goes in a corner; CLEAR takes the corner marks off | – | [ ] | [ ] |
| Y4 | Colour pad and back | Hold a key, tap the colour wheel; tap 6; hold a key, tap the number pad icon | The colour ring over the grid; the cells turn blue; 123 over the grid and the number pad is back | – | [ ] | [ ] |
| Y5 | FILL still fills | Select an empty cell; tap FILL quickly | The cell fills as the site does; no flag opens | – | [ ] | [ ] |
| Y6 | Mode keys (changed in 0.2.0) | Select cells: D then 4; S then 4; A then 4; D then Escape, then 4 | Green colour; corner mark 4; digit 4; Escape leaves colour mode on, so 4 gives the colour | [ ] | – | – |
| Y7 | C and Backspace in a mode | In D mode press C; in S mode press C; then Backspace | C clears only colours, then only corner marks; Backspace is still Undo | [ ] | – | – |
| Y8 | Mode tab | Click the tab beside ✎ and P-lock a few times | 123, the corner icon, the colour wheel (green border), then 123 again; the mode follows | [ ] | – | – |
| Y9 | Colour bar | In colour mode, click a colour in the bar under the grid | The selected cells get that colour; the bar is gone in other modes | [ ] | – | – |
| Y10 | Mode sign (new in 0.3.0) | Press D, S, then A | The colour ring and Colours, 1 2 3 4 and Corner marks, then 123 and Numbers, each in a green sign over the grid | [ ] | – | – |
| Y11 | Key list | Open Intro & Shortcuts | "A - Number mode", "S - Corner mark mode" and "D - Colour mode" in the keyboard list | [ ] | – | – |
| Y12 | O retired | Press O | Nothing happens | [ ] | – | – |
| Y13 | One script only | Turn off Corner marks: hold a key, press S. Turn it on and turn off Cell colours: hold a key, press D | No corner buttons and S does nothing; then no colour buttons and D does nothing | [ ] | [ ] | [ ] |
| Y14 | Settings off | Turn off "Touchscreen: hold a number key ..."; then "Laptop/Desktop: A numbers ..." | The number pad works as the site's own; A, S and D do nothing, and the tab and colour bar are gone | [ ] | [ ] | [ ] |
| Y15 | Escape order (changed in 0.2.0) | Laptop/Desktop: in D mode, press M, then Escape twice | First Escape closes Mag; the second leaves D mode on | [ ] | – | – |
| Y16 | Corner pad shows CLEAR (new in 0.1.4) | Put corner marks (and nothing else) in a cell, select it, switch to the corner pad; tap CLEAR; Undo | The pad shows CLEAR, not FILL; CLEAR takes only the corner marks off; Undo brings them back | – | [ ] | [ ] |
| Y17 | Colour pad shows CLEAR (new in 0.1.4) | Give a cell with a digit a colour, select it, switch to the colour pad; tap CLEAR | The pad shows CLEAR; only the colour goes, the digit stays | – | [ ] | [ ] |
| Y18 | Number pad CLEAR (new in 0.1.4) | On the number pad: select a cell with a digit, a colour and a corner mark, tap CLEAR; Undo | CLEAR takes everything off; Undo brings it all back | – | [ ] | [ ] |
| Y19 | Clear flag on the corner pad (new in 0.1.5) | Give two cells corner marks and a colour, select them, switch to the corner pad; hold CLEAR; tap All | A flag opens just below CLEAR, over the number pad, with Digit, Pencil, Corner, Colour and All; All clears them and closes the flag | – | [ ] | [ ] |
| Y20 | Clear flag from FILL (new in 0.1.5) | On the number pad, select a cell with only corner marks and a colour; hold FILL; tap Corner, then Colour; then Undo twice | Digit and Pencil are greyed; Corner takes the corner marks off and the flag stays open; Colour takes the colour off and the flag closes (nothing left); each Undo brings one back | – | [ ] | [ ] |
| Y21 | Take a digit off, keep corner marks (new in 0.1.5) | Put corner marks in a cell, then a digit over them; hold CLEAR; tap Digit; tap outside the flag | The digit goes and the corner marks show again; the tap outside closes the flag | – | [ ] | [ ] |
| Y22 | Flags stay, with a ✕ (new in 0.2.0) | Hold a number key for its flag and wait a few seconds; then tap its ✕ | The flag stays until you tap ✕ or outside it | – | [ ] | [ ] |
| Y23 | Clear signs (new in 0.3.0) | Laptop/Desktop: S, then C on a cell with corner marks, then on one without; D, then C on a coloured cell | "Corner clear", then a grey one; then "Colour clear" | [ ] | – | – |

## Magnify (new in 0.1.1)

Install the Long-press menu too (the Touchscreen way in is its Mag tab).

| # | Test | Do this | You should see | Laptop/Desktop | Touchscreen phone | Touchscreen tablet |
| --- | --- | --- | --- | --- | --- | --- |
| G1 | Open Mag | Touchscreen: long-press a cell in box 5, then Mag (last tab before ✕). Laptop/Desktop: put the cursor in box 5, press M | Box 5 and the ring of cells round it fill the grid's space, about 1.8x; nothing else on the page moves; the ad stays put | [ ] | [ ] | [ ] |
| G2 | Play in Mag | In Mag, enter a digit, pencil marks, a colour and a corner mark; write a note; long-press a cell | Each goes in the right cell; the long-press menu works | [ ] | [ ] | [ ] |
| G3 | Edge tabs | Tap R at the bottom, C on the right, B on the left | One row down, one column right, one box left | [ ] | [ ] | [ ] |
| G4 | Corner tabs | Tap a corner's B, then its RC | One box diagonally, then one row and one column diagonally | [ ] | [ ] | [ ] |
| G5 | Grid edge | Move the view to the top-left corner of the grid | The view stops at the edge; tabs that can't move are greyed | [ ] | [ ] | [ ] |
| G6 | Map | Look at the map at the top right; tap it | The whole grid small with the cells in view lit; the tap goes back to the whole grid | [ ] | [ ] | [ ] |
| G7 | Arrow keys | In Mag, move the cursor with the arrow keys past the view's edge | The view slides to keep the cursor in sight | [ ] | – | – |
| G8 | Box and diagonal keys | Ctrl+Right; Home; Page Down; Ctrl+End | One box right; one box up-left; one box down-right; one row and one column down-left | [ ] | – | – |
| G9 | Mouse wheel | Over the grid in Mag, wheel down; Shift+wheel | One row down; one column across | [ ] | – | – |
| G10 | Escape | Open the long-press menu in Mag; Escape; Escape (Touchscreen: ✕, then the map) | The menu closes, then Mag closes | [ ] | [ ] | [ ] |
| G11 | Sharp and dark | Open Mag in light and in dark mode | Lines, sums and digits sharp; the tabs and map easy to read | [ ] | [ ] | [ ] |
| G12 | Sideways | Hold the phone sideways; on the tablet, upright and sideways | Phone: the site's "turn upright" screen, no Mag; tablet: Mag works both ways | – | [ ] | [ ] |
| G13 | Setting off | Turn off "Laptop/Desktop: M for Mag ..."; press M, Ctrl+arrows, the wheel | Nothing happens; the tabs and the long-press menu still work | [ ] | – | – |
| G14 | Ctrl+Shift+arrows (new in 0.2.0) | In Mag, press Ctrl+Shift+right, then Ctrl+Shift+down | The view moves one column, then one row | [ ] | – | – |

## Site fixes (new in 0.1.0)

| # | Test | Do this | You should see | Laptop/Desktop | Touchscreen phone | Touchscreen tablet |
| --- | --- | --- | --- | --- | --- | --- |
| Z1 | Calculator steps by 1 | Open the Calculator; press its up button (or the up arrow) in the total and the size boxes | Each goes up by 1 (8, 9, 10), not 8.1 | [ ] | [ ] | [ ] |
| Z2 | Fix off | Turn off "Calculator up and down buttons move by 1, not 0.1"; press up again | The site's own step is back | [ ] | [ ] | [ ] |

## Cage clues (new in 0.1.0)

On a Greater-Than puzzle (some cages have no sum). Q8 needs the Long-press menu.

| # | Test | Do this | You should see | Laptop/Desktop | Touchscreen phone | Touchscreen tablet |
| --- | --- | --- | --- | --- | --- | --- |
| Q1 | Write a number | Put the cursor in a cage with no sum, press =, type 16, Enter | 16 in orange where a cage sum would be; Combinations lists its combinations | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| Q2 | Write a range | As Q1 with 7-11 | The range shows; Combinations has a row for each total, 7 to 11, with its count | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| Q3 | Refused | Give a two-cell cage 30 | Not accepted; no clue | [ ] | [ ] | [ ] |
| Q4 | Range turns into ? | Give a cage a range, then put a note letter or a top-left corner mark in that cell | The range shows as ?; resting the mouse on it, or selecting a cell of the cage, shows it in a tag that goes after 3 seconds | [ ] | [ ] | [ ] |
| Q5 | Wide range | Give a cage a range with many totals (for a 3-cell cage, 7-20) | One total open at a time; a click or tap on a total opens it; the list scrolls by wheel, scroll bar or finger | [ ] | [ ] | [ ] |
| Q6 | Keys in Combinations | With Shortcuts, press . on a range; arrows, Right, Left, Enter, Alt+5; then F with Combination-aware Fill | Arrows move; Right opens and Left folds a total; Enter fades; Alt+5 fades in every total; F fills from the unfaded combinations | [ ] | [ ] (with a keyboard) | [ ] (with a keyboard) |
| Q7 | One Undo per clue | Write a clue, change it, then take it off with = then C; press Undo three times | Each Undo takes back one clue change | [ ] | [ ] | [ ] |
| Q8 | Clue tab | Long-press a cell of a cage with no sum, then Clue; type a range with the – button, then Clear; in portrait and landscape | The tab's digits write the clue; Clear takes it off; it fits the screen both ways | [ ] (right-click) | [ ] | [ ] |
| Q9 | Kept and Start Again | Write clues, reload the page; then Start Again | The clues and fades come back after the reload; Start Again takes them all off | [ ] | [ ] | [ ] |
| Q10 | Settings | Turn off "Combinations for a range, a row for each total", then "Combinations for a single-number clue" | Combinations stays empty for ranges, then for numbers too; the clues still show | [ ] | [ ] | [ ] |
| Q11 | Green sign (new in 0.1.2) | Save a clue, change it, clear it; then press = then C in a cage with no clue | A green sign each time; grey for the clear with no clue | [ ] | [ ] | [ ] |
| Q12 | Combined sum with a clue (new in 0.2.0) | On puzzle 1832, with 16 in the cage at R4C3 and 9 in the one at R4C6, select just those two cages | Combinations' "Combined sum" shows 25, in orange, with a warning under it | [ ] | [ ] | [ ] |
| Q13 | Ranges and the setting (new in 0.2.0) | Change the clue to a range and select again; then set it back to a number and turn off "Count a single-number clue in house sums (Combined sum, Innies and outies)" | No combined sum with the range; with the setting off, only the puzzle's own sums count | [ ] | [ ] | [ ] |
