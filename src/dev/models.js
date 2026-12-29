// Dev lineup: /dev-models.html?set=units|organs|organs2|props|one&kind=x
import * as THREE from 'three';
import { getUnitModel, getBuildingModel, getPropModel, getPortrait, UNIT_KINDS, BUILDING_KINDS, PROP_KINDS } from '../render/models.js';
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
  const model = type === 'unit' ? getUnitModel(kind) : getBuildingModel(kind);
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
if (set === 'units') {
  grid(['skitter', 'quill', 'ravager', 'bombard', 'stinger', 'weaver'], 3, 2.1, 2.2, 'unit');
  dist = 13;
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
  if (set !== 'portraits') renderer.render(scene, camera);
  if (++frames === 4) window.__ready = { buildMs, timings };
});
