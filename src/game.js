// The glue: screens, battle lifetime, fixed-step loop, event fan-out and debug helpers.
import { World, DT } from './sim/world.js';
import { spawnUnit } from './sim/units.js';
import { addBuilding, killBuilding } from './sim/build.js';
import { mulberry32 } from './sim/util.js';
import { rollBoons } from './config/boons.js';
import { createEngine } from './render/engine.js';
import { CameraRig } from './render/cameraRig.js';
import { createTerrain } from './render/terrain.js';
import { createProps } from './render/props.js';
import { createFx } from './render/fx.js';
import { createHazardFx } from './render/fx/hazards.js';
import { createOmenFx } from './render/fx/omens.js';
import { triggerOmen } from './sim/omens.js';
import { triggerHazard } from './sim/hazards.js';
import { LAW_BY_ID } from './config/laws.js';
import { AFFIX_BY_ID } from './config/affixes.js';
import { prewarm, getPortrait } from './render/models.js';
import { createUnitsView } from './render/unitsView.js';
import { createBuildingsView } from './render/buildingsView.js';
import { createAI } from './sim/ai/ai.js';
import { createAudio } from './audio/audio.js';
import { createControls } from './input/controls.js';
import { createUI } from './ui/ui.js';
import { BUILDINGS } from './config/buildings.js';
import { compileScene, warmBattle } from './warmup.js';
import { deepest } from './config/depths.js';
import { newRun, dailyOf, sell, available, enterRegion, completeRegion, battleConfig, resolveEvent, claimReward, ripen, turnTangle, takeTangle, openEchoes, askEcho, strike, crossbreed, reprieve, buy, restock, leaveStop, splice, spliceAt } from './meta/run.js';
import { saveRun, loadRun, clearRun, loadSettings, saveSettings, recordRegion, recordDeeds, recordRun, loadMeta, bankEssence } from './meta/save.js';
import { milestoneEssence } from './config/memory.js';
import { sample, gained } from './meta/chronicle.js';

const FIGHT = new Set(['battle', 'elite', 'boss']);
const tick = () => new Promise((r) => setTimeout(r, 0));
const $ = (id) => document.getElementById(id);
const failed = new Set();
/** one broken module must not stop the loop */
function guard(name, fn) {
  try {
    fn();
  } catch (e) {
    if (failed.has(name)) return;
    failed.add(name);
    console.error(`[${name}]`, e);
  }
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.local = 0;
    this.world = null;
    this.run = null;
    this.session = null;
    this.loading = false;
    this.selection = new Set();
    this.placement = null;
    this.paused = false;
    this.speed = 1;
    this.rig = null;
    this.buildingsView = null;
    this.lastAlert = null;
    this.autoplaying = false;
    this.settings = loadSettings();
    this.meter = { fps: 0, frame: 0, sim: 0, work: 0 };

    this.engine = createEngine(canvas, { quality: this.settings.quality });
    const shake = this.engine.shake;
    this.engine.shake = (n) => { if (this.settings.shake) shake(n); };
    this.ctx = {
      engine: this.engine, scene: this.engine.scene, camera: this.engine.camera, renderer: this.engine.renderer,
      world: null, terrain: null, decals: null, heightAt: () => 0, localTeam: 0,
    };
    this.audio = createAudio();
    this.controls = createControls(this);
    this.ui = createUI(this);
    this.applySettings();

    const unlock = () => this.audio.unlock();
    addEventListener('pointerdown', unlock, true);
    addEventListener('keydown', unlock, true);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { if (this.ui.screen === 'battle') this.ui.openPause(); }
      else this.last = performance.now();
    });
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
      $('lost').hidden = false;
    });
  }

  get state() { return this.ui.screen; }

  async boot(params) {
    window.__game = this.debug();
    const quick = params.get('quick');
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
    if (quick) {
      this.autoplaying = params.get('auto') === '1';
      await this.startQuick({
        biome: params.get('biome') || undefined, strain: params.get('strain') || undefined,
        rival: params.get('rival') || undefined, law: params.get('law'), face: params.get('face'), champion: params.get('champion'), seed: params.has('seed') ? Number(params.get('seed')) : undefined,
      });
      if (params.has('skip')) await this.skipTo(Number(params.get('skip')));
    } else {
      await this.showTitle();
    }
  }

  progress(p, note) {
    $('loading-bar').firstElementChild.style.width = `${Math.round(p * 100)}%`;
    if (note) $('loading-note').textContent = note;
  }

  // ---------- settings ----------
  applySettings() {
    const s = this.settings;
    s.edgeScroll = s.edgePan;
    if (this.engine.quality !== s.quality) this.engine.quality = s.quality;
    for (const k of ['master', 'sfx', 'music']) this.audio.setVolume(k, s[k]);
    this.audio.setVolume('ui', s.sfx);
  }

  setSetting(k, v) {
    this.settings[k] = v;
    this.applySettings();
    saveSettings(this.settings);
  }

  // ---------- run flow ----------
  startRun(strain, depth = 0) {
    const meta = loadMeta();
    this.run = newRun((Math.random() * 0x7fffffff) >>> 0, strain, meta.memory, Math.min(depth, deepest(meta)));
    saveRun(this.run);
    this.ui.show(...this.nextPage());
  }

  /** today's planet: the same seed and strain for everyone, with nothing remembered */
  startDaily() {
    const d = dailyOf();
    this.run = newRun(d.seed, d.strain, []);
    this.run.daily = d.day;
    saveRun(this.run);
    this.ui.show(...this.nextPage());
  }

  /** what the run is waiting on: something to choose, something to alter, or the next step */
  nextPage() {
    const run = this.run;
    if (run.reward) return ['event', run.reward];
    if (run.splice && run.boons.length) return ['splice', {}];
    delete run.splice;
    if (ripen(run)) return ['event', run.reward];
    return ['planet', { run }];
  }

  /** dealings at a market or a splicing pool */
  shop(act, node, arg) {
    const run = this.run;
    const out = act === 'buy' ? buy(run, node, arg) : act === 'restock' ? restock(run, node) : act === 'sell' ? sell(run, arg)
      : act === 'leave' ? leaveStop(run, node) : act === 'unsplice' ? delete run.splice
        : arg.once ? splice(run, arg.op, arg.id) : spliceAt(run, arg.market ? this.knife(node) : node, arg.op, arg.id);
    if (act === 'splice' && out && arg.once) delete run.splice;
    if (!run.quick) saveRun(run);
    return out;
  }
  /** a turn of a tangled strand, or (with no stretch given) what it is worth */
  tangle(node, i, j) {
    const run = this.run, out = i == null ? takeTangle(run, node) : turnTangle(run, node, i, j);
    if (out && !run.quick) { if (i == null) bankEssence(run); saveRun(run); }
    return out;
  }
  /** one cell of an echoing hall; with none given, the way out */
  echo(node, i) {
    const run = this.run, out = i == null ? leaveStop(run, node) : askEcho(run, node, i);
    if (out && !run.quick) { if (i == null) bankEssence(run); saveRun(run); }
    return out;
  }
  /** a crossing bed: strike one child out, breed two evolutions, or leave */
  bed(act, node, a, b) {
    const run = this.run, out = act === 'leave' ? leaveStop(run, node) : act === 'strike' ? strike(run, node, a) : crossbreed(run, node, a, b);
    if (out && !run.quick) { if (act === 'leave') bankEssence(run); saveRun(run); }
    return out;
  }
  /** at a market even the first cut is paid for */
  knife(node) {
    return { get cuts() { return 1 + (node.cuts ?? 0); }, set cuts(v) { node.cuts = v - 1; } };
  }

  continueRun() {
    const run = loadRun();
    if (!run) return this.ui.show('strains');
    this.run = run;
    this.ui.show(...this.nextPage());
  }

  enterRegion(id) {
    if ((this.loading && !this.backdrop) || !this.run) return;
    if (this.run.reward) return this.ui.show('event', this.run.reward);
    const node = available(this.run).find((n) => n.id === id);
    if (!node) return;
    if (FIGHT.has(node.type)) this.startBattle(node);
    else {
      enterRegion(this.run, id);
      if (node.type === 'echoes') openEchoes(this.run, node);
      this.ui.show({ market: 'market', echoes: 'echoes', bed: 'bed', splice: 'splice', tangle: 'tangle' }[node.type] ?? 'event', node.type === 'splice' ? { node } : node);
    }
  }

  resolveEvent(i) {
    if (this.run?.reward) {
      const out = claimReward(this.run, i);
      if (!out) return null;
      if (!this.run.quick) bankEssence(this.run);
      if (!this.run.quick) saveRun(this.run);
      this.ui.show(...this.nextPage());
      return out;
    }
    const node = this.run?.nodes.find((n) => n.id === this.run.pending);
    if (!node) return null;
    const out = resolveEvent(this.run, node, i);
    if (!out) return null;
    if (!this.run.quick) bankEssence(this.run);
    if (!this.run.quick) saveRun(this.run);
    this.ui.show(...this.nextPage());
    return out;
  }

  async startBattle(region) {
    const node = typeof region === 'string' ? this.run.nodes.find((n) => n.id === region) : region;
    if (this.backdrop) {
      // the title's diorama is still growing: say so and wait, so the click is not lost
      if (this.queued) return;
      this.queued = true;
      $('loading').hidden = false;
      await this.backdrop;
      this.queued = false;
    }
    if (this.loading || !node || !enterRegion(this.run, node.id)) return;
    const cfg = battleConfig(this.run, node);
    await this.load({ ...cfg, aiFactory: createAI }, node.name || 'Descending');
    const world = this.session.world;
    this.session.kind = 'battle';
    this.session.node = node;
    this.session.log = { samples: [] };
    this.session.startBoons = [...world.teams[this.local].boons];
    sample(this.session.log, world, true);
    this.world = world;
    this.paused = false;
    this.speed = 1;
    this.placement = null;
    this.lastAlert = null;
    this.selection.clear();
    this.controls?.reset();

    const [mine, theirs] = [0, 1].map((t) => world.buildings.get(world.teams[t].heartId));
    this.session.hearts = [mine, theirs].map((h) => ({ x: h.cx, y: h.cy }));
    // establishing glide: start high and toward the map centre, settle over the Heart
    const from = { x: mine.cx + (world.W / 2 - mine.cx) * 0.35, y: mine.cy + (world.H / 2 - mine.cy) * 0.35, d: 70 };
    this.session.glide = { t: 0, dur: 3.2, from, to: { x: mine.cx, y: mine.cy, d: 34 }, last: from };
    this.rig.focus(from.x, from.y, true);
    this.rig.setZoom(from.d, true);
    if (this.autoplaying) this.autoplay(true);
    this.ui.show('battle');
    // the first presented frames are the slow ones (HUD paint, uploads): take them under the veil
    $('loading').hidden = false;
    for (let i = 0; i < 12; i++) await new Promise((r) => requestAnimationFrame(r));
    $('loading').hidden = true;
    if (LAW_BY_ID[node.law]) this.ui.toast(`${LAW_BY_ID[node.law].name}: ${LAW_BY_ID[node.law].desc}`);
    for (const id of node.affixes ?? []) this.ui.toast(`${AFFIX_BY_ID[id].name}: ${AFFIX_BY_ID[id].desc}`);
  }

  /** build world and every view, with real progress on the loading screen */
  async load(opts, title, quiet = false) {
    this.loading = true;
    this.disposeSession();
    $('loading').hidden = quiet;
    $('loading-title').textContent = title;
    this.progress(0.05, 'Unwinding the strand');
    await tick();
    await prewarm((p) => this.progress(0.05 + p * 0.35));
    this.progress(0.45, 'Raising the land');
    await tick();
    const world = new World(opts);
    const ctx = this.ctx;
    ctx.world = world;
    ctx.decals = null;
    this.engine.setBiome(world.biome);
    this.progress(0.6, 'Laying down the ground');
    await tick();
    const terrain = createTerrain(ctx, world);
    ctx.terrain = terrain;
    ctx.heightAt = terrain.heightAt;
    this.progress(0.75, 'Seeding growth');
    await tick();
    const session = { world, terrain, acc: 0, alpha: 1, combat: 0, ended: false, kind: 'backdrop' };
    session.props = createProps(ctx, world);
    session.units = createUnitsView(ctx, world);
    session.buildings = createBuildingsView(ctx, world);
    session.fx = createFx(ctx);
    session.hazards = createHazardFx(ctx, session.fx.kit);
    session.omens = createOmenFx(ctx, session.fx.kit);
    this.buildingsView = session.buildings;
    this.rig = new CameraRig(this.engine.camera, { W: world.W, H: world.H, heightAt: terrain.heightAt, domElement: this.canvas });
    this.session = session;
    this.progress(0.9, 'Reading the genome');
    await tick();
    this.engine.resize();
    try {
      await compileScene(this.engine);
      // the title's diorama needs no rehearsal; a battle does
      if (!quiet) await warmBattle(this, session);
    } catch (e) { console.warn(e); }
    this.progress(1);
    $('loading').hidden = true;
    this.loading = false;
    this.last = performance.now();
  }

  disposeSession() {
    const s = this.session;
    if (!s) return;
    this.controls.cancel();
    this.session = null;
    this.world = null;
    this.buildingsView = null;
    this.selection.clear();
    this.controls?.reset();
    for (const k of ['omens', 'hazards', 'fx', 'buildings', 'units', 'props', 'terrain']) guard(`dispose ${k}`, () => s[k].dispose());
    this.ctx.world = null;
    this.ctx.terrain = null;
    this.ctx.heightAt = () => 0;
    this.engine.renderer.renderLists.dispose();
  }

  finishBattle() {
    const s = this.session;
    const world = s.world;
    s.ended = true;
    const won = world.winner === this.local;
    const team = world.teams[this.local];
    const plain = (stats) => JSON.parse(JSON.stringify(stats));
    sample(s.log, world, true);
    s.result = {
      won, withered: world.endedBy === 'wither', heard: world.endedBy === 'omens', stats: plain(team.stats), rivalStats: plain(world.teams[1].stats), time: world.time,
      samples: s.log.samples, gained: gained(s.startBoons, team.boons), strain: this.run.strain, rival: s.node.rival, seed: world.seed,
    };
    const run = this.run;
    const record = { ...s.result.stats, time: world.time };
    run.banished = [...(team.banished ?? [])];
    // essence: milestones count whether or not the battle was won
    const reached = team.milestones.done.size;
    const earned = [[`for ${reached} Hunger${reached === 1 ? '' : 's'} sated`, milestoneEssence(reached)]];
    run.essence += earned[0][1];
    if (won) {
      const before = run.essence, purse = run.codons ?? 0;
      completeRegion(run, { boons: team.boons, stats: record, hungers: reached, codons: team.stats.codons ?? 0 });
      s.result.codons = run.won ? 0 : run.codons - purse;
      s.result.codonsTotal = run.codons;
      s.result.sworn = run.sworn ?? null;
      earned.unshift([{ elite: 'Entrenched rival', boss: 'The First Hunger' }[s.node.type] ?? 'Region taken', run.essence - before]);
      if (!run.quick) { recordRegion(run); if (run.won) { recordRun(run, true); clearRun(); } else { bankEssence(run); saveRun(run); } }
    } else {
      s.result.reprieve = run.quick ? null : reprieve(run);
      if (s.result.reprieve) { bankEssence(run); saveRun(run); }
      else {
        run.fallen = { name: s.node.name, type: s.node.type, stats: record };
        run.boons = [...team.boons];
        if (!run.quick) { recordRun(run, false); clearRun(); }
      }
    }
    if (!run.quick) s.result.deeds = recordDeeds({ won, type: s.node.type, law: s.node.law, face: s.node.face, endedBy: world.endedBy, time: world.time, stats: s.result.stats, hungers: reached, throes: world.buildings.get(team.heartId)?.throes ?? 0, run }).map((d) => d.id);
    s.result.essence = earned.filter((e) => e[1]);
    s.result.essenceTotal = loadMeta().essence;
    this.controls.cancel();
    this.selection.clear();
    this.controls?.reset();
    this.setPaused(false);
    const heart = s.hearts[won ? 1 : 0];
    this.rig.focus(heart.x, heart.y);
    s.glide = null;
    s.endTimer = 3.5;
  }

  leaveResult() {
    const s = this.session;
    const won = s?.result?.won;
    const run = this.run;
    const spared = !!s?.result?.reprieve;
    this.disposeSession();
    if (spared || (won && !run.won)) this.ui.show(...this.nextPage());
    else this.ui.show('runEnd', { run, won: !!won });
  }

  /** bring down a team's Heart so its death is seen, then end the battle */
  fell(team) {
    const w = this.world;
    if (!w || w.over) return;
    const t = w.teams[team];
    t.phoenixUsed = true;
    const heart = w.buildings.get(t.heartId);
    if (heart) killBuilding(w, heart, 1 - team);
    w.endGame(1 - team);
  }

  surrender() { this.fell(this.local); }

  // ---------- commands ----------
  issue(cmd) { this.world?.issue(this.local, cmd); }
  setPaused(v) { this.paused = !!v; }
  setSpeed(v) { this.speed = Math.max(0.25, Math.min(8, v)); }
  pickBoon(id) {
    // applied at once: the sim is paused while the choice is open
    this.world?.runCommand(this.local, { t: 'pick', boon: id });
  }
  rerollBoons() { this.world?.runCommand(this.local, { t: 'reroll' }); }
  banishBoon(id) { this.world?.runCommand(this.local, { t: 'banish', boon: id }); }
  portrait(kind) {
    try { return getPortrait(kind); } catch (e) { guard('portrait', () => { throw e; }); return null; }
  }

  // ---------- title diorama ----------
  async showTitle() {
    this.ui.show('title');
    $('loading').hidden = true;
    if (this.session || this.backdrop) return this.backdrop;
    // the menu is usable at once; the living diorama grows in behind it
    const grow = async () => {
      await tick();
      await this.load({ seed: 20261230, biome: 'redmarsh', size: 80, strains: ['choir', 'rot'], aiTeams: [], hazards: false, omens: false }, 'VORACITY', true);
      this.stageDiorama();
    };
    this.backdrop = grow().finally(() => { this.backdrop = null; });
    return this.backdrop;
  }

  stageDiorama() {
    const s = this.session, world = s.world;
    const [a, b] = world.map.starts;
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const dir = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
    const mid = { x: world.W / 2, y: world.H / 2 };
    const plant = (team, kind, along, side) => {
      const size = BUILDINGS[kind].size;
      const x = Math.round(mid.x + dir.x * along - dir.y * side - size / 2);
      const y = Math.round(mid.y + dir.y * along + dir.x * side - size / 2);
      for (let ty = y; ty < y + size; ty++) for (let tx = x; tx < x + size; tx++) {
        if (tx < 0 || ty < 0 || tx >= world.W || ty >= world.H || world.occ[ty * world.W + tx] || world.map.tile[ty * world.W + tx]) return;
      }
      addBuilding(world, team, kind, x, y, { done: true });
    };
    for (const team of [0, 1]) {
      const k = team ? 1 : -1;
      plant(team, 'broodpit', k * 13, 5);
      plant(team, 'warden', k * 15, -5);
      plant(team, 'spine', k * 9, 8);
      plant(team, 'spine', k * 9, -8);
      plant(team, 'polyp', k * 11, 0);
      plant(team, 'polyp', k * 8, -4);
      plant(team, 'gizzard', k * 18, 2);
    }
    for (let i = 0; i < 400; i++) world.step();
    world.events.length = 0;
    const kinds = ['skitter', 'skitter', 'skitter', 'quill', 'skitter', 'ravager', 'quill', 'stinger', 'bombard'];
    let n = 0;
    s.reinforce = () => {
      for (const team of [0, 1]) {
        const k = team ? 1 : -1;
        const count = [...world.units.values()].filter((u) => u.team === team).length;
        const ids = [];
        for (let i = count; i < 32 && ids.length < 6; i++, n++) {
          const side = (world.rng() - 0.5) * 10, along = k * (9 + world.rng() * 4);
          ids.push(spawnUnit(world, team, kinds[n % kinds.length], mid.x + dir.x * along - dir.y * side, mid.y + dir.y * along + dir.x * side).id);
        }
        if (ids.length) world.issue(team, { t: 'amove', units: ids, x: mid.x - dir.x * k * 4, y: mid.y - dir.y * k * 4 });
      }
    };
    for (let i = 0; i < 6; i++) s.reinforce();
    for (let i = 0; i < 60; i++) world.step();
    world.events.length = 0;
    s.kind = 'backdrop';
    s.mid = mid;
    s.drift = 0;
    s.spawnClock = 0;
    this.revealAll(world);
    this.rig.setZoom(33, true);
    this.rig.focus(mid.x - 4, mid.y + 4, true);
  }

  revealAll(world) {
    world.vis[this.local].fill(2);
  }

  // ---------- loop ----------
  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    const real = Math.max(0, Math.min(0.25, (now - this.last) / 1000));
    this.last = now;
    if (this.lost || this.loading) return;
    const screen = this.ui.screen;
    if (screen === 'title' && !this.session) { this.showTitle(); return; }
    const s = this.session;
    const started = performance.now();
    this.meter.fps += ((real > 0 ? 1 / real : 60) - this.meter.fps) * 0.05;
    this.meter.frame += (real * 1000 - this.meter.frame) * 0.05;
    guard('audio.update', () => this.audio.update(real));
    if (s?.kind === 'battle' && (screen === 'battle' || screen === 'result')) this.frameBattle(s, real);
    else if (s?.kind === 'backdrop' && screen === 'title') this.frameBackdrop(s, real);
    else this.audio.setMood('title');
    guard('ui', () => this.ui.update());
    this.meter.work += (performance.now() - started - this.meter.work) * 0.05;
  }

  simulate(s, real, speed) {
    const world = s.world;
    if (this.skipping) return;
    const max = 4 * Math.ceil(speed);
    s.acc += real * speed;
    let n = 0;
    while (s.acc >= DT && n < max) {
      const t = performance.now();
      guard('world.step', () => world.step());
      if (s.log) sample(s.log, world);
      this.meter.sim += (performance.now() - t - this.meter.sim) * 0.05;
      s.acc -= DT;
      n++;
    }
    if (n === max) s.acc = Math.min(s.acc, DT);
    s.alpha = Math.min(1, s.acc / DT);
  }

  frameBattle(s, real) {
    const world = s.world;
    const running = !this.paused && !world.over;
    if (running) this.simulate(s, real, this.speed);
    // the whole map shows once a Heart falls, so the death is seen
    if (this.revealed || world.over) this.revealAll(world);
    this.drain(s);
    if (world.over && !s.ended) this.finishBattle();
    if (s.ended && s.endTimer > 0 && (s.endTimer -= real) <= 0) this.ui.show('result', s.result);
    this.glide(s, real);
    this.rig.update(real);
    s.combat *= Math.exp(-real * 0.25);
    this.audio.setMood(Math.min(1, 0.15 + s.combat));
    this.audio.ambience(world, this.rig);
    const dt = this.paused ? 0 : real * (world.over ? 0.6 : this.speed);
    this.draw(s, real, dt);
  }

  frameBackdrop(s, real) {
    const world = s.world;
    s.spawnClock += real;
    if (s.spawnClock > 2.5) { s.spawnClock = 0; guard('reinforce', s.reinforce); }
    this.simulate(s, real, 1);
    this.revealAll(world);
    this.drain(s);
    s.drift += real;
    this.rig.tyaw = this.rig.yaw = Math.PI / 4 + Math.sin(s.drift * 0.04) * 0.5;
    // keep the fight right of the menu
    const c = Math.cos(this.rig.yaw), n = Math.sin(this.rig.yaw);
    this.rig.focus(s.mid.x - c * 6 + Math.sin(s.drift * 0.07) * 2, s.mid.y + n * 6);
    this.rig.update(real);
    this.audio.setMood('title');
    this.draw(s, real, real);
  }

  glide(s, real) {
    const g = s.glide;
    if (!g) return;
    const rig = this.rig;
    // any camera input takes over
    if (g.t > 0 && (Math.abs(rig.tx - g.last.x) > 0.01 || Math.abs(rig.ty - g.last.y) > 0.01 || Math.abs(rig.tdist - g.last.d) > 0.01)) { s.glide = null; return; }
    g.t = Math.min(g.dur, g.t + Math.min(real, 0.05));
    const k = g.t / g.dur, e = 1 - (1 - k) ** 3;
    const at = (key) => g.from[key] + (g.to[key] - g.from[key]) * e;
    rig.focus(at('x'), at('y'), true);
    rig.setZoom(at('d'), true);
    g.last = { x: rig.tx, y: rig.ty, d: rig.tdist };
    if (k >= 1) s.glide = null;
  }

  drain(s) {
    const world = s.world;
    if (!world.events.length) return;
    const events = world.events.splice(0);
    const backdrop = s.kind === 'backdrop';
    const listener = { x: this.rig.x, y: this.rig.y, zoom: this.rig.dist };
    const vis = world.vis[this.local];
    for (const e of events) {
      guard('fx.handle', () => s.fx.handle(e, world));
      guard('hazards.handle', () => s.hazards.handle(e, world));
      guard('omens.handle', () => s.omens.handle(e));
      guard('unitsView.onEvent', () => s.units.onEvent?.(e, world));
      guard('buildingsView.onEvent', () => s.buildings.onEvent?.(e, world));
      if (backdrop) continue;
      const seen = e.x === undefined || e.type === 'omen' || e.team === this.local || vis[Math.floor(e.y) * world.W + Math.floor(e.x)] === 2;
      if (seen) {
        guard('audio.handle', () => this.audio.handle(e, listener));
        if (e.type === 'hit' || e.type === 'explode' || e.type === 'death') s.combat = Math.min(1, s.combat + (e.type === 'hit' ? 0.006 : 0.04) * (0.2 + 0.8 / (1 + (Math.hypot(e.x - listener.x, e.y - listener.y) / 24) ** 2)));
      }
      guard('ui.event', () => this.ui.event?.(e));
    }
  }

  draw(s, real, dt) {
    const world = s.world;
    guard('terrain', () => s.terrain.update(world, real));
    guard('props', () => s.props.update(world, dt));
    guard('unitsView', () => s.units.update(world, s.alpha, dt));
    guard('buildingsView', () => s.buildings.update(world, s.alpha, dt));
    guard('hazards', () => s.hazards.update(world, dt));
    guard('omens', () => s.omens.update(world, dt));
    guard('fx', () => s.fx.update(dt, world, s.alpha));
    guard('render', () => this.engine.render(real));
  }

  // ---------- debug / test helpers ----------
  async startQuick({ biome = 'dunes', strain = 'choir', rival = 'rot', seed = 7, difficulty, memory, law = null, face = null, champion = null } = {}) {
    const run = newRun(seed, strain, memory);
    run.quick = true;
    const node = run.nodes[0];
    Object.assign(node, { biome, rival, seed, law, type: 'battle', size: 96, rivalBoons: [] });
    // ?face=mirror goes straight to the end, with the evolutions a run would have brought
    if (face) {
      Object.assign(node, { face, type: 'boss', biome: 'caldera', rival: 'hunger', size: 128, difficulty: 1.9 });
      const rng = mulberry32(seed), team = { boons: run.boons, strain };
      for (let i = 0; i < 30; i++) run.boons.push(...rollBoons(rng, team, 1));
    }
    if (champion) node.champion = champion; else delete node.champion;
    if (difficulty) node.difficulty = difficulty;
    this.run = run;
    await this.startBattle(node);
  }

  autoplay(on = true) {
    this.autoplaying = on;
    const world = this.world;
    if (!world) return false;
    if (on && !this.session.bot) {
      world.teams[this.local].kind = 'ai';
      this.session.bot = createAI(world, this.local);
      world.ais.push(this.session.bot);
    } else if (!on && this.session.bot) {
      world.ais.splice(world.ais.indexOf(this.session.bot), 1);
      this.session.bot = null;
      world.teams[this.local].kind = 'player';
    }
    return !!this.session.bot;
  }

  async skipTo(minutes) {
    const s = this.session;
    if (!s) return 0;
    const world = s.world;
    this.skipping = true;
    s.glide = null;
    while (this.session === s && !world.over && world.time < minutes * 60) {
      for (let i = 0; i < 200 && !world.over && world.time < minutes * 60; i++) { world.step(); if (s.log) sample(s.log, world); }
      world.events.length = 0;
      await tick();
    }
    this.skipping = false;
    return world.time;
  }

  stats() {
    const { render, memory, programs } = this.engine.renderer.info;
    const w = this.world || this.session?.world;
    const r = (v) => Math.round(v * 100) / 100;
    return {
      screen: this.ui.screen, fps: r(this.meter.fps), frameMs: r(this.meter.frame), cpuMs: r(this.meter.work), simMs: r(this.meter.sim),
      drawCalls: render.calls, triangles: render.triangles, geometries: memory.geometries, textures: memory.textures, programs: programs?.length,
      units: w?.units.size ?? 0, buildings: w?.buildings.size ?? 0, projectiles: w?.projectiles.length ?? 0, time: r(w?.time ?? 0),
      failed: [...failed],
    };
  }

  debug() {
    const game = this;
    return {
      game,
      get world() { return game.world; },
      skipTo: (m) => game.skipTo(m),
      reveal: (on = true) => { game.revealed = on; },
      spawn: (team, kind, x, y) => spawnUnit(game.world, team, kind, x, y).id,
      give: (n = 1000) => { const pool = game.world?.teams[game.local].pool; if (pool) for (let i = 0; i < pool.length; i++) pool[i] += n; },
      win: () => game.fell(1 - game.local),
      hazard: (kind) => !!triggerHazard(game.world, kind),
      omen: (id) => triggerOmen(game.world, id),
      startQuick: (o) => game.startQuick(o),
      autoplay: (on) => game.autoplay(on),
      stats: () => game.stats(),
    };
  }
}
