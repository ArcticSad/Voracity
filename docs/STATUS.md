# Status

## Second night, 2026-12-31
From play feedback: too fleshy, cards too plain, veins laid oddly, battles over before advanced creatures, too many fights in a row.

- [x] Veins follow the cursor; Shift straightens, dragging back undoes
- [x] Battles retimed: a coat on Hearts that early bodies barely mark, Hungers spaced over the whole battle, rivals that evolve
- [x] One or two stops between every pair of battles; Codons, Gene Markets, plasmids, vials, splicing, vaults, rests, Tales
- [x] Throes: failing Hearts clench and birth a last brood, so a won clash is not yet a won battle
- [x] Laws of the ground: nine rules a region can have, one of them a race for Omens that wins the battle
- [x] Eight more encounters (80): one for each strain, three that swear vows or change the map
- [x] Six more vials (22)
- [x] Six more plasmids (55) for vows, champions and Omens; two more deeds (35)
- [x] Vows (`src/config/vows.js`, stop type `vow`), limits set from 24 measured wins
- [x] Ancestral Memory: an eighth chromosome, the Road (64 genes); markets buy your plasmids
- [x] Eight fourth-generation evolutions (immune, bottleneck, drift, samples, scarred, firstborn, letters, directed)
- [x] Ten more encounters (72) and two returning tales (13); some change the map: `slay` silences a champion ahead, `unlaw` lifts the next laws
- [x] Today's Strand (dailyOf in src/meta/run.js) and two more Omens, Rain of Letters and the Late Egg
- [x] A fifth strain, the Grafted (`strain=grafted`), and its Stitcher; woken by killing a champion
- [x] A fourth rival, the Errant Code (`rival=errant`)
- [x] Fourteen laws of the ground (`balance.mjs --law sharp`)
- [x] Crossing beds (brood/strike/crossbreed in src/meta/run.js)
- [x] Champions: eight named bodies, `src/config/champions.js` and `src/sim/champion.js` (`?champion=ash_king`, `balance.mjs --lords`)
- [x] Ancestral Memory: a seventh chromosome, the Land (56 genes)
- [x] The Gene Market sells something wrapped; 8 more plasmids, 4 more vials
- [x] Ten third-generation evolutions; eight more encounters and two that come back
- [x] The Coiled Reef and the Cold Archive, with hazards Crossing Over and Whiteout
- [x] Three faces of the First Hunger (src/config/faces.js, src/sim/boss.js; `?quick=1&face=maw|mirror|hearts` opens one)
- [x] Echoing halls (openEchoes/askEcho in src/meta/run.js)
- [x] Lineage marks on every body (src/render/models/growths.js; look at them with scripts/marks.mjs)
- [x] Rivals with voices; 31 Deeds that pay essence once
- [x] Genetic look: strands in the world, drawn gene art on every card, strain, memory gene and Codex entry
- [x] Lineage traits, Chimeras, Omens, Depths, rival traits, a fourth strain (the Unwritten), the Tangled Strand puzzle

Balance figures come from an AI playing the player's side (`scripts/balance.mjs`), not from people.
Known gaps: no human has played this version; audio of new events has only been checked for errors, not by ear.

## First night, 2026-12-30
Planet-conquest runs, hand-laid veins, classic RTS controls, elites, boss, 3D planet, Ancestral Memory, procedural audio.
