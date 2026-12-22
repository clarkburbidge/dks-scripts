# DKS Scripts

Free add-ons for [Daily Killer Sudoku](https://www.dailykillersudoku.com) that make solving smoother on a computer, phone or tablet. Each one is a small Tampermonkey userscript, so you install only the ones you want. None of them gives hints.

Unofficial: not made by or affiliated with Daily Killer Sudoku.

## Getting started

1. Install the **Tampermonkey** browser extension.
   - Chrome or Edge on a computer: open the Extensions page, then Tampermonkey's Details, and turn on **Allow User Scripts** (older versions: **Developer mode**).
   - Android: use Firefox, and add Tampermonkey from its Add-ons menu.
2. Install **Settings** from its link below, then reload Daily Killer Sudoku.
3. Open **DKS Scripts** from the site's main menu (after Preferences) and install the other scripts from there. Each script's row has an **Instructions** tab that explains it.

## Scripts

| Script | What it does | Version |
| --- | --- | --- |
| [Settings](https://gist.github.com/clarkburbidge/81d5926eccc92b696bbbacb552ab05d7/raw/dks-settings.user.js) | One panel to install, switch on or off, update and set up all the others, and move your settings to another browser | 0.4.2 |
| [Combination-aware Fill](https://gist.github.com/clarkburbidge/d458088ff72c618f3c66484d6fbba384/raw/dks-combination-fill.user.js) | Fill enters only the digits still possible: the combinations you haven't faded, or the Calculator's | 0.3.1 |
| [Cell notes](https://gist.github.com/clarkburbidge/15208ae2d3c1bc8eeb9ec2ea8b5f489d/raw/dks-cell-notes.user.js) | Write a note about any group of cells, marked on the grid with a coloured letter, and keep the Calculator with it | 0.3.1 |
| [Snapshots](https://gist.github.com/clarkburbidge/3afdce4f92ea278ede985279c70c89f2/raw/dks-snapshots.user.js) | Save the grid before a guess and roll back to it in one tap | 0.1.3 |
| [Innies and outies](https://gist.github.com/clarkburbidge/3d2419ff0ebc32339a31ebcefa76f0b7/raw/dks-innies-outies.user.js) | Select whole rows, columns or boxes, and the Combinations panel shows what the innies and outies must add up to | 0.1.2 |
| [Peers and conflicts](https://gist.github.com/clarkburbidge/97de7f9d9f777b61213378f17cf985d2/raw/dks-peers-conflicts.user.js) | Tints the selected cell's row, column, box and cage, and shows clashes in your own entries in red | 0.1.3 |
| [Shortcuts](https://gist.github.com/clarkburbidge/d014744fcc30b0a8cd69f2b28c352f1e/raw/dks-shortcuts.user.js) | Redo, select a row, column, box or cage, show every cell with a digit, fade combinations with Alt plus any digit 1 to 9 | 0.1.8 |
| [Calculator keeps selection](https://gist.github.com/clarkburbidge/c81ec8b2b1933cef27ff1677e227179d/raw/dks-calculator-keeps-selection.user.js) | Tapping into the Calculator no longer clears your selected cells | 0.1.4 |
| [Hide play buttons](https://gist.github.com/clarkburbidge/cd5b43e45217091c8fe2ecae017daa0d/raw/dks-button-visibility.user.js) | Hide the buttons you never use, and switch off their keys | 0.2.3 |
| [Mobile info bar](https://gist.github.com/clarkburbidge/2df6ec73fdebf04153574560f85188d7/raw/dks-mobile-info-bar.user.js) | Puzzle number, difficulty, date, average time and play stats above the grid on phones | 0.4.4 |
| [Signed-out warning border](https://gist.github.com/clarkburbidge/16151dbabb464f0f49609d1620b71e22/raw/dks-signed-out-border.user.js) | A bright border while you're signed out, so you know your progress isn't saving to your account | 0.2.3 |

Scripts update themselves from the link they were installed from. A printable front/back sheet is in [docs/promo/dks-scripts-promo.pdf](docs/promo/dks-scripts-promo.pdf).

## Releasing a change

1. Bump `@version` in the script, and update its Instructions text in `scripts/dks-settings.user.js` (`DOCS`), bumping Settings too.
2. Run the smoke test: `cd tests && node run.mjs ../scripts/<script>.user.js`.
3. After merging: `gh gist edit <gist id> -f <file> scripts\<file>` for each changed script.

## Testing

`tests/` runs each script in Chromium, Firefox and WebKit, across every site layout, phone/tablet/desktop sizes, dark mode, and signed-out / signed-in profiles, then writes a screenshot report to `tests/results/report.html`.

```
cd tests
npm install && npx playwright install chromium firefox webkit   # first time only
node run.mjs                  # smoke test (offline, about a minute)
node run.mjs --quick          # layout-sensitive changes, live site
node run.mjs --full           # releases
node run.mjs --record         # laptop only: re-record the offline pages
node login.mjs patron         # optional: save a signed-in session
```

## For contributors

| File | What it is |
| --- | --- |
| [CLAUDE.md](CLAUDE.md) | Brief for anyone (or Claude) working on the scripts: how they hook into the site, testing, preferences |
| [docs/roadmap.md](docs/roadmap.md) | What's built and what's next |
| [docs/voice-guide.md](docs/voice-guide.md) | How the player-facing text should sound |
| [docs/site-structure.md](docs/site-structure.md) | What the site offers and how scripts hook into `window.DKS` |
