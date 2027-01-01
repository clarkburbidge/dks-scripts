# Voice guide for DKS Scripts docs

Read this before writing or changing any player-facing text: the Settings panel's Info and Instructions (`DOCS` in `scripts/dks-settings.user.js`), the promo sheet (`docs/promo/index.html`), and the README.

It records how Clark (@KillerFundoku on YouTube) wants the docs to sound. Every rule here comes from his own edits or requests, with the date and what it replaced.

## How this guide grows

1. Claude writes the text for each docs location as an editable `.md` file in `docs/drafts/`: `settings-panel.md`, `promo-sheet.md` and `readme.md`.
2. Clark edits those files in his own words. The simplest way is to edit them on GitHub on the docs branch and commit, or in VS Code and push. Pasting the edited text into the thread works too.
3. Claude compares Clark's version with the draft, line by line, and records each kind of change below: **context** (what he adds, cuts or reorders), **format** (structure, lists, bold, length) and **wording** (word choice, tone, phrases). Each entry has a before-and-after example.
4. Claude then copies the edited text into the real sources (the `DOCS` object, the promo HTML and PDF, `README.md`) and runs the tests.
5. From then on, every docs change follows this guide. A new request from Clark that changes a rule updates the rule here.

The drafts stay in `docs/drafts/` as the "before" for each round of edits.

## Rules so far

### Wording

- **Use the site's layout names.** (2026-12-19) Say "Laptop/Desktop" and "Touchscreen", never phone, tablet, computer or desktop browser. Before: "Phone: long-press a cell", "On a computer, ...". After: "Touchscreen: long-press a cell", "On Laptop/Desktop, ...". "This browser" stays where it means where settings are saved.

- **Say the general rule, not one example key.** (2026-12-06) Before: "Alt+7 fades combinations with 7". After: "Alt plus any digit 1 to 9 fades every combination containing that digit; Shift+Alt plus the digit fades every one without it."

- **Redo is Shift+Backspace.** (2026-12-07) Never mention Ctrl+Y in docs or labels. Say "Shift+Backspace (Backspace is the site's Undo)". Before: "Ctrl+Y, Ctrl+Shift+Z or Shift+Backspace". After: "Shift+Backspace".

- **The YouTube ask says what the videos are.** (2026-12-07) Before: "my new videos and playlists". After: "my new Killer Sudoku based videos and playlists". Applies to the Settings panel note, the promo sheet and anywhere else the Patreon/YouTube ask appears.

- **"Around", not "round".** (2026-12-27) Before: "one box and the cells round it". After: "one box and the cells around it".

- **No "new" tags.** (2026-12-27) Every script was new when the repo went public, so nothing is marked new on the promo or elsewhere.

- **Name the site's tools.** (2026-12-27) Before: "from your unfaded combinations or the Calculator". After: "from your unfaded Combinations or Calculator tool".

### Context

- **Updates are offered, not automatic.** (2026-12-15) Before: "Scripts update by themselves, and the panel shows an Update link when a newer version is out." After: "Scripts will notify of a new update in the Settings panel, and perform the update if the link is clicked."

- **Ask for Safari testers.** (2026-12-15) Getting started ends with: "We are looking for Apple Safari testers on all platforms. Tampermonkey is a one-time paid app for Safari."

- Never describe anything as a hint, and never suggest the scripts check answers. (Standing preference.)

### Format

- (None yet. Clark's first round of edits fills this in.)
