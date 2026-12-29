// UI bench: the real UI and controls over a fake game. ?screen=battle|title|strains|planet|event|result|pause|codex|settings|victory
// &sel=hatch|refine|siphon|multi|heart  &boons=1  &guide=0
import * as THREE from 'three';
import { CameraRig } from '../render/cameraRig.js';
import { createUI } from '../ui/ui.js';
import { createControls } from '../input/controls.js';
import { BUILDINGS, UNITS, RES } from '../ui/cfg.js';
import { newRun, enterRegion, resolveEvent } from '../meta/run.js';

const q = new URLSearchParams(location.search);
const canvas = document.getElementById('field');
let seed = 7;
const rng = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);

function fakeWorld() {
  const W = 112, H = 112;
  const map = { height: new Float32Array(W * H), tile: new Uint8Array(W * H), ore: new Uint8Array(W * H) };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    map.height[i] = 0.35 + 0.2 * Math.sin(x * 0.09) * Math.cos(y * 0.07) + 0.1 * Math.sin((x + y) * 0.21);
    if (Math.hypot(x - 58, y - 52) < 7 || Math.hypot(x - 30, y - 70) < 4) map.tile[i] = 1;
    if (Math.hypot(x - 70, y - 80) < 6) map.tile[i] = 2;
  }
  const patch = (cx, cy, r, o) => { for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (Math.hypot(x - cx, y - cy) < r + rng() - 0.5) map.ore[y * W + x] = o; };
  patch(20, 80, 4, 1); patch(34, 92, 3, 2); patch(14, 62, 2, 3); patch(40, 60, 2, 4); patch(92, 30, 4, 1); patch(80, 16, 3, 2);
  const team = (id, strain) => ({
    id, strain, kind: id ? 'ai' : 'player', pool: Float64Array.from([342, 96, 12, 0, 54, 0, 3, 0]), boons: id ? [] : ['quick_clutch', 'carrion_feast'],
    mods: { mul: {}, add: {} }, flags: new Set(), psyche: 27, psycheCap: 42, picks: [],
    powers: id ? [] : [{ id: 'rage', cd: 0, ready: true }, { id: 'quake', cd: 31, ready: false }],
    stats: { delivered: [164, 40, 0, 0, 0, 0, 0, 0], produced: [0, 0, 0, 0, 22, 0, 0, 0], kills: 7, hatched: 27, hatchedT3: 0, organsKilled: 0, alphaKills: 0, creepTiles: 640, unitsLost: 5, organsLost: 1 },
    milestones: { done: new Set(), progress: {} },
  });
  const world = {
    W, H, map, biome: 'dunes', time: 214, seed: 1, over: false, winner: -1, rng,
    teams: [team(0, 'choir'), team(1, 'glass'), team(2, null)],
    buildings: new Map(), units: new Map(), occ: new Int32Array(W * H), creep: new Uint8Array(W * H),
    vis: [new Uint8Array(W * H), new Uint8Array(W * H)],
  };
  let id = 1;
  const B = (t, kind, x, y, extra = {}) => {
    const d = BUILDINGS[kind];
    const b = { id: id++, team: t, kind, x, y, size: d.size, cx: x + d.size / 2, cy: y + d.size / 2, rot: 0, hp: d.hp, maxHp: d.hp, progress: 1, res: null, make: null, craft: 0.4, inv: new Float32Array(8), working: true, rally: null, ...extra };
    world.buildings.set(b.id, b);
    for (let j = 0; j < d.size; j++) for (let i = 0; i < d.size; i++) world.occ[(y + j) * W + x + i] = b.id;
    return b;
  };
  const U = (t, kind, x, y) => {
    const d = UNITS[kind];
    const u = { id: id++, team: t, kind, x, y, hp: d.hp * (0.5 + rng() * 0.5), maxHp: d.hp };
    world.units.set(u.id, u);
    return u;
  };
  world.named = {
    heart: B(0, 'heart', 22, 88), gnaw: B(0, 'gnawer', 19, 79, { working: false }),
    pit: B(0, 'broodpit', 30, 80, { make: 'skitter', working: false }), den: B(0, 'warden', 14, 92, { make: 'ravager', working: false, hp: 400 }),
    giz: B(0, 'gizzard', 29, 87), siphon: B(0, 'siphon', 27, 89, { res: 'biomass' }),
  };
  B(0, 'synapse', 17, 86); B(0, 'spine', 33, 74); B(0, 'polyp', 30, 72, { progress: 0.55 });
  for (let y = 81; y < 88; y++) B(0, 'vein', 20, y);
  B(1, 'heart', 86, 20); B(1, 'spine', 80, 28); B(1, 'broodpit', 92, 24);
  for (let i = 0; i < 22; i++) U(0, i < 15 ? 'skitter' : i < 19 ? 'quill' : 'ravager', 31 + rng() * 9, 74 + rng() * 7);
  for (let i = 0; i < 9; i++) U(1, 'skitter', 46 + rng() * 6, 66 + rng() * 5);
  U(2, 'alpha', 42, 82);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, a = Math.hypot(x - 24, y - 90), p = Math.hypot(x - 31, y - 72), r = Math.hypot(x - 88, y - 22);
    if (a < 14 || p < 8) world.creep[i] = 1;
    if (r < 12) world.creep[i] = 2;
    const d = Math.min(a, Math.hypot(x - 36, y - 74));
    world.vis[0][i] = d < 24 ? 2 : d < 44 ? 1 : 0;
  }
  world.canPlace = (t, kind, x, y) => {
    const d = BUILDINGS[kind];
    for (let j = 0; j < d.size; j++) for (let i = 0; i < d.size; i++) {
      const k = (y + j) * W + x + i;
      if (map.tile[k] || world.occ[k]) return { ok: false, reason: 'Ground is taken' };
    }
    return { ok: true };
  };
  return world;
}

const camera = new THREE.PerspectiveCamera(28, innerWidth / innerHeight, 1, 500);
const rig = new CameraRig(camera, { W: 112, H: 112, domElement: canvas });
rig.focus(30, 80, true);
let ghost = null;

const game = {
  local: 0, world: fakeWorld(), run: newRun(4242, 'choir'), selection: new Set(), placement: null, paused: false, speed: 1,
  settings: {}, rig, ctx: { camera, renderer: { domElement: canvas }, heightAt: () => 0 },
  buildingsView: { setGhost: (g) => (ghost = g) },
  audio: { ui() {} }, portrait: () => null, log: [],
  issue(c) { this.log.push(c); this.ui.toast(`cmd: ${c.t}`); },
  setPaused(b) { this.paused = b; }, setSpeed(n) { this.speed = n; }, setSetting(k, v) { this.settings[k] = v; },
  pickBoon(id) { const t = this.world.teams[0]; t.boons.push(id); t.picks.shift(); },
  surrender() { this.ui.show('result', { won: false }); },
  startRun(s) { this.run = newRun(99, s); this.ui.show('planet', this.run); },
  continueRun() { this.ui.show('planet', this.run); },
  enterRegion(id) { const n = enterRegion(this.run, id); if (n.choices) this.ui.show('event', n); else this.ui.show('battle'); },
  resolveEvent(i) { const n = this.run.nodes.find((x) => x.id === this.run.pending) || this.eventNode; const out = resolveEvent(this.run, n, i); this.ui.show('planet', this.run); return out; },
  leaveResult() { this.ui.show('planet', this.run); },
};
if (q.get('guide') === '0') localStorage.setItem('voracity.guide', '{"off":1}');
else localStorage.removeItem('voracity.guide');
game.controls = createControls(game);
game.ui = createUI(game);
window.game = game;

const screen = q.get('screen') || 'battle';
if (screen === 'pause') { game.ui.show('battle'); game.ui.openPause(); }
else if (screen === 'event') {
  const n = game.run.nodes.find((x) => x.type === 'mutation') || game.run.nodes.find((x) => x.choices);
  game.eventNode = n; game.ui.show('event', n);
} else if (screen === 'planet') {
  game.run.history.push({ id: 'n0_0' }); game.run.current = 'n0_0'; game.run.layer = 1; game.run.boons = ['quick_clutch', 'carrion_feast']; game.run.startBonus = { biomass: 200, calcite: -100 };
  game.ui.show('planet', game.run);
} else game.ui.show(screen, screen === 'result' ? { won: true, time: 812 } : undefined);

const sel = q.get('sel');
if (sel) {
  const w = game.world;
  if (sel === 'multi') [...w.units.values()].filter((u) => u.team === 0).forEach((u) => game.selection.add(u.id));
  else game.selection.add(w.named[{ hatch: 'pit', den: 'den', refine: 'giz', siphon: 'siphon', heart: 'heart', gnaw: 'gnaw' }[sel]].id);
}
if (q.get('boons')) setTimeout(() => (game.world.teams[0].picks = [['quick_clutch', 'volatile_brood', 'endless_tide', 'war_cry'].slice(0, +q.get('boons') > 3 ? 4 : 3)]), 200);

// ---- a stand-in battlefield drawn through the same camera ----
const g = canvas.getContext('2d');
const v = new THREE.Vector3();
const P = (x, y, h = 0) => { v.set(x, h, y).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
const poly = (pts, fill) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.fillStyle = fill; g.fill(); };
const quad = (x, y, s, fill, h = 0) => poly([P(x, y, h), P(x + s, y, h), P(x + s, y + s, h), P(x, y + s, h)], fill);
const COL = ['#8f2e28', '#2f7f8e', '#c9a04a'];
let prev = performance.now();
function draw(t) {
  requestAnimationFrame(draw);
  rig.update(Math.min(0.05, (t - prev) / 1000)); prev = t;
  if (canvas.width !== innerWidth || canvas.height !== innerHeight) { canvas.width = innerWidth; canvas.height = innerHeight; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
  const w = game.world;
  g.fillStyle = '#6b4a2c'; g.fillRect(0, 0, innerWidth, innerHeight);
  for (let y = Math.max(0, (rig.y | 0) - 30); y < Math.min(w.H, rig.y + 30); y++) for (let x = Math.max(0, (rig.x | 0) - 34); x < Math.min(w.W, rig.x + 34); x++) {
    const i = y * w.W + x;
    const c = w.map.tile[i] === 1 ? '#4a3425' : w.map.tile[i] === 2 ? '#24140f' : w.map.ore[i] ? ['#b5443a', '#d8ceb2', '#d9952b', '#c9c23a'][w.map.ore[i] - 1] : w.creep[i] ? (w.creep[i] === 1 ? '#57201f' : '#1f4a52') : `rgb(${150 + w.map.height[i] * 60 + ((x * 7 + y * 13) % 9)},${110 + w.map.height[i] * 45},${68 + w.map.height[i] * 30})`;
    quad(x, y, 1.04, c);
  }
  for (const b of w.buildings.values()) { quad(b.x + 0.1, b.y + 0.1, b.size - 0.2, 'rgba(20,8,4,.5)'); quad(b.x + 0.15, b.y + 0.15, b.size - 0.3, b.kind === 'vein' ? '#8a3a30' : COL[b.team], 0.6); }
  for (const u of w.units.values()) { const [x, y] = P(u.x, u.y, 0.4); g.fillStyle = game.selection.has(u.id) ? '#f3e9d2' : COL[u.team]; g.beginPath(); g.ellipse(x, y, (UNITS[u.kind].radius * 24), (UNITS[u.kind].radius * 18), 0, 0, 7); g.fill(); }
  if (ghost?.cells) for (const [x, y] of ghost.cells) quad(x + 0.15, y + 0.15, 0.7, 'rgba(243,233,210,.7)');
  else if (ghost) quad(ghost.x, ghost.y, BUILDINGS[ghost.kind].size, ghost.ok ? 'rgba(160,200,110,.6)' : 'rgba(220,80,60,.6)', 0.3);
  game.ui.update();
}
requestAnimationFrame(draw);
