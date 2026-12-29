import { World } from '../src/sim/world.js';
import { addBuilding } from '../src/sim/build.js';
import { RI } from '../src/config/resources.js';

/** A flat, empty 64x64 world with both hearts and no nests. */
export function flatWorld(opts = {}) {
  const size = 64, n = size * size;
  const map = {
    height: new Float32Array(n), tile: new Uint8Array(n), ore: new Uint8Array(n),
    starts: [{ x: 12.5, y: 12.5 }, { x: 51.5, y: 51.5 }], nodes: [], nests: [], props: [],
  };
  const w = new World({ map, size, aiTeams: [], strains: ['choir', 'rot'], ...opts });
  for (const t of [0, 1]) w.teams[t].pool.fill(1000);
  return w;
}
export const grow = (w, kind, x, y, extra = {}, team = 0) => addBuilding(w, team, kind, x, y, { done: true, ...extra });
export const run = (w, seconds) => { for (let i = 0; i < Math.round(seconds * 20); i++) w.step(); };
export const ore = (w, x, y, size, v) => {
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) w.map.ore[(y + j) * w.W + x + i] = v;
};
export const paint = (w, x0, y0, x1, y1, team = 0) => {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { w.creep[y * w.W + x] = team + 1; w.creepAmt[y * w.W + x] = 1; }
};
export { RI };
