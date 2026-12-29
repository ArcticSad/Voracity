# VORACITY: design and architecture contract

The authoritative spec. Every worker reads this first. Only edit files you own. If something is
ambiguous, choose the simplest reading that keeps the interfaces below intact.

## 1. The game
Real-time strategy + living factory + roguelike. You are a hivemind on the planet Voracity, fighting
rival hiveminds. Drop onto a generated map, extract raw matter, carry it through hand-laid veins,
refine it in organs, hatch an army, kill the rival Heart. Milestones in battle grant a pick of 1 from
3 evolutions ("boons"), which persist for the run. A run = a branching path of regions ending in the
First Hunger. Losing your Heart ends the run. Original creatures and names only: nothing named after or
modelled on Zerg, Tyranids, Flood.

**Look**: high oblique camera, narrow FOV (28), hot low sun, long crisp shadows, dense ground detail,
grounded realistic colour, thick smoky explosions, blood and scorch left on the ground. Flesh, bone,
chitin, wet highlights. NOT neon, NOT cartoon, NOT flat low-poly.

## 2. Tech rules
- Plain JavaScript ES modules, three (r0.18x), Vite, vitest. No other packages. Never run npm install.
- `src/config/**` and `src/sim/**` are pure logic: NO three, NO DOM, NO Math.random (use `world.rng()`),
  must run headless in node. Rendering/UI read the world and never mutate it; they act via commands.
- Fixed tick: `DT = 1/20` s. Rendering interpolates `px,py -> x,y` with `alpha`.
- Tile coordinates everywhere. Sim (x, y) = three (x, height, z=y). Tile (tx,ty) covers [tx,tx+1).
- `idx = ty*W + tx`. Directions: 0=E(+x) 1=S(+y) 2=W 3=N; `DX=[1,0,-1,0] DY=[0,1,0,-1]`.
- Teams: 0 = player, 1 = rival, 2 = neutral fauna. 
- Performance target: 60 fps with 350 units + 500 buildings on an RTX 3060; sim tick under 6 ms.
- All art/audio generated in code. No network requests, no external fonts.

## 3. Resources (`src/config/resources.js`)
`RES = ['biomass','calcite','ichor','brimstone','chitin','acid','neurogel','strand']` and
`RES_INFO[id] = {name, color, tier, desc}`; `RI[id]` = index.
| id | name | kind | colour |
|---|---|---|---|
| biomass | Biomass | raw, solid | #b5443a |
| calcite | Calcite | raw, solid | #e6dcc0 |
| ichor | Ichor | raw, vent | #d9952b |
| brimstone | Brimstone | raw, vent | #c9c23a |
| chitin | Chitin | refined | #6b4a7a |
| acid | Bile | refined | #86b83c |
| neurogel | Neurogel | refined | #4fa7b0 |
| strand | Apex Strand | T3 | #e0588a |
Ore byte on map: 0 none, 1 biomass, 2 calcite, 3 ichor, 4 brimstone (= RES index + 1). Ore is infinite.

## 4. Buildings = "organs" (`src/config/buildings.js`, `BUILDINGS[kind]`)
Fields: `name, desc, cat, size, hp, cost, time, hotkey, needsCreep, plus specifics`.
Placement origin (x,y) = min-corner tile; centre = x+size/2. Cost is paid from the team pool on placement;
the organ then grows over `time` s (hp ramps from 10%). No worker units. Demolish refunds 60%.
| kind | name | cat | size | hp | cost | time | specifics |
|---|---|---|---|---|---|---|---|
| heart | Heart | core | 5 | 3500 | - | - | creep radius 13, storage 3000 per resource, accepts everything, passive +1.5 biomass/s, weak built-in turret dmg 12 range 8 cd 0.8 |
| vein | Vein | logistics | 1 | 40 | 1 biomass | 0.4 | conveyor, 8 items/s |
| crossvein | Crossvein | logistics | 1 | 60 | 3 biomass | 0.5 | passes straight through on both axes |
| ganglion | Ganglion | logistics | 1 | 60 | 4 biomass | 0.5 | splits evenly to all accepting neighbours except source |
| valve | Valve | logistics | 1 | 60 | 4 biomass 2 calcite | 0.5 | filter `res`: match goes straight, others left/right |
| tendon | Tendon | logistics | 1 | 60 | 6 biomass 4 calcite | 0.6 | bridge, links to another tendon ≤4 tiles away in its dir; endpoint outputs forward |
| siphon | Siphon | logistics | 1 | 90 | 20 biomass 15 calcite | 2 | adjacent to a friendly Heart: pulls config `res` from pool, 6/s, outputs to neighbours |
| gnawer | Gnawer | extract | 2 | 160 | 30 biomass | 4 | biomass/calcite ore, 0.2/s per ore tile (majority type) |
| proboscis | Proboscis | extract | 2 | 160 | 40 biomass 25 calcite | 5 | ichor/brimstone ore, 0.16/s per ore tile |
| gizzard | Gizzard | refine | 3 | 320 | 60 biomass 40 calcite | 8 | 2 calcite + 1 biomass → 1 chitin / 1.6s |
| cortex | Cortex | refine | 3 | 320 | 80 biomass 50 chitin | 10 | 2 ichor + 1 biomass → 1 neurogel / 2s |
| bilevat | Bile Vat | refine | 3 | 320 | 80 biomass 50 chitin | 10 | 1 brimstone + 1 ichor → 1 acid / 1.6s |
| helix | Helix Womb | refine | 3 | 420 | 150 chitin 80 neurogel 80 acid | 18 | 2 chitin + 1 neurogel + 1 acid → 1 strand / 3s |
| broodpit | Brood Pit | hatch | 3 | 450 | 80 biomass 30 calcite | 8 | makes skitter, quill |
| warden | War Den | hatch | 3 | 650 | 120 biomass 80 chitin | 14 | makes ravager, bombard, stinger, weaver |
| crucible | Apex Crucible | hatch | 4 | 1200 | 200 chitin 100 neurogel 100 acid | 30 | makes behemoth, mindreaver |
| spine | Spine Cluster | defend | 2 | 350 | 40 biomass 25 calcite | 5 | turret dmg 14 range 7.5 cd 0.7, hits air |
| mortar | Bile Mortar | defend | 2 | 350 | 60 chitin 40 acid | 8 | turret dmg 45 aoe 1.8 range 13 min 3 cd 3, ground only |
| carapace | Carapace | defend | 1 | 320 | 6 calcite | 1.5 | wall |
| polyp | Polyp | spread | 1 | 120 | 25 biomass 10 calcite | 4 | creep radius 9, vision 10 |
| mender | Weeping Gland | spread | 2 | 200 | 40 biomass 20 ichor | 6 | heals organs and units radius 7, 6 hp/s each |
| synapse | Synapse | spread | 2 | 220 | 60 biomass 30 calcite | 6 | +12 psyche |
`needsCreep` true for all except vein, crossvein, ganglion, valve, tendon, polyp-with-exception: a polyp needs any own
creep within 3 tiles. Nothing is placeable on enemy creep, blocked tiles, or other buildings; gnawer/proboscis need ≥1
matching ore tile. Placing a vein over an existing perpendicular vein makes a crossvein; placing any logistics organ over a
different friendly logistics organ replaces it.
Hatcheries need inputs delivered by veins (internal buffer = 3 units' worth). `b.make` = unit kind or null; they
repeat forever while inputs and psyche allow. Skitter is default.

## 5. Units (`src/config/units.js`, `UNITS[kind]`)
Fields: `name, desc, hp, dmg, range, cd, speed, armor, radius, psyche, sight, cost, time, fly, aoe, minRange, proj, vsBuilding, hitsAir, heal, tier`.
| kind | name | hp | dmg | range | cd | speed | armor | radius | psyche | cost | time | notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| skitter | Skitter | 45 | 7 | 0.6 | 0.7 | 3.7 | 0 | .28 | 1 | 8 biomass | 3.5 | melee swarm |
| quill | Quillback | 55 | 11 | 5.5 | 1.3 | 2.8 | 0 | .33 | 1 | 7 biomass 4 calcite | 5 | proj 'quill', hits air |
| ravager | Ravager | 320 | 24 | 0.9 | 1.2 | 2.5 | 3 | .55 | 3 | 14 biomass 9 chitin | 11 | melee tank |
| bombard | Bombard | 140 | 45 | 10 | 3.5 | 1.8 | 0 | .55 | 3 | 6 chitin 8 acid | 15 | aoe 1.6, min 3, vsBuilding 1.75, proj 'bile' |
| stinger | Stinger | 90 | 9 | 3 | 0.8 | 4.6 | 0 | .4 | 2 | 8 biomass 5 neurogel | 9 | flies, proj 'sting', hits air |
| weaver | Weaver | 110 | 0 | 4.5 | 1 | 2.8 | 0 | .4 | 2 | 7 neurogel | 11 | heals 10/s lowest ally |
| behemoth | Behemoth | 1600 | 80 | 1.6 | 1.8 | 1.7 | 6 | 1.1 | 8 | 20 chitin 12 strand | 38 | melee aoe 1.4, vsBuilding 2 |
| mindreaver | Mindreaver | 700 | 40 | 7 | 1.5 | 2.2 | 2 | .85 | 7 | 15 neurogel 10 strand | 38 | proj 'arc', chains to 3 more at 60% |
Neutral: prowler (hp110 dmg10 melee cd.9 spd3.2 armor1), spitjaw (hp130 dmg13 range5 cd1.4 spd2.4), alpha (hp1100 dmg45 range1.3 cd1.6 spd2.2 armor4 radius.95 aoe1.2).
Neutral guards sit at nests, aggro within 7, leash back at 14. Bounty in biomass to killer's pool: 10/14/120.
Damage dealt = max(1, dmg - armor). Psyche cap = 30 + 12 per synapse + mods, max 160.

## 6. World state (`src/sim/world.js`, `class World`)
```js
new World({seed, biome, size=112, strains:[playerStrain, rivalStrain], boons:[[...ids],[...ids]], aiTeams:[1], difficulty:1, start:{...pool}})
world = {
  seed, tick, time, W, H, biome, difficulty, over:false, winner:-1,
  rng(),                       // seeded 0..1
  map: { height:Float32Array(W*H), tile:Uint8Array, // 0 open, 1 rock (blocks ground+build+sight no), 2 chasm/pool (blocks ground+build)
         ore:Uint8Array, starts:[{x,y},{x,y}], nodes:[{id,x,y,r,res}], nests:[{x,y,level}], props:[{type,x,y,s,rot}] },
  teams: [{ id, kind:'player'|'ai'|'neutral', strain, pool:Float64Array(8), boons:[], mods:{}, flags:Set,
            psyche, psycheCap, heartId, stats:{}, milestones:{done:Set,progress:{}}, picks:[], powers:[{id,cd,ready}] }],
  buildings: Map(id -> b), units: Map(id -> u), projectiles: [],
  occ: Int32Array,             // building id or 0
  creep: Uint8Array,           // 0 none, team+1 owner
  creepAmt: Float32Array,      // 0..1 growth, for rendering
  vis: [Uint8Array, Uint8Array],// per team 0,1: 0 unseen, 1 explored, 2 visible
  events: [],                  // drained by the client each frame; see below
}
building = { id, team, kind, x, y, size, cx, cy, rot, hp, maxHp, progress:0..1 (1=done), res (valve/siphon config), link (tendon target id),
             make, craft:0..1 (hatch/refine/extract progress), inv:Float32Array(8), items:[{r,p,from}] (veins: r=res index, p=0..1 along tile, from=dir entered),
             cd, targetId, rally:{x,y}|null, working:boolean, dead }
unit = { id, team, kind, x, y, px, py, a (facing radians), hp, maxHp, order:{t:'idle'|'move'|'amove'|'attack'|'hold',x,y,target}, queue:[],
         cd, atk (0..1 attack anim, 1 at strike and decays), moving:boolean, targetId, slow, dot, home, dead }
projectile = { id, kind, team, x, y, z, px, py, pz, tx, ty, targetId, speed, t, dur, dmg, aoe, from }
```
`world.step()` = one tick: ai → commands → logistics/production → units/combat → projectiles → creep(every 4) → fog(every 5) → milestones(every 10) → win check.
Each subsystem is a module exporting `initX(world)` and `stepX(world, dt)`.
Shared helpers in `src/sim/util.js`: `idx, inBounds, DX, DY, mulberry32, dist, buildingAt(world,tx,ty), emit(world,type,data)`.
Mods in `src/sim/mods.js`: `mul(team,key)` product, default 1; `add(team,key)` sum, default 0; `has(team,flag)`;
`unitStat(world,team,kind,stat)` = base × mul('unit.'+stat) × mul(kind+'.'+stat) (armor additive); `applyBoon(world,teamId,boonId)`; `recompute(world,teamId)`.

**Commands**: `world.issue(teamId, cmd)` queues; `world.canPlace(teamId, kind, x, y, rot) -> {ok, reason}`.
`{t:'build',kind,x,y,rot,res}` `{t:'veinPath',cells:[[x,y],...]}` (each vein faces the next cell; last keeps direction or faces an adjacent acceptor)
`{t:'demolish',ids}` `{t:'move'|'amove',units,x,y,queue}` `{t:'attack',units,target,queue}` `{t:'stop'|'hold',units}` `{t:'rally',ids,x,y}`
`{t:'make',id,unit}` `{t:'config',id,res}` `{t:'pick',boon}` `{t:'power',id,x,y}`

**Events** `{type, x, y, team, ...}`: place{id,kind} grown{id,kind} destroyed{id,kind,size} demolished craft{id,kind} hatch{id,kind} death{id,kind,a} attack{id,kind,tx,ty}
shoot{kind,x,y,tx,ty} hit{kind,x,y,dmg,big} explode{kind:'bile'|'volatile'|'organ',x,y,r} arc{pts} heal milestone{id} offer{options} evolved{boon} power{id,r} alert{msg} heartHit reject{reason} gameover{winner}

## 7. Boons (`src/config/boons.js`)
`{id, name, family:'swarm'|'carapace'|'venom'|'mind'|'bloom', rarity:'common'|'rare'|'apex', desc, flavor, mods:{key:mult}, adds:{key:n}, flags:[], power, max:1..3, needs?:[ids]}`
Mul keys: `unit.hp unit.dmg unit.speed unit.cd unit.range`, `<unitkind>.*`, `build.cost build.hp build.time extract.rate refine.rate hatch.time vein.speed creep.radius turret.dmg turret.range heal.rate`. Add keys: `psyche.cap unit.armor <kind>.armor`.
Flags (economy, in production/world): `symbiosis` (every 4th craft yields double) `twinbirth` (30% extra skitter free) `scavenger` (destroyed enemy organs pay you 50% cost) `overgrowth` (killed enemy organs seed your creep) `phoenixheart` (Heart revives once at 40%) `thirdeye` (4 boon choices) `bloodtithe` (kills give 2 biomass).
Flags (combat): `volatile` (skitters burst dmg 14 r1.3 on death) `cannibal` (heal 20% max on kill) `mirecreep` (enemies on your creep 25% slower) `corrosive` (ranged hits add dot 4/s 3s) `thorns` (organs reflect 8 to melee) `regrowth` (regen 2%/s after 5s out of combat) `splitter` (ravager dies into 2 skitters) `frenzy` (below 40% hp, +40% attack speed) `lifesteal` (stingers heal 40% of damage) `homecreep` (+15% damage on own creep) `longspine` (quills pierce 1 extra).
Powers (cd s): `rage` (45; r5 allies +50% speed & attack 8s) `miasma` (60; r4 cloud 20 dps 6s) `quake` (75; r4 120 dmg, 2s stun) `spawnrain` (90; 8 free skitters land).
~44 boons in total, ≥8 per family, real trade-offs on rares/apexes. `rollBoons(rng, team, n)` weights by rarity 70/25/5 and favours owned families ×1.5.

## 8. Milestones (`src/config/milestones.js`) – per battle, both teams; each done → one pick
deliver biomass 200 "First Feeding"; 10 kills "First Blood"; make 40 chitin "Bone and Shell"; 1100 creep tiles "Spreading Stain"; deliver 80 ichor "Deep Thirst"; hatch 40 units "The Swarm Wakes"; 40 acid "Burning Gut"; kill an alpha "Crown Eater"; 60 kills "Slaughter"; destroy 5 rival organs "Trespasser"; hatch a T3 "Apex"; 180 kills "Extinction".
Stats counters in `team.stats`: `delivered[8] produced[8] kills hatched hatchedT3 organsKilled alphaKills creepTiles lost`. AI picks instantly; player picks from `team.picks[0]` (array of ids), sim keeps running unless the client pauses.

## 9. Strains (`src/config/strains.js`)
`{id,name,title,color,accent,flesh,desc,mods,adds,flags,ai:{aggression,expand,tech,air,turtle}}`. Player: `choir` (The Choir, #c23b2e crimson, balanced), `bloomkin` (The Bloomkin, #d08a2a amber: creep +25%, build cost -10%, unit hp -8%), `silence` (The Silence, #5a4fb0 violet: psyche +12, neurogel units stronger, extraction -10%).
Rivals: `rot` (The Rot Concord, #7c9a2e, swarm), `glass` (The Glass Brood, #3f9fb0, ranged/air), `pale` (The Pale Tide, #d8d2c4, heavy armour), `hunger` (The First Hunger, #8a1f4a, boss, everything).

## 10. Biomes (`src/config/biomes.js`)
`{id,name,desc,ground:[c1,c2,c3],rock,creepTint,sun:{color,intensity,elev,azim},sky,fog,oreMul,rockDensity,props:[types]}`: `dunes` golden sand (ripples), `boneflats` pale salt and giant ribs, `redmarsh` dark red mud and pools, `fungal` ochre-green fungal forest, `caldera` black ash and sulphur.
Prop types: `rib, skull, thornbush, fungus, boulder, spire, deadtree, tuft, tooth`.

## 11. Client structure
```
src/main.js            boot, loads Game
src/game.js            Game: state machine (title → planet → battle → result), loop, time scale, ctx, glue   [integrator]
src/render/engine.js   createEngine(canvas) → {renderer, scene, camera, sun, setBiome, resize, render(dt), quality, shake(n)}; post: GTAO, bloom, grade, vignette, SMAA
src/render/cameraRig.js CameraRig: pan/zoom/rotate, bounds, focus(x,y), screenToGround(px,py), yaw 45°, pitch ~50°
src/render/terrain.js  createTerrain(ctx, world) → {mesh, update(world, dt), heightAt(x,y), dispose}; ground shader incl. ore, creep, fog, decals
src/render/props.js    createProps(ctx, world) → {update, dispose}
src/render/decals.js   Decals: map-wide canvas texture; add(kind,x,y,r,rot) kinds 'blood','scorch','acid','crack','track'
src/render/sdf.js      SDF kit + surface nets mesher
src/render/models.js   getUnitModel(kind), getBuildingModel(kind), getPropModel(type), getPortrait(kind)->dataURL
src/render/unitsView.js      createUnitsView(ctx, world) → {update(world, alpha, dt), dispose}
src/render/buildingsView.js  createBuildingsView(ctx, world) → same, plus setGhost({kind,x,y,rot,ok}|{cells}|null)
src/render/fx.js       createFx(ctx) → {handle(event, world), update(dt), dispose} particles, projectiles via update(dt, world, alpha)
src/audio/audio.js     createAudio() → {unlock(), handle(event, listener), setMood(0..1), ui(name), setVolume(kind, v), update(dt)}
src/input/controls.js  createControls(game) mouse/keyboard; owns selection, placement mode
src/ui/ui.js           createUI(game) → {update(), show(screen,data), toast(msg)}; src/ui/*.js, src/ui/styles.css
src/meta/run.js        newRun(seed,strain), regions graph, enterRegion, completeRegion; src/meta/save.js localStorage
```
`ctx = {engine, scene, camera, renderer, world, terrain, decals, heightAt(x,y), localTeam:0}`.
`game = {ctx, world, run, state, selection:Set(ids), placement:{kind,rot,res}|null, paused, speed, issue(cmd), startBattle(region), rig, audio, ui, local:0}`.
Units are InstancedMesh per kind. Geometry attributes: position, normal, color, `aAnim` vec4 = (phase, legWeight, bobWeight, teamMask). Per-instance: `iState` vec4 = (walkPhase, moving, attack, hurt), `iTeam` vec3. Models face +X, sit on y=0, sized in tiles.
Visibility: rival/neutral units draw only on tiles with vis==2; rival buildings if ever seen (vis≥1 snapshot is fine).

## 12. Worker rules
Own files only. Write a small focused vitest file for logic modules in `tests/`; run only your own tests while you work (`npx vitest run tests/<file>`). Other modules may not exist yet: code to this contract, use stubs in tests.
Keep commands short (nothing over about a minute). Do not commit, install, start sub-agents, or leave processes running. Final report ≤120 words: what is done, any contract deviation, known gaps.
