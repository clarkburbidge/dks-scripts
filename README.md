# DKS Scripts

Tampermonkey userscripts that add features and fun to solving puzzles on [Daily Killer Sudoku](https://www.dailykillersudoku.com). They work in the site's Laptop/Desktop and Touchscreen layouts (in Chrome, Edge or Firefox, and Firefox on Android), and they build on the site's own tools: the Combinations panel, the Calculator and Fill. None of them gives hints or checks your answers.

DKS Scripts are unofficial and not associated with Daily Killer Sudoku, other than as a Patron, admirer and solver!

**Use at your own risk.** DKS Scripts are free, unofficial userscripts, given as they are, with no warranty. Like any Tampermonkey script, they run inside the site with full access to its pages, so install them only from the links below, and read the code first if you can: it's all in [scripts/](scripts/), and Tampermonkey shows it before you install. Each script starts with a plain summary of what it does and what it touches (network, storage, the page), and has a short note above each part. The scripts take or send no personal data. Everything stays in your browser unless you export your settings; Settings only reads each script's version from its install link.

Help, requests and discussion: [DKS Scripts on Discord](https://discord.gg/PhPAYWDnbw).

## Get started

1. Install [Tampermonkey](https://www.tampermonkey.net/) in your browser. In Chrome, also switch on **Allow User Scripts** in Tampermonkey's extension details.
2. Open the **Settings** install link below and choose **Install**.
3. On Daily Killer Sudoku, open **DKS Scripts** from the site menu (after Preferences), or from the puzzle menu (on Touchscreen: More..., then DKS Scripts).
4. Install the other scripts from that panel. Each one has an on/off switch, its settings on the Info tab, and how to use it on the Instructions tab.
5. We are looking for Apple Safari testers on all platforms. Tampermonkey is a one-time paid app for Safari.

Scripts will notify of a new update in the Settings panel, and perform the update if the link is clicked. Settings and notes are kept in your browser only; Export and Import move them to another browser.

On Laptop/Desktop, everything works by keyboard too. Hold or tap / on a puzzle for every key. Every DKS Scripts pop-up takes the keyboard when it opens: the arrows and Tab move, Enter presses, each button's underlined letter presses it, and Esc steps back one at a time, with your selection kept.

## The scripts

| Script | What it does | Where |
| --- | --- | --- |
| Settings | The DKS Scripts panel: switch each script on or off, change its settings, install and update the others, export and import (Alt+/ opens it). Hold or tap / for a list of every key. One Green signs switch for every script's see-through signs over the grid | Both |
| Mobile info bar | A slim bar above the grid with the puzzle number, difficulty, date, average time and your play stats | Touchscreen |
| Signed-out warning border | A red-orange border while you're signed out, so you know progress is only saved in this browser; green while signed in | Both |
| Combination-aware Fill | Fill (or F) enters only the digits still possible: the combinations you haven't faded, or the Calculator's | Both |
| Hide play buttons | Hide the play buttons you don't use, and switch off their keys | Both |
| Calculator keeps selection | Tapping into the Calculator no longer clears your selected cells, and its size box fills in | Both |
| Shortcuts | Redo (Shift+Backspace, or Redo beside Undo on Touchscreen), whole-unit selection keys (R, I, B, G), double-tap to show and cross-hatch a digit, fade keys (Alt plus any digit 1 to 9), button keys, , and . into the Calculator and Combinations, W to show a digit, Space to pick more cells, Touchscreen tabs in Combinations (fade by the next digit, Show/Hide, Reset), and "Intro & Shortcuts" on Laptop/Desktop | Both |
| Long-press menu | Long-press a cell (Laptop/Desktop: right-click it, or press L) to select or clear a row, column, box, cage, band or stack, write a note (with Cell notes) or open Mag (with Magnify); a tap selects when you lift your finger | Both |
| P-lock | Lock digit entry to values or to pencil marks: Alt+P, a long press on the ↑ promote button, or the "P ↗ P" tab beside ✎ | Both |
| Snapshots | Save the grid before a guess and roll back in one tap; Undo reverses a rollback; Z opens the list | Both |
| Peers and conflicts | Tints the selected cell's row, column, box and cage, and shows clashes between your own entries in red; X takes the red notes out of the selected cells | Both |
| Innies and outies | Select whole rows, columns or boxes to see the innie and outie sums (the 45 rule), with those cells outlined | Both |
| Cell notes | Write a note about any group of cells, marked on the grid with a coloured letter, and keep the Calculator with it | Both |
| Cell colours | Colour any cells, several colours to a cell, under the digits and cage lines; the site's Clear takes them off too. Put in through Entry modes | Both |
| Corner marks | Corner pencil marks, as in Snyder notation, beside the site's own marks in the middle; up to 7 in a cell, in a set order. Put in through Entry modes | Both |
| Entry modes | Switch what the number keys give: digits, colours (with Cell colours) or corner marks (with Corner marks). Touchscreen: hold a number key, or use the colour and corner pads. Laptop/Desktop: A numbers, S corner marks, D colours | Both |
| Magnify | Mag: a close-up of one box and the cells around it, about 1.8 times bigger, with all functions enabled in the zoom. Touchscreen: long-press a cell, then Mag; tabs on the edges move the view. Laptop/Desktop: M, then Ctrl+arrows, Home, Page Up, End, Page Down or the mouse wheel | Both |
| Cage clues | Greater-Than puzzles: write your own clue, a number or a range, in a cage with no sum, and see its combinations. Laptop/Desktop: =; Touchscreen: long-press, then Clue (with the Long-press menu) | Both |
| Site fixes | Small, temporary fixes for faults in the site itself: now, the Calculator's up and down buttons move by 1, not 0.1 | Both |
| Advanced calculator | The possible digits for any group of cells, even across cages (Shift+K), and write them back as notes | Both |

*Where:* Touchscreen and Laptop/Desktop are the site's layouts; Both means every layout.

Every feature, key and gesture is listed in [docs/features.md](docs/features.md). What changed in each version is in [CHANGELOG.md](CHANGELOG.md).

## Install links

Open a link and choose **Install**. Installing Settings first is easiest: it offers all the others.

- Settings: https://gist.github.com/clarkburbidge/81d5926eccc92b696bbbacb552ab05d7/raw/dks-settings.user.js
- Mobile info bar: https://gist.github.com/clarkburbidge/2df6ec73fdebf04153574560f85188d7/raw/dks-mobile-info-bar.user.js
- Signed-out warning border: https://gist.github.com/clarkburbidge/16151dbabb464f0f49609d1620b71e22/raw/dks-signed-out-border.user.js
- Combination-aware Fill: https://gist.github.com/clarkburbidge/d458088ff72c618f3c66484d6fbba384/raw/dks-combination-fill.user.js
- Hide play buttons: https://gist.github.com/clarkburbidge/cd5b43e45217091c8fe2ecae017daa0d/raw/dks-button-visibility.user.js
- Calculator keeps selection: https://gist.github.com/clarkburbidge/c81ec8b2b1933cef27ff1677e227179d/raw/dks-calculator-keeps-selection.user.js
- Shortcuts: https://gist.github.com/clarkburbidge/d014744fcc30b0a8cd69f2b28c352f1e/raw/dks-shortcuts.user.js
- Long-press menu: https://gist.github.com/clarkburbidge/291d9b529766b4dc8ff853be4db4f611/raw/dks-long-press-menu.user.js
- P-lock: https://gist.github.com/clarkburbidge/5ef989b5a38ed9e72a4859692ffc4f78/raw/dks-p-lock.user.js
- Snapshots: https://gist.github.com/clarkburbidge/3afdce4f92ea278ede985279c70c89f2/raw/dks-snapshots.user.js
- Peers and conflicts: https://gist.github.com/clarkburbidge/97de7f9d9f777b61213378f17cf985d2/raw/dks-peers-conflicts.user.js
- Innies and outies: https://gist.github.com/clarkburbidge/3d2419ff0ebc32339a31ebcefa76f0b7/raw/dks-innies-outies.user.js
- Cell notes: https://gist.github.com/clarkburbidge/15208ae2d3c1bc8eeb9ec2ea8b5f489d/raw/dks-cell-notes.user.js
- Advanced calculator: https://gist.github.com/clarkburbidge/a29909f58558e4881f704f7d187d892d/raw/dks-advanced-calculator.user.js
- Cell colours: https://gist.github.com/clarkburbidge/d3e98f3016eab38bc47284351d3d818d/raw/dks-cell-colours.user.js
- Corner marks: https://gist.github.com/clarkburbidge/6311cd09c98c0e142b5cdda6132ae7a7/raw/dks-corner-marks.user.js
- Entry modes: https://gist.github.com/clarkburbidge/e63edd6c4cdc7752190ccd6416d1a7c3/raw/dks-entry-modes.user.js
- Magnify: https://gist.github.com/clarkburbidge/56788b4dafc7454c6700ad1b228e46e0/raw/dks-magnify.user.js
- Site fixes: https://gist.github.com/clarkburbidge/c879d173d6c0e383010cba51f14e27f6/raw/dks-site-fixes.user.js
- Cage clues: https://gist.github.com/clarkburbidge/af6652ce9226ddcfb3ef91e5848a3b56/raw/dks-cage-clues.user.js

## How it's made

Clark Burbidge ([@KillerFundoku](https://www.youtube.com/@KillerFundoku) on YouTube) designs each script, decides how it should work, and tests it on real devices. The code itself is written with [Claude Code](https://claude.com/claude-code), Anthropic's AI coding tool, which also writes the automated tests and these docs. Every change is checked by those tests and by hand before it's published. It's another reason to read the code first if you can, as the note above says.

## License

Copyright © 2026 Clark Burbidge. DKS Scripts are licensed under the [GNU General Public License, version 3](LICENSE) (GPL-3.0). You can use, change and share them; if you share a version of your own, it has to stay under the same license, with its code open too. They come with no warranty. The license covers DKS Scripts only, not Daily Killer Sudoku's own site, code or puzzles.

## For developers

The scripts are in [scripts/](scripts/). [CLAUDE.md](CLAUDE.md) explains how they hook into the site (`window.DKS`, reached through `unsafeWindow`) and how each one talks to the Settings panel. [docs/roadmap.md](docs/roadmap.md) has the plans and ideas.

`tests/` runs the scripts in Playwright across browsers, layouts, screen sizes, dark mode and signed-out or signed-in profiles, and writes a screenshot report.

```
cd tests
npm install && npx playwright install chromium firefox webkit   # first time only
node run.mjs ../scripts/<script>.user.js   # smoke test: offline, a dozen runs, about a minute
node run.mjs --quick                       # live site, a fast subset of the matrix
node run.mjs --full                        # live site, the whole matrix (releases)
node login.mjs patron                      # optional: save a signed-in session
```

Open `tests/results/report.html` to review. Offline runs, the smoke test included, replay pages saved from the live site. The recordings aren't in this repo, because the pages are Daily Killer Sudoku's own: make yours first with `node run.mjs --record`.

## More in docs/

| File | What it is |
| --- | --- |
| [docs/features.md](docs/features.md) | Every feature, where it works, how to use it and its setting |
| [docs/manual-tests.md](docs/manual-tests.md) | Hands-on tests for every feature, on Laptop/Desktop and Touchscreen |
| [docs/roadmap.md](docs/roadmap.md) | What's planned and the ideas under consideration |
| [docs/promo/](docs/promo/) | The front-and-back promo sheet (HTML and PDF) |
| [docs/voice-guide.md](docs/voice-guide.md) | How the player-facing text should sound |
| [docs/site-structure.md](docs/site-structure.md) | What the site offers and how scripts can hook into it |
