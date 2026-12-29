// One draw call, premultiplied alpha: add=1 makes a particle additive, add=0 opaque-ish smoke.
import * as THREE from 'three';
import { createAtlas } from './atlas.js';

const KEYS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'drag', 'grav', 'curl', 'age', 'life', 's0', 's1', 'rot', 'vrot', 'frame',
  'r', 'g', 'b', 'r1', 'g1', 'b1', 'a', 'fadeIn', 'heat', 'cool', 'add', 'lit', 'stretch', 'ground', 'once', 'len',
  'ax', 'ay', 'az', 'soft', 'hold', 'wind'];
const S = KEYS.length;
export const WIND = { x: 1.1, z: -0.55 };
const K = Object.fromEntries(KEYS.map((k, i) => [k, i]));
const DEF = KEYS.map(k => ({ life: 1, s0: 0.5, s1: 0.5, r: 1, g: 1, b: 1, a: 1, lit: 1, fadeIn: 0.02, soft: 1, hold: 0.4 }[k] ?? 0));
const STRIDE = 17, BUCKETS = 512;

const vert = /* glsl */`
attribute vec2 corner;
attribute vec4 iPosS; attribute vec4 iCol; attribute vec4 iP; attribute vec4 iAxis; attribute float iGround;
uniform vec3 uSunDir;
varying vec2 vUv; varying vec4 vCol; varying vec2 vRot; varying float vAdd, vLit, vHeat, vH, vSoft;
varying vec3 vSun, vUp;
void main(){
  vec3 base = iPosS.xyz; float size = iPosS.w;
  vec4 mv = viewMatrix * vec4(base, 1.0);
  float rot = iP.x;
  vec2 c = vec2(cos(rot), sin(rot));
  vec2 off;
  float al = length(iAxis.xyz);
  if (al > 0.0001) {
    vec2 av = (viewMatrix * vec4(iAxis.xyz, 0.0)).xy;
    float l = length(av);
    vec2 d = l > 0.0001 ? av / l : vec2(1.0, 0.0);
    off = d * corner.x * max(l, size) + vec2(-d.y, d.x) * corner.y * size;
    c = d;
  } else {
    off = mat2(c.x, c.y, -c.y, c.x) * corner * size;
  }
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float wy = base.y + right.y * off.x + up.y * off.y;
  mv.xy += off;
  float dist = length(mv.xyz);
  float pull = min(size * 1.1, dist * 0.3);
  mv.xyz *= (dist - pull) / dist;
  gl_Position = projectionMatrix * mv;
  float f = floor(iP.y + 0.5);
  vUv = (vec2(mod(f, 4.0), floor(f / 4.0)) + corner * 0.496 + 0.5) * 0.25;
  vCol = iCol; vRot = c; vAdd = iP.z; vLit = iP.w; vHeat = iAxis.w;
  vH = wy - iGround; vSoft = size;
  vSun = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
  vUp = up;
}`;

const frag = /* glsl */`
uniform sampler2D uAtlas; uniform vec3 uSunColor; uniform vec3 uSkyColor;
varying vec2 vUv; varying vec4 vCol; varying vec2 vRot; varying float vAdd, vLit, vHeat, vH, vSoft;
varying vec3 vSun, vUp;
vec3 fire(float h){
  vec3 c = mix(vec3(0.12,0.006,0.0), vec3(0.85,0.09,0.004), smoothstep(0.05,0.45,h));
  c = mix(c, vec3(2.0,0.52,0.025), smoothstep(0.45,0.85,h));
  return mix(c, vec3(3.6,1.9,0.5), smoothstep(0.9,1.3,h));
}
void main(){
  vec4 t = texture2D(uAtlas, vUv);
  float a = t.a * vCol.a;
  if (vSoft > 0.0) a *= smoothstep(-0.3 * vSoft, 0.45 * vSoft, vH);
  if (vLit > 0.5 && vSoft > 0.25) {
    // eat ragged holes into big billows so no edge stays hard
    vec2 l = fract(vUv * 4.0);
    float n2 = texture2D(uAtlas, (vec2(0.0, 2.0) + 0.04 + 0.92 * (1.0 - l.yx)) * 0.25).b;
    a *= mix(1.0, smoothstep(0.25, 0.75, n2) * 1.35, 0.6 - 0.35 * smoothstep(0.5, 1.0, t.a));
  }
  if (a < 0.004) discard;
  vec2 nxy = t.rg * 2.0 - 1.0;
  nxy = vec2(vRot.x * nxy.x - vRot.y * nxy.y, vRot.y * nxy.x + vRot.x * nxy.y);
  nxy *= 1.0 - 0.38 * vLit; // soften: billows, not boulders
  vec3 n = vec3(nxy, sqrt(max(0.0, 1.0 - dot(nxy, nxy))));
  vec3 col = vCol.rgb;
  if (vLit > 0.001) {
    float w = clamp(dot(n, vSun) * 0.72 + 0.3, 0.0, 1.0);
    float sky = clamp(dot(n, vUp) * 0.5 + 0.5, 0.0, 1.0);
    vec3 light = uSkyColor * (0.14 + 0.86 * sky * sky) + uSunColor * w * w * 1.55;
    light *= 0.45 + 0.55 * smoothstep(0.1, 0.65, sky); // dark undersides
    float det = 0.78 + 0.42 * t.b;
    col = mix(col, col * light * det, vLit);
  }
  if (vHeat > 0.001) {
    float h = vHeat * (0.25 + 1.5 * smoothstep(0.28, 0.75, t.b)) - (1.0 - n.z) * 0.12;
    h = clamp(h, 0.0, 1.3);
    col = mix(col, fire(h), smoothstep(0.02, 0.35, h));
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - vAdd));
}`;

export function createParticles(scene, cap = 10000) {
  const data = new Float32Array(cap * S);
  let n = 0;
  const geo = new THREE.InstancedBufferGeometry();
  // position is all zeros so override-material passes (AO normals) draw nothing
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
  geo.setAttribute('corner', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * STRIDE), STRIDE);
  buf.setUsage(THREE.DynamicDrawUsage);
  [['iPosS', 4, 0], ['iCol', 4, 4], ['iP', 4, 8], ['iAxis', 4, 12], ['iGround', 1, 16]].forEach(([name, sz, o]) =>
    geo.setAttribute(name, new THREE.InterleavedBufferAttribute(buf, sz, o)));
  geo.instanceCount = 0;
  const atlas = createAtlas();
  const mat = new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag,
    uniforms: {
      uAtlas: { value: atlas }, uSunDir: { value: new THREE.Vector3(0.6, 0.5, 0.3).normalize() },
      uSunColor: { value: new THREE.Color(1.5, 1.15, 0.8) }, uSkyColor: { value: new THREE.Color(0.42, 0.45, 0.55) },
    },
    transparent: true, depthWrite: false, depthTest: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 20;
  mesh.name = 'fx-particles';
  scene.add(mesh);

  const keyArr = new Uint16Array(cap), order = new Int32Array(cap), depth = new Float32Array(cap);
  const counts = new Int32Array(BUCKETS);

  function spawn(o) {
    if (n >= cap) return false;
    const off = n * S;
    for (let i = 0; i < S; i++) data[off + i] = DEF[i];
    for (const k in o) data[off + K[k]] = o[k];
    n++;
    return true;
  }

  function step(dt, time) {
    for (let i = 0; i < n; i++) {
      const o = i * S;
      if (!data[o + K.once]) data[o + K.age] += dt;
      if (data[o + K.once] === 2 || data[o + K.age] >= data[o + K.life]) {
        n--;
        if (i < n) data.copyWithin(o, n * S, n * S + S);
        i--;
        continue;
      }
      if (data[o + K.once] || data[o + K.age] < 0) continue;
      const drag = Math.exp(-data[o + K.drag] * dt);
      data[o + K.vx] *= drag; data[o + K.vy] *= drag; data[o + K.vz] *= drag;
      data[o + K.vy] -= data[o + K.grav] * dt;
      const c = data[o + K.curl];
      if (c) {
        const x = data[o + K.x], y = data[o + K.y], z = data[o + K.z];
        data[o + K.vx] += Math.sin(z * 1.7 + time * 1.3 + y) * c * dt;
        data[o + K.vz] += Math.cos(x * 1.9 - time * 1.1 + y * 1.3) * c * dt;
        data[o + K.vy] += Math.sin(x * 1.3 + z * 1.6 + time) * c * 0.4 * dt;
      }
      const w = data[o + K.wind];
      if (w) { data[o + K.vx] += (WIND.x * w - data[o + K.vx]) * 0.35 * dt; data[o + K.vz] += (WIND.z * w - data[o + K.vz]) * 0.35 * dt; }
      data[o + K.x] += data[o + K.vx] * dt;
      data[o + K.y] += data[o + K.vy] * dt;
      data[o + K.z] += data[o + K.vz] * dt;
      data[o + K.rot] += data[o + K.vrot] * dt;
      const floor = data[o + K.ground] + 0.04;
      if (data[o + K.y] < floor && data[o + K.grav] > 2) { data[o + K.y] = floor; data[o + K.vx] *= 0.3; data[o + K.vz] *= 0.3; data[o + K.vy] = 0; data[o + K.stretch] = 0; }
    }
  }

  function build(camera, visible) {
    const e = camera.matrixWorldInverse.elements;
    let m = 0, min = Infinity, max = -Infinity;
    for (let i = 0; i < n; i++) {
      const o = i * S;
      if (data[o + K.once]) data[o + K.once] = 2;
      if (data[o + K.age] < 0) continue;
      if (visible && !visible(data[o + K.x], data[o + K.z])) continue;
      const d = e[2] * data[o] + e[6] * data[o + 1] + e[10] * data[o + 2] + e[14];
      order[m] = i; depth[m] = d; m++;
      if (d < min) min = d;
      if (d > max) max = d;
    }
    counts.fill(0);
    const sc = (BUCKETS - 1) / Math.max(1e-3, max - min);
    for (let j = 0; j < m; j++) { keyArr[j] = (depth[j] - min) * sc; counts[keyArr[j]]++; }
    let sum = 0;
    for (let b = 0; b < BUCKETS; b++) { const c = counts[b]; counts[b] = sum; sum += c; }
    const out = buf.array;
    for (let j = 0; j < m; j++) {
      const o = order[j] * S, w = counts[keyArr[j]]++ * STRIDE;
      const life = data[o + K.life], t = data[o + K.once] ? 0 : data[o + K.age] / life;
      const u = 1 - t, grow = 1 - u * u * u;
      const fi = data[o + K.fadeIn], hold = data[o + K.hold];
      let al = data[o + K.a];
      if (!data[o + K.once]) {
        if (fi > 0 && t < fi) al *= t / fi;
        if (t > hold) { const q = 1 - (t - hold) / (1 - hold); al *= q * q * (3 - 2 * q); }
      }
      out[w] = data[o]; out[w + 1] = data[o + 1]; out[w + 2] = data[o + 2];
      out[w + 3] = data[o + K.s0] + (data[o + K.s1] - data[o + K.s0]) * grow;
      const ck = Math.min(1, t * 1.8);
      for (let c = 0; c < 3; c++) out[w + 4 + c] = data[o + K.r + c] + (data[o + K.r1 + c] - data[o + K.r + c]) * ck;
      out[w + 7] = al;
      out[w + 8] = data[o + K.rot];
      out[w + 9] = data[o + K.frame];
      out[w + 10] = data[o + K.add];
      out[w + 11] = data[o + K.lit];
      const st = data[o + K.stretch];
      if (st) {
        out[w + 12] = data[o + K.vx] * st; out[w + 13] = data[o + K.vy] * st; out[w + 14] = data[o + K.vz] * st;
      } else {
        out[w + 12] = data[o + K.ax]; out[w + 13] = data[o + K.ay]; out[w + 14] = data[o + K.az];
      }
      const heat = data[o + K.heat];
      out[w + 15] = heat ? heat * Math.exp(-data[o + K.cool] * data[o + K.age]) : 0;
      out[w + 16] = data[o + K.soft] ? data[o + K.ground] : -1e4;
    }
    geo.instanceCount = m;
    buf.clearUpdateRanges();
    buf.addUpdateRange(0, m * STRIDE);
    buf.needsUpdate = true;
  }

  return {
    spawn, step, build,
    uniforms: mat.uniforms,
    get count() { return n; },
    dispose() { scene.remove(mesh); geo.dispose(); mat.dispose(); atlas.dispose(); },
  };
}
