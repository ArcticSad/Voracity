// Shared pure helpers for the simulation.
export const DX = [1, 0, -1, 0]; // 0=E 1=S 2=W 3=N
export const DY = [0, 1, 0, -1];

/** idx(tx, ty, W) (W may be a world/map object) or idx(world, tx, ty). */
export function idx(a, b, c) {
  if (typeof a === 'object') return c * a.W + b;
  return b * (typeof c === 'object' ? c.W : c) + a;
}

/** inBounds(world, tx, ty) or inBounds(tx, ty, W, H). */
export function inBounds(a, b, c, d) {
  if (typeof a === 'object') return b >= 0 && c >= 0 && b < a.W && c < a.H;
  return a >= 0 && b >= 0 && a < c && b < (d ?? c);
}

export function mulberry32(seed) {
  let s = seed >>> 0;
  return function rng() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dist(ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

export function buildingAt(world, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= world.W || ty >= world.H) return null;
  const id = world.occ[ty * world.W + tx];
  return id ? world.buildings.get(id) ?? null : null;
}

export function emit(world, type, data) {
  world.events.push({ type, ...data });
}
