// Hazard and boss set pieces: ground telegraphs, the worm, eruptions, tide, spores, bone wind, carrion,
// heartsblood tendrils. Reads the world, never mutates it. Particles come from the battle fx kit.
import * as THREE from 'three';
import { Sculpt, MAT } from '../sdf.js';
import { F } from './atlas.js';
import { HAZARDS } from '../../config/hazards.js';

const R = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;
const SAND = [0.46, 0.32, 0.17];

// shared ground-telegraph shader: uv.x = along / radius01, uv.y = across (-1..1) / angle
const VERT = /* glsl */`
varying vec2 vUv; varying vec3 vPos;
void main(){ vUv = uv; vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const NOISE = /* glsl */`
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }`;
const FURROW = /* glsl */`
uniform float uTime, uProg, uAlpha; varying vec2 vUv; varying vec3 vPos; ${NOISE}
void main(){
  float across = abs(vUv.y + (n(vPos.xz * 0.9) - 0.5) * 0.35);
  float shown = 1.0 - smoothstep(uProg - 0.02, uProg, vUv.x);
  float trench = 1.0 - smoothstep(0.1, 0.62, across);
  float crack = smoothstep(0.62, 0.8, n(vPos.xz * 2.6)) * (1.0 - smoothstep(0.5, 0.95, across));
  float edge = smoothstep(0.12, 0.0, abs(across - 0.82));
  float chev = smoothstep(0.75, 1.0, fract(vUv.x * 40.0 + abs(vUv.y) * 0.9 - uTime * 2.2)) * (1.0 - smoothstep(0.6, 0.85, across));
  float pulse = 0.65 + 0.35 * sin(uTime * 7.0);
  edge *= 0.45 + 0.55 * smoothstep(0.3, 0.7, n(vPos.xz * 3.1));
  vec3 col = mix(vec3(0.07,0.032,0.016), vec3(0.85,0.22,0.05) * (0.7 + 0.45 * pulse), max(edge, chev * 0.55));
  float a = max(max(trench * 0.8, crack * 0.85), max(edge * 0.8, chev * 0.45)) * shown * uAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, a);
}`;
const RING = /* glsl */`
uniform float uTime, uProg, uAlpha; uniform vec3 uColor; varying vec2 vUv; varying vec3 vPos; ${NOISE}
void main(){
  float r = vUv.x, pulse = 0.7 + 0.3 * sin(uTime * 8.0);
  float rim = smoothstep(0.07, 0.0, abs(r - 0.93));
  float fill = (1.0 - smoothstep(uProg - 0.04, uProg, r)) * (0.22 + 0.2 * n(vPos.xz * 2.0 + uTime * 0.4));
  float crack = smoothstep(0.68, 0.78, n(vPos.xz * 2.4)) * step(r, uProg) * 0.7;
  float tick = step(0.6, fract(vUv.y * 24.0 + uTime * 0.6)) * smoothstep(0.05, 0.0, abs(r - 0.8));
  float a = max(max(rim, tick), max(fill, crack)) * uAlpha * (1.0 - step(0.99, r));
  if (a < 0.01) discard;
  gl_FragColor = vec4(uColor * (rim + tick + crack > 0.05 ? 0.62 * pulse : 0.28), a);
}`;
// The First Hunger's warnings: the ground bulges and splits with dark blood, inside one thin rim.
const HEAVE = /* glsl */`
float heave(vec2 p){ return max(0.0, n(p * 0.55) * 0.7 + n(p * 1.3) * 0.3 - 0.42) * 1.9; }`;
const FISSURE_VERT = /* glsl */`
uniform float uProg, uAlpha; varying vec2 vUv; varying vec3 vPos; ${NOISE} ${HEAVE}
void main(){
  vUv = uv; vPos = position; vec3 p = position;
  p.y += heave(position.xz) * uProg * uAlpha * (1.0 - smoothstep(0.7, 0.98, uv.x)) * 0.65;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const FISSURE = /* glsl */`
uniform float uTime, uProg, uAlpha; varying vec2 vUv; varying vec3 vPos; ${NOISE} ${HEAVE}
// distance to the nearest border between jittered cells: jagged, branching cracks
float cracks(vec2 p){
  vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), o = vec2(h(i + g), h(i + g + 17.3));
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return d2 - d1;
}
void main(){
  float r = vUv.x;
  vec2 p = vPos.xz + (vec2(n(vPos.xz * 1.7), n(vPos.xz * 1.7 + 31.0)) - 0.5) * 0.9;
  float reach = 1.0 - smoothstep(uProg * 1.05 - 0.15, uProg * 1.05, r + (n(p * 0.8) - 0.5) * 0.25);
  float c = cracks(p * 0.62);
  float crack = (1.0 - smoothstep(0.02, 0.09 + 0.07 * (1.0 - r), c)) * reach;
  float core = (1.0 - smoothstep(0.0, 0.035, c)) * reach;
  float inside = 1.0 - step(0.985, r);
  // lit on one side and shadowed on the other, so the mounds read as swelling ground
  float slope = (heave(vPos.xz + vec2(0.35, 0.2)) - heave(vPos.xz - vec2(0.35, 0.2))) * reach;
  float pulse = 0.55 + 0.45 * sin(uTime * 7.0 - r * 9.0);
  // a torn, upheaved lip rather than a drawn circle
  float edge = r - 0.95 + (n(vPos.xz * 1.1) - 0.5) * 0.05 + (n(vPos.xz * 3.7) - 0.5) * 0.02;
  float rim = smoothstep(0.02, 0.004, abs(edge - 0.008)) * (0.45 + 0.55 * smoothstep(0.3, 0.6, n(vPos.xz * 2.2 + 9.0)));
  float lip = smoothstep(0.075, 0.01, abs(edge + 0.025));
  vec3 col = vec3(0.035, 0.004, 0.003);
  float a = (0.18 + 0.1 * r) * min(1.0, uProg * 2.0);
  col = mix(col, slope > 0.0 ? vec3(0.11, 0.035, 0.022) : vec3(0.006, 0.0, 0.0), clamp(abs(slope) * 1.4, 0.0, 0.8));
  a = max(a, clamp(abs(slope) * 0.9, 0.0, 0.45));
  col = mix(col, vec3(0.075, 0.003, 0.002), crack); a = max(a, crack * 0.92);
  col = mix(col, vec3(0.3, 0.012, 0.006) * (0.45 + 0.75 * pulse), core); a = max(a, core * 0.9);
  col = mix(col, mix(vec3(0.014, 0.004, 0.002), vec3(0.13, 0.065, 0.035), step(0.55, n(vPos.xz * 4.5))), lip * 0.95); a = max(a * inside, lip * 0.9);
  col = mix(col, vec3(0.55, 0.075, 0.035) * (0.8 + 0.2 * pulse), rim); a = max(a, rim * 0.95);
  a *= uAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, a);
}`;
const TIDE = /* glsl */`
uniform float uTime, uProg, uAlpha; varying vec2 vUv; varying vec3 vPos; ${NOISE}
void main(){
  vec2 flow = vPos.xz + vec2(n(vPos.xz * 0.55 + uTime * 0.3), n(vPos.xz * 0.55 - uTime * 0.27)) * 2.2;
  float wet = vUv.x + (n(flow * 0.9) - 0.5) * 0.45;
  float front = 1.0 - uProg;
  float body = smoothstep(front, front + 0.3, wet) * smoothstep(0.02, 0.12, vUv.x);
  float swirl = n(flow * 1.6 + uTime * 0.5);
  float glint = smoothstep(0.75, 0.95, n(vPos.xz * 7.0 + uTime * vec2(0.6, -0.4)));
  float foam = smoothstep(0.08, 0.0, abs(wet - front - 0.12)) * smoothstep(0.35, 0.75, n(flow * 3.0 + uTime)) * step(0.02, vUv.x);
  vec3 col = mix(vec3(0.045,0.004,0.008), vec3(0.13,0.012,0.014), swirl);
  col += vec3(0.035,0.011,0.01) * glint;
  col = mix(col, vec3(0.2,0.065,0.055), foam * step(0.45, n(vPos.xz * 8.0 - uTime)));
  float a = max(body * (0.8 + 0.1 * swirl), foam * 0.45) * uAlpha * step(0.01, vUv.x);
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, a);
}`;

function telegraph(fragment, color, vertex = VERT) {
  return new THREE.ShaderMaterial({
    vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    uniforms: { uTime: { value: 0 }, uProg: { value: 0 }, uAlpha: { value: 1 }, uColor: { value: new THREE.Color(...(color || [1, 0.3, 0.05])) } },
  });
}

/** A (nu x nv) strip of vertices; `at(u, v)` returns [x, z, uvx, uvy]. */
function grid(nu, nv, at, height) {
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3), uv = new Float32Array((nu + 1) * (nv + 1) * 2), ind = [];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const fill = () => {
    let k = 0;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++, k++) {
      const [x, z, a, b] = at(i / nu, j / nv);
      pos[k * 3] = x; pos[k * 3 + 1] = height(x, z) + 0.1; pos[k * 3 + 2] = z;
      uv[k * 2] = a; uv[k * 2 + 1] = b;
    }
    geo.attributes.position.needsUpdate = true;
  };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * (nv + 1) + j, b = a + nv + 1;
    ind.push(a, a + 1, b, b, a + 1, b + 1);
  }
  geo.setIndex(ind);
  fill();
  return { geo, fill };
}

// ---------- sculpted bodies ----------
function wormSegment() {
  const s = new Sculpt();
  s.ell([0, 0, 0], [0.75, 1.15, 1.15], { mat: MAT.pale });
  s.ell([0.1, 0.12, 0], [0.34, 1.24, 1.24], { mat: MAT.sandD, k: 0.05 });
  s.ell([-0.34, 0, 0], [0.16, 1.2, 1.2], { mat: MAT.rim, k: 0.03 });
  for (let i = 0; i < 9; i++) {
    const a = -1.5 + (i / 8) * 3.0, y = Math.cos(a), z = Math.sin(a);
    s.tube([[0.1, y * 1.1, z * 1.1], [-0.25, y * 1.45, z * 1.45], [-0.65, y * 1.55, z * 1.55]], [0.17, 0.09, 0.005], { mat: MAT.boneD, mat2: MAT.bone, from: 0.4, sides: 5, seg: 4 });
  }
  return s.build({ tris: 2400, rough: 0.3 });
}

function wormHead() {
  const s = new Sculpt();
  s.ell([-0.2, 0, 0], [1.35, 1.3, 1.3], { mat: MAT.pale });
  s.ell([0.55, 0, 0], [0.45, 1.4, 1.4], { mat: MAT.sandD, k: 0.12 });
  s.ell([1.2, 0, 0], [0.9, 0.98, 0.98], { mat: MAT.raw, sub: true, k: 0.1 });
  s.ell([0.25, 0, 0], [0.3, 0.8, 0.8], { mat: MAT.black, k: 0.05 });
  for (const [n, rad, len, x] of [[14, 1.02, 0.75, 0.85], [10, 0.68, 0.45, 0.6]]) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, y = Math.cos(a) * rad, z = Math.sin(a) * rad;
      s.tube([[x, y, z], [x + len * 0.7, y * 0.86, z * 0.86], [x + len * 0.85, y * 0.55, z * 0.55]], [0.13, 0.07, 0.004], { mat: MAT.boneD, mat2: MAT.tooth, from: 0.3, sides: 5, seg: 5 });
    }
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.78, y = Math.cos(a), z = Math.sin(a);
    s.tube([[0.4, y * 1.3, z * 1.3], [1.35, y * 1.75, z * 1.75], [2.15, y * 1.2, z * 1.2]], [0.36, 0.22, 0.01], { mat: MAT.chitin, mat2: MAT.bone, from: 0.55, sides: 7, seg: 8 });
  }
  return s.build({ tris: 6000, rough: 0.25 });
}

function carrion() {
  const s = new Sculpt();
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, r = 0.14 * Math.sqrt(i) * 1.6;
    s.ell([Math.cos(a) * r, 0.09, Math.sin(a) * r], [0.3 - i * 0.015, 0.15, 0.24], { mat: i % 3 ? MAT.raw : MAT.flesh, k: 0.08, rot: [0, a, 0] });
  }
  for (const z of [1, -1]) for (let i = 0; i < 3; i++) {
    s.tube([[-0.3 + i * 0.3, 0.05, 0.1 * z], [-0.25 + i * 0.3, 0.55, 0.45 * z], [-0.1 + i * 0.3, 0.7, 0.12 * z]], [0.055, 0.04, 0.005], { mat: MAT.boneD, mat2: MAT.bone, from: 0.4, sides: 5, seg: 6 });
  }
  return s.build({ tris: 1600, rough: 0.2 });
}

function tendril() {
  const s = new Sculpt();
  s.ell([0, 0.1, 0], [0.75, 0.3, 0.75], { mat: MAT.raw });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4, c = Math.cos(a), z = Math.sin(a), h = i ? 2 + (i % 2) * 0.5 : 3.3;
    const w = i ? 0.5 : 0.12;
    s.tube([[c * 0.3, 0, z * 0.3], [c * (w + 0.35), h * 0.45, z * (w + 0.35)], [c * w * 0.3, h * 0.8, z * w * 0.3], [c * (w + 0.5), h, z * (w + 0.5)]], [0.26, 0.17, 0.11, 0.01],
      { mat: MAT.raw, mat2: MAT.bone, from: 0.82, sides: 7, seg: 14, rib: 0.18 });
  }
  return s.build({ tris: 2600, rough: 0.25 });
}

export function createHazardFx(ctx, kit) {
  const scene = ctx.scene, { P, fx, emitters, ground, decal, shake } = kit;
  const root = new THREE.Group();
  root.name = 'fx-hazards';
  scene.add(root);
  const flesh = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.02 });
  const geos = {};
  const geo = (key, make) => (geos[key] ??= make());
  let time = 0, acc = 0;
  let marks = [];          // telegraphs: {mesh, t, fill, hold, fade, follow?}
  let worm = null, tide = null, clouds = null, wind = null;
  const heaps = new Map(), tendrils = new Map();
  const spawn = (o) => P.spawn({ ground: ground(o.x, o.z), soft: 0, fadeIn: 0.1, ...o });
  const puff = (x, z, col, size, o = {}) => spawn({
    x, z, y: ground(x, z) + R(0.1, 0.8), frame: F.DUST + (Math.random() * F.DUST_N | 0), soft: 1, s0: size * 0.4, s1: size,
    life: R(1.4, 3), a: 0.55, rot: R(0, TAU), vrot: R(-0.3, 0.3), drag: 1.6, hold: 0.3, ...fx.rgb(col), ...o,
  });

  function addMesh(g, mat, order = 6) {
    const mesh = new THREE.Mesh(g, mat);
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    root.add(mesh);
    return mesh;
  }
  function drop(mesh, ownGeo = true) {
    root.remove(mesh);
    if (ownGeo) { mesh.geometry.dispose(); mesh.material.dispose(); }
  }

  function disc(x, z, r, color, fill, hold = 0) {
    const at = { x, z };
    const g = grid(10, 48, (u, v) => {
      const a = v * TAU;
      return [at.x + Math.cos(a) * r * u, at.z + Math.sin(a) * r * u, u, v];
    }, ground);
    const mark = { mesh: addMesh(g.geo, telegraph(RING, color)), t: 0, fill, hold, fade: 0.8, at, refill: g.fill };
    marks.push(mark);
    return mark;
  }

  function fissure(x, z, r, fill, hold) {
    const g = grid(Math.max(10, Math.ceil(r * 4)), Math.max(48, Math.ceil(r * 14)), (u, v) => [x + Math.cos(v * TAU) * r * u, z + Math.sin(v * TAU) * r * u, u, v], ground);
    marks.push({ mesh: addMesh(g.geo, telegraph(FISSURE, null, FISSURE_VERT)), t: 0, fill, hold, fade: 1.4 });
    // the lip spits grit and dust all the way round
    emitters.add(x, z, fill, 6 + r * 5, () => {
      const a = R(0, TAU), px = x + Math.cos(a) * r * 0.96, pz = z + Math.sin(a) * r * 0.96, y = ground(px, pz);
      puff(px, pz, [0.3, 0.19, 0.11], R(0.7, 1.4), { vy: R(0.3, 1), a: 0.5, life: R(0.8, 1.6), fadeIn: 0.1 });
      fx.chunks(px, y + 0.1, pz, 1, 2.4, 0x3a2418, 0.11, { life: 1.6 });
    });
  }

  function furrow(line, halfWidth, fill, hold) {
    const { x0, y0, x1, y1 } = line, len = Math.hypot(x1 - x0, y1 - y0), px = -(y1 - y0) / len, pz = (x1 - x0) / len;
    const w = halfWidth * 1.35;
    const g = grid(Math.ceil(len * 2), 6, (u, v) => {
      const side = v * 2 - 1;
      return [x0 + (x1 - x0) * u + px * w * side, y0 + (y1 - y0) * u + pz * w * side, u, side];
    }, ground);
    const mark = { mesh: addMesh(g.geo, telegraph(FURROW)), t: 0, fill: fill * 0.6, hold, fade: 2.5, line };
    marks.push(mark);
    return mark;
  }

  // ---------- worm ----------
  function startWorm(e) {
    const { x0, y0, x1, y1 } = e.line, len = Math.hypot(x1 - x0, y1 - y0);
    const segs = [];
    const head = addMesh(geo('head', wormHead), flesh, 0);
    head.castShadow = head.receiveShadow = true;
    segs.push({ mesh: head, back: 0, size: 1.15 });
    for (let i = 1; i < 30; i++) {
      const mesh = addMesh(geo('seg', wormSegment), flesh, 0);
      mesh.castShadow = mesh.receiveShadow = true;
      segs.push({ mesh, back: 1.2 + i * 0.7, size: i < 18 ? 1.08 - i * 0.005 : 0.99 - (i - 18) * 0.07 });
    }
    worm = { line: e.line, len, dur: e.dur, t: 0, segs, acc: 0 };
    for (const s of segs) s.mesh.visible = false;
  }

  const hump = (w, d) => {
    let y = -3.4;
    for (const b of HAZARDS.worm.breaches) {
      const q = (d - b * w.len) / 10;
      if (Math.abs(q) < 1) y = Math.max(y, -3.4 + 7.6 * (1 - q * q));
    }
    return y;
  };
  const AXIS = new THREE.Vector3(1, 0, 0), dir = new THREE.Vector3(), roll = new THREE.Quaternion();

  function stepWorm(dt) {
    const w = worm;
    w.t += dt;
    const { x0, y0, x1, y1 } = w.line, ux = (x1 - x0) / w.len, uz = (y1 - y0) / w.len;
    const headD = (w.t / w.dur) * w.len;
    let alive = false;
    for (const s of w.segs) {
      const d = headD - s.back;
      if (d < w.len + 2) alive = true;
      const y = hump(w, d);
      s.mesh.visible = d > 0 && d < w.len && y > -s.size * 1.4;
      if (!s.mesh.visible) continue;
      const x = x0 + ux * d, z = y0 + uz * d, slope = (hump(w, d + 0.5) - hump(w, d - 0.5));
      s.mesh.position.set(x, ground(x, z) + y, z);
      s.mesh.quaternion.setFromUnitVectors(AXIS, dir.set(ux, Math.max(-1.3, Math.min(1.3, slope)), uz).normalize());
      s.mesh.quaternion.multiply(roll.setFromAxisAngle(AXIS, Math.sin(s.back * 0.7 - w.t * 5) * 0.09));
      s.mesh.scale.setScalar(s.size * (1 + Math.sin(s.back * 2.1 - w.t * 9) * 0.035));
      // sand pours off the flanks and erupts where the body cuts the surface
      if (Math.abs(y) < 1.5 && Math.random() < dt * 22) {
        const sx = x + R(-1.4, 1.4), sz = z + R(-1.4, 1.4);
        puff(sx, sz, SAND, R(1.6, 3.4), { vy: R(1, 4), vx: R(-2, 2), vz: R(-2, 2), grav: 1.5 });
        fx.chunks(sx, ground(sx, sz), sz, 2, R(3, 6), 0x8a6a42, 0.13, { life: 3 });
      } else if (y > 0.5 && Math.random() < dt * 7) {
        spawn({ x: x + R(-1, 1), y: ground(x, z) + y, z: z + R(-1, 1), frame: F.DUST, soft: 1, vy: -1, grav: 7, s0: 0.3, s1: 0.9, life: 1, a: 0.5, ...fx.rgb(SAND) });
      }
    }
    // the wake: ground heaving along the buried part of the path
    w.acc += dt * 60;
    while (w.acc >= 1) {
      w.acc--;
      const d = headD - R(0, 5);
      if (d < 0 || d > w.len) continue;
      const x = x0 + ux * d + R(-1, 1), z = y0 + uz * d + R(-1, 1);
      puff(x, z, SAND, R(0.9, 2), { vy: R(0.5, 2) });
      if (Math.random() < 0.2) { decal('crack', x, z, R(0.8, 1.5)); shake(0.12, x, z); }
    }
    if (!alive) { for (const s of w.segs) drop(s.mesh, false); worm = null; }
  }

  function breach({ x, y: z, r }) {
    fx.blast(x, z, r, { smoke: [0.3, 0.2, 0.1], smoke1: [0.5, 0.36, 0.2], dust: SAND, fireAmt: 0, flashCol: [0.8, 0.55, 0.3], sparkCol: [1, 0.7, 0.4], dirt: 0x9a7448 });
    fx.dustSkirt(x, z, r * 1.6, SAND, 40);
    fx.chunks(x, ground(x, z), z, 45, 8, 0x8a6a42, 0.2, { life: 6 });
    decal('crack', x, z, r * 1.3);
    decal('blood', x, z, r * 0.5);
    shake(0.9, x, z);
  }

  // ---------- eruption ----------
  function erupt(c) {
    const { x, y: z, r } = c, g = ground(x, z);
    fx.blast(x, z, r, { flashCol: [3.5, 1.3, 0.3], fireAmt: 1.5, height: 0.6 });
    fx.column(x, z, r * 0.8, 3.5);
    fx.flash(x, g + 1.5, z, r * 2, [3, 1.1, 0.25], 1.4);
    decal('scorch', x, z, r * 1.15);
    decal('crack', x, z, r);
    shake(0.7, x, z);
    const ember = () => {
      const a = R(0, TAU), d = Math.sqrt(Math.random()) * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      spawn({ x: px, y: ground(px, pz) + 0.15, z: pz, vy: R(1, 3.5), vx: R(-0.4, 0.7), curl: 2, frame: F.DOT, s0: 0.06, s1: 0.015, life: R(0.8, 2.2), add: 1, lit: 0, ...fx.rgb([3, 1, 0.12]) });
      if (Math.random() < 0.3) spawn({ x: px, y: ground(px, pz) + 0.2, z: pz, vy: R(0.3, 0.9), frame: F.GLOW, s0: 0.5, s1: 0.2, life: R(0.3, 0.8), add: 1, lit: 0, a: 0.5, ...fx.rgb([1.6, 0.45, 0.05]) });
    };
    for (let i = 0; i < 60; i++) ember();
    emitters.add(x, z, 4.5, 45, ember);
  }

  // ---------- leech tide ----------
  function startTide(world, e) {
    const { W, H } = world, reach = HAZARDS.leech.reach;
    const wet = new Float32Array((W + 1) * (H + 1));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (world.map.tile[y * W + x] !== 2) continue;
      for (let j = -4; j <= 5; j++) for (let i = -4; i <= 5; i++) {
        const tx = x + i, ty = y + j;
        if (tx < 0 || ty < 0 || tx > W || ty > H) continue;
        const d = Math.hypot(tx - x - 0.5, ty - y - 0.5);
        const v = 1 - Math.max(0, d - 0.7) / reach;
        const k = tx * (H + 1) + ty;
        if (v > wet[k]) wet[k] = Math.min(1, v);
      }
    }
    // blood finds its level: it never climbs a cliff face
    const rock = (x, y) => x >= 0 && y >= 0 && x < W && y < H && world.map.tile[y * W + x] === 1;
    const dry = (x, y) => rock(x, y) || rock(x - 1, y) || rock(x, y - 1) || rock(x - 1, y - 1);
    const level = (x, z) => {
      let low = ground(x, z);
      for (const [i, j] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) low = Math.min(low, ground(x + i, z + j) + 0.3);
      return Math.min(ground(x, z), low);
    };
    const at = (x, y) => (dry(x, y) ? 0 : wet[x * (H + 1) + y]);
    // three cells a tile, matching the ground mesh, so nothing pokes through in shards
    const g = grid(W * 3, H * 3, (u, v) => {
      const x = u * W, y = v * H, i = Math.min(W - 1, x | 0), j = Math.min(H - 1, y | 0), a = x - i, b = y - j;
      return [x, y, (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b, 0];
    }, level);
    tide = { mesh: addMesh(g.geo, telegraph(TIDE), 5), t: 0, warn: e.warn, dur: e.dur, ending: -1, world };
  }

  function stepTide(dt) {
    const q = tide;
    q.t += dt;
    const u = q.mesh.material.uniforms;
    u.uTime.value = time;
    u.uProg.value = q.t < q.warn ? 0.22 * (q.t / q.warn) : Math.min(1, 0.22 + (q.t - q.warn) * 0.55);
    if (q.ending >= 0) q.ending += dt;
    u.uAlpha.value = q.ending < 0 ? 1 : Math.max(0, 1 - q.ending / 2);
    if (q.ending >= 2) { drop(q.mesh); tide = null; }
  }

  // ---------- spores ----------
  function stepClouds(world, dt) {
    const a = world.hazards?.active;
    if (a?.kind !== 'spores') { clouds = null; return; }
    const thick = a.phase === 'strike';
    for (let i = 0; i < a.clouds.length; i++) {
      const c = a.clouds[i], m = clouds.marks[i];
      if (m && thick) { m.at.x = c.x; m.at.z = c.y; m.refill(); }
    }
    clouds.acc += dt * (thick ? 26 : 6);
    while (clouds.acc >= 1) {
      clouds.acc--;
      for (const c of a.clouds) {
        const t = R(0, TAU), d = Math.sqrt(Math.random()) * c.r * 0.9, x = c.x + Math.cos(t) * d, z = c.y + Math.sin(t) * d;
        puff(x, z, Math.random() < 0.3 ? [0.5, 0.3, 0.42] : [0.42, 0.5, 0.2], R(2.2, 3.8), { vx: c.vx, vz: c.vy, vy: R(0.05, 0.4), a: thick ? 0.5 : 0.25, curl: 0.5, fadeIn: 0.25 });
        spawn({ x: x + R(-1, 1), y: ground(x, z) + R(0.2, 2), z: z + R(-1, 1), vx: c.vx, vz: c.vy, vy: R(-0.1, 0.3), curl: 1, frame: F.DOT, s0: 0.05, s1: 0.03, life: R(1, 2.5), add: 1, lit: 0, ...fx.rgb([1.2, 1.7, 0.5]) });
      }
    }
  }

  // ---------- bone wind ----------
  const look = new THREE.Vector3(), focus = new THREE.Vector3();
  function stepWind(dt) {
    const q = wind;
    q.t += dt;
    if (q.ending >= 0) q.ending += dt;
    const level = q.ending >= 0 ? Math.max(0, 1 - q.ending / 2.5) : q.t < q.warn ? 0.3 * q.t / q.warn : Math.min(1, 0.3 + (q.t - q.warn) * 0.6);
    const cam = ctx.camera;
    cam.getWorldDirection(look);
    focus.copy(cam.position).addScaledVector(look, look.y < -0.05 ? -cam.position.y / look.y : 25);
    const span = Math.min(40, focus.distanceTo(cam.position) * 0.6);
    q.acc += dt * 130 * level;
    while (q.acc >= 1) {
      q.acc--;
      const x = focus.x + R(-span, span) - 6, z = focus.z + R(-span, span) + 3, y = ground(x, z);
      const kind = Math.random();
      const v = { vx: R(9, 15), vz: R(-6, -3.5) };
      if (kind < 0.07) puff(x, z, [0.3, 0.23, 0.15], R(2.5, 4.5), { ...v, a: 0.11 * level, life: R(1.2, 2.2), drag: 0 });
      else if (kind < 0.7) spawn({ x, y: y + R(0.2, 3), z, ...v, frame: F.SPARK, s0: 0.05, s1: 0.04, stretch: 0.075, life: R(0.5, 1.1), a: 0.85, ...fx.rgb([0.55, 0.46, 0.33]) });
      else spawn({ x, y: y + R(0.1, 1.2), z, ...v, frame: F.WISP, soft: 1, s0: 0.5, s1: R(1.2, 2.6), rot: R(-0.2, 0.2), life: R(0.8, 1.6), a: 0.13 * level, ...fx.rgb([0.34, 0.27, 0.18]) });
    }
    // the dust swallows the sun
    const sun = ctx.engine?.sun;
    if (sun) { q.sun ??= sun.intensity; sun.intensity = q.sun * (1 - 0.5 * level); }
    const fog = scene.fog;
    if (fog) {
      q.fog ??= { near: fog.near, far: fog.far, density: fog.density };
      if (fog.isFogExp2) fog.density = q.fog.density * (1 + 0.6 * level);
      else { fog.near = q.fog.near * (1 - 0.15 * level); fog.far = q.fog.far * (1 - 0.1 * level); }
    }
    if (q.ending >= 2.5) endWind();
  }
  function endWind() {
    if (wind?.sun !== undefined && ctx.engine?.sun) ctx.engine.sun.intensity = wind.sun;
    const fog = scene.fog;
    if (fog && wind?.fog) { if (fog.isFogExp2) fog.density = wind.fog.density; else { fog.near = wind.fog.near; fog.far = wind.fog.far; } }
    wind = null;
  }

  // ---------- persistent bodies ----------
  function syncHeaps(world, dt) {
    const list = world.hazards?.heaps ?? [];
    for (const h of list) {
      let q = heaps.get(h);
      if (!q) {
        q = { mesh: addMesh(geo('carrion', carrion), flesh, 0), age: 0 };
        q.mesh.castShadow = q.mesh.receiveShadow = true;
        q.mesh.position.set(h.x, ground(h.x, h.y), h.y);
        q.mesh.rotation.y = R(0, TAU);
        heaps.set(h, q);
        decal('blood', h.x, h.y, 1.4);
      }
      q.age += dt;
      q.mesh.scale.setScalar(1.7 * Math.min(1, q.age * 3) * (0.45 + 0.55 * h.left / HAZARDS.worm.heapBiomass) * Math.min(1, h.t / 2));
      if (Math.random() < dt * 2) spawn({ x: h.x + R(-0.5, 0.5), y: ground(h.x, h.y) + 0.4, z: h.y + R(-0.5, 0.5), vy: R(0.3, 0.8), frame: F.WISP, soft: 1, s0: 0.2, s1: 0.8, life: 1.6, a: 0.25, ...fx.rgb([0.45, 0.14, 0.1]) });
    }
    for (const [h, q] of heaps) if (!list.includes(h)) { drop(q.mesh, false); heaps.delete(h); }
  }

  function syncTendrils(world, dt) {
    const list = world.boss?.tendrils ?? [];
    const live = new Set();
    for (const t of list) {
      if (!world.buildings.has(t.id)) continue;
      live.add(t.id);
      let q = tendrils.get(t.id);
      if (!q) {
        q = { mesh: addMesh(geo('tendril', tendril), flesh, 0), age: 0, x: t.x, z: t.y };
        q.mesh.castShadow = true;
        q.mesh.position.set(t.x, ground(t.x, t.y), t.y);
        tendrils.set(t.id, q);
      }
      q.age += dt;
      const rise = Math.min(1, q.age * 2.5);
      q.mesh.scale.set(1.15, 1.15 * rise * (1 + 0.06 * Math.sin(time * 5 + t.id)), 1.15);
      q.mesh.rotation.set(Math.sin(time * 2.3 + t.id) * 0.1, time * 0.5 + t.id, Math.cos(time * 1.9 + t.id) * 0.1);
    }
    for (const [id, q] of tendrils) if (!live.has(id)) {
      fx.droplets(q.x, ground(q.x, q.z) + 1, q.z, 30, 4, [0.35, 0.02, 0.02], 0.1);
      drop(q.mesh, false);
      tendrils.delete(id);
    }
  }

  function handleHazard(e, world) {
    if (e.kind === 'worm') {
      if (e.phase === 'warn') {
        furrow(e.line, e.halfWidth, e.warn, e.warn + e.dur);
        const { x0, y0, x1, y1 } = e.line;
        for (const s of HAZARDS.worm.breaches) disc(x0 + (x1 - x0) * s, y0 + (y1 - y0) * s, HAZARDS.worm.breachRadius, [1, 0.32, 0.05], e.warn, e.warn + e.dur * s);
        emitters.add(x0, y0, e.warn, 30, (k) => {
          const s = Math.min(1, k * 1.6) * Math.random();
          puff(x0 + (x1 - x0) * s + R(-1, 1), y0 + (y1 - y0) * s + R(-1, 1), SAND, R(0.6, 1.6), { vy: R(0.3, 1.4) });
        });
      } else if (e.breach) breach(e.breach);
      else if (e.phase === 'strike') startWorm(e);
    } else if (e.kind === 'eruption') {
      if (e.phase === 'warn') for (const c of e.circles) {
        disc(c.x, c.y, c.r, [1, 0.28, 0.02], e.warn, e.warn);
        emitters.add(c.x, c.y, e.warn, 14, (k) => {
          const x = c.x + R(-1.6, 1.6) * k, z = c.y + R(-1.6, 1.6) * k;
          puff(x, z, [0.12, 0.1, 0.09], R(0.7, 1.6), { vy: R(0.5, 1.6) });
          spawn({ x, y: ground(x, z) + 0.1, z, vy: R(0.5, 2), frame: F.DOT, s0: 0.04, s1: 0.01, life: R(0.6, 1.4), add: 1, lit: 0, ...fx.rgb([2.6, 0.8, 0.1]) });
        });
      }
      else if (e.phase === 'strike') {
        for (const c of e.circles) { erupt(c); disc(c.x, c.y, c.r, [1, 0.42, 0.04], 0.01, e.dur).fade = 1.5; }
      }
    } else if (e.kind === 'leech') {
      if (e.phase === 'warn') { if (tide) drop(tide.mesh); startTide(world, e); }
      else if (e.phase === 'end' && tide) tide.ending = 0;
    } else if (e.kind === 'spores') {
      if (e.phase === 'warn') clouds = { acc: 0, marks: e.clouds.map((c) => Object.assign(disc(c.x, c.y, c.r, [0.3, 0.36, 0.07], e.warn, e.warn + e.dur), { level: 0.6 })) };
    } else if (e.kind === 'crossing') {
      e.circles.forEach((c, i) => {
        const hue = i % 4 < 2 ? [0.85, 0.25, 1.2] : [0.15, 0.9, 0.85];
        if (e.phase === 'warn') {
          disc(c.x, c.y, c.r, hue, e.warn, e.warn);
          // two strands climbing round the rim
          emitters.add(c.x, c.y, e.warn, 26, (k) => {
            const s = Math.random() < 0.5 ? 0 : Math.PI, w = time * 2.2 + s, x = c.x + Math.cos(w) * c.r * 0.92, z = c.y + Math.sin(w) * c.r * 0.92;
            spawn({ x, y: ground(x, z) + 0.1, z, vy: 1.6 + k * 2.4, frame: F.DOT, s0: 0.11, s1: 0.02, life: 1.3, add: 1, lit: 0, ...fx.rgb(hue.map((v) => v * 2.2)) });
          });
        } else if (e.phase === 'strike') {
          fx.flash(c.x, ground(c.x, c.y) + 1.4, c.y, 6, hue, 0.6);
          fx.dustSkirt(c.x, c.y, c.r, [0.16, 0.2, 0.22], 26);
          shake(0.4, c.x, c.y);
        }
      });
    } else if (e.kind === 'bonewind' || e.kind === 'whiteout') {
      if (e.phase === 'warn') { endWind(); wind = { t: 0, acc: 0, warn: e.warn, ending: -1 }; }
      else if (e.phase === 'strike') shake(0.3, focus.x, focus.z);
      else if (wind) wind.ending = 0;
    }
  }

  function handleBoss(e) {
    if (e.phase === 'roar') {
      fissure(e.hx, e.hy, e.r, e.warn, e.warn);
      fx.flash(e.hx, ground(e.hx, e.hy) + 3, e.hy, 5, [1.3, 0.12, 0.05], 0.7);
      fx.dustSkirt(e.hx, e.hy, 4, [0.16, 0.07, 0.05], 12);
      shake(0.8, e.hx, e.hy);
    } else if (e.phase === 'seal') {
      fissure(e.hx, e.hy, e.r, e.warn, e.warn);
      fx.flash(e.hx, ground(e.hx, e.hy) + 3, e.hy, 5, [1.3, 0.12, 0.05], 0.7);
      shake(0.9, e.hx, e.hy);
    } else if (e.phase === 'rise' || e.phase === 'beat') {
      for (const p of e.pts) { fx.flash(p.x, ground(p.x, p.y) + 1.2, p.y, 3, e.phase === 'rise' ? [0.7, 0.9, 1.3] : [1.2, 0.15, 0.25], 0.6); fx.dustSkirt(p.x, p.y, 2.4, [0.22, 0.1, 0.12], 16); decal('blood', p.x, p.y, 1.8); }
    } else if (e.phase === 'quake') {
      fx.power('quake', e.hx, e.hy, e.r);
      fx.dustSkirt(e.hx, e.hy, e.r, [0.34, 0.2, 0.12], 60);
      shake(1, e.hx, e.hy);
    } else if (e.phase === 'tendril-warn') {
      for (const p of e.pts) {
        fissure(p.x, p.y, 1.8, e.warn, e.warn);
        emitters.add(p.x, p.y, e.warn, 10, () => fx.droplets(p.x + R(-0.8, 0.8), ground(p.x, p.y) + 0.1, p.y + R(-0.8, 0.8), 2, 2.5, [0.35, 0.02, 0.02], 0.07));
      }
    } else if (e.phase === 'tendril') {
      for (const p of e.pts) {
        fx.chunks(p.x, ground(p.x, p.y), p.y, 14, 4.5, 0x5a1a18, 0.14, { life: 5 });
        fx.dustSkirt(p.x, p.y, 1.6, [0.3, 0.14, 0.1], 10);
        decal('blood', p.x, p.y, 1.8);
        shake(0.4, p.x, p.y);
      }
    }
  }

  return {
    handle(e, world) {
      if (e.type === 'hazard') handleHazard(e, world);
      else if (e.type === 'boss') handleBoss(e);
      else if (e.type === 'throes') {
        fissure(e.hx, e.hy, e.r * 0.6, 0.6, e.hold);
        handleBoss({ ...e, phase: 'quake' });
        fx.flash(e.hx, ground(e.hx, e.hy) + 3, e.hy, 5, [1.3, 0.12, 0.05], 0.7);
      }
    },
    update(world, dt) {
      dt = Math.min(dt || 0, 0.1);
      time += dt;
      marks = marks.filter((m) => {
        m.t += dt;
        const u = m.mesh.material.uniforms;
        u.uTime.value = time;
        u.uProg.value = Math.min(1.02, m.t / Math.max(0.01, m.fill));
        u.uAlpha.value = Math.min(1, m.t * 3, 1 - (m.t - m.hold) / m.fade) * (m.level ?? 1);
        if (m.t < m.hold + m.fade) return true;
        drop(m.mesh);
        return false;
      });
      if (worm) stepWorm(dt);
      if (tide) stepTide(dt);
      if (clouds) stepClouds(world, dt);
      if (wind) stepWind(dt);
      syncHeaps(world, dt);
      syncTendrils(world, dt);
    },
    dispose() {
      endWind();
      for (const m of marks) drop(m.mesh);
      if (tide) drop(tide.mesh);
      scene.remove(root);
      for (const g of Object.values(geos)) g.dispose();
      flesh.dispose();
    },
  };
}
