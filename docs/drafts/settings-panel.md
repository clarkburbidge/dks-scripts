# Settings panel: Info and Instructions text

Source: the `DOCS` object and `installHelp()` in `scripts/dks-settings.user.js` (Settings 0.4.2). Each script's row in the DKS Scripts panel shows this text.

How to edit: change any wording below, and keep the structure. **About** is one or two sentences. **How to use** is a list of steps. **Settings** is one line per setting: the label in bold (it is also the switch's label in the panel, so keep it short), then what it does.

## Note at the top of the panel

If you appreciate these scripts please consider subscribing to the [Daily Killer Sudoku Patreon](https://www.dailykillersudoku.com/patron), or if you have already subscribed, or are not able to do so, you could also subscribe to my YouTube channel [@KillerFundoku](https://www.youtube.com/@KillerFundoku) to watch my new Killer Sudoku based videos and playlists.

## Settings (the panel itself)

### Info tab: installing

Settings is the only script you install in Tampermonkey yourself. Install the others with their Install links below: each opens Tampermonkey's install page, then reload this page to see it here.

When a newer version of a script is out, an Update link shows next to it. Tampermonkey also checks for updates by itself, about once a day.

Set-up, once per browser:

- Install the Tampermonkey extension in your browser.
- Chrome or Edge on a computer: open the browser's Extensions page, then Tampermonkey's Details, and turn on "Allow User Scripts". (Older versions: turn on Developer mode on the Extensions page instead.)
- Android: use Firefox, which can add Tampermonkey from its Add-ons menu.
- Then open the Settings install link once, choose Install in Tampermonkey, and reload Daily Killer Sudoku.

### Instructions tab

**About:** One place for all the DKS Scripts: switch each on or off, change its settings, install and update the others, and move your settings to another browser.

**How to use:**

- Open this panel from DKS Scripts in the main site menu (after Preferences) on any page, or in the puzzle menu (phone: More..., then DKS Scripts).
- The switch at the start of a row turns that script on or off. Tap a name to open its row: Info has its settings, Instructions explains it.
- Install and Update links open Tampermonkey's install page; then choose OK on "Reload to show install status?" and this panel opens again.
- Export saves every installed script's settings to a file; Import loads such a file, here or in another browser. Notes and snapshots are exported from their own scripts.
- Settings are kept in this browser only.

## Mobile info bar

**About:** On a phone or tablet (the site's touchscreen layout), a slim bar above the grid shows the puzzle number, difficulty, date, average solving time and play stats, which the site otherwise hides there.

**How to use:**

- Nothing to do: open a puzzle in the touchscreen layout and the bar is above the grid.
- Turn off the date or the play stats on the Info tab for a shorter bar.

**Settings:**

- **Show the date**: The puzzle's date.
- **Show play stats**: How many players attempted the puzzle, solved it, and solved it without hints.

## Signed-out warning border

**About:** A bright red-orange border around the screen while you are signed out, as a reminder that your progress is only saved in this browser.

**How to use:**

- Nothing to do: the border shows on puzzle pages while you are signed out and goes when you sign in.

## Combination-aware Fill

**About:** Fill (the Fill button, or F) enters only the digits that are still possible: those in the combinations you haven't faded, or the Calculator's.

**How to use:**

- Cages: fade combinations in the Combinations panel by tapping them, select cells, then Fill. Each cell gets the digits left in its own cage.
- Calculator: select the cells, set the Calculator's size and total, then Fill. Each cell gets the Calculator's digits that its own cage allows; fading Calculator combinations narrows them further.
- The Calculator only counts when its size matches the number of selected cells, it is showing (phone: its tab is open), and its total was set (or a combination faded) for these cells. A total left from other cells is ignored.
- The Calculator turns green when F will use it: once you have left its Sum and Size boxes (press Enter or tap elsewhere), and on a computer once the board has the keyboard again.
- With nothing faded and no Calculator, Fill is the site's own. Undo works as usual.

**Settings:**

- **Outline the Calculator green when Fill will use it**: A green outline round the Calculator once Fill will take its digits for the selected cells (after you leave its Sum and Size boxes). Switch it off to keep the Calculator plain; Fill works the same.

## Hide play buttons

**About:** Hide the play buttons you don't use, and switch off their keys, so they can't be pressed by mistake.

**How to use:**

- Tick the buttons to hide on the Info tab.
- Hidden number-pad buttons keep their space, so the rest of the pad doesn't move.
- Notes that already have an underline or a question mark keep showing them.

**Settings:**

- **Hide Hint**: Hides both Hint menu items, and no hint can be given.
- **Hide P (move between note and digit)**: Hides the P button, which moves a note to a digit and back, and ignores the P key.
- **Hide Underline**: Hides the _ button and ignores the U key.
- **Hide Question mark**: Hides the ? button and ignores the Q key. On phones, the one button for underline and question mark hides when both are ticked.

## Calculator keeps selection

**About:** Tapping into the Calculator no longer clears your selected cells, and its size box fills in with how many cells are selected.

**How to use:**

- Select the cells, then tap the Calculator's total box and type the total. The cells stay selected, ready for Fill.
- Every other way of clearing the selection works as before.

**Settings:**

- **Fill in the size from the selected cells**: Tapping the total box with cells selected puts their number in the size box, if it is empty or was filled in this way. A size you typed yourself is left alone.

## Shortcuts

**About:** Keys and taps for things the site has no shortcut for. Switch off any part on the Info tab.

**How to use:**

- Keys never act while you are typing in a box or a site dialog is open.
- Undo stays the site's own; Redo, fades and selections work with it.
- On a computer, the keys that are switched on are also listed with the site's own, under "Other keyboard shortcuts" above the puzzle.

**Settings:**

- **Redo: Ctrl+Y, Shift+Backspace; phone: Redo beside Undo**: Ctrl+Y, Ctrl+Shift+Z or Shift+Backspace. Phone: Redo at the right of the Undo row in the Menu tab. Desktop: Redo in the Puzzle Menu.
- **Select R row, I column, B box, G cage; phone: long-press a cell**: R selects the current cell's row, I its column, B its box, G its cage (C stays the site's Clear). Phone: long-press a cell and choose Row, Column, Box or Cage.
- **Double-tap a digit to show every cell with it**: Double-click or double-tap a placed digit: cells with it placed get a dashed magenta ring, cells with it in their notes a dotted one. The rings go at the next tap or key.
- **Alt+1 to 9 fades combinations with that digit; Shift+Alt+digit those without**: Alt plus any digit 1 to 9 fades every combination containing that digit; Shift+Alt plus the digit fades every one without it. It works on the Calculator when its tab is open, otherwise on the Combinations panel, and Undo reverses it.
- **T pause timer, K Calculator, Alt+A Start Again**: T pauses or starts the timer, K opens the Calculator, Alt+A starts again (the site still asks first).

## Snapshots

**About:** Save the grid before a guess and roll back to it in one tap. A rollback is one step on the Undo list.

**How to use:**

- Phone: the snapshot button at the right of the More... row in the Menu tab. Desktop: Snapshots... in the Puzzle Menu.
- Take a snapshot before trying a guess; roll back to return to it. Undo reverses a rollback.
- A snapshot keeps every digit, note, underline, question mark and faded combination. The timer is not touched.
- Up to 10 snapshots per puzzle, for the 30 puzzles used most recently, in this browser only.

**Settings:**

- **Keys: Alt+N take a snapshot, Alt+Backspace roll back**: Alt+N takes a snapshot; Alt+Backspace rolls back to the newest one.

## Peers and conflicts

**About:** Tints the selected cell's row, column, box and cage, and shows rule breaks in your own entries in red. It compares your entries with each other and the givens, never with the solution.

**How to use:**

- Tap a cell: its row, column and box turn pale green, its cage a little stronger.
- Red marks a clash in what you have entered, not whether a digit is right.

**Settings:**

- **Tint the selected cell’s row, column, box and cage**: Pale green on the row, column and box of the last cell tapped, stronger on its cage.
- **Red digits where a digit repeats**: A digit placed twice in a row, column, box or cage: both turn red.
- **Red tint on cages that add up wrong**: A cage whose placed digits already go over its total, or are all in and don't add up to it, gets a pale red tint.
- **Red notes that a placed digit rules out**: A note digit that a placed digit in the same row, column, box or cage rules out turns red.

## Innies and outies

**About:** Select whole rows, columns or boxes, and the Combinations panel shows what the innie and outie cells must add up to (the 45 rule), with those cells outlined.

**How to use:**

- Select whole rows, columns or boxes that don't overlap, such as rows 1 to 3. Shortcuts' R, I and B keys, or a long-press on a phone, select one quickly.
- Innies are cells inside the region whose cage pokes out of it; outies are cells outside whose cage pokes in.
- The totals appear in the Combinations panel under the site's "Combined sum". Digits already placed are counted, so it shows what is left for the empty cells.

**Settings:**

- **Outline the innie and outie cells on the grid**: Innies get a solid outline, outies a dashed one.

## Cell notes

**About:** Write a note about any group of cells, marked on the grid with a coloured letter, and optionally keep the Calculator with it. Notes are kept per puzzle in this browser.

**How to use:**

- Select cells, then Notes (phone: the right end of the timer row in the Menu tab, or Note in the long-press popup; desktop: the Notes panel under the Calculator, or N).
- A note starts with its cells, such as "R4C3, R5C3: "; write the rest.
- Each note gets a letter that is never reused in the puzzle, so "see C" stays true. Open a note in the list to tint its cells; tap a cell with notes to see them.
- A note can keep the Calculator's size, total and fades, and put them back later.
- Saved notes (from the list) shows every puzzle with notes: open, export or delete them, archive solved ones, and set how many puzzles to keep (200 to start). Start Again wipes the puzzle's notes.

**Settings:**

- **Show note letters on the grid**: Each note's letter in the top-right corner of its cells.
- **Over the puzzle limit, remove the oldest notes without asking**: Past the puzzle limit, the notes of the puzzle opened longest ago go without asking. Otherwise you are asked first, with an Export button.
