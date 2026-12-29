// Shared creature/organ shader: vertex animation, team tint, per-vertex roughness/glow, hurt flash, dissolve.
import * as THREE from 'three';

// tileable detail atlas: R pores/scales (cellular), G striations, B grain, A ridges
let detail = null;
function detailTexture() {
  if (detail) return detail;
  const N = 256, data = new Uint8Array(N * N * 4);
  const rnd = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  const value = (x, y, px, py, s) => {
    const fx = x * px, fy = y * py, ix = Math.floor(fx), iy = Math.floor(fy);
    let u = fx - ix, v = fy - iy;
    u *= u * (3 - 2 * u); v *= v * (3 - 2 * v);
    const at = (a, b) => rnd(a % px, b % py, s);
    return (at(ix, iy) * (1 - u) + at(ix + 1, iy) * u) * (1 - v) + (at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u) * v;
  };
  const fbm = (x, y, p, s) => value(x, y, p, p, s) * 0.55 + value(x, y, p * 2, p * 2, s + 1) * 0.3 + value(x, y, p * 4, p * 4, s + 2) * 0.15;
  const CELLS = 12;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i / N, y = j / N;
    const wx = x + (value(x, y, 8, 8, 9) - 0.5) * 0.06, wy = y + (value(x, y, 8, 8, 10) - 0.5) * 0.06;
    const cx = Math.floor(wx * CELLS), cy = Math.floor(wy * CELLS);
    let f1 = 9;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const gx = cx + a, gy = cy + b, mx = (gx + CELLS) % CELLS, my = (gy + CELLS) % CELLS;
      f1 = Math.min(f1, Math.hypot(wx * CELLS - gx - rnd(mx, my, 1), wy * CELLS - gy - rnd(mx, my, 2)));
    }
    const stri = value(wx + 1, wy + 1, 48, 5, 3) * 0.65 + value(wx + 1, wy + 1, 96, 11, 4) * 0.35;
    const ridge = 1 - Math.abs(fbm(wx + 1, wy + 1, 7, 5) * 2 - 1);
    const o = (j * N + i) * 4;
    data[o] = Math.min(255, f1 * 290);
    data[o + 1] = stri * 255;
    data[o + 2] = Math.max(0, Math.min(255, (fbm(x, y, 16, 7) - 0.5) * 420 + 128));
    data[o + 3] = Math.pow(ridge, 4) * 255;
  }
  detail = new THREE.DataTexture(data, N, N);
  detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
  detail.magFilter = THREE.LinearFilter;
  detail.minFilter = THREE.LinearMipmapLinearFilter;
  detail.generateMipmaps = true;
  detail.anisotropy = 4;
  detail.needsUpdate = true;
  return detail;
}

const VARY = 'varying vec4 vFx;\nvarying vec3 vTint;\nvarying vec2 vSurf;\nvarying float vMask;\nvarying vec3 vObj;\nvarying vec3 vObjN;\nvarying vec3 vReg;\n';

const SURFACE = /* glsl */`
vec3 tw = pow(abs(normalize(vObjN)), vec3(4.0)); tw /= (tw.x + tw.y + tw.z);
#define TRI(s) (texture2D(uDetail, vObj.zy * (s)) * tw.x + texture2D(uDetail, vObj.xz * (s)) * tw.y + texture2D(uDetail, vObj.xy * (s) + 0.37) * tw.z)
vec4 dA = TRI(0.6);
vec4 dB = TRI(1.9);
float wC = vReg.x, wB = vReg.y, wM = vReg.z, wF = clamp(1.0 - wC - wB - wM, 0.0, 1.0);
float dH = wF * (dB.r * 0.55 + dA.r * 0.35 + dA.b * 0.3)
  + wC * (dA.a * 0.8 + dB.a * 0.35 + dB.g * 0.12)
  + wB * (dB.g * 0.55 + dA.g * 0.35 + dB.r * 0.15)
  + wM * (dA.a * 0.45 + dB.b * 0.12);
{
  vec3 c = diffuseColor.rgb;
  // flesh: mottling, dark pore floors, bruised veins
  c *= mix(vec3(1.0), (0.62 + 0.85 * dA.b) * (0.7 + 0.56 * dB.r) * mix(vec3(1.0), vec3(0.62, 0.45, 0.55), dA.a), wF);
  // chitin: blotches, pale wear along ridges and scratches
  c *= mix(vec3(1.0), vec3((0.62 + 0.75 * dA.b) * (0.85 + 0.3 * dB.b)), wC);
  c += wC * (smoothstep(0.62, 0.9, dB.g) * 0.05 + dA.a * 0.035) * vec3(1.0, 0.8, 0.65);
  // bone: growth grooves and old stains
  c *= mix(vec3(1.0), (0.55 + 0.75 * dB.g) * mix(vec3(1.0), vec3(0.7, 0.52, 0.32), smoothstep(0.45, 0.85, dA.b)) * (0.8 + 0.35 * dA.r), wB);
  // wet membrane: deep shadows and veins inside, lighter where the skin is thin
  float depthN = TRI(0.33).b;
  c *= mix(vec3(1.0), mix(vec3(0.34, 0.24, 0.2), vec3(1.3, 1.2, 0.95), smoothstep(0.2, 0.8, depthN)) * (1.0 - 0.55 * dA.a), wM);
  diffuseColor.rgb = c;
}
float dust = 0.0;
#ifdef ORGAN
  // the base melts into the creep
  float sunk = 1.0 - smoothstep(0.02, 0.34, vObj.y + (dA.b - 0.5) * 0.22);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.085, 0.028, 0.03), vTint * 0.09, 0.35) * (0.5 + dB.r), sunk * 0.8);
#else
  dust = (1.0 - smoothstep(0.0, 0.3, vObj.y + (dA.b - 0.5) * 0.25)) * (0.4 + 0.6 * dB.b);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.19, 0.095), dust * 0.6);
#endif
`;

const BUMP = /* glsl */`
{
  vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
  vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
  float det = dot(dpx, r1);
  vec3 grad = sign(det) * (dFdx(dH) * r1 + dFdy(dH) * r2) * 0.016;
  normal = normalize(abs(det) * normal - grad);
}`;

const PARS = /* glsl */`
attribute vec3 aReg;
attribute vec4 aAnim;
attribute vec2 aSurf;
uniform float uTime;
uniform vec4 uGait; // stride, lift, lunge, flap
attribute vec4 iState; // walkPhase, moving, attack, hurt
attribute vec3 iTeam;
attribute float iFx; // units: death 0..1, organs: damage 0..1
`;

// unit animation; organ animation is selected with the ORGAN define
const MOVE = /* glsl */`
vec3 transformed = vec3(position);
#ifdef ORGAN
{
  float rate = 1.7 + iState.y * 3.6;
  float beat = sin(uTime * rate + iState.x + aAnim.x);
  beat = beat * beat * beat;
  transformed += normal * aAnim.z * beat * (0.022 + iState.y * 0.018);
  transformed.x += sin(uTime * 1.4 + aAnim.x + iState.x) * aAnim.y * 0.5 * min(1.0, position.y);
  transformed.z += cos(uTime * 1.1 + aAnim.x * 2.0 + iState.x) * aAnim.y * 0.5 * min(1.0, position.y);
}
#else
{
  float ph = iState.x * 6.2831853 + aAnim.x;
  float walk = max(aAnim.y, 0.0), strike = max(-aAnim.y, 0.0);
  float mv = iState.y, atk = iState.z;
  float lunge = sin(clamp(atk, 0.0, 1.0) * 3.14159);
  if (uGait.w > 0.0) {
    float f = sin(uTime * 8.0 + iState.x + aAnim.x * 0.0 - abs(position.z) * 2.2);
    transformed.y += f * walk * walk * uGait.w;
    transformed.y += sin(uTime * 2.6 + iState.x) * 0.06;
  } else {
    transformed.x += sin(ph) * walk * mv * uGait.x;
    transformed.y += max(0.0, cos(ph)) * walk * walk * mv * uGait.y;
    // limbs flagged as sway (mindreaver tendrils, fauna) drift while idle
    transformed.z += sin(uTime * 2.1 + aAnim.x + position.x * 3.0) * walk * walk * (1.0 - mv) * 0.025;
  }
  float breathe = sin(uTime * 2.3 + iState.x * 1.7 + aAnim.x);
  transformed.y += aAnim.z * (breathe * 0.012 + abs(sin(ph)) * mv * uGait.y * 0.35);
  transformed.x += (aAnim.z * 0.6 + walk * 0.1) * lunge * uGait.z;
  transformed.x += strike * (lunge * uGait.z * 2.4 - (1.0 - lunge) * atk * uGait.z);
  transformed.y -= strike * strike * lunge * uGait.z * 1.3;
  transformed.y += strike * sin(uTime * 2.0 + iState.x + position.z * 4.0) * 0.012;
  if (iFx > 0.0) {
    transformed.y *= 1.0 - iFx * 0.85;
    transformed.xz *= 1.0 + iFx * 0.35;
  }
}
#endif
`;

export function createCreatureMaterial({ organ = false, gait = [0.12, 0.09, 0.14, 0], time, fog } = {}) {
  const uTime = time || { value: 0 };
  const uGait = { value: new THREE.Vector4(...gait) };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.02, envMapIntensity: 0.6 });
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  if (organ) { material.defines = { ...material.defines, ORGAN: '' }; depth.defines = { ORGAN: '' }; }
  const vert = sh => {
    sh.uniforms.uTime = uTime;
    sh.uniforms.uGait = uGait;
    sh.vertexShader = PARS + VARY + sh.vertexShader.replace('#include <begin_vertex>', MOVE + 'vFx = vec4(iFx, iState.w, iState.z, iState.x); vTint = iTeam; vSurf = aSurf; vMask = aAnim.w; vObj = position; vObjN = normal; vReg = aReg;');
  };
  material.onBeforeCompile = sh => {
    vert(sh);
    sh.uniforms.uDetail = { value: detailTexture() };
    sh.fragmentShader = VARY + (organ ? '#define HURT 0.16\n' : '#define HURT 0.6\n') + 'uniform float uTime;\nuniform sampler2D uDetail;\n'
      + 'float fxHash(vec3 p){ return fract(sin(dot(floor(p), vec3(12.9898,78.233,37.719))) * 43758.5453); }\n'
      + sh.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
        float lum = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
        diffuseColor.rgb = mix(diffuseColor.rgb, vTint * (0.2 + lum * 3.6), vMask * 0.92);
        ${SURFACE}
        #ifdef ORGAN
          diffuseColor.rgb *= 1.0 - vFx.x * (0.3 + 0.5 * step(0.62, fxHash(vObj * 9.0)));
        #else
          if (vFx.x > 0.0) {
            if (fxHash(vObj * 28.0) < vFx.x * 1.15 - 0.15) discard;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.015, 0.012), min(1.0, vFx.x * 1.8));
          }
        #endif`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = vSurf.x + (dB.b - 0.5) * 0.45 * (1.0 - wM) + wC * (dA.r - 0.5) * 0.3;
        roughnessFactor = mix(roughnessFactor, 0.08 + 0.34 * smoothstep(0.35, 0.7, dA.b), wM);
        roughnessFactor = clamp(mix(roughnessFactor, 0.95, dust), 0.07, 1.0);`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + BUMP)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vSurf.y * (0.75 + 0.25 * sin(uTime * 3.0 + vFx.w * 7.0 + vObj.y * 5.0));
        totalEmissiveRadiance += vec3(0.9, 0.35, 0.25) * vFx.y * HURT;
        float rim = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.0);
        // light bleeding through thin skin at grazing angles
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.5, 0.75, 0.5) * wM * (0.07 + pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.0) * 0.9);
        totalEmissiveRadiance += (vTint * 0.16 + vec3(0.05, 0.04, 0.035)) * rim * (1.0 - vFx.x);`);
    fog?.(sh);
  };
  depth.onBeforeCompile = vert;
  material.customProgramCacheKey = () => (organ ? 'organ' : 'unit') + (fog ? 'f' : '');
  depth.customProgramCacheKey = () => (organ ? 'organD' : 'unitD');
  return { material, depth, uTime };
}

/** add the per-instance attributes the creature shader expects */
export function instanced(geometry, material, depth, capacity) {
  const g = geometry.clone();
  const mk = size => new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iState', mk(4));
  g.setAttribute('iTeam', mk(3));
  g.setAttribute('iFx', mk(1));
  const mesh = new THREE.InstancedMesh(g, material, capacity);
  mesh.customDepthMaterial = depth;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  return mesh;
}

export function flush(mesh, n) {
  mesh.count = n;
  mesh.visible = n > 0;
  if (!n) return;
  mesh.instanceMatrix.needsUpdate = true;
  for (const k of ['iState', 'iTeam', 'iFx']) mesh.geometry.attributes[k].needsUpdate = true;
}
