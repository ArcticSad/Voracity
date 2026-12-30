// The planet is generated once on the GPU into cube maps (no pole pinching, well under a second).
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { NOISE, SEA } from './glsl.js';
import { MAX_SEEDS } from './layout.js';

const HEAD = /* glsl */`
precision highp float;
uniform int uFace; uniform float uSize, uSeed;
${NOISE}
vec3 faceDir(){
  vec2 c = gl_FragCoord.xy / uSize * 2.0 - 1.0;
  float u = c.x, v = c.y;
  vec3 d = uFace == 0 ? vec3(1.0,-v,-u) : uFace == 1 ? vec3(-1.0,-v,u) : uFace == 2 ? vec3(u,1.0,v)
         : uFace == 3 ? vec3(u,-1.0,-v) : uFace == 4 ? vec3(u,-v,1.0) : vec3(-u,-v,-1.0);
  return normalize(d);
}
vec3 hash3(vec3 p){
  p = vec3(dot(p, vec3(127.1,311.7,74.7)), dot(p, vec3(269.5,183.3,246.1)), dot(p, vec3(113.5,271.9,124.6)));
  return fract(sin(p) * 43758.5453);
}
// nearest two sites among the 8 closest cells: cheap cracked ground, craters, caps
vec3 cells(vec3 p){
  vec3 i = floor(p - 0.5), f = p - i;
  float a = 9.0, b = 9.0, id = 0.0;
  for (int k = 0; k < 8; k++) {
    vec3 o = vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1));
    vec3 h = hash3(i + o);
    float d = length(o + h * 0.9 + 0.05 - f);
    if (d < a) { b = a; a = d; id = h.x; } else if (d < b) b = d;
  }
  return vec3(a, b, id);
}
`;

// albedo (linear) + height
const LAND = /* glsl */`
${HEAD}
uniform vec4 uSites[${MAX_SEEDS}];
vec3 lin(int hex){ return pow(vec3(float((hex >> 16) & 255), float((hex >> 8) & 255), float(hex & 255)) / 255.0, vec3(2.2)); }
void main(){
  vec3 p = faceDir(), o = vec3(uSeed);
  vec3 q = normalize(p + regionWarp(p));
  float best = -2.0;
  for (int i = 0; i < ${MAX_SEEDS}; i++) best = max(best, dot(q, uSites[i].xyz));
  float dmin = acos(clamp(best, -1.0, 1.0));
  float w[7]; for (int k = 0; k < 7; k++) w[k] = 0.0;
  float sum = 0.0;
  for (int i = 0; i < ${MAX_SEEDS}; i++) {
    float e = exp(-(acos(clamp(dot(q, uSites[i].xyz), -1.0, 1.0)) - dmin) * 55.0);
    w[int(uSites[i].w + 0.5)] += e; sum += e;
  }
  float dune = w[0]/sum, bone = w[1]/sum, marsh = w[2]/sum, fung = w[3]/sum, cald = w[4]/sum, reef = w[5]/sum, ice = w[6]/sum;

  float cont = fbm(p*1.7 + o, 6);
  float fine = fbm(p*14.0 + o, 5);
  float grit = snoise(p*70.0) * 0.5 + snoise(p*170.0) * 0.3;
  float ridge = 1.0 - abs(fbm(p*4.6 + o*1.7, 5) * 1.7); ridge *= ridge * ridge;
  float range = smoothstep(-0.02, 0.3, fbm(p*2.3 + o*3.1, 4));
  float base = 0.47 + cont*0.34 + ridge*range*0.27 + fine*0.05;

  // craters, a few large and many small
  float crater = 0.0, rim = 0.0;
  for (int k = 0; k < 2; k++) {
    float f = k == 0 ? 6.0 : 17.0;
    vec3 c = cells(p*f + o + fine*0.25);
    float on = step(0.82, c.z), r = 0.18 + fract(c.z*13.0)*0.24, x = c.x / r;
    crater -= on * (1.0 - smoothstep(0.55, 1.0, x)) * (k == 0 ? 0.09 : 0.035);
    rim += on * exp(-pow((x - 1.05)*4.5, 2.0)) * (k == 0 ? 0.06 : 0.025);
  }

  // golden dunes: combed ridges bent by the wind
  float wind = fbm(p*5.0 + o, 3);
  float comb = 1.0 - abs(sin(dot(p, vec3(61.0, 143.0, 37.0)) + wind*17.0));
  comb *= smoothstep(-0.25, 0.25, fbm(p*9.0, 3));
  float hD = mix(base, 0.5, 0.35) + comb*comb*0.055;
  vec3 cD = mix(lin(0x6b4522), lin(0xae8249), smoothstep(0.34, 0.66, base + wind*0.18));
  cD = mix(cD, lin(0xc49e66), comb*comb*0.65);
  // bone flats: pale pans, cracked
  vec3 pan = cells(p*34.0 + fine*1.6 + o);
  float crack = 1.0 - smoothstep(0.0, 0.11, pan.y - pan.x);
  float hB = mix(base, 0.45, 0.72) - crack*0.012 + step(0.72, range) * ridge * 0.04;
  vec3 cB = mix(lin(0x6e6456), lin(0xb4a993), smoothstep(-0.25, 0.2, fbm(p*7.0 + o, 4)));
  cB = mix(cB, lin(0x453c32), crack*0.7);
  // red-brown marsh: low basins drowned in dark water
  float basin = fbm(p*5.5 + o*2.0, 5) + fine*0.35;
  float water = 1.0 - smoothstep(-0.05, 0.035, basin);
  float hM = mix(SEA_H + 0.012 + max(basin, 0.0)*0.2 + ridge*range*0.06, SEA_H, water);
  vec3 cM = mix(lin(0x3a2218), lin(0x6c4a30), smoothstep(0.02, 0.3, basin));
  cM = mix(cM, lin(0x55201a), smoothstep(0.1, 0.0, abs(basin - 0.04)));
  cM = mix(cM, mix(lin(0x3c100d), lin(0x1c0b0b), smoothstep(-0.05, -0.3, basin)), water);
  // fungal belts: banded colonies of fruiting caps
  float belt = sin(p.y*23.0 + fbm(p*3.4 + o, 4)*8.0);
  vec3 cap = cells(p*48.0 + fine*0.7);
  float dome = max(0.0, 1.0 - cap.x*1.6) * smoothstep(-0.3, 0.5, belt);
  float hF = mix(base, 0.5, 0.3) + dome*0.045;
  vec3 cF = mix(lin(0x3a2c1c), lin(0x65502a), smoothstep(-0.6, 0.4, belt));
  cF = mix(cF, mix(lin(0x46502a), lin(0x8a6a34), cap.z), clamp(dome*2.6, 0.0, 1.0));
  // black caldera: ash, broken plates, a great sunken bowl per field
  float hC = base + ridge*0.07;
  vec3 cC = mix(lin(0x17151a), lin(0x47403a), smoothstep(0.34, 0.7, base + fine*0.3));
  cC = mix(cC, lin(0x6b6440), smoothstep(0.28, 0.45, fbm(p*11.0 - o, 4))*0.5);

  // coiled reef: teal silt with whorled ridges
  float whorl = 1.0 - abs(sin(fbm(p*6.0 + o, 4)*26.0)); whorl *= whorl;
  float hR = mix(base, 0.42, 0.6) + whorl*0.03;
  vec3 cR = mix(lin(0x1b3436), lin(0x4f7672), smoothstep(-0.3, 0.35, fbm(p*8.0 + o, 4)));
  cR = mix(cR, lin(0xa58f78), whorl*0.45);
  // cold archive: shelves of blue ice, split
  float shelf = fbm(p*vec3(9.0, 21.0, 9.0) + o, 4), split = 1.0 - smoothstep(0.0, 0.05, abs(snoise(p*15.0 + fine)));
  float hI = mix(base, 0.55, 0.5) + step(0.05, shelf)*0.02 - split*0.02;
  vec3 cI = mix(lin(0x55728a), lin(0x9db6c6), smoothstep(-0.25, 0.3, shelf + fine*0.4));
  cI = mix(cI, lin(0x2f5c7c), split*0.75);

  float h = dune*hD + bone*hB + marsh*hM + fung*hF + cald*hC + reef*hR + ice*hI;
  vec3 col = dune*cD + bone*cB + marsh*cM + fung*cF + cald*cC + reef*cR + ice*cI;
  float wet = water * marsh;
  h += (crater + rim) * (1.0 - wet);
  // high ground weathers to bare rock, cliffs stain dark
  float rock = smoothstep(0.62, 0.78, h) * (1.0 - cald*0.6);
  col = mix(col, mix(lin(0x5c3c28), lin(0x8b8172), max(bone, ice)), rock*0.7*(1.0 - reef*0.7));
  col *= 1.0 + (grit*0.2 + fine*0.34) * (1.0 - wet*0.8);
  col *= 1.0 + rim*3.0 + crater*2.2;
  h += grit*0.006*(1.0 - wet);
  gl_FragColor = vec4(col, clamp(h, 0.0, 1.0));
}`.replace(/SEA_H/g, SEA.toFixed(3));

// r veins, g water, b fissures, a cloud
const DATA = /* glsl */`
${HEAD}
uniform vec4 uSites[${MAX_SEEDS}];
void main(){
  vec3 p = faceDir(), o = vec3(uSeed);
  vec3 w = vec3(snoise(p*7.0), snoise(p*7.0 + 5.0), snoise(p*7.0 + 9.0));
  vec3 fw = vec3(snoise(p*26.0), snoise(p*26.0 + 3.0), snoise(p*26.0 + 8.0));
  float v1 = 1.0 - abs(snoise(p*11.0 + w*0.9 + fw*0.22));
  float v2 = 1.0 - abs(snoise(p*29.0 + w*1.4 + fw*0.4));
  float vein = max(pow(v1, 9.0), pow(v2, 9.0)*0.7*smoothstep(0.35, 0.9, v1));

  vec3 q = normalize(p + regionWarp(p));
  float best = -2.0, second = -2.0, kind = 0.0;
  for (int i = 0; i < ${MAX_SEEDS}; i++) {
    float d = dot(q, uSites[i].xyz);
    if (d > best) { if (abs(uSites[i].w - kind) > 0.5) second = best; best = d; kind = uSites[i].w; }
    else if (d > second && abs(uSites[i].w - kind) > 0.5) second = d;
  }
  float inside = smoothstep(0.0, 0.06, acos(clamp(second, -1.0, 1.0)) - acos(clamp(best, -1.0, 1.0)));
  float marsh = kind == 2.0 ? inside : 0.0, cald = kind == 4.0 ? inside : 0.0;
  float basin = fbm(p*5.5 + o*2.0, 5) + fbm(p*14.0 + o, 5)*0.35;
  float water = (1.0 - smoothstep(-0.05, 0.02, basin)) * marsh;
  float f = 1.0 - abs(snoise(p*13.0 + w*0.8 + fw*0.18 + o));
  float fissure = pow(f, 22.0) * cald * smoothstep(-0.1, 0.45, fbm(p*5.0 - o, 3));

  // cloud wisps, sheared along the latitudes
  vec3 c = p * vec3(2.1, 5.4, 2.1) + w*0.22;
  float cw = fbm(p*2.6 + o, 4);
  float cloud = fbm(c + cw*2.2, 6) * 0.9 + fbm(p*vec3(9.0, 24.0, 9.0) + cw*5.0, 4)*0.42;
  cloud = smoothstep(0.06, 0.62, cloud) * smoothstep(-0.25, 0.3, fbm(p*1.6 - o, 3));
  gl_FragColor = vec4(vein, water, fissure, cloud);
}`;

// region warp (rgb) and hive clustering (a), small: both are smooth
const WARP = /* glsl */`
${HEAD}
void main(){
  vec3 p = faceDir();
  gl_FragColor = vec4(regionWarp(p), smoothstep(0.1, 0.5, fbm(p*8.0 + 31.0 + uSeed, 4)));
}`;

export function bakePlanet(renderer, seeds, runSeed) {
  const sites = Array.from({ length: MAX_SEEDS }, (_, i) => {
    const s = seeds[i] || seeds[0];
    return new THREE.Vector4(s.dir.x, s.dir.y, s.dir.z, s.kind);
  });
  const uniforms = { uFace: { value: 0 }, uSize: { value: 1 }, uSeed: { value: (runSeed % 997) / 61 }, uSites: { value: sites } };
  const quad = new FullScreenQuad();
  const prev = renderer.getRenderTarget();
  const run = (frag, size, type) => {
    const rt = new THREE.WebGLCubeRenderTarget(size, { type, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: frag, depthTest: false, depthWrite: false });
    quad.material = mat;
    uniforms.uSize.value = size;
    for (let f = 0; f < 6; f++) {
      uniforms.uFace.value = f;
      renderer.setRenderTarget(rt, f);
      quad.render(renderer);
    }
    mat.dispose();
    return rt;
  };
  const land = run(LAND, 1024, THREE.HalfFloatType);
  const data = run(DATA, 768, THREE.UnsignedByteType);
  const warp = run(WARP, 192, THREE.HalfFloatType);
  renderer.setRenderTarget(prev);
  quad.dispose();
  return { land, data, warp, dispose() { land.dispose(); data.dispose(); warp.dispose(); } };
}
