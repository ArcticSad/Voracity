# VORACITY

A roguelike real-time strategy game about a living factory. You are a hivemind on the planet Voracity.

## Play

Open `dist/index.html` in a desktop browser (Chrome or Edge recommended). It is one self-contained file.

## Develop

| Command | What it does |
|---|---|
| `npm run dev` | Live version at http://localhost:5199 |
| `npm run build` | Writes `dist/index.html` |
| `npm test` | Runs the test suite |
| `node scripts/duel.mjs --seeds 1 --a choir --b rot` | Plays rival AI against rival AI without graphics |

`/?quick=1&biome=dunes&seed=5` skips straight into a battle; add `&auto=1` to let an AI play your side.

## Controls

| Input | Action |
|---|---|
| Left drag / click | Select (Shift adds, double-click selects the same kind) |
| Right click | Move, attack, or set a rally point |
| A, S, H | Attack-move, stop, hold |
| B, then a letter | Grow an organ (R rotates) |
| V, then drag | Lay a vein in the direction of flow. It follows the cursor; Shift pulls it straight, dragging back undoes |
| Ctrl + number, number | Set and recall a group |
| Arrows, screen edge, wheel, Q / E | Move, zoom and rotate the camera |
| F2, Space, Tab | Whole army, last alert, evolutions |
| P, Esc | Pause, menu |

## Code

`src/sim` is a deterministic simulation with no graphics, `src/render` draws it, `src/ui` and `src/input` control it,
`src/meta` holds the run and permanent progress, and `src/config` holds all numbers. See `docs/CONTRACT.md`.
