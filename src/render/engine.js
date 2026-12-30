// Renderer, lights, sky environment, shadow fitting and post chain (AO, bloom, grade, SMAA).
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { getNoiseTextures } from './noiseTex.js';

const biomeMods = import.meta.glob('../config/biomes.js', { eager: true });

const FALLBACK = {
  dunes: { ground: ['#b98a50', '#d2a768', '#96683c'], rock: '#8c6444', sun: { color: '#ffd6a0', intensity: 3.4, elev: 30, azim: 130 }, sky: '#9fb4cc', fog: '#c9a77a' },
  boneflats: { ground: ['#b8ad98', '#cfc6b2', '#8f8270'], rock: '#8d8272', sun: { color: '#ffe2bc', intensity: 3.0, elev: 32, azim: 140 }, sky: '#a8b8c8', fog: '#c8bfae' },
  redmarsh: { ground: ['#4e3526', '#5a422e', '#2c1f19'], rock: '#453c31', sun: { color: '#ffc28a', intensity: 3.4, elev: 27, azim: 120 }, sky: '#8a8a9a', fog: '#7a4a38' },
  fungal: { ground: ['#80602e', '#96723a', '#503a20'], rock: '#645a44', sun: { color: '#ffdc9c', intensity: 3.2, elev: 31, azim: 135 }, sky: '#90a89c', fog: '#8a8a58' },
  caldera: { ground: ['#2c2724', '#3d3530', '#191615'], rock: '#3a3230', sun: { color: '#ffb676', intensity: 3.8, elev: 26, azim: 125 }, sky: '#8088a0', fog: '#4a3a34' },
};

/** Biome by id or object, merged over fallbacks. */
export function getBiome(b) {
  if (b && typeof b === 'object') return { ...FALLBACK[b.id] || FALLBACK.dunes, ...b };
  let cfg = null;
  for (const m of Object.values(biomeMods)) {
    const list = m.BIOMES || m.default;
    cfg = Array.isArray(list) ? list.find((e) => e.id === b) : list?.[b];
  }
  return { id: FALLBACK[b] ? b : 'dunes', ...(FALLBACK[b] || FALLBACK.dunes), ...(cfg || {}) };
}

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const pass = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({
  vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, ...extra,
});

const AO_FRAG = `
uniform sampler2D tDepth; uniform mat4 uProj, uInvProj; uniform vec2 uRes; uniform float uRadius; uniform int uSamples;
varying vec2 vUv;
vec3 viewPos(vec2 uv){
  float d = texture2D(tDepth, uv).x;
  vec4 p = uInvProj * vec4(uv*2.0-1.0, d*2.0-1.0, 1.0);
  return p.xyz / p.w;
}
void main(){
  float d = texture2D(tDepth, vUv).x;
  if (d >= 0.99999) { gl_FragColor = vec4(1.0, 1000.0, 0.0, 1.0); return; }
  vec3 P = viewPos(vUv);
  vec2 t = 1.0 / uRes;
  vec3 r = viewPos(vUv + vec2(t.x, 0.0)) - P, l = P - viewPos(vUv - vec2(t.x, 0.0));
  vec3 u = viewPos(vUv + vec2(0.0, t.y)) - P, b = P - viewPos(vUv - vec2(0.0, t.y));
  vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b));
  float rad = uRadius * 0.5 * uProj[1][1] / -P.z;
  float rot = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  float occ = 0.0;
  for (int i = 0; i < 16; i++) {
    if (i >= uSamples) break;
    float k = (float(i) + 0.5) / float(uSamples);
    float a = rot + float(i) * 2.399963;
    vec2 o = vec2(cos(a) * uRes.y / uRes.x, sin(a)) * rad * (0.12 + 0.88 * k);
    vec3 v = viewPos(vUv + o) - P;
    float vv = dot(v, v);
    float range = max(0.0, 1.0 - vv / (uRadius * uRadius * 1.6));
    occ += max(0.0, dot(v, N) - 0.025) / (sqrt(vv) + 0.02) * range;
  }
  float ao = clamp(1.0 - occ / float(uSamples) * 2.1, 0.0, 1.0);
  gl_FragColor = vec4(ao, -P.z, 0.0, 1.0);
}`;

const BLUR_FRAG = `
uniform sampler2D tAO; uniform vec2 uDir; varying vec2 vUv;
void main(){
  vec2 c = texture2D(tAO, vUv).rg; float sum = c.r, w = 1.0;
  for (int i = -3; i <= 3; i++) {
    if (i == 0) continue;
    vec2 s = texture2D(tAO, vUv + uDir * float(i)).rg;
    float k = max(0.0, 1.0 - abs(s.g - c.g) * 1.6) * (1.0 - abs(float(i)) * 0.2);
    sum += s.r * k; w += k;
  }
  gl_FragColor = vec4(sum / w, c.g, 0.0, 1.0);
}`;

// AO, then atmosphere in world space: drifting cloud shadows, heat shimmer, low mist
const COMP_FRAG = `
uniform sampler2D tColor, tAO, tDepth, tNoise; uniform mat4 uInvViewProj;
uniform float uAO, uTime, uCloud, uShimmer, uMist; uniform vec3 uMistCol; varying vec2 vUv;
void main(){
  vec2 uv = vUv;
  if (uShimmer > 0.0) {
    float far = smoothstep(0.3, 1.0, uv.y);
    uv.x += sin(uv.y * 190.0 - uTime * 5.0 + sin(uv.x * 23.0 + uTime) * 2.0) * 0.00065 * far * uShimmer;
  }
  vec3 c = texture2D(tColor, uv).rgb;
  float ao = texture2D(tAO, uv).r;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  ao = mix(1.0, ao, uAO * (1.0 - 0.45 * smoothstep(0.15, 1.2, lum)));
  c *= ao;
  float d = texture2D(tDepth, uv).x;
  if (d < 0.99999) {
    vec4 h = uInvViewProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    vec3 w = h.xyz / h.w;
    vec2 p = w.xz - uTime * vec2(1.1, -0.55);
    float n = texture2D(tNoise, p / 95.0).r * 0.75 + texture2D(tNoise, p / 37.0 + 0.3).r * 0.25;
    float cloud = smoothstep(0.47, 0.62, n) * uCloud;
    c *= mix(vec3(1.0), vec3(0.62, 0.67, 0.78), cloud);
    if (uMist > 0.0) {
      vec2 q = w.xz - uTime * vec2(0.45, -0.2);
      float m = texture2D(tNoise, q / 29.0 + 0.7).r * 0.7 + texture2D(tNoise, q / 11.0 - uTime * 0.004).r * 0.3;
      m = smoothstep(0.47, 0.72, m) * (1.0 - smoothstep(0.1, 1.3, w.y)) * uMist;
      c = mix(c, uMistCol, m * smoothstep(0.004, 0.06, lum));
    }
  }
  gl_FragColor = vec4(c, 1.0);
}`;

const GRADE_FRAG = `
uniform sampler2D tColor; uniform float uExposure, uTime, uGrain; uniform vec3 uShadowTint; varying vec2 vUv;
vec3 tone(vec3 c){
  // linear up to a knee, smooth shoulder above, highlights drift to white
  float peak = max(c.r, max(c.g, c.b));
  if (peak <= 0.62) return c;
  float np = 1.0 - 0.1444 / (peak - 0.24);
  c *= np / peak;
  return mix(c, vec3(np), 1.0 - 1.0 / (0.16 * (peak - np) + 1.0));
}
void main(){
  vec3 c = tone(texture2D(tColor, vUv).rgb * uExposure);
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c));
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(lum), c, 0.85);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.3);
  c *= mix(vec3(1.0), vec3(1.035, 1.005, 0.95), smoothstep(0.45, 0.95, lum));
  c += uShadowTint * (1.0 - smoothstep(0.0, 0.45, lum));
  vec2 q = vUv - 0.5;
  c *= 1.0 - 0.11 * smoothstep(0.38, 0.85, length(q * vec2(1.05, 1.0)));
  float g = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 91.7, vec2(12.9898, 78.233))) * 43758.5453);
  c += (g - 0.5) * uGrain;
  gl_FragColor = vec4(c, 1.0);
}`;

const QUALITY = {
  low: { dpr: 0.8, shadow: 2048, ao: 0, bloom: false, smaa: true },
  medium: { dpr: 1, shadow: 2048, ao: 8, bloom: true, smaa: true },
  high: { dpr: 1, shadow: 4096, ao: 12, bloom: true, smaa: true },
};

export function createEngine(canvas, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0c0806');
  const camera = new THREE.PerspectiveCamera(28, 16 / 9, 2, 500);
  camera.position.set(30, 40, 30);
  camera.lookAt(0, 0, 0);

  const sun = new THREE.DirectionalLight('#ffd6a0', 3.4);
  sun.castShadow = true;
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.035;
  sun.shadow.radius = 2.2;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight('#9fb4cc', '#7a5030', 0.55);
  scene.add(hemi);
  const sunDir = new THREE.Vector3(0.5, 0.5, 0.3).normalize();

  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;
  function buildEnv(skyCol, groundCol, sunCol) {
    const env = new THREE.Scene();
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: { sky: { value: skyCol }, ground: { value: groundCol }, sunCol: { value: sunCol }, dir: { value: sunDir } },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: `uniform vec3 sky, ground, sunCol, dir; varying vec3 vD;
        void main(){ vec3 d = normalize(vD);
          vec3 c = mix(ground*0.5, sky, smoothstep(-0.15, 0.25, d.y));
          c = mix(c, sky*0.55, smoothstep(0.3, 1.0, d.y));
          c += sunCol * (pow(max(dot(d,dir),0.0), 60.0)*6.0 + pow(max(dot(d,dir),0.0), 6.0)*0.35);
          // broad soft cards give wet surfaces glints from the camera side
          c += vec3(1.0,0.93,0.85) * pow(max(dot(d, normalize(vec3(-dir.x, 0.7, -dir.z))),0.0), 40.0) * 2.0;
          gl_FragColor = vec4(c,1.0); }`,
    });
    env.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mat));
    envRT?.dispose();
    envRT = pmrem.fromScene(env, 0.02);
    scene.environment = envRT.texture;
    mat.dispose();
  }

  const hdr = { type: THREE.HalfFloatType, depthBuffer: false };
  const rtScene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
  const rtAO = new THREE.WebGLRenderTarget(4, 4, hdr), rtAO2 = new THREE.WebGLRenderTarget(4, 4, hdr);
  const rtComp = new THREE.WebGLRenderTarget(4, 4, hdr);
  const rtLDR = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
  const aoMat = pass(AO_FRAG, {
    tDepth: { value: rtScene.depthTexture }, uProj: { value: camera.projectionMatrix },
    uInvProj: { value: camera.projectionMatrixInverse }, uRes: { value: new THREE.Vector2() },
    uRadius: { value: 1.1 }, uSamples: { value: 12 },
  });
  const blurMat = pass(BLUR_FRAG, { tAO: { value: null }, uDir: { value: new THREE.Vector2() } });
  const compMat = pass(COMP_FRAG, {
    tColor: { value: rtScene.texture }, tAO: { value: rtAO.texture }, uAO: { value: 0.95 },
    tDepth: { value: rtScene.depthTexture }, tNoise: { value: getNoiseTextures().detail }, uInvViewProj: { value: new THREE.Matrix4() },
    uTime: { value: 0 }, uCloud: { value: 0.6 }, uShimmer: { value: 0 }, uMist: { value: 0 }, uMistCol: { value: new THREE.Color(0.3, 0.36, 0.33) },
  });
  const gradeMat = pass(GRADE_FRAG, {
    tColor: { value: rtComp.texture }, uExposure: { value: 1.12 }, uTime: { value: 0 }, uGrain: { value: 0.022 },
    uShadowTint: { value: new THREE.Vector3(-0.002, 0.002, 0.012) },
  });
  const copyMat = pass('uniform sampler2D tColor; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tColor, vUv); }', { tColor: { value: rtLDR.texture } });
  const quad = new FullScreenQuad(gradeMat);
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.18, 0.35, 2.7);
  const smaa = new SMAAPass();
  smaa.renderToScreen = true;

  let quality = opts.quality || 'high';
  let shakeAmt = 0, time = 0, width = 0, height = 0;

  function resize(w, h) {
    width = w || canvas.clientWidth || window.innerWidth;
    height = h || canvas.clientHeight || window.innerHeight;
    const q = QUALITY[quality];
    // cap internal resolution near 1080p-class pixel counts
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5) * q.dpr;
    dpr = Math.min(dpr, Math.sqrt(2560 * 1440 / (width * height)));
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    const W = Math.max(2, Math.round(width * dpr)), H = Math.max(2, Math.round(height * dpr));
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    rtScene.setSize(W, H); rtComp.setSize(W, H); rtLDR.setSize(W, H);
    const hw = Math.ceil(W / 2), hh = Math.ceil(H / 2);
    rtAO.setSize(hw, hh); rtAO2.setSize(hw, hh);
    aoMat.uniforms.uRes.value.set(hw, hh);
    bloom.setSize(W, H);
    smaa.setSize(W, H);
  }

  function applyQuality() {
    const q = QUALITY[quality];
    if (sun.shadow.mapSize.x !== q.shadow) {
      sun.shadow.mapSize.set(q.shadow, q.shadow);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    aoMat.uniforms.uSamples.value = q.ao;
    resize(width, height);
  }

  // ---- shadow camera fit: bounding sphere of visible ground, texel snapped ----
  const pts = Array.from({ length: 8 }, () => new THREE.Vector3());
  const center = new THREE.Vector3(), ray = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
  function fitShadow() {
    camera.updateMatrixWorld();
    let n = 0;
    center.set(0, 0, 0);
    for (const planeY of [0, 2.5]) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      ray.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
      let t = ray.y < -0.02 ? (planeY - camera.position.y) / ray.y : 150;
      t = Math.min(Math.max(t, 0), 160);
      pts[n].copy(camera.position).addScaledVector(ray, t);
      center.add(pts[n++]);
    }
    center.multiplyScalar(1 / n);
    let r = 0;
    for (const p of pts) r = Math.max(r, p.distanceTo(center));
    r = Math.ceil((r + 2) / 6) * 6;
    right.set(0, 1, 0).cross(sunDir).normalize();
    up.copy(sunDir).cross(right).normalize();
    const texel = (2 * r) / sun.shadow.mapSize.x;
    const cx = center.dot(right), cy = center.dot(up);
    center.addScaledVector(right, Math.round(cx / texel) * texel - cx);
    center.addScaledVector(up, Math.round(cy / texel) * texel - cy);
    sun.target.position.copy(center);
    sun.position.copy(center).addScaledVector(sunDir, r + 40);
    sun.target.updateMatrixWorld();
    const c = sun.shadow.camera;
    if (c.right !== r) {
      c.left = c.bottom = -r; c.right = c.top = r;
      c.near = 1; c.far = 2 * r + 80;
      c.updateProjectionMatrix();
    }
  }

  function setBiome(b) {
    const bi = getBiome(b);
    const s = bi.sun || FALLBACK.dunes.sun;
    let elev = s.elev ?? 30, azim = s.azim ?? 130;
    if (Math.abs(elev) <= 1.6) { elev = THREE.MathUtils.radToDeg(elev); azim = THREE.MathUtils.radToDeg(azim); }
    elev = THREE.MathUtils.clamp(elev + 14, 36, 48);
    const e = THREE.MathUtils.degToRad(elev), a = THREE.MathUtils.degToRad(azim);
    sunDir.set(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a));
    const sunCol = new THREE.Color(s.color ?? '#ffd6a0');
    sun.color.copy(sunCol).lerp(new THREE.Color('#fff4e4'), 0.3);
    sun.intensity = THREE.MathUtils.clamp(s.intensity ?? 3.3, 2.6, 4.5) * 1.22;
    const sky = new THREE.Color(bi.sky ?? '#9fb4cc');
    const ground = new THREE.Color(bi.ground?.[0] ?? '#a07848');
    hemi.color.copy(sky).lerp(new THREE.Color('#a4bce8'), 0.65);
    hemi.groundColor.copy(ground).lerp(new THREE.Color('#b08868'), 0.4);
    hemi.intensity = 1.45;
    scene.environmentIntensity = 0.42;
    buildEnv(sky.clone(), ground.clone(), sunCol.clone());
    // dark ground gets a longer exposure so ash and mud stay readable
    const lum = ground.r * 0.2126 + ground.g * 0.7152 + ground.b * 0.0722;
    gradeMat.uniforms.uExposure.value = 1.22 * THREE.MathUtils.clamp(Math.pow(0.24 / lum, 0.22), 0.8, 1.35);
    compMat.uniforms.uCloud.value = { dunes: 0.6, boneflats: 0.55, redmarsh: 0.5, fungal: 0.6, caldera: 0.45, reef: 0.5, archive: 0.6 }[bi.id] ?? 0.55;
    compMat.uniforms.uShimmer.value = bi.id === 'dunes' ? 1 : 0;
    compMat.uniforms.uMist.value = bi.id === 'redmarsh' ? 0.34 : bi.id === 'archive' ? 0.2 : bi.id === 'reef' ? 0.14 : 0;
    scene.background.copy(new THREE.Color(bi.fog ?? '#b7946a')).multiplyScalar(0.55);
    return bi;
  }

  function blit(mat, target) {
    quad.material = mat;
    renderer.setRenderTarget(target);
    quad.render(renderer);
  }

  const saved = new THREE.Vector3();
  function render(dt = 1 / 60) {
    time += dt;
    const q = QUALITY[quality];
    renderer.info.reset();
    saved.copy(camera.position);
    if (shakeAmt > 0.002) {
      camera.position.x += (Math.sin(time * 71) + Math.sin(time * 37)) * 0.5 * shakeAmt;
      camera.position.y += Math.sin(time * 53) * shakeAmt * 0.6;
      camera.position.z += (Math.sin(time * 61) + Math.sin(time * 29)) * 0.5 * shakeAmt;
      shakeAmt *= Math.exp(-dt * 7);
    } else shakeAmt = 0;
    fitShadow();
    renderer.setRenderTarget(rtScene);
    renderer.render(scene, camera);
    if (q.ao) {
      blit(aoMat, rtAO);
      blurMat.uniforms.tAO.value = rtAO.texture; blurMat.uniforms.uDir.value.set(1 / rtAO.width, 0); blit(blurMat, rtAO2);
      blurMat.uniforms.tAO.value = rtAO2.texture; blurMat.uniforms.uDir.value.set(0, 1 / rtAO.height); blit(blurMat, rtAO);
    }
    compMat.uniforms.uAO.value = q.ao ? 0.8 : 0;
    compMat.uniforms.uTime.value = time;
    compMat.uniforms.uInvViewProj.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    blit(compMat, rtComp);
    if (q.bloom) {
      const ac = renderer.autoClear;
      renderer.autoClear = false;
      bloom.render(renderer, null, rtComp, dt, false);
      renderer.autoClear = ac;
    }
    gradeMat.uniforms.uTime.value = time;
    blit(gradeMat, rtLDR);
    if (q.smaa) smaa.render(renderer, null, rtLDR);
    else blit(copyMat, null);
    camera.position.copy(saved);
  }

  const engine = {
    renderer, scene, camera, sun, hemi, sunDir, setBiome, resize, render,
    get quality() { return quality; },
    set quality(v) { if (QUALITY[v]) { quality = v; applyQuality(); } },
    shake(n = 0.3) { shakeAmt = Math.min(0.8, shakeAmt + n * 0.25); },
    dispose() {
      window.removeEventListener('resize', onResize);
      for (const t of [rtScene, rtAO, rtAO2, rtComp, rtLDR]) t.dispose();
      envRT?.dispose(); pmrem.dispose(); bloom.dispose(); smaa.dispose(); quad.dispose();
      renderer.dispose();
    },
  };
  const onResize = () => resize();
  window.addEventListener('resize', onResize);
  applyQuality();
  setBiome('dunes');
  return engine;
}
