// Lazy, memoised model registry plus portrait renderer.
import * as THREE from 'three';
import { UNIT_BUILDERS } from './models/units.js';
import { ORGAN_BUILDERS, veinGeometries } from './models/organs.js';
import { PROP_BUILDERS } from './models/props.js';
import { withLod } from './models/lod.js';
import { sacGeometry, plugGeometry, dressVein, lumpGeometry } from './models/extras.js';
import { createCreatureMaterial, instanced, flush } from './models/material.js';

// drawn size multiplier over the sculpt, and shader gait [stride, lift, lunge, flap]
export const UNIT_LOOK = {
  skitter: { scale: 0.95, neck: 0.16, gait: [0.211, 0.165, 0.267, 0.0] },
  quill: { scale: 1.0, neck: 0.16, gait: [0.195, 0.134, -0.13, 0.0] },
  ravager: { scale: 0.95, neck: 0.44, gait: [0.211, 0.165, 0.3, 0.0] },
  bombard: { scale: 1.0, neck: 0.3, gait: [0.146, 0.105, -0.2, 0.0] },
  stinger: { scale: 0.95, neck: 0.16, gait: [0.0, 0.0, 0.233, 0.2], fly: true },
  weaver: { scale: 0.95, neck: 0.14, gait: [0.26, 0.179, 0.1, 0.0] },
  behemoth: { scale: 1.0, neck: 0.72, gait: [0.39, 0.299, 0.5, 0.0] },
  mindreaver: { scale: 1.0, neck: 0.1, gait: [0.163, 0.15, 0.367, 0.0] },
  cantor: { scale: 0.95, neck: 0.12, gait: [0.195, 0.149, -0.09, 0.0] },
  sower: { scale: 0.95, neck: 0.4, gait: [0.146, 0.09, 0.14, 0.0] },
  sower_rooted: { scale: 0.95, neck: 9, gait: [0.0, 0.0, 0.0, 0.0] },
  hollow: { scale: 1.0, neck: 0.28, gait: [0.26, 0.17, 0.3, 0.0] },
  stitcher: { scale: 1.0, neck: 0.4, gait: [0.23, 0.165, 0.32, 0.0] },
  changeling: { scale: 1.0, neck: 0.4, gait: [0.23, 0.165, 0.32, 0.0] },
  prowler: { scale: 0.95, neck: 0.3, gait: [0.227, 0.165, 0.267, 0.0] },
  spitjaw: { scale: 0.95, neck: 0.3, gait: [0.227, 0.165, -0.12, 0.0] },
  alpha: { scale: 0.92, neck: 0.64, gait: [0.357, 0.269, 0.5, 0.0] },
};
export const UNIT_KINDS = Object.keys(UNIT_BUILDERS);
export const BUILDING_KINDS = Object.keys(ORGAN_BUILDERS);
export const PROP_KINDS = Object.keys(PROP_BUILDERS);

const cache = new Map();
const memo = (key, make) => {
  let v = cache.get(key);
  if (!v) cache.set(key, v = make());
  return v;
};

export function getUnitModel(kind) {
  return memo('u:' + kind, () => {
    const geometry = withLod(UNIT_BUILDERS[kind] || UNIT_BUILDERS.skitter);
    const look = UNIT_LOOK[kind] || UNIT_LOOK.skitter;
    geometry.computeBoundingBox();
    return { kind, geometry, scale: look.scale, neck: look.neck, gait: look.gait, fly: !!look.fly, height: geometry.boundingBox.max.y * look.scale };
  });
}

export function getBuildingModel(kind) {
  return memo('b:' + kind, () => {
    const m = withLod(ORGAN_BUILDERS[kind === 'lesser' ? 'heart' : kind] || ORGAN_BUILDERS.polyp);
    if (kind === 'lesser') m.geometry.scale(0.62, 0.62, 0.62);
    m.geometry.computeBoundingBox();
    return { kind, ...m, height: Math.max(m.geometry.boundingBox.max.y, m.head ? (m.headY + 0.8) : 0) };
  });
}

export const getVeinGeometries = () => memo('veins', () => {
  const v = withLod(veinGeometries);
  for (const shape of ['straight', 'corner', 'stub']) dressVein(v[shape], shape);
  v.plug = withLod(plugGeometry);
  return v;
});
export const getSacGeometry = () => memo('sac', sacGeometry);
export const getLumpGeometry = () => memo('lump', lumpGeometry);

let propMaterial;
/** returns a BufferGeometry that also exposes .geometry and .material for convenience */
export function getPropModel(type) {
  return memo('p:' + type, () => {
    const g = (PROP_BUILDERS[type] || PROP_BUILDERS.boulder)();
    propMaterial ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
    g.geometry = g;
    g.material = propMaterial;
    return g;
  });
}

/** builds every model, yielding to the event loop between them */
export async function prewarm(onProgress) {
  const jobs = [
    ...UNIT_KINDS.map(k => () => getUnitModel(k)),
    ...BUILDING_KINDS.map(k => () => getBuildingModel(k)),
    ...PROP_KINDS.map(k => () => getPropModel(k)),
    () => getVeinGeometries(),
  ];
  let last = performance.now();
  for (let i = 0; i < jobs.length; i++) {
    jobs[i]();
    if (performance.now() - last > 30 || i === jobs.length - 1) {
      onProgress?.((i + 1) / jobs.length);
      await new Promise(r => setTimeout(r, 0));
      last = performance.now();
    }
  }
}

// ---------- portraits ----------
let studio = null;
const portraits = new Map();
const PORTRAIT_TEAM = new THREE.Color('#c23b2e');

function makeStudio() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(160, 160);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xcfd8ff, 0x4a3020, 1.1));
  const key = new THREE.DirectionalLight(0xffdfb0, 3.4); key.position.set(3, 4, 2); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9ab4ff, 2.4); rim.position.set(-3, 2, -3); scene.add(rim);
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 100);
  return { renderer, scene, camera };
}

export function getPortrait(kind) {
  if (portraits.has(kind)) return portraits.get(kind);
  studio ||= makeStudio();
  const { renderer, scene, camera } = studio;
  renderer.setSize(160, 160);
  const isUnit = !!UNIT_BUILDERS[kind];
  const model = isUnit ? getUnitModel(kind) : getBuildingModel(kind);
  const { material, depth } = createCreatureMaterial({ organ: !isUnit, gait: isUnit ? model.gait : undefined, neck: model.neck });
  const group = new THREE.Group();
  const bounds = new THREE.Box3();
  for (const [geo, y] of [[model.geometry, 0], [model.head, model.headY]]) {
    if (!geo) continue;
    const mesh = instanced(geo, material, depth, 1);
    mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, y || 0, 0));
    const t = mesh.geometry.attributes.iTeam;
    t.setXYZ(0, PORTRAIT_TEAM.r, PORTRAIT_TEAM.g, PORTRAIT_TEAM.b);
    flush(mesh, 1);
    group.add(mesh);
    geo.computeBoundingBox();
    bounds.union(geo.boundingBox.clone().translate(new THREE.Vector3(0, y || 0, 0)));
  }
  scene.add(group);
  const sphere = bounds.getBoundingSphere(new THREE.Sphere());
  const dist = sphere.radius / Math.sin(THREE.MathUtils.degToRad(12)) * (isUnit ? 0.86 : 0.7);
  camera.position.copy(sphere.center).add(new THREE.Vector3(0.72, 0.56, 0.62).normalize().multiplyScalar(dist));
  camera.lookAt(sphere.center);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  scene.remove(group);
  group.children.forEach(m => m.geometry.dispose());
  material.dispose(); depth.dispose();
  portraits.set(kind, url);
  return url;
}

// ---------- pieces for card art (see geneart.js) ----------
export const studioRenderer = () => (studio ||= makeStudio());

/** One model, centred and scaled to `size` units of radius, ready for a scene. A trailing * asks for a prop. */
export function modelGroup(kind, { color = '#c23b2e', size = 1, yaw = 0, phase = 0 } = {}) {
  const turn = new THREE.Group(), group = new THREE.Group();
  const bounds = new THREE.Box3(), parts = [];
  const prop = kind.endsWith('*');
  if (prop) {
    const g = getPropModel(kind.slice(0, -1));
    parts.push([new THREE.Mesh(g.clone(), g.material.clone()), g, 0]);
  } else {
    const isUnit = !!UNIT_BUILDERS[kind], model = isUnit ? getUnitModel(kind) : getBuildingModel(kind);
    const { material, depth } = createCreatureMaterial({ organ: !isUnit, gait: isUnit ? model.gait : undefined, neck: model.neck, time: { value: phase * 9 } });
    const c = new THREE.Color(color);
    for (const [geo, y] of [[model.geometry, 0], [model.head, model.headY]]) {
      if (!geo) continue;
      const mesh = instanced(geo, material, depth, 1);
      mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, y || 0, 0));
      const a = mesh.geometry.attributes;
      a.iTeam.setXYZ(0, c.r, c.g, c.b);
      a.iState.setXYZW(0, phase, 0, 0, 0);
      a.iPose.setXYZW(0, 0, 0, 0, phase);
      flush(mesh, 1);
      parts.push([mesh, geo, y || 0]);
    }
  }
  for (const [mesh, geo, y] of parts) {
    geo.computeBoundingBox();
    bounds.union(geo.boundingBox.clone().translate(new THREE.Vector3(0, y, 0)));
    group.add(mesh);
  }
  const ball = bounds.getBoundingSphere(new THREE.Sphere()), k = size / ball.radius;
  group.position.copy(ball.center).multiplyScalar(-k);
  group.scale.setScalar(k);
  // models face +x: turn them three quarters toward the eye, seen a little from above
  turn.add(group);
  turn.rotation.set(0.38, -0.85 + yaw, 0, 'XYZ');
  const out = new THREE.Group();
  out.add(turn);
  return out;
}
