// Tiling close-range anatomy for the creep hide, generated once.
// lobes: RG normal, B dome height, A per-cell tone. marks: RG normal, B scar fibre, A blister (dome >0.5, rim ~0.25).
import * as THREE from 'three';
import { fbm, worley } from './noiseTex.js';

const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function pack(n, height, k, b, a) {
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    const dx = (height[y * n + ((x + 1) % n)] - height[y * n + ((x + n - 1) % n)]) * k;
    const dy = (height[((y + 1) % n) * n + x] - height[((y + n - 1) % n) * n + x]) * k;
    const l = Math.hypot(dx, dy, 1);
    data.set([(-dx / l * 0.5 + 0.5) * 255, (-dy / l * 0.5 + 0.5) * 255, b[i] * 255, a[i] * 255], i * 4);
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

let cache = null;
export function getAnatomyTextures() {
  if (cache) return cache;
  const n = 512, N = n * n;
  const hl = new Float32Array(N), dome = new Float32Array(N), tone = new Float32Array(N);
  const hm = new Float32Array(N), scar = new Float32Array(N), blister = new Float32Array(N);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, u = x / n, v = y / n;
    const wu = u + (fbm(u, v, 8, 3, 201) - 0.5) * 0.07, wv = v + (fbm(u, v, 8, 3, 202) - 0.5) * 0.07;
    let w = worley(wu, wv, 17, 210);
    const edge = w[1] - w[0];
    const r = w[0] / (0.5 + 0.3 * w[2]);
    dome[i] = sstep(0.0, 0.35, edge) * Math.sqrt(Math.max(0, 1 - r * r * 0.8));
    tone[i] = w[2];
    const pore = fbm(u, v, 64, 2, 220);
    hl[i] = dome[i] + pore * 0.16;
    // scar tissue: wandering taut fibres
    const s = Math.sin(Math.PI * (v * 30 + u * 9 + (fbm(u, v, 4, 2, 230) - 0.5) * 3.5 + (fbm(u, v, 24, 2, 232) - 0.5) * 1.2));
    scar[i] = Math.pow(Math.abs(s), 0.6) * sstep(0.3, 0.65, fbm(u, v, 11, 3, 231));
    // blisters: round, taut, a sunken rim around each
    w = worley(wu, wv, 11, 240);
    let bh = 0, mark = 0;
    if (w[2] > 0.4) {
      const R = 0.2 + (w[2] - 0.4) * 0.45;
      if (w[0] < R) { bh = Math.sqrt(1 - (w[0] / R) ** 2); mark = 0.55 + 0.45 * bh; }
      else if (w[0] < R * 1.35) { bh = -0.18 * Math.sin((w[0] - R) / (R * 0.35) * Math.PI); mark = 0.25; }
    }
    blister[i] = mark;
    hm[i] = bh * 1.4 + scar[i] * 0.3;
  }
  cache = { lobes: pack(n, hl, 4.6, dome, tone), marks: pack(n, hm, 4.0, scar, blister) };
  return cache;
}
