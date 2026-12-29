// Dev page: ?biome=dunes&zoom=42&x=40&y=40&fog=1&quality=high
import { createEngine } from '../render/engine.js';
import { CameraRig } from '../render/cameraRig.js';
import { createTerrain } from '../render/terrain.js';
import { createProps } from '../render/props.js';
import { mulberry32 } from '../sim/util.js';

const gen = import.meta.glob('../sim/mapgen.js');
const q = new URLSearchParams(location.search);
const biome = q.get('biome') || 'dunes';
const size = 112, seed = Number(q.get('seed') || 7);

function fakeMap(rng) {
  const N = size * size;
  const map = { height: new Float32Array(N), tile: new Uint8Array(N), ore: new Uint8Array(N), starts: [{ x: 24, y: 24 }, { x: 88, y: 88 }], nodes: [], nests: [], props: [] };
  const disc = (cx, cy, r, fn) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (Math.hypot(x - cx, y - cy) < r * (0.75 + rng() * 0.4)) fn(y * size + x);
  };
  for (let i = 0; i < 40; i++) disc(rng() * size, rng() * size, 2 + rng() * 4, (k) => { map.tile[k] = 1; });
  for (let i = 0; i < 8; i++) disc(rng() * size, rng() * size, 2 + rng() * 3, (k) => { map.tile[k] = 2; });
  disc(24, 24, 13, (k) => { map.tile[k] = 0; });
  disc(30, 6, 6, (k) => { map.tile[k] = 1; });
  disc(35, 33, 3.5, (k) => { map.tile[k] = 2; });
  [[17, 20, 1], [31, 19, 2], [18, 31, 3], [28, 30, 4]].forEach(([x, y, o]) => disc(x, y, 3.2, (k) => { map.ore[k] = o; map.tile[k] = 0; }));
  const types = ['rib', 'skull', 'thornbush', 'fungus', 'boulder', 'spire', 'deadtree', 'tuft', 'tooth'];
  for (let i = 0; i < 700; i++) {
    const x = rng() * size, y = rng() * size, k = (y | 0) * size + (x | 0);
    if (!map.tile[k] && !map.ore[k]) map.props.push({ type: types[(rng() * types.length) | 0], x, y, s: 0.6 + rng() * 0.6, rot: rng() * 6.3 });
  }
  return map;
}

const rng = mulberry32(seed);
let map;
const loader = gen['../sim/mapgen.js'];
if (loader && !q.has('fake')) {
  try { map = (await loader()).generateMap({ seed, size, biome, rng }); } catch (e) { console.warn('mapgen failed', e.message); }
}
map ||= fakeMap(rng);

const N = size * size;
const world = {
  W: size, H: size, biome, seed, map, occ: new Int32Array(N), creep: new Uint8Array(N), creepAmt: new Float32Array(N),
  vis: [new Uint8Array(N).fill(2), new Uint8Array(N)], teams: [{ strain: 'choir' }, { strain: 'rot' }, { strain: null }],
};
const st = map.starts[0];
const creepDisc = (cx, cy, r, team) => {
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy), k = y * size + x;
    if (d < r && map.tile[k] === 0) { world.creep[k] = team + 1; world.creepAmt[k] = Math.min(1, (r - d) / 2.5 + 0.25); }
  }
};
if (q.get('grow') !== '1') creepDisc(st.x, st.y, 7.5, 0);
creepDisc(st.x + 17, st.y - 6, 4.5, 1);
if (q.get('fog') === '1') {
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const d = Math.hypot(x - st.x, y - st.y);
    world.vis[0][y * size + x] = d < 15 ? 2 : d < 24 ? 1 : 0;
  }
}

const engine = createEngine(document.getElementById('c'));
engine.quality = q.get('quality') || 'high';
engine.setBiome(biome);
const ctx = { engine, scene: engine.scene, camera: engine.camera, renderer: engine.renderer, world, localTeam: 0 };
const terrain = createTerrain(ctx, world);
ctx.terrain = terrain;
const props = createProps(ctx, world);
const rig = new CameraRig(engine.camera, { W: size, H: size, heightAt: terrain.heightAt, domElement: engine.renderer.domElement });
rig.focus(Number(q.get('x') || st.x + 3), Number(q.get('y') || st.y + 3), true);
rig.setZoom(Number(q.get('zoom') || 42), true);

const dr = mulberry32(3);
for (let i = 0; i < 26; i++) ctx.decals.add(['blood', 'scorch', 'acid', 'crack', 'track'][i % 5], st.x + 9 + dr() * 8 - 2, st.y + 4 + dr() * 10 - 3, 0.5 + dr() * 0.8);

const keys = new Set();
addEventListener('keydown', (e) => keys.add(e.code));
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('wheel', (e) => rig.zoom(e.deltaY));
addEventListener('click', (e) => { const p = rig.screenToGround(e.clientX, e.clientY); if (p) ctx.decals.add('scorch', p.x, p.y, 1.2); });

let last = performance.now(), frames = 0, acc = 0, grow = 0, radius = 3;
window.dev = { engine, rig, terrain, world, ctx, fps: 0 };
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  acc += (now - last) / 1000;
  last = now;
  if (++frames >= 30) { window.dev.fps = frames / acc; frames = 0; acc = 0; }
  const v = dt * 25;
  rig.pan((keys.has('KeyD') - keys.has('KeyA')) * v, (keys.has('KeyS') - keys.has('KeyW')) * v);
  rig.rotate((keys.has('KeyE') - keys.has('KeyQ')) * dt * 1.6);
  rig.update(dt);
  if (q.get('grow') === '1') {
    grow += dt;
    if (grow > 0.3) { grow = 0; radius += 0.6; creepDisc(st.x, st.y, radius, 0); }
  }
  terrain.update(world, dt);
  props.update(world, dt);
  engine.render(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
