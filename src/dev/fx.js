// FX sandbox (port 5204). Buttons trigger every effect; window.dev lets a script drive time exactly.
import * as THREE from 'three';
import { createFx } from '../render/fx.js';
import { createAudio } from '../audio/audio.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8a7a62);
const camera = new THREE.PerspectiveCamera(28, innerWidth / innerHeight, 1, 300);
const target = new THREE.Vector3(32, 0, 32);
function look(dist) {
  const pitch = 50 * Math.PI / 180, yaw = Math.PI / 4;
  camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, target.z + Math.cos(yaw) * Math.cos(pitch) * dist);
  camera.lookAt(target);
}
look(30);
const sun = new THREE.DirectionalLight(0xffd9a8, 3.2);
sun.position.set(62, 16, 26); sun.target.position.set(32, 0, 32);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, far: 90 });
scene.add(sun, sun.target, new THREE.HemisphereLight(0x9fb0d0, 0x6b4a2a, 0.9));

// speckled sand with a decal canvas on top
const cv = document.createElement('canvas'); cv.width = cv.height = 1024;
const g2 = cv.getContext('2d');
g2.fillStyle = '#a98a5c'; g2.fillRect(0, 0, 1024, 1024);
for (let i = 0; i < 26000; i++) {
  g2.fillStyle = Math.random() < 0.5 ? 'rgba(90,65,38,0.25)' : 'rgba(230,205,155,0.25)';
  g2.fillRect(Math.random() * 1024, Math.random() * 1024, 2 + Math.random() * 3, 2 + Math.random() * 2);
}
const gtex = new THREE.CanvasTexture(cv); gtex.colorSpace = THREE.SRGBColorSpace; gtex.flipY = false;
const floor = new THREE.Mesh(new THREE.PlaneGeometry(64, 64), new THREE.MeshStandardMaterial({ map: gtex, roughness: 0.95, side: THREE.DoubleSide }));
floor.rotation.x = Math.PI / 2; floor.position.set(32, 0, 32); floor.receiveShadow = true; scene.add(floor);
for (let i = 0; i < 24; i++) {
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15 + Math.random() * 0.45, 0), new THREE.MeshStandardMaterial({ color: 0x6f5a40, roughness: 0.9, flatShading: true }));
  rock.position.set(24 + Math.random() * 16, 0.1, 24 + Math.random() * 16); rock.castShadow = rock.receiveShadow = true; scene.add(rock);
}
const DECAL = { blood: 'rgba(90,14,8,0.6)', scorch: 'rgba(20,14,10,0.6)', acid: 'rgba(90,120,20,0.55)', crack: 'rgba(40,26,14,0.3)', track: 'rgba(40,26,14,0.2)' };
const decals = {
  add(kind, x, y, r) {
    g2.save(); g2.translate(x * 16, y * 16); g2.fillStyle = DECAL[kind];
    for (let i = 0; i < 40; i++) { const a = Math.random() * 7, d = Math.random() * r * 13; g2.beginPath(); g2.arc(Math.cos(a) * d, Math.sin(a) * d, r * (1 + Math.random() * 4), 0, 7); g2.fill(); }
    g2.restore(); gtex.needsUpdate = true;
  },
};

const world = { W: 64, H: 64, teams: [{ strain: 'choir' }, { strain: 'rot' }, { strain: 'neutral' }], buildings: new Map(), projectiles: [], creep: new Uint8Array(4096), biome: 'dunes' };
let shakeAmt = 0;
const ctx = { scene, camera, renderer, world, decals, heightAt: () => 0, localTeam: 0, engine: { sun, shake: n => { shakeAmt = Math.max(shakeAmt, n); } } };
const fx = createFx(ctx);
const audio = createAudio();
addEventListener('pointerdown', () => audio.unlock(), { once: true });

const C = { x: 32, y: 32 };
const ev = (type, extra = {}) => { const e = { type, ...C, team: 0, ...extra }; fx.handle(e, world); audio.handle(e, { x: target.x, y: target.z, zoom: 1 }); };
let projs = [];
function shoot(kind) {
  const p = { kind, x: 26, y: 33, px: 26, py: 33, z: 0.8, pz: 0.8, sx: 26, sy: 33, tx: 38, ty: 31, t: 0, dur: kind === 'bile' ? 1.4 : 0.7 };
  projs.push(p); world.projectiles = projs;
  ev('shoot', { kind, x: p.x, y: p.y, tx: p.tx, ty: p.ty });
}
function stepProjectiles(dt) {
  for (const p of projs) {
    p.px = p.x; p.py = p.y; p.pz = p.z; p.t += dt;
    const k = Math.min(1, p.t / p.dur);
    p.x = p.sx + (p.tx - p.sx) * k; p.y = p.sy + (p.ty - p.sy) * k; p.z = 0.8 + (p.kind === 'bile' ? Math.sin(k * Math.PI) * 4 : 0);
    if (k >= 1) { p.done = true; ev(p.kind === 'bile' ? 'explode' : 'hit', { kind: p.kind, x: p.tx, y: p.ty, r: 1.6, team: 1 }); }
  }
  projs = projs.filter(p => !p.done);
  world.projectiles = projs;
}

const actions = {
  organ: () => ev('destroyed', { kind: 'gizzard', size: 3 }),
  heart: () => ev('destroyed', { kind: 'heart', size: 5, team: 1 }),
  blast: () => ev('explode', { kind: 'mortar', r: 1.8 }),
  bile: () => ev('explode', { kind: 'bile', r: 1.8 }),
  volatile: () => ev('explode', { kind: 'volatile', r: 1.3 }),
  deathSmall: () => ev('death', { kind: 'skitter' }),
  deathBig: () => ev('death', { kind: 'behemoth', team: 1 }),
  hit: () => ev('hit', { kind: 'skitter', team: 1, big: true }),
  arc: () => ev('arc', { pts: [[28, 34], [32, 32], [35, 29], [37, 34]] }),
  quills: () => { for (let i = 0; i < 6; i++) { shoot('quill'); const p = projs.at(-1); p.sy += i * 0.6 - 1.5; p.ty += i * 0.5 - 1; } },
  sting: () => shoot('sting'),
  lob: () => shoot('bile'),
  heal: () => ev('heal'),
  hatch: () => ev('hatch', { kind: 'skitter' }),
  place: () => ev('place', { kind: 'gizzard' }),
  grown: () => ev('grown', { kind: 'gizzard' }),
  rage: () => ev('power', { id: 'rage', r: 5 }),
  miasma: () => ev('power', { id: 'miasma', r: 4 }),
  quake: () => ev('power', { id: 'quake', r: 4 }),
  spawnrain: () => ev('power', { id: 'spawnrain', r: 4 }),
  evolved: () => ev('evolved'),
  working: () => {
    world.creep.fill(1);
    ['proboscis', 'bilevat', 'gizzard', 'cortex'].forEach((kind, i) => world.buildings.set(i, { kind, x: 27 + i * 3, y: 31, size: 2, cx: 28 + i * 3, cy: 32, progress: 1, working: true, hp: 100, maxHp: 100 }));
  },
};
const bar = document.getElementById('bar');
for (const name of Object.keys(actions)) { const b = document.createElement('button'); b.textContent = name; b.onclick = actions[name]; bar.appendChild(b); }
for (const name of ['card', 'pick', 'deny', 'alert']) { const b = document.createElement('button'); b.textContent = '♪' + name; b.onclick = () => audio.ui(name); bar.appendChild(b); }
for (const [label, m] of [['calm', 0], ['battle', 1], ['title', 'title']]) { const b = document.createElement('button'); b.textContent = '♫' + label; b.onclick = () => audio.setMood(m); bar.appendChild(b); }

function tick(dt) {
  stepProjectiles(dt);
  fx.update(dt, world, 1);
  audio.update(dt);
}
let manual = false, last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!manual) tick(dt);
  shakeAmt *= 0.9;
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.dev = {
  actions, fx, audio,
  zoom: look,
  // deterministic stepping for screenshots
  run(name) { manual = true; if (name) actions[name](); },
  advance(sec) { for (let t = 0; t < sec - 1e-6; t += 1 / 60) tick(1 / 60); renderer.render(scene, camera); return fx.stats; },
  info: () => ({ ...fx.stats, calls: renderer.info.render.calls }),
};
