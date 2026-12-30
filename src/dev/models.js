// Dev lineup: /dev-models.html?set=units|organs|organs2|props|one&kind=x
import * as THREE from 'three';
import { getUnitModel, getBuildingModel, getPropModel, getPortrait, UNIT_KINDS, BUILDING_KINDS, PROP_KINDS } from '../render/models.js';
import { withGrowths } from '../render/models/growths.js';
import { createCreatureMaterial, instanced, flush } from '../render/models/material.js';

const q = new URLSearchParams(location.search);
const set = q.get('set') || 'units';
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8f7658);
scene.add(new THREE.HemisphereLight(0xbcc8e8, 0x6a4a2c, 0.95));
const sun = new THREE.DirectionalLight(0xffd9a0, 3.3);
sun.position.set(-9, 8, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16 });
sun.shadow.normalBias = 0.02;
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0xa8865a, roughness: 0.95 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const T0 = performance.now();
const time = { value: 0 };
const timings = [];
const items = [];
const TEAMS = ['#c23b2e', '#3f9fb0'];

function place(kind, x, z, yaw, type, team = 0) {
  const t = performance.now();
  if (type === 'prop') {
    const g = getPropModel(kind);
    const m = new THREE.Mesh(g, g.material);
    m.castShadow = m.receiveShadow = true;
    m.position.set(x, 0, z); m.rotation.y = yaw;
    scene.add(m);
    timings.push([kind, performance.now() - t, g.index.count / 3]);
    return;
  }
  const model = { ...(type === 'unit' ? getUnitModel(kind) : getBuildingModel(kind)) };
  if (type === 'unit' && q.get('mark')) model.geometry = withGrowths(model.geometry, q.get('mark').replace(/ /g, '+'));
  timings.push([kind, performance.now() - t, (model.geometry.index.count + (model.head?.index.count || 0)) / 3]);
  const { material, depth } = createCreatureMaterial({ organ: type !== 'unit', gait: model.gait, time });
  for (const [geo, y] of [[model.geometry, 0], [model.head, model.headY]]) {
    if (!geo) continue;
    const mesh = instanced(geo, material, depth, 1);
    const tint = new THREE.Color(kind === 'prowler' || kind === 'spitjaw' || kind === 'alpha' ? '#a08858' : TEAMS[team]);
    const s = model.scale || 1;
    mesh.setMatrixAt(0, new THREE.Matrix4().compose(new THREE.Vector3(x, (model.fly ? 0.9 : 0) + (y || 0) * s, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(s, s, s)));
    mesh.geometry.attributes.iTeam.setXYZ(0, tint.r, tint.g, tint.b);
    mesh.geometry.attributes.iState.setXYZW(0, items.length * 0.37, +q.get('move') || 0, +q.get('atk') || 0, 0);
    flush(mesh, 1);
    scene.add(mesh);
    items.push(mesh);
  }
}

const grid = (kinds, cols, dx, dz, type) => {
  const rows = Math.ceil(kinds.length / cols);
  kinds.forEach((k, i) => place(k, ((i % cols) - (cols - 1) / 2) * dx, (Math.floor(i / cols) - (rows - 1) / 2) * dz, -0.55, type, i % 5 === 4 ? 1 : 0));
};
let dist = 20, look = new THREE.Vector3();
let views = null;
if (set === 'anim') {
  // contact sheet of animation frames: one row per unit kind, one column per time step
  window.__sheet = await animSheet();
} else if (set === 'base') {
  views = await buildBaseScene();
  dist = +q.get('dist') || 26;
  look.set(+q.get('x') || 20, 0, +q.get('z') || 20);
  sun.position.add(look); sun.target.position.copy(look); scene.add(sun.target);
} else if (set === 'motion') {
  views = await buildMotionScene();
  dist = +q.get('dist') || 15;
} else if (set === 'world') {
  views = await buildWorldScene();
  dist = +q.get('dist') || 30;
  look.set(20, 0, 20);
  sun.position.add(look); sun.target.position.copy(look); scene.add(sun.target);
} else if (set === 'units') {
  grid(['skitter', 'quill', 'ravager', 'bombard', 'stinger', 'weaver'], 3, 2.1, 2.2, 'unit');
  dist = 13;
} else if (set === 'marks') {
  const k = q.get('kind') || 'ravager';
  place(k, 0, 0, -0.55, 'unit');
  dist = +q.get('dist') || 4.4; look.y = 0.45;
} else if (set === 'signature') {
  grid(['cantor', 'sower', 'hollow', 'changeling', 'ravager', 'sower_rooted', 'skitter'], 3, 2.4, 2.6, 'unit');
  dist = 14;
} else if (set === 'big') {
  grid(['behemoth', 'mindreaver', 'alpha', 'prowler', 'spitjaw', 'skitter'], 3, 4.2, 4, 'unit');
  dist = 24;
} else if (set === 'organs' || set === 'organs2') {
  const all = BUILDING_KINDS.filter(k => k !== 'vein');
  grid(set === 'organs' ? all.slice(0, 10) : all.slice(10), 4, set === 'organs' ? 5 : 3, set === 'organs' ? 5 : 3, 'organ');
  dist = set === 'organs' ? 34 : 22;
} else if (set === 'props') {
  grid(PROP_KINDS, 3, 2.6, 2.6, 'prop');
  dist = 17;
} else if (set === 'one') {
  const k = q.get('kind');
  place(k, 0, 0, -0.55, UNIT_KINDS.includes(k) ? 'unit' : 'organ');
  dist = +q.get('dist') || 5;
  look.y = +q.get('y') || 0.4;
}
if (set === 'portraits') {
  document.body.innerHTML = '';
  document.body.style.background = '#1a1512';
  for (const k of [...UNIT_KINDS, ...BUILDING_KINDS]) {
    const img = new Image(); img.src = getPortrait(k); img.title = k; document.body.appendChild(img);
  }
}

const camera = new THREE.PerspectiveCamera(28, innerWidth / innerHeight, 0.1, 500);
const pitch = THREE.MathUtils.degToRad(+q.get('pitch') || 50), yaw = THREE.MathUtils.degToRad(+q.get('yaw') || 0);
camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist).add(look);
camera.lookAt(look);
const buildMs = performance.now() - T0;
let frames = 0;
renderer.setAnimationLoop(ms => {
  time.value = ms / 1000;
  const dt = 1 / 60;
  views?.step(dt);
  if (set !== 'portraits' && set !== 'anim') renderer.render(scene, camera);
  if (++frames === 4) window.__ready = { buildMs, timings, step: dt => { time.value += dt; views?.step(dt); renderer.render(scene, camera); } };
});

// a hand-made world that exercises both views without the simulation
async function buildWorldScene() {
  const { createUnitsView } = await import('../render/unitsView.js');
  const { createBuildingsView } = await import('../render/buildingsView.js');
  const { BUILDINGS } = await import('../config/buildings.js');
  const W = 40, buildings = new Map(), units = new Map(), occ = new Int32Array(W * W);
  const world = { W, H: W, tick: 0, buildings, units, occ, vis: [new Uint8Array(W * W).fill(2)], teams: [{ strain: 'choir' }, { strain: 'glass' }, { strain: null }] };
  let id = 1;
  const add = (kind, x, y, extra = {}) => {
    const size = BUILDINGS[kind].size;
    const b = { id: id++, team: 0, kind, x, y, size, cx: x + size / 2, cy: y + size / 2, rot: 0, hp: 100, maxHp: 100, progress: 1, items: [], working: true, cd: 0, ...extra };
    buildings.set(b.id, b);
    for (let j = y; j < y + size; j++) for (let i = x; i < x + size; i++) occ[j * W + i] = b.id;
    return b;
  };
  add('heart', 11, 17);
  add('gnawer', 24, 19);
  const item = (r, p, from) => ({ r, p, from });
  // gnawer -> west along a run with a corner and a side feeder -> heart
  for (let x = 23; x >= 19; x--) add('vein', x, 20, { rot: 2, items: [item(x % 2, 0.3, 2), item(0, 0.8, 2)] });
  add('vein', 18, 20, { rot: 3, items: [item(1, 0.5, 2)] });
  add('vein', 18, 19, { rot: 2, items: [item(1, 0.5, 3)] });
  add('vein', 17, 19, { rot: 2 }); add('vein', 16, 19, { rot: 2, items: [item(2, 0.4, 2)] });
  for (let y = 23; y >= 21; y--) add('vein', 21, y, { rot: 3, items: [item(5, 0.5, 3)] });
  add('ganglion', 20, 25, { rot: 0 }); add('valve', 21, 25); add('crossvein', 22, 25, { items: [item(6, 0.5, 0)] });
  add('vein', 22, 24, { rot: 1 }); add('vein', 22, 26, { rot: 1 }); add('vein', 23, 25, { rot: 0 });
  const t2 = add('tendon', 27, 25); add('tendon', 24, 25, { link: t2.id, items: [item(3, 0.3, 0), item(7, 0.7, 0)] });
  add('siphon', 29, 25);
  add('gizzard', 24, 13); add('broodpit', 19, 12, { progress: 0.55 }); add('spine', 27, 16, { targetId: 900 });
  add('mortar', 29, 20, { targetId: 900 }); add('carapace', 30, 16); add('carapace', 30, 17); add('carapace', 30, 18, { hp: 40 });
  const kinds = ['skitter', 'skitter', 'skitter', 'quill', 'ravager', 'stinger', 'bombard', 'weaver'];
  kinds.forEach((kind, i) => units.set(100 + i, { id: 100 + i, team: 0, kind, x: 16 + i * 1.7, y: 29, px: 16 + i * 1.7, py: 29, a: -0.5, hp: i === 4 ? 40 : 100, maxHp: 100, atk: 0, moving: true }));
  units.set(900, { id: 900, team: 1, kind: 'ravager', x: 33, y: 24, px: 33, py: 24, a: 3, hp: 70, maxHp: 100, atk: 0.5, moving: false });
  const ctx = { scene, heightAt: () => 0, localTeam: 0, selection: new Set([104, 1, 101]) };
  const bv = createBuildingsView(ctx, world), uv = createUnitsView(ctx, world);
  bv.setGhost({ kind: 'spine', x: 13, y: 26, rot: 0, ok: true });
  let f = 0;
  return {
    step(dt) {
      world.tick = (f / 3) | 0;
      bv.update(world, 0.5, dt); uv.update(world, 0.5, dt);
      if (++f === 20 && q.get('die')) {
        for (const i of [104, 101]) { uv.onEvent({ type: 'death', id: i }); units.delete(i); }
        bv.onEvent({ type: 'destroyed', id: 2 });
      }
    },
  };
}

// units marching and striking, to check gaits, lunges, flapping, discs and deaths
async function buildMotionScene() {
  const { createUnitsView } = await import('../render/unitsView.js');
  const { UNITS } = await import('../config/units.js');
  const units = new Map();
  const world = { W: 64, H: 64, tick: 0, units, vis: [{ length: 0 }], teams: [{ strain: 'choir' }, { strain: q.get('rival') || 'rot' }, { strain: null }] };
  world.vis = [new Uint8Array(64 * 64).fill(2)];
  const kinds = q.get('kinds')?.split(',') || ['skitter', 'quill', 'ravager', 'bombard', 'stinger', 'weaver'];
  const melee = q.get('melee');
  let id = 1;
  const add = (kind, x, y, team, a, moving, striking) => units.set(id, { id: id++, kind, team, x, y, px: x, py: y, a, hp: 100, maxHp: 100, atk: 0, moving, striking });
  if (melee) {
    for (let i = 0; i < 60; i++) {
      const team = i % 2, kind = ['skitter', 'skitter', 'quill', 'ravager'][(i >> 1) % 4];
      add(kind, (team ? 0.6 : -0.6) + Math.sin(i * 7.7) * 4.5 + 32, Math.cos(i * 3.1) * 3.4 + 32, team, team ? Math.PI : 0, false, true);
    }
  } else kinds.forEach((k, i) => {
    const x = 32 - (kinds.length > 3 ? 5 : 3) + (i % 3) * (kinds.length > 3 ? 4 : 3), y = kinds.length > 3 ? 29.8 + Math.floor(i / 3) * 3.2 : 32;
    add(k, x, y, 0, 0, !q.get('atk'), !!q.get('atk'));
  });
  const view = { position: new THREE.Vector3() };
  const group = new THREE.Group(); group.position.set(-32, 0, -32); scene.add(group);
  const uv = createUnitsView({ scene: group, heightAt: () => 0, localTeam: 0 }, world);
  let t = 0, last = performance.now(), dead = false;
  return {
    step() {
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
      for (const u of units.values()) {
        const sp = UNITS[u.kind].speed * (+q.get('slow') || 1);
        if (u.moving) { u.x += sp * dt; if (u.x > 39) u.x -= 14; u.px = u.x; }
        if (u.striking) { u.atk = Math.max(0, u.atk - dt * 4); if (((t + u.id * 0.13) % 0.8) < dt) u.atk = 1; }
      }
      uv.update(world, 1, dt);
      if (q.get('die') && !dead && window.__ready) { dead = true; setTimeout(() => { for (const [i] of [...units]) { uv.onEvent({ type: 'death', id: i }); units.delete(i); } }, +q.get('die')); }
    },
  };
}

async function animSheet() {
  const { createUnitsView } = await import('../render/unitsView.js');
  const { UNITS } = await import('../config/units.js');
  const act = q.get('act') || 'walk';
  const kinds = q.get('kinds')?.split(',') || UNIT_KINDS.filter((k) => UNITS[k]);
  const times = q.get('times')?.split(',').map(Number) || Array.from({ length: +q.get('frames') || 8 }, (_, i) => i * (+q.get('gap') || 0.08));
  const W = +q.get('w') || 200, H = +q.get('h') || 150;
  const units = new Map();
  const world = { W: 256, H: 64, tick: 0, units, buildings: new Map(), vis: [new Uint8Array(256 * 64).fill(2)], teams: [{ strain: 'choir' }, { strain: 'rot' }, { strain: null }] };
  kinds.forEach((kind, i) => {
    const x = 10 + i * 20;
    units.set(i + 1, { id: i + 1, kind, team: i % 4 === 3 ? 1 : 0, x, y: 32, px: x, py: 32, a: 0.6, hp: 100, maxHp: 100, atk: 0, cd: 0, targetId: null, moving: false, root: +q.get('root') || 0, hidden: !!q.get('hidden') && i % 4 !== 3 });
  });
  const uv = createUnitsView({ scene, heightAt: () => 0, localTeam: 0 }, world);
  ground.scale.set(10, 10, 1);
  const out = document.createElement('canvas');
  out.width = W * times.length; out.height = H * kinds.length;
  const g2 = out.getContext('2d');
  renderer.setSize(W, H);
  const cam = new THREE.PerspectiveCamera(28, W / H, 0.1, 200);
  let t = 0, dead = false;
  const step = dt => {
    t += dt;
    for (const u of units.values()) {
      const def = UNITS[u.kind];
      u.px = u.x; u.py = u.y;
      if (act === 'walk' || act === 'turn') {
        if (act === 'turn') u.a += dt * 2.6;
        u.moving = true;
        u.x += Math.cos(u.a) * def.speed * dt; u.y += Math.sin(u.a) * def.speed * dt;
        u.px = u.x; u.py = u.y;
      } else if (act === 'attack') {
        u.targetId = 999;
        u.atk = Math.max(0, u.atk - dt * 4);
        u.cd -= dt;
        if (u.cd <= 0) { u.cd = 0.9; u.atk = 1; }
      }
    }
    uv.update(world, 1, dt);
  };
  // settle, then line the strike up so its wind-up falls inside the captured window
  for (const u of units.values()) u.cd = 1.5;
  for (let i = 0; i < (act === 'attack' ? 72 : act === 'idle' ? 150 : 40); i++) step(1 / 60);
  let now = 0;
  if (act === 'die') for (const id of [...units.keys()]) { uv.onEvent({ type: 'death', id }); units.delete(id); }
  times.forEach((at, col) => {
    while (now < at - 1e-6) { const d = Math.min(1 / 60, at - now); step(d); now += d; }
    kinds.forEach((kind, row) => {
      const model = getUnitModel(kind);
      const u = units.get(row + 1);
      const x = u ? u.x : 10 + row * 20, z = u ? u.y : 32;
      const r = Math.max(UNITS[kind].radius * 2.1, model.height * 0.9) + 0.35;
      const d = r / Math.tan(THREE.MathUtils.degToRad(14)) * 0.95;
      cam.position.set(x + d * 0.12, d * 0.68 + 0.3 + (model.fly ? 2 : 0), z + d * 0.72);
      cam.lookAt(x, model.height * 0.35 + (model.fly ? (act === 'die' ? 1 : 2) : 0), z);
      sun.target.position.set(x, 0, z); sun.position.set(x - 9, 8, z + 5); sun.target.updateMatrixWorld();
      renderer.render(scene, cam);
      g2.drawImage(renderer.domElement, col * W, row * H);
      g2.strokeStyle = '#000'; g2.strokeRect(col * W, row * H, W, H);
      if (!col) { g2.fillStyle = '#000'; g2.font = '12px sans-serif'; g2.fillText(kind, 4, row * H + 13); }
    });
  });
  return out.toDataURL('image/png');
}

// working, starved and growing organs joined by busy veins
async function buildBaseScene() {
  const { createBuildingsView } = await import('../render/buildingsView.js');
  const { createUnitsView } = await import('../render/unitsView.js');
  const { BUILDINGS } = await import('../config/buildings.js');
  const W = 40, buildings = new Map(), units = new Map(), occ = new Int32Array(W * W);
  const world = { W, H: W, tick: 0, buildings, units, occ, vis: [new Uint8Array(W * W).fill(2)], teams: [{ strain: 'choir' }, { strain: 'rot' }, { strain: null }] };
  let id = 1;
  const add = (kind, x, y, extra = {}) => {
    const size = BUILDINGS[kind].size;
    const b = { id: id++, team: 0, kind, x, y, size, cx: x + size / 2, cy: y + size / 2, rot: 0, hp: 100, maxHp: 100, progress: 1, items: [], working: true, cd: 0, ...extra };
    buildings.set(b.id, b);
    for (let j = y; j < y + size; j++) for (let i = x; i < x + size; i++) occ[j * W + i] = b.id;
    return b;
  };
  add('gnawer', 11, 19); add('gizzard', 19, 19); add('gizzard', 24, 19, { working: false });
  add('cortex', 12, 13); add('bilevat', 17, 13); add('helix', 22, 13); add('proboscis', 27, 14);
  add('broodpit', 12, 24, { progress: 0.25, working: false }); add('broodpit', 17, 24, { progress: 0.65, working: false });
  add('warden', 22, 24, { progress: 0.86, working: false }); add('spine', 27, 24, { progress: 0.97, working: false });
  const veins = [];
  const vein = (x, y, rot) => veins.push(add('vein', x, y, { rot }));
  // gnawer east into the gizzard
  for (let x = 13; x <= 18; x++) vein(x, 20, 0);
  // gnawer's side run: north, east, into the bile vat from below
  vein(14, 19, 3); vein(14, 18, 3); vein(14, 17, 0); vein(15, 17, 0); vein(16, 17, 0); vein(17, 17, 3); vein(17, 16, 3);
  vein(22, 20, 0); vein(23, 20, 0); vein(21, 17, 0); vein(22, 17, 3); vein(22, 16, 3);
  const spawn = () => veins.forEach((v, i) => { if (i % 2 === 0) v.items.push({ r: [0, 1, 0, 5, 6][i % 5], p: (i * 0.37) % 1, from: 0 }); });
  spawn();
  for (const v of veins) {
    const behind = [0, 1, 2, 3].find(side => side !== v.rot && [...buildings.values()].some(n => n !== v && n.x === v.x + [1, 0, -1, 0][side] && n.y === v.y + [0, 1, 0, -1][side] && n.kind === 'vein' && n.rot === (side + 2) % 4));
    for (const it of v.items) it.from = behind === undefined ? v.rot : (behind + 2) % 4;
  }
  const ctx = { scene, heightAt: () => 0, localTeam: 0, selection: new Set() };
  const bv = createBuildingsView(ctx, world), uv = createUnitsView(ctx, world);
  let acc = 0, born = false, n = 0;
  return {
    step(dt) {
      acc += dt;
      while (acc > 0.05) {
        acc -= 0.05; world.tick++;
        for (const v of veins) for (const it of v.items) { it.p += 0.06; if (it.p > 1) it.p -= 1; }
      }
      if (q.get('hatch') && !born && ++n > 20) {
        born = true;
        for (let i = 0; i < 5; i++) {
          const u = { id: 500 + i, team: 0, kind: i % 2 ? 'quill' : 'skitter', x: 16 + i * 1.1, y: 23.2, px: 16 + i * 1.1, py: 23.2, a: 1.5, hp: 100, maxHp: 100, atk: 0, cd: 0, moving: false };
          units.set(u.id, u);
          uv.onEvent({ type: 'hatch', id: u.id, from: 9 });
        }
      }
      bv.update(world, 1, dt); uv.update(world, 1, dt);
    },
  };
}
