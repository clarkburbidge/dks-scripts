# DKS Scripts roadmap

Updated Dec 25, 2026 · Clark (@KillerFundoku on YouTube)

## Where things stand

The current list. The original Dec 4 plan follows below it as history.

**Help, requests and discussion:** the DKS Scripts channel on the [Discord](https://discord.gg/PhPAYWDnbw). Ask questions, report problems and suggest features there.

### Built (on main)

Settings panel, Mobile info bar, Signed-out border, Combination-aware Fill, Hide play buttons, Calculator keeps selection, Shortcuts (Redo, unit selection, show a digit, fade keys, button keys), Snapshots, Peers and conflicts, Innies and outies, Cell notes, Advanced calculator. Every feature, with where and how it works, is in `docs/features.md`. Release notes are in `CHANGELOG.md`.

### Long-press menu rework (Clark thinking it through, Dec 16)

Ideas for the phone's long-press cell popup, not yet decided:

1. **Tabs:** the popup gets tabs so it can do more. If a long press keeps the current selection (select on lift), more becomes possible.
2. **Select tab (rework of +Row/+Column/+Box/+Cage):** a + above and below Row adds the row above or below (press again for more rows); + on either side of Column adds columns; Box gets 8 + buttons for the boxes at its sides and corners. A + that would go off the grid is greyed out. Boxes and columns can overlap what's already selected.
3. **Band and Stack buttons:** select the current cell's band (3 rows of boxes) or stack (3 columns of boxes) in one tap. Handy for the 45 rule on three boxes at once.
4. **Clear tab:** headers Row, Column, Box, Cage (of the current cell), Selection (all selected cells) and Grid (whole grid). Pick one, then Values or Pencil marks, to clear them there. Undo brings them back.
5. **Note tab:** a Cell notes note for the selected cells, inside the popup.
6. **Number pad:** a long press on a digit switches the pad to a colour pad, and back. (Fading on phones would then use the "−" and "!" tabs, see "Fade keys on phones" below.)

Nothing in the Dec 16 designs is built yet: Clark wants stills before builds. The stills are in the project files under `screenshots/`. On hold ("Wait!"): selecting on release, so a long press keeps a multi-cell selection.

### Next up (ideas from Clark, newest first)

| Idea | What it does | Status |
| --- | --- | --- |
| P-lock | Alt+P (phone: long press on the Note button) cycles Normal → Pencil lock → Value lock. A small green P shows pencil lock and a big green P shows value lock. Pencil lock: every digit typed is a pencil mark, added or removed as usual, and an empty cell gets a small mark first, not a big value. Value lock: every digit typed is a value, and if the cell already has marks they are cleared and the value goes in. The hardest of the three | Built (P-lock 0.1.3: flash restyled, holds 1 s before fading) |
| Advanced calculator on phones | The pop-up fills all the space below the grid, over the ad if there is one. Clark, Dec 14: a pop-up the player opens may cover the ad while it is open; scripts still never hide or block ads otherwise | Built (works on Touchscreen, confirmed by Clark Dec 19) |
| Clear all pencil marks, or clear all values | Wipe every pencil mark, or every placed value, in one go (Undo brings them back). Phone idea: long-press Start Again (Menu, More..., Start Again) for a small menu: Clear pencil marks, Clear values, Start Again. Computer: from the Puzzle Menu, or keys | Done (long-press Clear tab) |
| Fade keys on phones | Part of the phone Combinations tabs (next row). Tap "−", then a number-pad digit: every combination with that digit fades (like Alt+digit). Tap "!", then a digit: every combination without it fades (like Shift+Alt+digit). The digit goes to the fade, not into the cell. Hold "−" or "!" to lock it on (a see-through white lock over the tab) until tapped again. This frees the pad's long press for the colour pad | Built Dec 19 (Shortcuts 0.2.7) |
| Phone Combinations tabs | The site's Combinations Hide/Show and Reset only appear on desktop, so a Hide set there leaves the phone's Combinations blank. Tabs along the inside bottom edge of Combinations: ✎ (Notes; ✎2 when the cells have notes) · − · ! · eye (the site's own Show/Hide combinations setting; open eye when hidden) · rotate (the site's Reset icon: un-fade all). Built on Touchscreen: each tab has its own setting, the tabs are 50% taller and share the width | Built Dec 19 (Shortcuts 0.2.7, Cell notes 0.4.4) |
| Cell colours | New script, phone first. The number pad enters digits on lift. Hold a digit: a flag above the key shows its colour and a colour wheel that switches to colour-pad mode. In colour mode, hold a colour: the flag shows its digit and a number-pad icon to switch back. Small colour dot on each digit key, small digit on each colour key. Colours are drawn under digits, marks, cage sums and lines, with tuned light and dark palettes; each cell stores colour 1 to 9. Selected coloured cells show their colour at about 75% over the site's pink highlight, with one outline round the whole selection (75% not final). Own Undo step; saved in this browser | Built for Touchscreen (Cell colours 0.1.0) |
| Languages and non-US keyboards | Translations of the scripts' text, and key layouts for non-US keyboards. Started only when someone asks: they fill in a template of our text and keys for their language or keyboard, and we build from it (a localization issue or discussion in the repo) | If requested |
| Cell colours export/import | Move colours between browsers or keep a backup, as Cell notes does. A possibility: build only if players ask for it | If requested |
| Another long-press idea | To fill in once Clark explains it. Possibly another use for the long press on the grid | Idea, Dec 16 |
| Times-b-gone | New script that removes every trace of time and timing from the site, each place with its own setting: the running timer and its pause button (pausing still works from the menu); your time in the solved pop-up and result screens; average solve time (desktop info line, archive rows); search and filters by time on the archive and search pages; your times on My Puzzles and any stats or profile pages; and our own scripts' times (Mobile info bar's average, the Personal stats log), which follow the setting. Check first what the site's own Preferences "Show timings" already hides. Still to check live: points, badges, leaderboards, How Am I Doing?, and puzzle comments (players' own text can't be cleaned reliably). Link previews of a puzzle page show the average time and can't be changed by a script | Done (already a feature) |
| Code documentation | Document the code at the script, feature, routine and line level, with a focus on the JavaScript but not the DKS site. This is to help users understand what they are installing and be aware that the code is not attempting anything malicious. Avoid how the site is constructed or how hooks are used, except generally | Idea, Dec 19 |
| Site hooks documentation | Add how the site hooks are used and which are relied on | Idea, Dec 19 |
| Developer guide | The developer guide in the repo that covers how the scripts fit together, the shared settings store and the site's DKS object | Idea, Dec 19 |
| Cell notes: note templates | Future Cell notes update (mention this whenever Cell notes is next rebuilt). Pick a starting text so notes go faster, with the selected cells filled in. Today's default is "R#C#, R#C#:". Clark's: "R#C# - R#C# =", "R#C# + R#C# =". More ideas: "R#C# = R#C#" (same digit), "R#C# ≠ R#C#", "R#C# < R#C#", "R#C#/R#C# pair {a,b}", "Innie R#C# =", "Outie R#C# =", "R#C# + R#C# + R#C# = (cage remainder)" | Done (Cell notes 0.4.13, PR 8: six starters, a drag strip to reorder the cells, and Save next to ✕ in the long-press Notes tab) |
| Cell notes: your own templates ("+ Mine") | Save your own starting texts beside the built-in ones | Later idea |
| Long-press menu script | The Touchscreen long-press menu becomes its own small script that owns the popup and lets any script add a tab (id, label, pane). Select and Clear move into it from Shortcuts, so Cell notes' Note tab and Magnify's Mag tab no longer need Shortcuts | Done (Long-press menu 0.1.1, PR 6; Shortcuts 0.5.0 keeps the keys) |
| Pop-ups stay above the phone keyboard | On phones, when you type in a note or calculator pop-up and the keyboard opens, the pop-up moves up so the box you're typing in stays in view. Feasible: the browser reports the space the keyboard leaves (visualViewport) on Android Firefox and Chrome, and the pop-up follows it. Small to medium | Done |
| Redo icon | The Redo button uses the site's own Undo icon, flipped, in place of the ↷ character | Done |
| Command feedback | P-lock 0.1.1 shows a confirmation flash: a large icon over the grid (half the grid's size, 50% opacity) that fades out over one second when the mode changes. Other scripts could use the same flash where a key or tap changes something you can't see straight away (ideas below). Rule of thumb: flash for mode changes and for actions with no visible result, not for keys whose result already shows on the grid. One setting could switch every flash off | P-lock: building, Dec 15 |
| Flash: Snapshots | A camera icon when a snapshot is taken, and a rewind icon on roll back, so you know which happened | Idea, Dec 15 (Clark considering) |
| Flash: Redo with nothing to redo | The Redo icon, crossed out, when Shift+Backspace has nothing left to redo (and the Undo icon when Backspace has nothing to undo) | Idea, Dec 15 (Clark considering) |
| Flash: fade keys | Over-pad icon (OPI): Alt plus a digit flashes "−9", Shift+Alt plus a digit flashes "!9", and a one-shot − or ! tab fade flashes the same sign (the held tabs' green rounded square with the digit). Over the number pad on Touchscreen, over the grid on Laptop/Desktop; 1 s, then fades over 1 s, like P-lock's flash; taps pass through. No sign when there's nothing to fade | Built Dec 19 (Shortcuts 0.2.8) |
| Touchscreen Calculator tabs | The Calculator window gets its own −, ! and Reset tabs (− and ! work as in Combinations, including hold to lock and the sign over the pad; Reset brings the Calculator's combinations back). They share one row with the Advanced calculator's tab, now labelled "∑+" on every layout, at the Combinations row's size. They follow the same settings as the Combinations tabs | Built Dec 19 (Shortcuts 0.2.9, Advanced calculator 0.1.10) |
| Flash: hidden button keys | The button's icon, crossed out, when you press the key of a play button you've hidden, so a blocked key doesn't look like a missed press | Idea, Dec 15 (Clark considering) |
| Flash: button keys | Pause/play when the timer key pauses or resumes, and the Start Again icon before its confirm box | Idea, Dec 15 (Clark considering) |
| Flash: Combination-aware Fill | The Fill icon when F fills, or crossed out when nothing is left to fill (all faded, or the cells are already full) | Idea, Dec 15 (Clark considering) |
| Flash: Cell notes | A note icon when a note is saved or a Calculator snapshot is stored | Idea, Dec 15 (Clark considering) |
| Flash: on/off toggles | Any script's on/off key or menu switch (e.g. Peers and conflicts, Innies and outies) shows its icon with on or off | Idea, Dec 15 (Clark considering) |
| Feature requests from the DKS Facebook group | Go through the group's featured post that collects feature requests and add the ones that fit (no hints) to this list. Needs the post's text or a screenshot from Clark, since Facebook can't be read from here | To do |
| DKS Scripts channel on the Discord | The place for help, requests and discussion about the scripts: https://discord.gg/PhPAYWDnbw. Linked here; still to add to the README and the Settings panel | Link added Dec 14 |
| Rebind keys | Change any shortcut to a key you prefer, from the settings panel | Planned |
| Same-digit highlight | Click a digit to light up every cell and note holding it (Shortcuts' "show a digit" covers part of this) | Done |
| Other pages | My Puzzles defaults; home page tweaks | Planned |
| Personal stats log | Your times per puzzle against the average, streaks, bests | Later |
| Extra badges and fun | Milestones past the site's top tier, new bling and avatar figures. Very last | Later |
| iPhone / iPad | Waiting on an Apple beta tester (Edge on iOS, or Tampermonkey for Safari) | On hold |


## Original plan (Dec 4, 2026)

## Goal and delivery

Phase 1 ships four small Tampermonkey scripts for the puzzle pages on dailykillersudoku.com, on desktop and mobile. Each feature is its own script so it can be switched on or off in Tampermonkey, and they share one settings store.

- Pages matched: `/puzzle/*` (desktop) and `/m/puzzle/*` (touchscreen layout). Other pages (My Puzzles, archive, home) come later.
- Hook point: the site exposes a global `window.DKS` app object (puzzle, board, cells, cages, combinations, undo, modal, preferences). Existing community scripts already rely on it, so we can read cage data and patch behavior without scraping the canvas.
- Risk: `DKS` internals (names starting with `_`) can change without notice. Each script checks for what it needs and quietly does nothing if it is missing.
- Install targets: Chrome/Edge/Firefox with Tampermonkey on desktop, Firefox + Tampermonkey on Android, Safari on iPhone/iPad (on hold until an Apple beta tester volunteers; WebKit tests pass).

## What the site already does

The solving page already covers a lot, so Phase 1 extends these features rather than rebuilding them ([Help](https://www.dailykillersudoku.com/help)).

- Combinations panel for the selected cage; click a combination to fade it out.
- Auto-sum when the selection covers whole cages, and a Calculator for any cage size and sum.
- Fill (F), with an optional preference "Fill uses cage combinations". As far as we can tell it uses all combinations, not only the unfaded ones (to confirm on a live page).
- Notes, underline and question marks, Undo (500 steps), Hint, How Am I Doing?, a timer with pause.
- Progress saves to your account when signed in, or to this browser only (one puzzle) when signed out.
- Preferences menu with a few options, including Show timings.

## Phase 1: the four scripts

Build order follows effort and risk: 1 and 2 first, then 4, then 3, since the Fill change touches the site's own logic.

### 1. Mobile puzzle info bar

On the mobile layout, show the puzzle number, difficulty, average solving time and your play stats, which are hidden there today.

- How: read `DKS.puzzle.id()` and `DKS.puzzle.difficulty()`; average time is in the page's description text ("average solving time 19 minutes"). Add one slim line above or below the grid.
- Effort: small.
- Open: which "play stats" you mean (your solve time, times played, points?) and where the line should sit.

### 2. Signed-out warning border

When you open or return to a puzzle page while signed out, draw a bright border around the whole screen so you know progress is only saved in this browser.

- How: check the header for the Sign in link versus your account menu, on load and whenever the tab becomes visible again. The border is a fixed overlay that ignores clicks.
- Effort: small.
- Open: colour and thickness; whether to also show a one-line banner with a Sign in link.

### 3. Combination-aware Fill

When you have faded combinations in the Combinations panel, Fill (button or F) only enters digits that still appear in the unfaded combinations.

- Selected cells: when the selection spans more than one cage, each cell gets the digits left in its own cage. If the cells are all in one cage, the panel's state is used.
- Calculator: when the Calculator is open and has combinations faded, Fill uses the digits left there instead. This needs a clear rule, see open questions.
- How: wrap the site's Fill handler and filter its digits by each combination's enabled flag (`cage.combinations.combinations[].isEnabled`). The change stays on the Undo stack like a normal Fill.
- Effort: medium; it patches site code, so it gets the most testing.
- Open: when both the Calculator and a cage have faded combinations, which wins? Proposed: the Calculator only when it is open and its size matches the selection.

### 4. Button visibility settings

A settings panel where you switch off any play button you don't want, such as Hint, Note (P), Underline, Question mark or Start Again.

- How: a gear item added to the site's Preferences menu opens a small panel of checkboxes; Tampermonkey's menu opens the same panel as a backup. Hidden buttons are removed with CSS, and their keyboard shortcuts are blocked too (optional per button).
- Saved with Tampermonkey storage, so the choice stays across puzzles. It is per browser, not per account.
- Effort: small to medium.
- Open: should hiding a button also disable its key, or only hide it?

## Later ideas

Not scheduled; ordered by likely value. Several now look easier because cage data is available through `DKS`.

| Idea | What it does | Effort |
| --- | --- | --- |
| Same-digit highlight | Click a digit to light up every cell and note holding it | Small |
| Partial-sum helper | Dropped: the Combinations toolbar already covers it | Medium |
| Innie/outie finder | Built 2026-12-06 (`scripts/dks-innies-outies.user.js`): select whole rows, columns or boxes; the Combinations panel shows the innie and outie totals, with the cells outlined. Pick a row, column, box or a group of them; it highlights the innie and outie cells and shows what they must sum to (e.g. "outie R4C3 = 6"). Can hand the cells to the advanced calculator | Medium |
| Peer and conflict highlight | Shade the current cell's row, column, box and cage; flag repeats instantly | Small |
| Extra shortcuts | Undecided whether these belong in the roadmap; candidates listed below for Clark to pick from | Small |
| Snapshot and branch | Ahead of the stats log and badges. Save the grid before a guess and roll back in one click. The hardest backlog item; one community script already restores a saved board through the site's own state loader, which makes it more doable | Hard |
| Other pages | My Puzzles defaults and home page tweaks (archive search with more results per page was tried and dropped, Dec 21) | Varies |
| Layout tuning | Requested 2026-12-05. Make better use of the screen in the layouts the site doesn't lay out well, so the grid is as large as possible and no panel is squashed or off screen. Known cases: a phone held sideways with the desktop site requested (the four panels squash to a few pixels and the Calculator can't be used); desktop-on-mobile on a phone (panels land off screen); tablet landscape (spare space beside the grid). Doable if kept to rules per layout (the site's own touchscreen, keyboard and desktop-on-mobile classes and its width breakpoints), not per device: the test matrix already covers 8 screen sizes by 4 layouts, so each change is checked everywhere and the grid size is measured before and after. Start by having the tests report the grid's share of the screen and any squashed or off-screen panel for every size, then fix the worst few. The site re-lays out in JavaScript (`DKS.updatePhonePlayLayout`), so changes work with it the way the info bar does. Off switch in the settings panel | Medium to hard |
| Personal stats log | Toward the end of the project. Your times per puzzle vs. the average, streaks, bests | Medium |
| Extra badges and fun | Very last. Milestones based on puzzles solved that continue past the site's current top tier (around 1,000), each unlocking new bling and avatar silhouettes; players pick a profile figure (e.g. Einstein, alien, abacus head). Solved count read from your account (points or My Puzzles), so it does not need the stats log. Only users of the script would see the new badges, not the rest of the site. Players have asked for this, so it could draw people to the extension. Details to follow from Clark's Facebook post on the current system. Confetti and themes ride along | Medium |

### Advanced calculator (new idea)

A popup over the board that works out the possible digits for any set of selected cells, not just one cage. It drops the site Calculator's assumption that every digit is different.

- Inputs: the selected cells and a target sum. It also reads each cell's pencil marks as the digits allowed there (no typing or syntax). Optional limits are simple clicks, such as "exclude 2" or "must contain 6", not free-form text.
- Rules: two cells may repeat a digit only if they share no row, column, box or cage. The script reads those positions from the board, so you don't enter them.
- Output: the possible digits for each cell, in board order, plus the full list of valid combinations. Click a combination to fade it, like the site's own panel.
- Fill from calculator: a button and shortcut write the remaining digits straight into the selected cells as notes, alongside the existing Fill from combinations. Nothing is pushed into the site's Combinations panel.
- Effort: medium. The search itself is small and fast for up to about 10 cells; most of the work is the popup and hooking into the site's panel.
- Engine: reuse your existing multicell repeat-allowed calculator rather than writing a new one. If it is JavaScript, the script loads it directly (Tampermonkey @require); if it runs as a web service, the script queries it; otherwise we port its core.
  - Explanation log: a pop-up that spells out the reasoning, e.g. "Read from the board: cells R1C1, R1C2, R4C1; R1C1 and R1C2 share row 1 so must differ; R4C1 notes are 2, 6, 7; sum 15. Result: 6 combinations", followed by the list.
  - Open: where the multicell tool lives and what language it is in.

### Cell-group notes (the "holy grail")

Step 1 built 2026-12-06: `scripts/dks-cell-notes.user.js` (notes, letter marks, accordion list, Calculator snapshots, puzzle limit, export/import). Step 2 built 2026-12-06 (v0.2.0): Saved notes view (totals, load time, per-puzzle rows with Open, Export, Delete; solved filter with Archive all solved and Delete all solved; export, import and the limit in one place). v0.3.0: on desktop the list opens over the Combinations and Calculator panels, with a Notes tab (owner's choice).

Save any set of selected cells as a named group with your reasoning and a calculator snapshot, so you can see later how you got somewhere. Feasible; large, and best built in two steps after the advanced calculator.

- Create: select any cells, press a key or button, and type a note ("R4C3 and R5C3 are the outies of row 1-3; 4 removed from R4C3 because of X, Y, Z").
- Marker: a small symbol in a corner of each cell in the group, like Killer Solver's sum marker, drawn on a layer over the board. Colour per group; a cell in several groups shows a count.
- Reopen: click a marker to select the group's cells, show the note in a side panel that doesn't cover the grid (below it on mobile), and restore the calculator exactly as saved (cells, sum, limits, faded combinations).
- List: a panel listing all groups for this puzzle, to jump between them, edit or delete.
- Storage: saved per puzzle number in Tampermonkey storage, so it survives reloads but stays in this browser. Export/import as a file to move between devices; account sync is not possible through the site.
- Step 1: groups, markers and text notes. Step 2: calculator snapshots, once the advanced calculator exists.
- Risks: keeping markers lined up with the board when the page resizes or rotates on mobile; clutter when many groups overlap; deciding what happens on Start Again (proposed: keep notes, ask first).
- Decided 2026-12-06 (Clark):
  - Marks are capital letters A–Z without I and O (then AA, AB...), the same letter in the notes list. They start in the cell's top-right corner and fill that corner (right to left, then the next line down); past what fits, a "+".
  - Six letter colours, in turn, with good contrast on light and dark cells (plain, selected and tinted) and unlike every site and script colour. First pick, light / dark mode: teal #005f56 / #4dd0c4, sky #005a80 / #6fd3ff, violet #6a1b9a / #c9a0ff, brown #6d4c41 / #d2b49c, olive #525c00 / #cddc39, gold #6e5200 / #ffd54f.
  - Notes list: an accordion, one note open at a time. Opened from a cell that has notes: that cell's notes first, the first open. Opened from the Notes button: the last note viewed open.
  - Start Again wipes the puzzle's notes (later, maybe ask whether to keep them). Notes are text only (no struck-out digits).

### Shortcut candidates (undecided)

Built 2026-12-05 as `scripts/dks-shortcuts.user.js`: Redo, select row/column/box/cage, show all of a digit, fade by key, and keys for Pause, Calculator and Start Again.

Not yet on the roadmap: a menu to pick from, none or some. "On the site?" is based on the shortcut list shown on the puzzle page (C, F, H, P, Q, U, arrows, numbers, Shift, Backspace for Undo); "Unsure" means it needs a live check.

| Shortcut idea | What it does | On the site? |
| --- | --- | --- |
| Redo | ON THE ROADMAP. Re-apply the last undone change (e.g. Ctrl+Y or Shift+Backspace) | No, only Undo |
| Remove digit from selected notes | VERY UNLIKELY, way down the line: the site's toggle already covers most of it, and a lock would need a visible list of locks. One key strips a digit from the notes of every selected cell, never adds it | Partly: number keys toggle, and mixed selections use the touchpad Split button |
| Select whole cage | MERGED into the row/column/box/cage shortcut below | No |
| Select row, column or box | ON THE ROADMAP (includes cage). Keys select the current cell's row, column, box or cage, e.g. after placing a 7, select its unit and clear 7 from the notes there | No |
| Select all cells with a digit | ON THE ROADMAP (pairs with same-digit highlight). Double-click a 7 to show every 7, placed or in notes, while keeping your place. Optional, behind a setting: also flag 7s that are locked, e.g. in a naked pair or confined to one area of a cage | No |
| Next empty cell | DEEP MAYBE: arrows already get you there quickly, and a logic-aware Tab would act as a hint. Tab jumps to the next empty cell, or the next one in the same cage | No, arrows only |
| Wrap-around arrows | DROPPED: the site already wraps. Moving off one edge comes back on the other side | Unsure |
| Clear selection | DROPPED: C already covers what Clark needs. Esc deselects all cells | Unsure |
| Fade combinations by key | ON THE ROADMAP, two keys: Alt+7 fades every combination containing 7 ("none of these can be 7"); a second key, e.g. Shift+Alt+7, fades every combination without 7 ("one of these must be 7") | No, click only |
| Pause / resume timer | ON THE ROADMAP, broadened: give every solve-page button that lacks a shortcut a key (Pause/Start Timer, Start Again, Calculator, etc.), listed in the settings panel behind a small unobtrusive icon | No, button only |
| Hint by key | DROPPED: Clark avoids hints and already hides the Hint button; only revisit if other players ask | No, button only |
| Calculator narrowing keys | ON THE ROADMAP. The Alt+digit fade keys (with and without a digit) also work on the Calculator's results when it is the active panel, so you can narrow its combinations the same way as the Combinations panel. Its Show/Hide and "jump into the inputs" keys go under "keys for every button" | No |
| Rebind keys | ON THE ROADMAP. Change any shortcut to a key you prefer, from the settings panel | No |

## Next steps

- [ ] Answer the open questions under each script above (comments on this doc work).
- [ ] Decide where the scripts live: a new private GitHub repo (versioned, Tampermonkey can auto-update from it) or plain files in this project.
- [ ] Live check on a puzzle page in your browser, desktop and mobile, to confirm the `DKS` names and the Fill behaviour. Needs Chrome open with the Claude extension connected, or a few lines you paste into DevTools.
- [ ] Build 1, 2, 4, 3 and hand over install links with a short test list for each.

## Sources

- [DKS Help](https://www.dailykillersudoku.com/help) and [puzzle 15168](https://www.dailykillersudoku.com/puzzle/15168)
- Existing community scripts showing the `DKS` object: [gixid192/dailykillersudoku\_helper](https://github.com/gixid192/dailykillersudoku_helper), [Hakuya1231/daily-killer-enhance](https://github.com/Hakuya1231/daily-killer-enhance), [niodtn/scripts](https://github.com/niodtn/scripts)
