# Promo sheet text

Source: `docs/promo/index.html`, rendered to `docs/promo/dks-scripts-promo.pdf` (two US Letter pages). It's printed, so it has a fixed amount of room: if you add words in one place, take some out somewhere else on the same side.

---

## Front

# DKS Scripts

Free add-ons that make solving on Daily Killer Sudoku smoother, on your computer, phone or tablet. They help you work. They never solve for you.

### One panel for everything

Install **Settings** once, and a **DKS Scripts** item appears in the site's menu. From there you can install the other scripts, switch each one on or off, read how it works, update it, and move your settings to another browser.

### The scripts

- **Combination-aware Fill**: Fill enters only the digits still possible: the combinations you haven't faded, or the Calculator's.
- **Cell notes** *(new)*: Write a note about any group of cells, marked on the grid with a coloured letter, and keep the Calculator with it.
- **Snapshots**: Save the grid before a guess and roll back to it in one tap.
- **Innies and outies** *(new)*: Select whole rows, columns or boxes, and the Combinations panel shows what the innies and outies must add up to.
- **Peers and conflicts**: Tints the selected cell's row, column, box and cage, and shows clashes in your own entries in red.
- **Shortcuts**: Redo, select a row, column, box or cage, show every cell with a digit, and fade combinations by key.
- **Calculator keeps selection**: Tapping into the Calculator no longer clears your selected cells.
- **Hide play buttons**: Hide the buttons you never use, and switch off their keys.
- **Mobile info bar**: Puzzle number, difficulty, date, average time and play stats above the grid on phones.
- **Signed-out warning border**: A bright border while you're signed out, so you know your progress isn't saving to your account.

### Three promises

- **No hints**: Nothing here checks your answers or points to the next move.
- **Your choice**: Install only the scripts you want, and turn any of them off.
- **Stays with you**: Settings and notes are kept in your browser. Export them to move devices.

*Footer:* Unofficial add-ons by Clark (@KillerFundoku on YouTube), not made by or affiliated with Daily Killer Sudoku. How to install is on the back.

---

## Back

### Getting started

The scripts run in **Tampermonkey**, a free browser extension for small add-ons like these. Set it up once per browser:

1. **Computer (Chrome, Edge, Firefox):** add Tampermonkey from your browser's extension store. In Chrome or Edge, also open the Extensions page, then Tampermonkey's Details, and turn on **Allow User Scripts**. Older versions use **Developer mode** on that page instead.
2. **Android:** use Firefox, and add Tampermonkey from its Add-ons menu.
3. **Install Settings:** open this link, choose **Install**, then reload Daily Killer Sudoku.
   `https://gist.github.com/clarkburbidge/81d5926eccc92b696bbbacb552ab05d7/raw/dks-settings.user.js`
4. **Open DKS Scripts** from the site's main menu, after Preferences. On a phone during a puzzle it's also in the menu under More.... Tap **Install** next to any script you want.

### Handy keys

| Key | What it does | Script |
| --- | --- | --- |
| Ctrl+Y or Shift+Backspace | Redo | Shortcuts |
| R, I, B, G | Select the current cell's row, column, box or cage | Shortcuts |
| Alt + any digit 1 to 9 | Fade every combination containing that digit | Shortcuts |
| Shift+Alt + any digit 1 to 9 | Fade every combination without that digit | Shortcuts |
| T / K | Pause or start the timer / open the Calculator | Shortcuts |
| Alt+N / Alt+Backspace | Take a snapshot / roll back to it | Snapshots |
| N | Write a note for the selected cells | Cell notes |

On a phone: long-press a cell to select its row, column, box or cage; double-tap a digit to show every cell with it; Redo sits beside Undo.

### Good to know

Each script explains itself: open its row in the DKS Scripts panel and choose **Instructions**. Scripts update by themselves, and the panel shows an **Update** link when a newer version is out. Settings and notes stay in the browser you use; **Export** and **Import** move them.

*Footer:* If you enjoy these scripts, please consider subscribing to the Daily Killer Sudoku Patreon. If you already do, or can't, you could also subscribe to my YouTube channel @KillerFundoku to watch my new Killer Sudoku based videos and playlists. · Unofficial; not affiliated with Daily Killer Sudoku.
