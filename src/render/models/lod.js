// Second, light level of detail for every sculpt: the same anatomy rebuilt with three-sided limbs and a
// coarser body, stored after the full mesh in one geometry. geometry.userData.ranges = [[start,count] x2].
import * as THREE from 'three';
import { Sculpt } from '../sdf.js';

const full = Sculpt.prototype.build;

function buildBoth(opts = {}) {
  const hi = full.call(this, opts);
  const light = new Sculpt();
  light.prims = this.prims;
  light.paint = this.paint;
  light.tubes = this.tubes.map(({ ctrl, radii, o }) => {
    const seg = o.seg || Math.max(3, (ctrl.length - 1) * 3);
    return { ctrl, radii, o: { ...o, sides: 3, seg: Math.max(2, Math.round(seg * 0.4)), rib: 0, knuckle: 0 } };
  });
  const lo = full.call(light, { ...opts, tris: Math.round((opts.tris || hi.index.count / 3) * 0.22), res: 30 });
  return join(hi, lo);
}

function join(a, b) {
  const g = new THREE.BufferGeometry();
  const nv = a.attributes.position.count;
  for (const name of Object.keys(a.attributes)) {
    const x = a.attributes[name], y = b.attributes[name];
    const data = new x.array.constructor(x.array.length + y.array.length);
    data.set(x.array); data.set(y.array, x.array.length);
    g.setAttribute(name, new THREE.BufferAttribute(data, x.itemSize, x.normalized));
  }
  const na = a.index.count, nb = b.index.count;
  const index = new Uint32Array(na + nb);
  index.set(a.index.array);
  for (let i = 0; i < nb; i++) index[na + i] = b.index.array[i] + nv;
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.userData.ranges = [[0, na], [na, nb]];
  g.userData.nHi = nv;
  g.setDrawRange(0, na);
  return g;
}

/** run a model builder with every sculpt inside it producing both levels */
export function withLod(make) {
  const before = Sculpt.prototype.build;
  Sculpt.prototype.build = buildBoth;
  try { return make(); } finally { Sculpt.prototype.build = before; }
}
