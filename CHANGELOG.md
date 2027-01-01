# DKS Scripts release notes

What each script does, version by version, newest first. Every new version of a script gets an entry here when it reaches main.

The first entry for each script (2026-12-07) lists everything it does at that version. Earlier versions were built and tested before these notes began.

**Touchscreen** means the site's Touchscreen layout (also Touchscreen with a keyboard). **Laptop/Desktop** means the site's Laptop/Desktop layout. Every script has an on/off switch in the DKS Scripts panel and the Tampermonkey menu.

## Contents

- [Settings](#settings)
- [Combination-aware Fill](#combination-aware-fill)
- [Cell notes](#cell-notes)
- [Snapshots](#snapshots)
- [Innies and outies](#innies-and-outies)
- [Cell colours](#cell-colours)
- [Corner marks](#corner-marks)
- [Entry modes](#entry-modes)
- [Magnify](#magnify)
- [Cage clues](#cage-clues)
- [Site fixes](#site-fixes)
- [Advanced calculator](#advanced-calculator)
- [Peers and conflicts](#peers-and-conflicts)
- [Shortcuts](#shortcuts)
- [Long-press menu](#long-press-menu)
- [P-lock](#p-lock)
- [Calculator keeps selection](#calculator-keeps-selection)
- [Hide play buttons](#hide-play-buttons)
- [Mobile info bar](#mobile-info-bar)
- [Signed-out warning border](#signed-out-warning-border)

---

## Settings

### 0.7.1 (2027-01-01)

- Cell notes' letter setting says when letters move: only for a cage sum, a cage clue or a corner mark under them.

### 0.7.0 (2027-01-01)

- **Green signs row:** the one switch for every script's green signs is now a "Green signs" row just under Settings, on every page of the site, with its own Instructions. It moved here from Shortcuts: an "off" there carries over, and signs no longer go off when Shortcuts is switched off. The switch goes with Export and Import.
- Instructions for Shortcuts' cross-hatch view and for the new sign wording in Entry modes, P-lock, Snapshots, Cell notes and Cage clues.

### 0.6.18 (2027-01-01)

- Cage clues' and Innies and outies' Instructions say how a single-number clue counts in house sums, and Cage clues has the new setting.

### 0.6.16 and 0.6.17 (2027-01-01)

- Cage clues' green sign in its Instructions, and the one signs switch in Shortcuts' Info, now named "Green signs: one switch for every script’s see-through sign (shortcuts, actions, A/S/D modes, fades, P-lock)".

### 0.6.15 (2027-01-01)

- Update and install links for Cage clues and Site fixes.

### 0.6.13 and 0.6.14 (2027-01-01)

- Cage clues in the panel, with its Info and Instructions, and its = and Right/Left keys in the key list (/).

### 0.6.12 (2027-01-01)

- A row for the new **Site fixes** script, with its Info and Instructions (its install link comes with its gist).
- Instructions for everything below: F inside the Calculator and Combinations, the green signs and their switch, the note peek, thicker digit rings, and Corner clear and Colour clear.

### 0.6.7 (2027-01-01)

- Fix: the panel's list of scripts stays where you leave it, right down to the end. Dragging its scroll bar to the bottom no longer makes it jump back up while scripts announce themselves or update checks come back.

### 0.6.4 (2026-12-28)

- Fix: 0.6.3 didn't run, so the DKS Scripts menu items and Alt+/ were missing. They're back.

### 0.6.3 (2026-12-28)

- **Key list on / (Laptop/Desktop):** hold / (with or without Shift) on a puzzle to see every key, the site's and those of each script that's on; let go and it closes. Tap / instead to keep it open until Esc, / again, its ✕ or a click. In a pop-up, that pop-up's own keys come first. In the list, I opens the site's own instructions. The list fits the window: three columns, then smaller text, and it scrolls only as a last step.
- **Alt+/** opens and closes the DKS Scripts panel on every page. The panel works fully by keyboard: up and down arrows move through the scripts, Space switches one on or off, the right and left arrows (or Enter) open and close its row, and its tabs change between Info and Instructions.
- The panel's title, ✕ and top buttons, and Export and Import at the bottom, stay in place; only the list of scripts scrolls.
- Every pop-up of this script works the same way as the others: the keyboard goes inside when it opens, the arrows and Tab move, Enter or Space presses, each button's underlined letter presses it, and Esc closes it one step at a time. On close the keyboard goes back to the grid, with your selection kept. One look throughout: a ✕ at the top right, a fixed title, a green main button, and red deletes that ask first.
- Instructions for everything below, and the risk note says "The scripts take or send no personal data. Everything stays in your browser unless you export your settings."

### 0.5.38 (2026-12-26)

- Cell notes' Instructions: the order the note colours come in.

### 0.5.37 (2026-12-26)

- Peers and conflicts' Info and Instructions: the two new naked-set switches.

### 0.5.36 (2026-12-25)

- Cell notes' Instructions: the order strip, and Save beside the close in the long-press Notes tab.

### 0.5.35 (2026-12-25)

- Cell notes' Instructions: the "Start with" buttons.

### 0.5.34 (2026-12-24)

- The Long-press menu's install link, so the panel can install it and show "Update to x.y.z".

### 0.5.33 (2026-12-24)

- A row for the new **Long-press menu** script, with its Info and Instructions tabs.
- Shortcuts' Instructions are keys only now; Cell colours, Corner marks and Magnify say "with the Long-press menu" where they said "with Shortcuts".

### 0.5.32 (2026-12-24)

- Entry modes' Instructions: hold FILL or CLEAR for the clear flag (Digit, Pencil, Corner, Colour, and All on the colour and corner pads), in place of the old long press on FILL.

### 0.5.31 (2026-12-23)

- The author and copyright lines say Clark Burbidge.
- Entry modes' Instructions: the colour and corner pads always show CLEAR, and it takes off only that pad's marks. On the number pad, CLEAR takes everything off, and a long press on FILL takes off just the colours and corner marks.
- Corner marks' Instructions: Start Again takes every corner mark off the puzzle.

### 0.5.30 (2026-12-22)

- Licensed under the GNU General Public License, version 3 (GPL-3.0): a copyright and a license line at the top of the script, with no change to how it works.

### 0.5.29 (2026-12-21)

- Shortcuts' Instructions say two fingers on the grid still select cells as the site does, and never open the long-press menu.

### 0.5.28 (2026-12-21)

- Magnify's Instructions say "a small screen held sideways" in place of "a phone".

### 0.5.27 (2026-12-21)

- Magnify's install link.

### 0.5.26 (2026-12-21)

- New row, Info and Instructions for **Magnify**. Shortcuts' and Entry modes' Instructions mention Mag.

### 0.5.25 (2026-12-21)

- Entry modes' row gets its install link.

### 0.5.24 (2026-12-21)

- New rows, Info and Instructions for **Corner marks** and **Entry modes** (Entry modes' install link comes once its gist is ready).
- Cell colours' Instructions now point to Entry modes for putting colours in.
- On a puzzle, the timer pauses while the panel is open and starts again when you close it.

### 0.5.19 (2026-12-21)

- Cell colours' Instructions: the site's Clear takes colours off too, and a long press on FILL on Touchscreen (0.3.2).
- Code comments, with no change to how the panel works: a summary at the top of what Settings does and what it touches. It is the only script that uses the network, and only to read each script's version from its gist. There is also a plain note above each routine, so anyone can check the code before installing.

### 0.5.18 (2026-12-20)

- Cell colours' Instructions mention the sign over the grid when you switch pads on Touchscreen (0.3.1).

### 0.5.17 (2026-12-20)

- On Touchscreen the panel's width follows the screen: 80% of it, at least 360px (92% on narrower screens) and at most 720px. Phones look as before; tablets get a wider panel. Laptop/Desktop is unchanged.

### 0.5.16 (2026-12-20)

- Instructions for the new Touchscreen long-press menu (Shortcuts 0.4.2, Cell notes 0.4.7).

### 0.5.13 (2026-12-19)

- **Cell colours** joins the list, with its Install and Update links and Instructions, including Laptop/Desktop colour mode (0.3.0).
- Instructions say the Notes tab reads ✎ / ✎2 on every layout.

### 0.5.11 (2026-12-19)

- Instructions for Shortcuts' select on release (0.3.0), and the Add to the selection text says your selection stays while the popup adds to it.

### 0.5.10 (2026-12-19)

- Instructions for the fade sign (Shortcuts 0.2.8), the Touchscreen Calculator tabs (Shortcuts 0.2.9) and the ∑+ tab (Advanced calculator 0.1.10).

### 0.5.9 (2026-12-19)

- A "Use at your own risk" note in the Settings row's Info tab and Instructions: no warranty, install only from these links, read the code first, and no data is sent anywhere.

### 0.5.8 (2026-12-19)

- Instructions for the new Touchscreen tabs in Combinations (Shortcuts 0.2.7), the shorter ✎ tab (Cell notes 0.4.4) and P-lock's flash timing (0.1.3).

### 0.5.7 (2026-12-15)

- P-lock's Instructions mention its "Alt+P - Toggle entry lock" line in the site's keyboard list.
- The panel's Instructions say the top and bottom stay in place while the list scrolls.
- Every Instructions page uses the site's layout names, Laptop/Desktop and Touchscreen, instead of computer and phone.

### 0.5.6 (2026-12-15)

- **The panel's top and bottom stay in place**: the title, notes and show/hide buttons at the top, and Export, Import and Done at the bottom. Only the list of scripts scrolls.
- A new line above the Patreon ask: "DKS Scripts are unofficial and not associated with Daily Killer Sudoku, other than as a Patron, admirer and solver!"

### 0.5.5 (2026-12-15)

- P-lock's Instructions say how big the flash over the grid is and how long it lasts.

### 0.5.4 (2026-12-15)

- **P-lock** joins the list, right after Shortcuts, with its Install and Update links and Instructions.
- Instructions brought up to date for Advanced calculator and Cell notes on Touchscreen.

### 0.5.3 (2026-12-13)

- **Advanced calculator** joins the list, with its Install and Update links.
- Instructions brought up to date for Advanced calculator, Innies and outies, Shortcuts and Cell notes, and a line about the show/hide buttons and Remove from list.
- The note at the top now asks you to subscribe to the YouTube channel "to watch my new Killer Sudoku based videos and playlists".

### 0.5.2 (2026-12-12)

- **Remove from list:** on a page where a script isn't running (off the puzzle, shown from your last puzzle), its Info tab asks "Not running on this page. Uninstalled it?", and the button takes it off the panel.
- A script you uninstall now drops off the list after the next puzzle page loads; other open tabs no longer bring it back.

### 0.5.0 (2026-12-07)

- **Show or hide** the scripts you haven't installed, and the Update links, with two buttons above the list: "Hide/Show not installed (n)" and "Hide/Show updates (n)". Each choice is remembered.
- **What's new is marked in red:** a script added since you last looked gets a red name, a newer version a red "Update to" link, and its button a red dot, even while that group is hidden. "Acknowledge new scripts" and "Acknowledge updates" clear them.
- Settings' own Update link always shows.

### 0.4.9 (2026-12-07)

- **DKS Scripts panel** on every page of the site: in the site menu after Preferences, and in the puzzle menu (Touchscreen: More..., then DKS Scripts; Laptop/Desktop: the Puzzle Menu).
- **One row per script**, with a green on/off switch, its version, and an Update link when a newer version is out. The Update link installs exactly the version it offers.
- **Info and Instructions tabs** for every script: Info has its settings, Instructions explains how to use it.
- **Install links** for scripts you don't have yet. After installing, choose OK on "Reload to show install status?" and the panel opens again.
- **Set-up help** on the Settings row: Tampermonkey, Chrome's "Allow User Scripts" switch, Firefox on Android.
- **Export and Import** every installed script's settings, to move them to another browser.
- Dark scrollbar in dark mode.

## Combination-aware Fill

### 0.4.3 (2027-01-01)

- Its sign has the new look.

### 0.4.2 (2027-01-01)

- With Cage clues, Fill and F work in a cage with a clue: they fill from the clue's combinations not faded.

### 0.4.1 (2027-01-01)

- **F inside the Calculator (Laptop/Desktop):** press F in its Sum or Size box or on its combinations, and it fills the selected cells from the Calculator; the green outline shows there too. A green ∑F sign shows how many cells it filled.
- **F inside Combinations:** after Shortcuts' . key, F fills the selected cells from the combinations you haven't faded.
- Both put the keyboard back on the grid.

### 0.3.3 (2026-12-22)

- Licensed under the GNU General Public License, version 3 (GPL-3.0): a copyright and a license line at the top of the script, with no change to how it works.

### 0.3.2 (2026-12-21)

- Code comments only, with no change to how it works: a summary at the top of what the script does and what it touches (no network, one saved setting, the green outline, the site's Fill), and a plain note above each routine, so anyone can check the code before installing.

### 0.3.1 (2026-12-07)

- **Fill uses only the digits still possible** (the Fill button, or F): each cell gets the digits left in its cage's unfaded combinations.
- **Fill uses the Calculator** when you've set its size and total for the selected cells: each cell gets the Calculator's digits that its own cage allows. Fading Calculator combinations narrows them further.
- **Green Calculator outline** once F will use it: after you leave the Sum and Size boxes, and on Laptop/Desktop once the board has the keyboard again. Setting: Outline the Calculator green when Fill will use it (on).
- With nothing faded and no Calculator, Fill is the site's own. Undo works as usual.

## Cell notes

### 0.6.4 (2027-01-01)

- Note letters stay in their spot, the middle of the top edge, and move only when a cage sum, a cage clue or a corner mark would be under them, and then just far enough. If they still don't fit, they stack, then show fewer, then shrink. They never overlap corner marks, and find their spot again when corner marks come or go.
- Beside a ? clue, a letter no longer moves right in the first noted cell of the grid.

### 0.6.3 (2027-01-01)

- Saving a note shows a pencil and "Note saved" for a new note, or its letter for a changed one. Deleting shows its letter and "Note deleted".

### 0.6.2 (2027-01-01)

- Note letters move over for a cage clue (Cage clues), as they do for a cage sum, and the note box opens below the selection when a clue's tag shows above it.

### 0.6.1 (2027-01-01)

- **Note peek:** on Laptop/Desktop, rest the mouse on a cell's letters for a moment and a see-through box shows that cell's notes just below them; it never gets in the way of a click (setting, on). On Touchscreen, select exactly a note's cells (or one cell with letters) and a see-through box shows the note; taps go straight through it (setting, on).
- Letters stay in the same spot in every cell, and move right of a cage sum only when the sum would be under them.
- A green sign when a note is saved or deleted.

### 0.5.0 (2026-12-28)

- With a keyboard: N opens the note with the keyboard in it, **Ctrl+Enter** saves, and **Alt plus 1 to 6** picks a Start with button. In the order strip, Tab to a cell, then the left or right arrow moves it. The list and Saved notes have their own keys too.
- Esc goes back one step at a time: from a note to the list, from Saved notes to Notes, then closes. A half-written new note is kept for the next N on the same cells.
- Deleting a note asks first (Yes, delete or Cancel), and so does deleting a puzzle's notes in Saved notes.
- The long-press Notes tab has one Save, at the top under the ✕. On Laptop/Desktop a new note's Cancel and Save sit under its title and stay in view.

### 0.4.14 (2026-12-26)

- Each new note gets the colour most different from the one before it: teal, brown, blue, amber, purple, olive (it was teal, blue, purple, brown, olive, amber). The colours themselves are the same, and notes you already have change colour once.

### 0.4.13 (2026-12-25)

- **Order strip:** after you pick a "Start with" button, a strip of the note's cells shows under the starters. Drag a cell onto another, or tap one and then the other, to swap them. The signs stay where they are.
- Touchscreen: the long-press menu's Notes tab has a Save at the top, next to the close, so you can save while the on-screen keyboard is up.
- The author line says Clark Burbidge.

### 0.4.12 (2026-12-25)

- **Start with buttons** above a new note: A, B: (the usual start), A + B =, A − B =, A = B +, A = B − and A = B. The cells go in the order you selected them. With three or more cells the sign goes between each cell after the first, such as "R5C4 = R5C5 + R5C6 +". A tap changes only the note's first line, so the rest is kept. With one cell, only A, B: works.

### 0.4.11 (2026-12-22)

- Licensed under the GNU General Public License, version 3 (GPL-3.0): a copyright and a license line at the top of the script, with no change to how it works.

### 0.4.10 (2026-12-21)

- Note letters sit in the middle of the top edge of their cells, leaving the corners for Corner marks: up to 3 letters, then 2 and a +. In a cell with a cage sum, one letter shows to the right of the sum.

### 0.4.9 (2026-12-21)

- Code comments only, with no change to how it works: a summary at the top of what the script does and what it touches (network, storage, the page, the site's code), and a plain note above each routine, so anyone can check the code before installing.

### 0.4.8 (2026-12-20)

- In dark mode the Notes box in the Touchscreen long-press menu has a dark background with white text.

### 0.4.7 (2026-12-20)

- **Notes tab in the Touchscreen long-press menu:** shows the note that holds every selected cell, ready to edit, or a new one, with Save, All notes (opens the Notes panel) and Delete.

### 0.4.5 (2026-12-19)

- On Laptop/Desktop the tabs match Touchscreen: one row, 33px tall. The Notes tab is just ✎, or ✎2 with how many notes the cell has.

### 0.4.4 (2026-12-19)

- On Touchscreen the Notes tab is just ✎, or ✎2 with how many notes the cell has, so it fits in the new row of tabs. Laptop/Desktop is unchanged ("✎ Notes" / "2 notes").

### 0.4.3 (2026-12-15)

- Fix: the ✎ Notes tab in Combinations no longer disappears when nothing is selected. It comes back every time the site redraws that window.

### 0.4.2 (2026-12-15)

- On Touchscreen, the note box moves up above the keyboard while you type.

### 0.4.1 (2026-12-13)

- **A green "✎ Notes" tab** on the inside bottom edge of the Combinations window (on Touchscreen, inside the Comb tab) replaces the floating Notes pill. It reads "2 notes" when the selected cell has notes; a tap opens them, or does what N does.
- **Notes opens the note you selected:** if every selected cell is in one note, N, the Notes tab or the Touchscreen Notes button opens that note. With no noted cell selected, or a mix, it starts a new note. Cancel in a new note goes to the list.

### 0.3.1 (2026-12-07)

- **Write a note about any group of cells.** Select the cells, then Notes (Touchscreen: the right end of the timer row in the Menu tab, or Note in the long-press popup; Laptop/Desktop: the Notes panel under the Calculator, or N).
- **Letter marks:** each note gets a coloured letter in the top-right corner of its cells, never reused in the puzzle, so "see C" stays true. Setting: Show note letters on the grid (on).
- **Notes list:** open a note to tint its cells; tap a cell with notes to see them.
- **Keep the Calculator with a note:** its size, total and fades, put back later.
- **Saved notes:** every puzzle with notes; open, export or delete them, archive solved ones, and set how many puzzles to keep (200 to start).
- Over the puzzle limit, it asks first (with an Export button), or removes the oldest without asking. Setting: Over the puzzle limit, remove the oldest notes without asking (off).
- Start Again wipes the puzzle's notes. Notes are kept in this browser.

## Snapshots

### 0.2.2 (2027-01-01)

- Signs say "Saved" with the snapshot's number, or "Rolled back". They are grey with "Nothing new", "Already matches" or "No snapshot" when nothing changed.

### 0.2.1 (2027-01-01)

- Alt+N and Alt+Backspace show a green sign over the grid: the snapshot's number when saved or rolled back, or a grey one when there's no snapshot.

### 0.2.0 (2026-12-28)

- **Z** opens the list with the keyboard inside: the up and down arrows pick a snapshot, R rolls back to it, D deletes it (Y yes, C cancel), T takes a new one. Esc, Z, ✕ or a click outside closes it.
- Deleting a snapshot asks first.
- Redrawing the list no longer moves a zoomed-out page.

### 0.1.5 (2026-12-22)

- Licensed under the GNU General Public License, version 3 (GPL-3.0): a copyright and a license line at the top of the script, with no change to how it works.

### 0.1.4 (2026-12-21)

- Code comments only, with no change to how it works: a summary at the top of what the script does and what it touches (network, storage, the page, the site's code), and a plain note above each routine, so anyone can check the code before installing.

### 0.1.3 (2026-12-07)

- **Save the grid before a guess and roll back to it in one tap.** A rollback is one step on the Undo list.
- Touchscreen: the snapshot button at the right of the More... row in the Menu tab. Laptop/Desktop: Snapshots... in the Puzzle Menu.
- **Keys:** Alt+N takes a snapshot, Alt+Backspace rolls back to the newest one. Setting: Keys (on).
- A snapshot keeps every digit, note, underline, question mark and faded combination. The timer is not touched.
- Up to 10 snapshots per puzzle, for the 30 puzzles used most recently, in this browser.

## Innies and outies

### 0.3.0 (2027-01-01)

- With Cage clues, a single-number clue counts as its cage's sum, so rows, columns and boxes of Greater-Than puzzles can add up. Innies, outies and pairs that use a clue are orange, with a warning that they are only as right as your clue. A cage with no sum and no such clue still stops the count, and the panel now names it, such as "The cage at R4C6 has no sum".
- Where the window is small, each sum sits beside its name, and a long list scrolls.

### 0.2.2 (2026-12-22)

- Licensed under the GNU General Public License, version 3 (GPL-3.0): a copyright and a license line at the top of the script, with no change to how it works.

### 0.2.1 (2026-12-21)

- Code comments only, with no change to how it works: a summary at the top of what the script does and what it touches (network, storage, the page, the site's code), and a plain note above each routine, so anyone can check the code before installing.

### 0.2.0 (2026-12-13)

- **Innies and outies together:** select whole units plus the cells of a cage that pokes out (row 9 plus R8C2, say). The added cells are outies, cells of cages that still poke out are innies, and the panel shows innies minus outies, such as "R9C6 − R8C2 = −1" (R8C2 is 1 more than R9C6). If one cell is left after the placed digits, it gives that cell's value. An added cell whose cage isn't wholly selected is left out, and the panel says so.
- **Pairs:** with whole units only, every one-innie, one-outie pair is listed under the sums.
- **Overlap warning:** if the units overlap, such as row 9 and column 3, the panel says which cell they share and counts nothing.

### 0.1.2 (2026-12-07)

- **Innie and outie sums:** select whole rows, columns or boxes that don't overlap, and the Combinations panel shows what the innie and outie cells must add up to (the 45 rule). Digits already placed are counted.
- **Outlines:** innies solid, outies dashed. Setting: Outline the innie and outie cells on the grid (on).

## Cell colours

### 0.5.1 (2026-12-22)

- Licensed under the GNU General Public License, version 3 (GPL-3.0): a copyright and a license line at the top of the script, with no change to how it works.

### 0.5.0 (2026-12-21)

- Cell colours is now colours only: drawing them, Undo, and the site's Clear taking them off. The ways to put colours in moved to the new **Entry modes** script, which you need for colours: on Touchscreen the hold flag and colour pad, on Laptop/Desktop the mode keys, the tab in Combinations and the colour bar, and the long press on FILL.
- Laptop/Desktop: D switches the number keys to colours and A goes back to numbers (O is retired).
- Its two settings (the Touchscreen hold and the Laptop/Desktop keys) moved to Entry modes.

### 0.3.3 (2026-12-21)

- Code comments only, with no change to how it works: a summary at the top of what the script does and what it touches (network, storage, the page, the site's code), and a plain note above each routine, so anyone can check the code before installing.

### 0.3.2 (2026-12-21)

- **Clear takes colours off too:** the site's Clear (CLEAR on the Touchscreen number pad, or C on Laptop/Desktop in number mode) also takes the colours off the selected cells, in the same Undo step. In colour mode, C and the colour pad's CLEAR still clear only the colours.
- **Hold FILL (Touchscreen):** the site shows FILL instead of CLEAR on a cell with no digit or marks; a long press on FILL takes the colours off, and a quick tap still fills.

### 0.3.1 (2026-12-20)

- On Touchscreen, switching to the colour pad (the flag's colour wheel) or back to the number pad (the flag's pad icon) shows the colour ring or a green 123 over the grid for a second, then fades, as O does on Laptop/Desktop.

### 0.3.0 (2026-12-19)

- **Laptop/Desktop colour mode:** O switches the number keys 1 to 9 between numbers and colours. In colour mode a digit adds that colour to the selected cells, or takes it off if they all have it; C takes the colours off, Escape goes back to numbers, Backspace is still Undo.
- A tab in the Combinations window, beside ✎ and P-lock, shows 123 or the colour wheel (green border); click it to switch. In colour mode a colour bar under the grid shows each number's colour, and a click colours the selected cells.
- Each switch shows the colour ring or 123 over the grid for a second, then fades. The site's keyboard list shows "O - Colour mode on/off".
- Setting: Laptop/Desktop: O switches the number keys to colours, shown by a tab in Combinations and a colour bar under the grid (on).

### 0.2.0 (2026-12-19)

- **Several colours in one cell**, up to all 9. A colour is added to the selected cells, or taken off when they all have it already, as the site does with notes. CLEAR takes every colour off. Each change is one Undo step.
- Several colours split the cell from its centre into equal slices, in colour order, clockwise: 2 make a slash from the top-left corner, 4 an X, and other counts start with a line straight up.

### 0.1.1 (2026-12-19)

New script. Touchscreen and Laptop/Desktop.

- **Colour any cells.** The colour sits under the digits, pencil marks, cage sums and cage lines, with light and dark palettes: 1 red, 2 orange, 3 yellow, 4 green, 5 teal, 6 blue, 7 purple, 8 tan, 9 grey.
- **Touchscreen:** hold a number key for a flag with its colour (tap it to colour the selected cells) and a colour wheel (tap it for the colour pad). On the colour pad a tap colours and CLEAR takes colours off; hold a key for its digit or the number pad icon to go back. Small colour dots on the number keys. The number keys enter their digit when you lift your finger. Setting: Touchscreen: hold a number key for its colour and the colour pad ... (on).
- The same colour again takes it off. Each change is one Undo step.
- A selected coloured cell shows its colour at 75% under the pink highlight, with an outline round the selection.
- Colours are saved per puzzle in this browser.
- Laptop/Desktop: colours show, but can't be set yet.

## Corner marks

### 0.1.9 (2027-01-01)

- The top-left corner mark moves over for a cage clue (Cage clues), as it does for a cage sum.

### 0.1.8 (2026-12-23)

- Start Again takes every corner mark off the puzzle as well.

### 0.1.7 (2026-12-22)

- Licensed under the GNU General Public License, version 3 (GPL-3.0): a copyright and a license line at the top of the script, with no change to how it works.

### 0.1.6 (2026-12-21)

- Corner marks keep their size in Magnify's close-up.

### 0.1.5 (2026-12-21)

New script. Corner pencil marks, as in Snyder notation: small digits in the corners of a cell, such as a digit that can only go in two cells of a box. The site's own pencil marks stay in the middle of the cell.

- Put them in through **Entry modes**: on Touchscreen, hold a number key and tap its corner mark, or switch to the corner pad; on Laptop/Desktop, S switches the number keys to corner marks.
- A mark is added to the selected cells, or taken off when they all have it, as with notes.
- Up to 7 marks in a cell, smallest digit first, in a set order: top right, bottom right, bottom left, top left (right of the cage sum), then middle bottom, middle right and middle left. The middle of the top edge is kept for Cell notes' letters.
- A placed digit hides the cell's corner marks; they come back when the digit goes.
- The site's Clear (CLEAR, or C) takes them off too, and so does the long-press menu's Clear tab (with Shortcuts).
- Each change is one Undo step. Marks are kept for each puzzle in this browser.

## Entry modes

### 0.3.0 (2027-01-01)

- The A, S and D signs have the new look: 123 and Numbers, 1 2 3 4 in the corners and Corner marks, the colour ring and Colours. Corner clear and Colour clear are grey when there was nothing to clear.

### 0.2.2 (2027-01-01)

- The A, S and D mode signs and the Corner clear and Colour clear signs follow the signs switch in Shortcuts.

### 0.2.1 (2027-01-01)

- C in corner mode shows a "Corner clear" sign, and in colour mode "Colour clear".

### 0.2.0 (2026-12-28)

- Esc never changes the entry mode.
- The flags stay open until you tap outside them or their new ✕ (no timer).

### 0.1.5 (2026-12-24)

- **Clear flag (Touchscreen):** hold FILL or CLEAR, on any pad, for a flag just below the key, over the number pad. Its buttons are Digit, Pencil, Corner (with Corner marks) and Colour (with Cell colours), and All on the colour and corner pads.
- Each button takes just that off the selected cells, as one Undo step, so you can take a digit off and keep its corner marks, or take corner marks off and keep the digit. A button with nothing to clear is greyed.
- The flag stays open for another, until you tap outside it, tap All, press a key, or nothing is left to clear.
- This replaces the long press on FILL that took colours and corner marks off together. A quick tap on FILL still fills.

### 0.1.4 (2026-12-23)

- On Touchscreen, the colour pad and the corner pad always show CLEAR (never FILL), and it takes off only that pad's marks: only the colours, or only the corner marks. Digits and pencil marks stay.
- The number pad keeps the site's FILL and CLEAR: CLEAR takes everything off, and a long press on FILL takes off just the colours and corner marks.

### 0.1.3 (2026-12-22)

- Licensed under the GNU General Public License, version 3 (GPL-3.0): a copyright and a license line at the top of the script, with no change to how it works.

### 0.1.2 (2026-12-21)

- Escape goes back one step at a time: an open long-press menu closes first, then Magnify's close-up, then the number keys go back to numbers.

### 0.1.1 (2026-12-21)

- Install link (its own gist), so Settings can install and update it.

### 0.1.0 (2026-12-21)

New script. It switches what the number keys give: digits, colours (with Cell colours) or corner marks (with Corner marks). It offers each mode only when that script is installed, so Cell colours and Corner marks each work without the other.

- **Touchscreen:** hold a number key for a flag with its colour and corner mark (tap one to put it in the selected cells), and the colour wheel and corner pad icon (tap one to switch the number pad to that pad). The pads have CLEAR for their own marks, and a sign shows over the grid for a moment at each switch: the colour ring, 1 2 3 4, or 123. Small colour dots on the number keys show each key's colour.
- **Hold FILL:** a cell with no digit or marks shows FILL instead of CLEAR; a long press on FILL takes the colours and corner marks off the selected cells, in one Undo step. A quick tap still fills.
- **Laptop/Desktop:** A numbers, S corner marks, D colours, by key position (as in SudokuPad); Escape also goes back to numbers. In colour or corner mode a digit adds or takes off its mark, and C clears them. The tab in Combinations shows the mode (123, the corner icon or the colour wheel) and a click moves to the next one; in colour mode a colour bar under the grid takes clicks. The site's keyboard list shows "A - Number mode", "S - Corner mark mode" and "D - Colour mode".
- Settings: "Touchscreen: hold a number key ..." and "Laptop/Desktop: A numbers, S corner marks, D colours ...", both on.

## Magnify

### 0.2.0 (2026-12-28)

- **Ctrl+Shift+arrows** move the view one row or column.
- Esc goes back one step at a time, and Mag closes last.

### 0.1.2 (2026-12-22)

- Licensed under the GNU General Public License, version 3 (GPL-3.0): a copyright and a license line at the top of the script, with no change to how it works.

### 0.1.1 (2026-12-21)

New script (0.1.0, with its install link in 0.1.1). Mag: a close-up of the grid. One box and the ring of cells round it (5 by 5 cells) fill the grid's space, about 1.8 times bigger, and everything still works in it: digits, pencil marks, colours, corner marks, notes and the long-press menu. The grid keeps its place on the page, so nothing else moves, ads included.

- **Touchscreen** (with Shortcuts): long-press a cell, then Mag, the last tab before ✕. Tabs on the edges move the view: R or C one row or column, B a whole box; in the corners, B moves a box diagonally and RC one row and one column. A tab that can't move is greyed.
- **The map** at the top right shows the whole grid small, with the cells in view lit. Tap it (it has a small ✕) to go back to the whole grid.
- **Laptop/Desktop:** M turns Mag on (at the cursor's box) and off. Arrow keys move the cursor and the view follows. Ctrl+arrows move a box; Home, Page Up, End and Page Down move a box diagonally, and with Ctrl one row and one column. The mouse wheel over the grid moves a row, Shift+wheel a column. The tabs can be clicked too.
- **Escape** goes back one step at a time: the long-press menu, then Mag, then (with Entry modes) the number keys back to numbers.
- On a small screen held sideways the site asks you to turn it upright, so there's no grid to magnify there.
- Setting: "Laptop/Desktop: M for Mag, keys and mouse wheel to move it" (on).

## Cage clues

### 0.2.1 (2027-01-01)

- Reports the clue as it shows on the grid, so note letters sit right beside it, and its sign has the new green sign look.

### 0.2.0 (2027-01-01)

- **Clues in house sums:** a single-number clue counts as its cage's sum in Combinations' "Combined sum" when you select two or more whole cages, and in Innies and outies. A sum that uses a clue is orange, with a warning: if your clue isn't correct, the sum won't be either. A range doesn't count, and the site's own cage sums are never changed. New setting, on: "Count a single-number clue in house sums (Combined sum, Innies and outies)".

### 0.1.2 (2027-01-01)

- A green sign when a clue is saved, changed or cleared. A grey one means nothing changed: the cage has a sum, or had no clue. The signs switch in Shortcuts turns it off.

### 0.1.1 (2027-01-01)

- Update link, so Tampermonkey finds new versions.

### 0.1.0 (2027-01-01)

New script for Greater-Than puzzles: write your own clue, a number or a range, in a cage that has no sum. You type every clue yourself: nothing is worked out from your notes, the signs or the solution. Works on Laptop/Desktop and Touchscreen.

- **Writing a clue:** Laptop/Desktop: put the cursor in a cage with no sum and press =, type a number (16) or a range (7-11), then Enter. Touchscreen, with the Long-press menu: long-press a cell of the cage, then Clue, with its own digits and a – button for a range. C (Clear) takes a clue off. A clue the cage could never have, such as 30 in two cells, is not accepted.
- **How it shows:** in orange where a cage sum would be. A number always shows; a range with no room (beside a note letter or a top-left corner mark) shows as ?. Rest the mouse on the cage, or select one of its cells, to read it in a small tag for 3 seconds.
- **Combinations:** a number's combinations are listed as for a cage sum. A range has a row for each total, with how many combinations it has; when they don't all fit, one total is open at a time, and the list scrolls. Settings, both on: "Combinations for a single-number clue" and "Combinations for a range, a row for each total".
- **Keys in Combinations:** with Shortcuts, . goes in, the arrows move, Right opens a total and Left folds it, Enter opens or folds a total or fades a combination, and Alt+1–9 fades in every total at once. With Combination-aware Fill, F fills from the combinations not faded.
- Each clue is one step on Undo. Start Again takes every clue off the puzzle. Clues and their fades are kept for each puzzle in this browser.

## Site fixes

### 0.1.1 (2027-01-01)

- Update link, so Tampermonkey finds new versions.

### 0.1.0 (2027-01-01)

New script: small, temporary fixes for faults in the site itself. Each fix acts only while the site still has that fault, so once the site fixes them all, you can delete the script.

- The Calculator's up and down buttons (and arrow keys) move by 1, not 0.1. Setting, on.

## Advanced calculator

### 0.2.0 (2026-12-28)

- With a keyboard it starts in the Total box; the down arrow goes to the combinations, the arrows move and Enter fades one, F fills notes and U unfades all.
- Esc closes it from anywhere, as do Shift+K and ✕. Shift no longer sticks after Shift+K.

### 0.1.13 (2026-12-22)

- Licensed under the GNU General Public License, version 3 (GPL-3.0): a copyright and a license line at the top of the script, with no change to how it works.

### 0.1.12 (2026-12-21)

- Code comments only, with no change to how it works: a summary at the top of what the script does and what it touches (network, storage, the page, the site's code), and a plain note above each routine, so anyone can check the code before installing. The engine copied at the end of the file is unchanged.

### 0.1.11 (2026-12-19)

- On Laptop/Desktop the ∑+ tab sits in one 33px row, as on Touchscreen.

### 0.1.10 (2026-12-19)

- The tab is now called **∑+** on every layout (it was "∑ Advanced"). On Touchscreen it comes first in the Calculator's row of tabs.

### 0.1.9 (2026-12-15)

- On a narrow Touchscreen, the panel fills all the space below the grid, full width, covering the advert only while it's open. On wide Touchscreens it stays over the controls as before.
- It moves up above the on-screen keyboard while you type the total.

### 0.1.8 (2026-12-13)

New script. Touchscreen and Laptop/Desktop.

- **The possible digits for any group of cells,** even across cages, where digits may repeat between cells that share no row, column, box or cage.
- **Open it** from the green "∑ Advanced" tab on the bottom edge of the Calculator window (on Touchscreen, inside the Calc tab), or Shift+K.
- **Total** fills in by itself when the selection is whole cages; otherwise type it, such as an innie sum.
- **Reads your notes and the board:** each cell's digits come from its notes (no notes: 1 to 9), less the digits placed in its row, column, box or cage. Cages the selection only partly covers count with their other cells' notes and their sum. "Ruled out by the board" lists each digit left out, with the reason.
- **Cage digits** (setting, on): a cage whose cells are all noted with exactly one combination, such as a 17 noted 8 9, keeps those digits out of the rest of its row, column or box.
- **Pairs, triples and quads** in your notes (setting, off): keep their digits out of the rest of their row, column or box.
- **Combinations**, each with how many ways it fits the cells. Tap one to fade it; the digits follow.
- **Fill notes** writes the digits into the cells as one Undo step. Esc or Close closes the panel.
- With too many empty cells it stops after about 8 seconds and suggests adding notes first.

## Peers and conflicts

### 0.2.3 (2027-01-01)

- Its X sign has the new look.

### 0.2.2 (2027-01-01)

- X shows a green sign over the grid (grey when there was nothing to remove).

### 0.2.1 (2026-12-28)

- **X** removes the red note digits from the cell you're on, or from the selected cells (up to 9 at a time), and leaves the other notes alone, as one Undo step. If one note is left, it becomes the cell's value, as the site does, unless two selected cells that see each other would get the same digit. New setting, on: "X removes the red notes from the selected cells". There's no whole-grid version on purpose.

### 0.1.6 (2026-12-26)

Two new switches, both off until you turn them on, on every layout. Both read only your notes as written, and only cells with 4 or fewer notes. They never use the solution and never change anything. Corner marks don't count.

- **Red notes that a naked set in a cage rules out:** 2 to 4 cells of one cage noted with only that many digits between them, such as two cells noted 2 5, or three noted 1 2, 2 3 and 1 3. Those digits turn red in the rest of the cage, and in the rest of any row, column or box that holds the whole set. A whole cage noted down to one combination counts too, such as a 2-cell 17 noted 8 9.
- **Red notes that a naked set across cages rules out:** the same kind of set in a row, column or box when its cells are in different cages. Its digits turn red in the rest of that row, column or box.
- The author line says Clark Burbidge.

### 0.1.5 (2026-12-22)

- Licensed under the GNU General Public License, version 3 (GPL-3.0): a copyright and a license line at the top of the script, with no change to how it works.

### 0.1.4 (2026-12-21)

- Code comments only, with no change to how it works: a summary at the top of what the script does and what it touches (network, storage, the page, the site's code), and a plain note above each routine, so anyone can check the code before installing.

### 0.1.3 (2026-12-07)

- **Peers:** tap a cell and its row, column and box turn pale green, its cage a little stronger.
- **Repeated digits** in a row, column, box or cage turn red.
- **Cages that add up wrong** get a pale red tint.
- **Notes ruled out** by a placed digit in the same row, column, box or cage turn red.
- It compares your entries with each other and the givens, never with the solution. Each part has its own setting, all on by default.

## Shortcuts

### 0.7.0 and 0.7.1 (2027-01-01)

- **Cross-hatch view:** when a digit is shown (double-click or double-tap it, or W), every row and column with that digit gets a light pink tint and a dotted line through its middle, out to the edges of the grid, and each box with it gets a little more tint. The cells left plain are where the digit can still go, as when you cross-hatch by eye. The rings stay. New setting, on: "With a digit shown: tint its rows, columns and boxes, with a dotted line through its rows and columns".
- **One sign look:** every sign is a see-through square half the grid wide, with a symbol and one line under it that says what happened. Undo and Redo have icons, the first Space says "Pick cells", and Alt plus a digit says "Faded with 5" or "Faded without 5". Only one sign shows at a time.
- **Touchscreen − and !:** no sign covers the number pad any more. While one is on, the pad's 1 to 9 get a green border and read −1 to −9 (or !1 to !9); the result shows over the grid.
- The signs setting has moved to the Green signs row in Settings.

### 0.6.6 (2027-01-01)

- **One switch for every sign:** the signs setting, now "Green signs: one switch for every script’s see-through sign (shortcuts, actions, A/S/D modes, fades, P-lock)", also turns off the A, S and D mode signs and Corner clear and Colour clear (Entry modes), the Alt plus digit fade signs and the P-lock sign. The sign that stays up while a Touchscreen − or ! tab is held on still shows, as it shows a mode you are in.

### 0.6.5 (2027-01-01)

- In Combinations (after .), the arrows move between combinations again. Up and Down go to the nearest row first, and they move among a clue's totals too (Cage clues).

### 0.6.4 (2027-01-01)

- **Green signs:** each key or action shows what it did in a see-through green square over the middle of the grid, like the A, S and D signs, and fades after a second: Undo, Redo, F, C, P, Q, U, W, Space and R, I, B, G (and other scripts' signs too). When a key did nothing, its sign is grey and struck through. New setting, on: "A see-through green sign over the grid for each shortcut and action", which turns every script's signs off when switched off.
- Tab from the Calculator's Size box goes to its first combination, as the down arrow does.
- The rings that show every cell with a digit (double-tap or W) are thicker: 4px dashed where it's placed, 4px dotted where it's in notes.

### 0.6.0 (2026-12-28)

- **, (comma)** goes into the Calculator (as K does) and **. (full stop)** into the Combinations panel: the arrows move between combinations, Enter or Space fades or unfades one, H shows or hides them, R resets them, and Esc goes back to the grid. In the Calculator, the down arrow from Sum or Size goes to its combinations.
- **W** shows every cell with the digit under the cursor, as a double-tap does.
- **Space** keeps your selection and picks more cells: the arrows move a green outline, and Space adds or takes out that cell.
- **Alt+M** goes into the Puzzle Menu (up and down arrows, Enter, Esc) and **Alt+, (comma)** opens the site's Preferences.
- An arrow key starts on the grid when nothing has the keyboard yet, at R1C1 if there is no cursor.
- Esc takes one step back at a time and never changes a digit, a mark or your selection.
- On the site's questions (Start Again and the rest), Enter presses the button the keyboard is on, so Tab to No then Enter keeps your grid.
- "Add to the selection" (Shift+R, I, B or G) is now on from the start.

### 0.5.0 (2026-12-24)

- Keys only for selecting: R, I, B, G, and Shift+R, I, B or G to add to the selection. The Touchscreen long-press menu, and its "a tap selects when you lift your finger" setting, moved to the new **Long-press menu** script.

### 0.4.6 (2026-12-22)

- Licensed under the GNU General Public License, version 3 (GPL-3.0): a copyright and a license line at the top of the script, with no change to how it works.

### 0.4.5 (2026-12-21)

- Two fingers on the grid (the site's two-finger select) never open the long-press menu, even when the second finger lands a moment after the first.

### 0.4.4 (2026-12-21)

- The long-press menu's Clear tab offers **Corner marks** (with the Corner marks script), and All clears them too.

### 0.4.3 (2026-12-21)

- Code comments only, with no change to how it works: a summary at the top of what the script does and what it touches (network, storage, the page, the site's code), and a plain note above each routine, so anyone can check the code before installing.

### 0.4.2 (2026-12-20)

- **Touchscreen long-press menu:** long-press a grid cell (your selection stays, from 0.3.0) for a menu with tabs Select, Clear and Notes, and ✕. It follows the site's light or dark mode and closes on ✕, a tap outside, or any key.
- **Select:** Row, Column, Box, Cage, Band (the three rows of boxes) and Stack (the three columns of boxes) through the pressed cell. A + above or below Row adds the next row up or down, a + either side of Column the next column (press again for more), and the 8 + round Box add the box on that side. A + that would go off the grid is greyed out; holding a button tints what it would add; the menu stays open. With Add to the selection on, Row, Column, Box and Cage add to the selection, with the amber overlap dot. Setting: Select R row, I column, B box, G cage; Touchscreen: long-press a cell for the Select, Clear and Notes menu (on).
- **Clear:** Clear in Row, Column, Box, Cage, Band, Stack, Selection or Grid (red), and Clear what: Values, Pencil marks, Colours (with Cell colours installed) or All. One Undo step.
- **Notes:** the Cell notes tab (see Cell notes 0.4.7).

### 0.3.0 (2026-12-19)

- **Select on release** (Touchscreen): a tap on the grid selects the cell when you lift your finger, not when it lands. While your finger is down the cell has a light highlight. A long press leaves your selection as it was, and the long-press popup opens over it. Dragging selects as before, from the first cell; two-finger touches work as before. Setting: Touchscreen: a tap selects when you lift your finger, so a long press keeps the selection (on).

### 0.2.9 (2026-12-19)

- **Touchscreen Calculator tabs:** the Calculator window gets its own −, ! and Reset tabs, beside ∑+. − and ! work as in Combinations (tap, or hold to keep on, with the sign over the number pad) but fade the Calculator's combinations; Reset brings the Calculator's combinations back. They follow the same settings as the Combinations tabs, now labelled "Touchscreen: − and ! tabs in Combinations and the Calculator ..." and "Touchscreen: Reset tab in Combinations and the Calculator".

### 0.2.8 (2026-12-19)

- **Fade sign:** every fade by key (Alt or Shift+Alt plus a digit), and each fade from a tap on − or !, flashes a green "−9" or "!9" for a second, then fades out. It shows over the number pad when one is on screen (Touchscreen), otherwise over the grid (Laptop/Desktop). Taps go through it.

### 0.2.7 (2026-12-19)

- **Touchscreen tabs in Combinations:** a row of tabs on the bottom edge of the Combinations window, beside Cell notes' ✎, sharing its width: − · ! · Show/Hide · Reset.
- **− and !**: tap one and the next number-pad digit fades every combination containing it (−) or without it (!), instead of going into the cells. Tap again to turn it off; hold to keep it on (a lock shows). While one is on, a green rounded square over the number pad shows the − or ! in green, with a lock in its corner when held. Setting: Touchscreen: − and ! tabs in Combinations ... (on).
- **Show/Hide** (eye) shows or hides the combinations, as the Laptop/Desktop Hide button does. Setting: Touchscreen: Show/Hide tab in Combinations (on).
- **Reset** (arrows) brings every combination back, one Undo step per combination, as the site's own Reset. Setting: Touchscreen: Reset tab in Combinations (on).
- Setting labels use the site's names, Touchscreen and Laptop/Desktop.

### 0.2.6 (2026-12-15)

- Redo (beside Undo on Touchscreen, and in the Puzzle Menu) now shows the site's own Undo icon, mirrored.

### 0.2.5 (2026-12-13)

- **Add to the selection** (setting, off): on Laptop/Desktop, Shift+R, I, B or G adds the row, column, box or cage at the cursor. On Touchscreen, with cells selected, long-press another cell for +Row, +Column, +Box or +Cage. Holding a + button tints what it adds; a greyed one adds nothing; an amber dot marks an overlap with a selected row, column or box.
- **Intro & Shortcuts** (Laptop/Desktop, setting on): the site's instructions and keyboard list fold under one heading above the puzzle, closed until you click it. The keyboard list is in three columns, with our keys alongside the site's, so the page no longer shifts.
- **Redo** is Shift+Backspace (Backspace is the site's Undo); the fade keys are listed as "Alt+1–9" and "Shift+Alt+1–9".

### 0.1.9 (2026-12-07)

- **Redo:** Shift+Backspace (Backspace is the site's Undo). Touchscreen: Redo at the right of the Undo row in the Menu tab. Laptop/Desktop: Redo in the Puzzle Menu.
- **Select a row, column, box or cage:** R, I, B, G. Touchscreen: long-press a cell, then Row, Column, Box or Cage.
- **Show every cell with a digit:** double-click or double-tap a placed digit. Dashed magenta rings where it's placed, dotted where it's in notes.
- **Fade combinations by key:** Alt plus any digit 1 to 9 fades every combination containing that digit; Shift+Alt plus the digit fades every one without it. It works on the Calculator when you're using it, otherwise on the Combinations panel, and Undo reverses it.
- **Button keys:** T pauses or starts the timer, K opens the Calculator, Alt+A starts again (the site still asks).
- On Laptop/Desktop, the keys that are switched on are listed with the site's own, under "Other keyboard shortcuts".
- Each part has its own setting, all on by default.

## Long-press menu

### 0.3.0 (2026-12-28)

- **Laptop/Desktop too:** right-click a cell (Ctrl and click on a Mac, or tap with two fingers on a trackpad) for the same menu, or press **L** for the cursor cell. Your selection stays as it was, and left-click and drag select as before. Hover over a button to see what it would add or clear. New setting, on: "Laptop/Desktop: right-click a cell, or press L, for this menu".
- With a keyboard: 1 to 4 change tab; the arrows move and Enter presses; R, C (or I), B, G pick row, column, box, cage, N and T band and stack; in Clear, E and D pick the selection and the grid, then V values, P pencil marks, S corner marks, O colours and A all. In the Notes tab the keyboard starts in the note.
- Esc or L closes the menu.

### 0.1.1 (2026-12-24)

- Its install link, so Tampermonkey and the DKS Scripts panel can update it.

### 0.1.0 (2026-12-24)

New script: the Touchscreen long-press menu, moved out of Shortcuts so the menu and the tabs other scripts add to it need only this script.

- Long-press a cell for a menu with tabs: **Select**, **Clear**, and **Notes** (with Cell notes) and **Mag** (with Magnify). ✕, a tap outside or any key closes it.
- Select: Row, Column, Box, Cage, Band or Stack, with + buttons to add the next row, column or box out.
- Clear: a row, column, box, cage, band, stack, the selection or the whole grid; then Values, Pencil marks, Corner marks (with Corner marks), Colours (with Cell colours) or All, as one Undo step.
- A tap selects the cell when you lift your finger, so a long press keeps your selection (setting, on).
- With cells selected, the menu's Row, Column, Box and Cage can add to the selection (setting, off).
- Two fingers on the grid still select cells as the site does, and never open the menu.
- Use Shortcuts 0.5.0 or later with it: older Shortcuts have their own copy of the menu.

## P-lock

### 0.1.8 (2027-01-01)

- Each change shows the lock in a green sign with "Value lock", "Pencil lock" or "Normal" under it.

### 0.1.7 (2027-01-01)

- The P-lock sign follows the signs switch in Shortcuts.

### 0.1.6 (2026-12-22)

- Licensed under the GNU General Public License, version 3 (GPL-3.0): a copyright and a license line at the top of the script, with no change to how it works.

### 0.1.5 (2026-12-21)

- Code comments only, with no change to how it works: a summary at the top of what the script does and what it touches (network, storage, the page, the site's code), and a plain note above each routine, so anyone can check the code before installing.

### 0.1.4 (2026-12-19)

- On Laptop/Desktop the P-lock tab sits in the same 33px row as the other tabs in Combinations.

### 0.1.3 (2026-12-19)

- The flash over the grid is a green rounded square with no fill, no grey square, at 50%. It stays for a second, then fades over a second; taps still go through it.
- Setting label uses the site's name: Touchscreen: long press on the ↑ promote button changes the mode.

### 0.1.2 (2026-12-15)

- On Laptop/Desktop, the site's keyboard list ("Other keyboard shortcuts:") shows **Alt+P - Toggle entry lock**, with or without Shortcuts.

### 0.1.1 (2026-12-15)

New script. Touchscreen and Laptop/Desktop.

- **Lock digit entry** to values or to pencil marks. Alt+P, or a long press on the ↑ promote button on Touchscreen, goes Normal, then Value lock, then Pencil lock. A short tap on ↑ still promotes. On Laptop/Desktop, click the "P ↗ P" tab beside ✎ Notes on the Combinations window.
- **Value lock:** every digit is a value. Marks are cleared and the value goes in; the same value again takes it away. Several selected cells all get it.
- **Pencil lock:** every digit is a pencil mark, added or removed as usual. An empty cell gets a mark, and removing marks never turns the last one into a value.
- The big P is green in Value lock, the small p in Pencil lock, and each change flashes the button over the grid for a moment.
- Starts at Normal each time a page opens. Undo works as usual.
- Setting: Touchscreen: long press on the ↑ promote button changes the mode (on).

## Calculator keeps selection

### 0.1.6 (2026-12-22)

- Licensed under the GNU General Public License, version 3 (GPL-3.0): a copyright and a license line at the top of the script, with no change to how it works.

### 0.1.5 (2026-12-21)

- Code comments only, with no change to how it works: a summary at the top of what the script does and what it touches (network, storage, the page, the site's code), and a plain note above each routine, so anyone can check the code before installing.

### 0.1.4 (2026-12-07)

- **Tapping into the Calculator keeps your selected cells.**
- **Size fills in** with how many cells are selected when you tap the total box. A size you typed yourself is left alone. Setting: Fill in the size from the selected cells (on).

## Hide play buttons

### 0.3.0 (2026-12-28)

- The "Hide these play buttons" window (from the Tampermonkey menu) takes the keyboard: H, P, U and Q tick or untick each, and Esc, ✕ or a click outside closes it.

### 0.2.5 (2026-12-22)

- Licensed under the GNU General Public License, version 3 (GPL-3.0): a copyright and a license line at the top of the script, with no change to how it works.

### 0.2.4 (2026-12-21)

- Code comments only, with no change to how it works: a summary at the top of what the script does and what it touches (network, storage, the page, the site's code), and a plain note above each routine, so anyone can check the code before installing.

### 0.2.3 (2026-12-07)

- **Hide the buttons you don't use, and switch off their keys:** Hint (both menu items; no hint can be given), P, Underline (U) and Question mark (Q). All four are hidden by default.
- Hidden number-pad buttons keep their space, so the pad doesn't move. On Touchscreen, the shared underline / question mark button hides when both are hidden.

## Mobile info bar

### 0.4.6 (2026-12-22)

- Licensed under the GNU General Public License, version 3 (GPL-3.0): a copyright and a license line at the top of the script, with no change to how it works.

### 0.4.5 (2026-12-21)

- Code comments only, with no change to how it works: a summary at the top of what the script does and what it touches (network, storage, the page, the site's code), and a plain note above each routine, so anyone can check the code before installing.

### 0.4.4 (2026-12-07)

Touchscreen only.

- **A slim bar above the grid** with the puzzle number, difficulty, average solving time, date and play stats (attempted, solved, solved without hints), which the site hides on Touchscreen.
- Settings: Show the date (on); Show play stats (on).

## Signed-out warning border

### 0.3.2 (2026-12-22)

- Licensed under the GNU General Public License, version 3 (GPL-3.0): a copyright and a license line at the top of the script, with no change to how it works.

### 0.3.1 (2026-12-21)

- Code comments only, with no change to how it works: a summary at the top of what the script does and what it touches (network, storage, the page, the site's code), and a plain note above each routine, so anyone can check the code before installing.

### 0.3.0 (2026-12-12)

- **The border shows on every page of the site**, not only on puzzles.
- **Green while you're signed in**, so you know the puzzles you open go into My Puzzles. It's still bright red-orange while you're signed out. Setting: Green border while signed in (on); switch it off to see a border only while signed out.

### 0.2.3 (2026-12-07)

- **A bright red-orange border around the screen while you're signed out**, so you know your progress isn't saving to your account. It goes when you sign in.
