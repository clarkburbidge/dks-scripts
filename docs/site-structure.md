# Site structure

Surveyed 2026-12-04 from public text only (cloud proxy blocks the site; DOM/JS not yet inspected).
- Puzzle URL: https://www.dailykillersudoku.com/puzzle/NNNN (e.g. 15168). Likely Rails app (csrf meta, /assets/ fingerprints). Types: Killer Sudoku, Greater-Than.
- Built-in already: Combinations panel (click to fade), auto-sum across whole cages, Calculator, Fill (opt. cage-aware), notes, underline/question marks, Undo (500), Hint, How Am I Doing?, timer + pause, local/account save, My Puzzles, archive filters, points/badges.
- Keys: C clear, F fill, H check, P note, Q ?, U underline, arrows, Shift multi-select, Backspace undo.
- Unknown: grid rendering (canvas/SVG/DOM), where cage data lives in JS. Needs a look in the user's real browser (DevTools or Claude in Chrome) before writing scripts.

Update 2026-12-04: site exposes global `window.DKS` (DKS.puzzle.id()/difficulty(), DKS.puzzle.board._cages/_cells/highlightedCells, cage.combinations.combinations[].{values,isEnabled}, DKS.Combinations, DKS.Calculator, DKS.modal, undo helpers). Mobile layout at /m/puzzle/NNNN, html.touchscreen-layout. Grid is canvas. Learned from community scripts gixid192/dailykillersudoku_helper, Hakuya1231/daily-killer-enhance (readable via raw.githubusercontent.com).
