# VORACITY

A roguelike real-time strategy game about a living factory. You are a hivemind on the planet Voracity.

Cross the planet front by front: take a rival's region, then choose where to go next.

- **Five strains.** The Choir, the Bloomkin, the Silence, the Unwritten and the Grafted, each with a creature only it can hatch.
- **Evolutions** belong to six lineages. Three of a lineage express a trait, six express a second, and two deep lineages
  can meet in a Chimera. You evolve by sating Hungers in battle; which Hungers depends on the region.
- **Between battles** there are Gene Markets, splicing pools, vaults, dormancies, tangled strands to mend and strange
  bargains, paid for in Codons. Some bargains are Tales: they come back later in the run.
- **Hearts fight back.** As one fails it clenches shut, stuns what is on it and births a last brood. Yours does it too.
- **Laws of the ground.** Some regions bind both broods to a rule of their own, shown on the map before you choose.
- **Omens** open on neutral ground during a battle, for whichever brood claims them.
- **Your brood wears its genome.** At three evolutions of a lineage every creature grows its mark (bone blades, venom sacs, bristles, eyes on stalks, flowers, a strand along the back); at six the mark is large. The rival's bodies show theirs too.
- **The First Hunger has three faces**, and the map names yours from the first step: the Maw, the Mirror (it copies your evolutions and raises your dead) and the Many-Hearted (sealed until three Lesser Hearts are torn out).
- **Echoing halls**: twelve cells, six things each said twice. What you pair from memory is yours.
- **Seven regions**, among them the Coiled Reef (fossil double helixes; rings that trade places) and the Cold Archive (ice that slows whoever leaves their own creep).
- **Four rival minds**: the Rot Concord (numbers), the Glass Brood (wings), the Pale Tide (plate) and the Errant Code, which mutates every three minutes whether it earned it or not.
- **Today's Strand**: one planet a day, the same seed and strain for everyone, with nothing remembered.
- **Vows**: the Old Witness offers three promises about the next battle. Keep yours and it pays; break it and it costs.
- **Crossing beds**: lay two evolutions down together, read the square of four children they could have, rule one out for Codons, and one is born.
- **Champions**: entrenched rivals raise one named, oversized body and send it for your Heart. Killing it pays Codons and an evolution.
- **Deeds** are feats that pay essence the first time you manage them.
- **Ancestral Memory** outlives the run: 64 genes on eight chromosomes. After a victory, eight **Depths** make the planet harder.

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
| `node scripts/pages.mjs http://localhost:5199/ market,codex 1280x720` | Photographs any screens into `shots/` |
| `node scripts/economy.mjs` | Codons, markets and stops over many runs |
| `node scripts/endings.mjs 3 1 2` | Army sizes and Heart health through the last minutes of AI battles |
| `node scripts/balance.mjs --games 6` | Win rates and battle length on each front |
| `node scripts/duel.mjs --seeds 1 --a choir --b rot` | Plays rival AI against rival AI without graphics |

`/?quick=1&biome=dunes&seed=5` skips straight into a battle; add `&auto=1` to let an AI play your side, or `&law=oracle` for a law of the ground.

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
| 1, 2, 3 while evolving | Take that evolution |
| F2, Space, Tab | Whole army, last alert, evolutions |
| P, Esc | Pause, menu |

## Code

`src/sim` is a deterministic simulation with no graphics, `src/render` draws it, `src/ui` and `src/input` control it,
`src/meta` holds the run and permanent progress, and `src/config` holds all numbers. See `docs/CONTRACT.md`.
