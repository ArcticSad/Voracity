# VORACITY

A roguelike real-time strategy game about a living factory. You are a hivemind on the planet Voracity.

Cross the planet front by front: take a rival's region, then choose where to go next. Between battles there are Gene Markets,
splicing pools, vaults, dormancies and strange bargains, paid for in Codons. Every evolution belongs to one of six lineages;
three of a lineage express a trait, six express a second. What you learn outlives the run in Ancestral Memory.

## Play

With [Node.js](https://nodejs.org) installed, run `npm install`, then `npm run build`, then open `dist/index.html` in a
desktop browser (Chrome or Edge recommended). The built game is that one file: it needs no server and no network.

## Develop

| Command | What it does |
|---|---|
| `npm run dev` | Live version at http://localhost:5199 |
| `npm run build` | Writes `dist/index.html` |
| `npm test` | Runs the test suite |
| `node scripts/flow.mjs` | Clicks through a whole run in a real browser (needs `npm run dev`) |
| `node scripts/balance.mjs --games 6` | Win rates and battle length on each front |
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
