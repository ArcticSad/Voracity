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

const VARY = 'varying float vGlow;\nvarying vec4 vFx;\nvarying vec3 vTint;\nvarying vec2 vSurf;\nvarying float vMask;\nvarying vec3 vObj;\nvarying vec3 vObjN;\nvarying vec3 vReg;\nvarying vec2 vStrand;\n';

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
  // starved organs go grey and dull
  float grey = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(grey) * vec3(0.82, 0.8, 0.82), vFx.z * 0.75);
  #ifdef VEIN
    // dark wet hose
    diffuseColor.rgb *= mix(vec3(0.46, 0.3, 0.3), vec3(0.85, 0.52, 0.44), vGlow);
    dust = 0.0;
  #endif
#else
  dust = (1.0 - smoothstep(0.0, 0.3, vObj.y + (dA.b - 0.5) * 0.25)) * (0.4 + 0.6 * dB.b);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.19, 0.095), dust * 0.6);
#endif
`;

// the genome showing through the skin
const GENES = /* glsl */`
{
  vec3 gene = vTint / max(max(vTint.r, vTint.g), max(vTint.b, 0.001));
  gene = mix(gene, vec3(1.0), 0.12);
  #ifdef VEIN
    // two strands wound round the hose, four turns to the metre pair, so pieces always meet
    float ang = atan(vObj.y - 0.05, vStrand.y);
    float tw1 = abs(fract(vStrand.x * 2.0 + ang / 6.2831853) - 0.5) * 2.0;
    float tw2 = abs(fract(vStrand.x * 2.0 + ang / 6.2831853 + 0.36) - 0.5) * 2.0;
    float aa = fwidth(vStrand.x) * 3.0;
    float st = max(1.0 - smoothstep(0.12, 0.2 + aa, tw1), 1.0 - smoothstep(0.12, 0.2 + aa, tw2));
    float rd = pow(0.5 + 0.5 * sin((vStrand.x - uTime * 0.7) * 6.2831853), 6.0);
    totalEmissiveRadiance += gene * st * (0.10 + 0.22 * rd + 0.5 * vGlow) * (1.0 - vFx.x * 0.7);
  #elif defined(ORGAN)
    // strands climb the flanks of an organ and brighten while it works
    float turn = atan(vObj.z, vObj.x) / 6.2831853, wall = smoothstep(0.75, 0.35, abs(vObjN.y)) * smoothstep(0.12, 0.3, vObj.y) * (1.0 - wB);
    float w1 = vObj.y * 0.9, k1 = abs(fract(turn * 3.0 + 0.5 * sin(w1 * 5.0) * 0.55) - 0.5), k2 = abs(fract(turn * 3.0 - 0.5 * sin(w1 * 5.0) * 0.55) - 0.5);
    float oa = max(fwidth(vObj.y), fwidth(vObj.x)) * 0.7;
    float os = max(1.0 - smoothstep(0.035, 0.06 + oa, k1), 1.0 - smoothstep(0.035, 0.06 + oa, k2));
    float between = step(min(k1, k2), 0.275) * step(abs(fract(turn * 3.0) - 0.5), abs(sin(w1 * 5.0)) * 0.275);
    float rg = between * (1.0 - smoothstep(0.12, 0.2 + oa * 9.0, abs(fract(vObj.y * 9.0) - 0.5))) * 0.55;
    float rd = pow(0.5 + 0.5 * sin(vObj.y * 4.0 - uTime * 2.2 + vFx.w * 5.0), 5.0);
    totalEmissiveRadiance += gene * wall * max(os, rg * 0.25) * (0.12 + 0.5 * rd) * (1.0 - vFx.z * 0.9) * (1.0 - vFx.x);
  #else
    // karyotype bands down the back of every body: the same code, in the same order, on every one of a kind
    float bx = vObj.x * 11.0, cell = floor(bx), code = fract(sin(cell * 78.23 + 3.1) * 437.58);
    float band = step(0.42, code) * smoothstep(0.0, 0.16, fract(bx)) * smoothstep(1.0, 0.84, fract(bx));
    float back = smoothstep(0.35, 0.65, vObjN.y) * smoothstep(0.26, 0.12, abs(vObj.z)) * (1.0 - wB * 0.85) * clamp(1.5 - fwidth(bx) * 1.4, 0.0, 1.0);
    float rd = pow(0.5 + 0.5 * sin(vObj.x * 3.2 + uTime * 2.6 + vFx.w * 6.28), 4.0);
    totalEmissiveRadiance += gene * band * back * (0.2 + 0.75 * code * rd) * (1.0 - vFx.x) * (1.0 - vFx.z);
  #endif
}`;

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
attribute vec4 iPose; // units: head yaw, death variant, birth goo, seed; organs: motion mode, slack, sac opening; veins: glob positions
uniform float uNeck;
`;

// unit animation; organ animation is selected with the ORGAN define
const MOVE = /* glsl */`
vec3 transformed = vec3(position);
vGlow = 0.0;
#ifdef ORGAN
{
  float work = iState.y;
  float rate = 1.7 + work * 3.6;
  float beat = sin(uTime * rate + iState.x + aAnim.x);
  beat = beat * beat * beat;
  #ifdef VEIN
  {
    // peristalsis: a swelling travels with each lump; aAnim.x is the distance along the piece
    vec4 d = (vec4(aAnim.x) - iPose) / 0.17;
    vec4 g = exp(-d * d);
    float bulge = min(1.0, max(max(g.x, g.y), max(g.z, g.w)));
    transformed += normal * bulge * 0.075;
    vGlow = bulge * 0.8;
    transformed += normal * sin(uTime * 2.0 + aAnim.x * 6.28 + iState.x) * 0.004;
  }
  #else
  if (aAnim.y < -0.5) {
    // birth sac petal: hinges outward at its base as the organ inside finishes
    float open = iPose.z;
    vec2 dir = vec2(cos(aAnim.x), sin(aAnim.x));
    vec2 side = vec2(-dir.y, dir.x);
    float r = dot(transformed.xz, dir), l = dot(transformed.xz, side), h = transformed.y;
    float th = open * 1.95 * (0.85 + 0.3 * fract(aAnim.x * 1.7));
    float dr = r - 1.0;
    r = 1.0 + dr * cos(th) + h * sin(th);
    h = -dr * sin(th) + h * cos(th);
    l *= 1.0 - open * 0.45;
    transformed.xz = dir * r + side * l;
    transformed.y = max(h * (1.0 - open * 0.35), -0.02);
    transformed += normal * (sin(uTime * 7.0 + aAnim.x * 2.0 + position.y * 5.0 + iState.x) * 0.03 * (1.0 - open));
  } else {
    int mode = int(iPose.x + 0.5);
    float slack = iPose.y;
    float t = uTime + iState.x;
    transformed += normal * aAnim.z * beat * (0.022 + work * 0.03) * (1.0 - slack * 0.8);
    transformed.x += sin(uTime * 1.4 + aAnim.x + iState.x) * aAnim.y * 0.5 * min(1.0, position.y);
    transformed.z += cos(uTime * 1.1 + aAnim.x * 2.0 + iState.x) * aAnim.y * 0.5 * min(1.0, position.y);
    if (mode == 1) { // gizzard: a grinding squeeze rolls along the body
      float w = sin(t * 7.0 - position.x * 4.2);
      float k = smoothstep(0.15, 0.6, position.y) * work;
      transformed.y *= 1.0 + 0.09 * w * k;
      transformed.z *= 1.0 - 0.07 * w * k;
      transformed.x += 0.05 * sin(t * 14.0) * k;
    } else if (mode == 2) { // cortex: thought pulses run over the lobes
      float w = pow(max(0.0, sin(t * 4.2 - length(position.xz) * 4.0)), 6.0) * work;
      float k = smoothstep(0.7, 1.1, position.y);
      transformed += normal * w * k * 0.09;
      vGlow = w * k;
    } else if (mode == 3) { // bile vat: the belly boils
      float k = smoothstep(0.55, 1.1, position.y) * work;
      float bub = sin(position.x * 7.0 + t * 5.0) * sin(position.z * 8.0 - t * 4.0) * sin(position.y * 6.0 - t * 7.0);
      transformed += normal * max(0.0, bub) * k * 0.16;
      vGlow = max(0.0, bub) * k * 0.7;
    } else if (mode == 4) { // helix womb: the strands turn about their long axis
      if (aAnim.y > 0.0) {
        float arch = sin(clamp((position.x + 1.22) / 2.44, 0.0, 1.0) * 3.14159);
        vec2 c = vec2(0.3 + arch * 0.8, 0.0);
        float a = t * 0.3 + work * (uTime * 1.9);
        vec2 q = transformed.yz - c;
        transformed.yz = c + vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a));
        vGlow = work * pow(max(0.0, sin(position.x * 5.0 - t * 5.0)), 6.0) * 0.7;
      }
    } else if (mode == 5) { // gnawer: jaws open wide and bite
      float chew = sin(t * 8.0);
      chew = sign(chew) * sqrt(abs(chew)) * work;
      transformed.z += sign(position.z) * aAnim.y * chew * 0.95 * step(0.2, position.x);
      float head = smoothstep(0.0, 0.7, position.x) * work;
      transformed.y += head * sin(t * 8.0 + 1.6) * 0.07;
      transformed.x += head * sin(t * 4.0) * 0.05;
    } else if (mode == 6) { // proboscis: gulps travel up the hoses into the pump
      float along = length(position.xz) * 7.0 + (1.0 - position.y) * 2.5;
      float gulp = pow(max(0.0, sin(t * 7.0 + along)), 5.0) * work;
      transformed += normal * gulp * aAnim.z * 0.11;
      transformed.y += sin(t * 7.0) * work * 0.05 * smoothstep(0.3, 0.8, position.y);
      vGlow = gulp * 0.35;
    } else if (mode == 7) { // hatcheries: contractions
      float push = pow(max(0.0, sin(t * 3.4)), 3.0) * work;
      transformed.y *= 1.0 + push * 0.07 * smoothstep(0.1, 0.5, position.y);
      transformed.xz *= 1.0 - push * 0.03 * step(position.y, 1.0);
    }
    float sag = slack * smoothstep(0.1, 0.7, position.y);
    transformed.y *= 1.0 - sag * 0.13;
    transformed.xz *= 1.0 + sag * 0.035;
  }
  #endif
}
#else
{
  float ph = iState.x * 6.2831853 + aAnim.x;
  float walk = max(aAnim.y, 0.0), strike = max(-aAnim.y, 0.0), body = min(aAnim.z, 1.0);
  float mv = iState.y, sig = iState.z, seed = iPose.w;
  float wind = max(-sig, 0.0), hit = max(sig, 0.0);
  float dead = clamp(iFx, 0.0, 1.0), live = 1.0 - step(0.001, iFx);

  // breathing, each on its own clock
  float breathe = sin(uTime * (1.9 + seed * 1.1) + seed * 40.0);
  transformed.y *= 1.0 + aAnim.z * breathe * 0.045 * (1.0 - mv * 0.7) * live;
  transformed.z *= 1.0 + body * breathe * 0.025 * live;

  // head glances
  float wh = body * smoothstep(uNeck - 0.08, uNeck + 0.1, position.x);
  if (wh > 0.0) {
    float a = iPose.x * wh;
    vec2 q = vec2(transformed.x - uNeck, transformed.z);
    transformed.x = uNeck + q.x * cos(a) - q.y * sin(a);
    transformed.z = q.x * sin(a) + q.y * cos(a);
  }

  // twitches: a quick jerk of one side now and then
  float tk = uTime * (0.55 + seed * 0.4) + seed * 17.0;
  float roll = fract(sin(floor(tk) * 91.7 + seed * 137.0) * 43758.5453);
  float jerk = step(0.4, roll) * sin(clamp(fract(tk) / 0.16, 0.0, 1.0) * 3.14159) * (1.0 - mv) * live;
  float mine = step(0.0, position.z * (fract(roll * 7.0) - 0.5));
  transformed.y += jerk * mine * (walk * walk * 0.09 + strike * strike * 0.1);
  transformed.y += jerk * wh * 0.035;

  if (uGait.w > 0.0) {
    float w = uTime * 21.0 + seed * 20.0 - abs(position.z) * 2.4;
    float f = sin(w) + 0.22 * sin(2.0 * w);
    transformed.y += f * walk * walk * uGait.w * 1.25 * live;
    transformed.x += cos(w) * walk * walk * uGait.w * 0.3 * live;
    transformed.y += (sin(uTime * 2.6 + seed * 9.0) * 0.07 - f * 0.014 * body) * live;
  } else {
    // planted feet travel backwards at constant speed so they stick to the ground
    float tri = asin(clamp(sin(ph), -1.0, 1.0)) * 0.63662;
    transformed.x += tri * walk * mv * uGait.x;
    transformed.y += sqrt(max(0.0, cos(ph))) * walk * walk * mv * uGait.y;
    transformed.y += body * (abs(cos(ph)) - 0.5) * mv * uGait.y * 0.45;
    transformed.z += body * sin(ph) * mv * uGait.y * 0.22;
    // trailing limbs drift while idle
    transformed.z += sin(uTime * 2.1 + aAnim.x + position.x * 3.0 + seed * 6.0) * walk * walk * (1.0 - mv) * 0.022 * live;
  }

  float lunge = uGait.z;
  if (lunge >= 0.0) {
    // rear back, then throw the weight forward
    transformed.x += (aAnim.z * 0.75 + walk * 0.1) * lunge * (hit * 1.25 - wind * 0.9);
    transformed.y += body * position.x * (wind * 0.2 - hit * 0.14);
    transformed.x += strike * lunge * (hit * 2.6 - wind * 1.4);
    transformed.y += strike * strike * lunge * (wind * 2.2 - hit * 1.2);
  } else {
    // ranged: brace, fire, kick
    transformed.x += (aAnim.z + strike) * lunge * (hit * 1.7 - wind * 0.35);
    transformed.y += body * position.x * (-lunge) * (hit * 1.4 - wind * 0.3);
    transformed.y *= 1.0 - body * (wind * 0.14 - hit * 0.04);
  }
  transformed.y += strike * sin(uTime * 2.0 + seed * 9.0 + position.z * 4.0) * 0.016 * live;

  if (dead > 0.0) {
    float spasm = (1.0 - smoothstep(0.6, 1.0, dead)) * sin(uTime * 38.0 + aAnim.x * 3.0 + seed * 9.0);
    transformed.y += spasm * walk * 0.05;
    if (iPose.y < 0.5) { // rolled over: legs curl in
      transformed.z *= 1.0 - 0.45 * dead * walk;
      transformed.x *= 1.0 - 0.3 * dead * walk;
      transformed.y += dead * walk * walk * 0.22;
    } else { // crumpled: legs give way, body slumps
      transformed.y *= 1.0 - dead * (0.62 - walk * 0.2);
      transformed.z *= 1.0 + dead * (0.35 * walk + 0.12);
    }
  }
}
#endif
`;

export function createCreatureMaterial({ organ = false, vein = false, ghost = false, gait = [0.12, 0.09, 0.14, 0], neck = 9, time, fog } = {}) {
  const uTime = time || { value: 0 };
  const uGait = { value: new THREE.Vector4(...gait) };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.02, envMapIntensity: 0.6 });
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  const uNeck = { value: neck };
  if (organ) { material.defines = { ...material.defines, ORGAN: '' }; depth.defines = { ORGAN: '' }; }
  if (vein) { material.defines.VEIN = ''; depth.defines.VEIN = ''; }
  const vert = sh => {
    sh.uniforms.uTime = uTime;
    sh.uniforms.uGait = uGait;
    sh.uniforms.uNeck = uNeck;
    sh.vertexShader = PARS + VARY + sh.vertexShader.replace('#include <begin_vertex>', MOVE + '\n#ifdef VEIN\nvFx = vec4(iFx, iState.w, 0.0, iState.x);\n#elif defined(ORGAN)\nvFx = vec4(iFx, iState.w, iPose.y, iState.x);\n#else\nvFx = vec4(iFx, iState.w, iPose.z, iState.x);\n#endif\n vTint = iTeam; vSurf = aSurf; vMask = aAnim.w; vObj = position; vObjN = normal; vReg = aReg;\n#ifdef VEIN\nvStrand = vec2(aAnim.x, aAnim.y);\n#else\nvStrand = vec2(0.0);\n#endif\n');
  };
  material.onBeforeCompile = sh => {
    vert(sh);
    sh.uniforms.uDetail = { value: detailTexture() };
    sh.fragmentShader = VARY + (organ ? '#define HURT 0.16\n' : '#define HURT 0.26\n') + 'uniform float uTime;\nuniform sampler2D uDetail;\n'
      + 'float fxHash(vec3 p){ return fract(sin(dot(floor(p), vec3(12.9898,78.233,37.719))) * 43758.5453); }\n'
      + sh.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
        float lum = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
        diffuseColor.rgb = mix(diffuseColor.rgb, vTint * (0.2 + lum * 3.6), vMask * 0.92);
        ${SURFACE}
        #ifdef ORGAN
          diffuseColor.rgb *= 1.0 - vFx.x * (0.3 + 0.5 * step(0.62, fxHash(vObj * 9.0)));
        #else
          // corpses bleed out and dull
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.012, 0.01), vFx.x * 0.55 * (0.4 + dB.b));
          // newborns are slick with birth fluid
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.035, 0.015) + diffuseColor.rgb * 0.25, vFx.z * 0.8);
        #endif`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = vSurf.x + (dB.b - 0.5) * 0.45 * (1.0 - wM) + wC * (dA.r - 0.5) * 0.3;
        roughnessFactor = mix(roughnessFactor, 0.08 + 0.34 * smoothstep(0.35, 0.7, dA.b), wM);
        roughnessFactor = clamp(mix(roughnessFactor, 0.95, dust), 0.07, 1.0);
        #ifdef VEIN
          roughnessFactor = 0.16 + 0.3 * dB.b;
        #else
          #ifdef ORGAN
            roughnessFactor = mix(roughnessFactor, 0.85, vFx.z);
          #else
            roughnessFactor = mix(roughnessFactor, 0.09, vFx.z);
          #endif
        #endif`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + BUMP)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vSurf.y * (0.75 + 0.25 * sin(uTime * 3.0 + vFx.w * 7.0 + vObj.y * 5.0));
        ${GENES}
        totalEmissiveRadiance += vec3(0.9, 0.35, 0.25) * vFx.y * HURT;
        #ifndef VEIN
          totalEmissiveRadiance += diffuseColor.rgb * vGlow * 1.3;
        #endif
        float rim = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.0);
        // light bleeding through thin skin at grazing angles
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.5, 0.75, 0.5) * wM * (0.07 + pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.0) * 0.9);
        totalEmissiveRadiance += (vTint * 0.16 + vec3(0.05, 0.04, 0.035)) * rim * (1.0 - vFx.x);`);
    // a hidden Hollow as its owner sees it: a thin shimmer with a bright edge
    if (ghost) sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      float ge = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 1.6);
      float gs = 0.5 + 0.5 * sin(uTime * 3.2 + vObj.y * 17.0 + vObj.x * 11.0);
      outgoingLight = outgoingLight * 0.55 + vec3(0.42, 0.34, 0.95) * (ge * (0.5 + 0.8 * gs) + 0.05 * gs);
      diffuseColor.a = clamp(0.2 + ge * 0.65 + gs * 0.1, 0.0, 0.9);
      #include <opaque_fragment>`);
    fog?.(sh);
  };
  if (ghost) { material.transparent = true; material.userData.ghost = true; }
  depth.onBeforeCompile = vert;
  material.customProgramCacheKey = () => (vein ? 'vein' : organ ? 'organ' : 'unit') + (fog ? 'f' : '') + (ghost ? 'g' : '');
  depth.customProgramCacheKey = () => (vein ? 'veinD' : organ ? 'organD' : 'unitD');
  return { material, depth, uTime };
}

/** flat team-colour shape of a body, drawn only where terrain or props stand in front of it.
 * Drawn after the ground (renderOrder 1) and before bodies and organs (2), so it never shows through them. */
export function createSilhouetteMaterial({ gait = [0.12, 0.09, 0.14, 0], neck = 9, time } = {}) {
  const material = new THREE.MeshBasicMaterial({ depthFunc: THREE.GreaterDepth, depthWrite: false });
  material.onBeforeCompile = sh => {
    sh.uniforms.uTime = time || { value: 0 };
    sh.uniforms.uGait = { value: new THREE.Vector4(...gait) };
    sh.uniforms.uNeck = { value: neck };
    sh.vertexShader = PARS + VARY + sh.vertexShader
      .replace('#include <begin_vertex>', MOVE + '\nvFx = vec4(iFx, 0.0, 0.0, 0.0); vTint = iTeam; vSurf = aSurf; vMask = aAnim.w; vObj = position; vObjN = normal; vReg = aReg; vStrand = vec2(0.0);')
      // pulled toward the eye, so feet sunk in the soil and pebbles do not count as cover
      .replace('#include <project_vertex>', '#include <project_vertex>\nmvPosition.xyz -= normalize(mvPosition.xyz) * 0.7; gl_Position = projectionMatrix * mvPosition;');
    // a fixed two-in-five stipple reads as 40% and never doubles up where limbs overlap
    sh.fragmentShader = VARY + sh.fragmentShader.replace('#include <opaque_fragment>', `
      if (vFx.x > 0.0 || mod(floor(gl_FragCoord.x) + 2.0 * floor(gl_FragCoord.y), 5.0) > 1.5) discard;
      gl_FragColor = vec4(vTint * 1.15 + 0.06, 1.0);`);
  };
  material.customProgramCacheKey = () => 'silhouette';
  return material;
}

/** add the per-instance attributes the creature shader expects */
export function instanced(geometry, material, depth, capacity) {
  const g = geometry.clone();
  const mk = size => new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iState', mk(4));
  g.setAttribute('iTeam', mk(3));
  g.setAttribute('iFx', mk(1));
  g.setAttribute('iPose', mk(4));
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
  for (const k of ['iState', 'iTeam', 'iFx', 'iPose']) mesh.geometry.attributes[k].needsUpdate = true;
}
