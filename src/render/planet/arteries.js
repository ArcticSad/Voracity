// Paths between regions: arched arteries lying over the land.
import * as THREE from 'three';
import { AMP, SEA } from './glsl.js';

const VERT = /* glsl */`
uniform samplerCube tLand; uniform float uTime, uState, uLen, uThin;
attribute vec3 aOff; attribute float aT, aLift;
varying vec3 vNrm, vPos; varying float vT;
void main(){
  vec3 d = normalize(position);
  float h = texture(tLand, d).a;
  // the next step swells with a travelling pulse
  float pulse = uState == 1.0 ? pow(max(0.0, sin((aT*uLen*26.0 - uTime*3.2))), 8.0) : 0.0;
  vec3 p = d * (1.0 + (h - ${SEA}) * ${AMP} + aLift) + aOff * (1.0 + pulse*0.75) * uThin;
  vNrm = normalize(normal); vPos = p; vT = aT;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const FRAG = /* glsl */`
uniform float uTime, uState, uGrow, uLen; uniform vec3 uColor, uSun, uCam;
varying vec3 vNrm, vPos; varying float vT;
void main(){
  vec3 N = normalize(vNrm), up = normalize(vPos), V = normalize(uCam - vPos);
  float mu = dot(up, uSun);
  float day = smoothstep(-0.1, 0.2, mu);
  float knot = 0.5 + 0.5*sin(vT*uLen*190.0 + sin(vT*uLen*61.0)*2.0);
  vec3 base = vec3(0.075, 0.035, 0.022);          // dried sinew: a way not yet open
  vec3 glow = vec3(0.0);
  if (uState == 1.0) {
    float pulse = pow(max(0.0, sin(vT*uLen*26.0 - uTime*3.2)), 8.0);
    base = mix(vec3(0.3, 0.1, 0.035), vec3(0.75, 0.46, 0.16), pulse);
    glow = vec3(0.07, 0.03, 0.008) + vec3(0.55, 0.3, 0.08)*pulse;
  } else if (uState == 2.0 && vT <= uGrow) {
    base = uColor * (0.8 + 0.6*knot);
    glow = uColor * 0.16 + uColor * smoothstep(0.08, 0.0, uGrow - vT) * step(uGrow, 0.999) * 0.8;
  }
  float diff = max(dot(N, uSun), 0.0)*day;
  vec3 col = base * (0.8 + 0.2*knot) * (vec3(1.0, 0.8, 0.6)*diff*2.0 + mix(vec3(0.06, 0.07, 0.11), vec3(0.3, 0.27, 0.27), day));
  col += vec3(1.0, 0.8, 0.6) * pow(max(dot(N, normalize(uSun + V)), 0.0), 30.0) * 0.35 * day;
  col += glow;
  gl_FragColor = vec4(col, 1.0);
}`;

export function createArteries(run, at, maps, sunUniforms) {
  const group = new THREE.Group();
  const edges = [];
  const SEG = 72, SIDES = 7;
  run.edges.forEach(([a, b], k) => {
    const A = at.get(a).dir, B = at.get(b).dir;
    const angle = A.angleTo(B);
    const axis = new THREE.Vector3().crossVectors(A, B).normalize();
    const centre = (t) => {
      // meander off the great circle like something that grew there
      const wob = Math.sin(t * Math.PI) * (Math.sin(t * 9.4 + k * 2.1) * 0.021 + Math.sin(t * 23 + k) * 0.008 + Math.sin(t * 47 + k * 3) * 0.003);
      return A.clone().applyAxisAngle(axis, angle * t).addScaledVector(axis, wob).normalize();
    };
    const lift = (t) => 0.0035 + Math.pow(Math.sin(t * Math.PI), 0.8) * 0.03 * Math.min(1.4, angle / 0.5);
    const pos = [], nrm = [], off = [], ts = [], lifts = [], index = [];
    // the trunk, then a thin runner that winds about it and strays
    for (const runner of [false, true]) for (let i = 0; i <= SEG; i++) {
      const t = i / SEG, c = centre(t);
      const twist = t * angle * 42 + k * 1.7;
      const next = centre(Math.min(1, t + 0.01)), prev = centre(Math.max(0, t - 0.01));
      const tan = next.multiplyScalar(1 + lift(Math.min(1, t + 0.01))).sub(prev.multiplyScalar(1 + lift(Math.max(0, t - 0.01)))).normalize();
      const side = new THREE.Vector3().crossVectors(tan, c).normalize();
      const up = new THREE.Vector3().crossVectors(side, tan).normalize();
      const flare = Math.pow(Math.abs(t - 0.5) * 2, 6);
      const r = runner ? 0.34 + Math.sin(t * 31 + k) * 0.08 + flare * 0.3 : 1 + flare * 1.6 + Math.sin(t * 41 + k) * 0.24 + Math.sin(t * 97) * 0.12;
      // how far the runner strays from the trunk, in trunk widths
      const stray = runner ? (1.25 + Math.sin(t * 13 + k) * 0.7) * Math.sin(t * Math.PI) + flare * 2 : 0;
      const sx = Math.cos(twist) * stray * 1.5, sy = Math.sin(twist) * stray * 0.6;
      for (let j = 0; j < SIDES; j++) {
        const q = (j / SIDES) * Math.PI * 2;
        const o = side.clone().multiplyScalar(Math.cos(q) * r + sx).addScaledVector(up, Math.sin(q) * r + sy);
        pos.push(c.x, c.y, c.z);
        off.push(o.x, o.y, o.z);
        nrm.push(side.x * Math.cos(q) + up.x * Math.sin(q), side.y * Math.cos(q) + up.y * Math.sin(q), side.z * Math.cos(q) + up.z * Math.sin(q));
        ts.push(t);
        lifts.push(lift(t));
        if (i < SEG) {
          const row = (runner ? SEG + 1 : 0) + i;
          const p = row * SIDES + j, n = row * SIDES + ((j + 1) % SIDES);
          index.push(p, n, p + SIDES, n, n + SIDES, p + SIDES);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute('aOff', new THREE.Float32BufferAttribute(off, 3));
    g.setAttribute('aT', new THREE.Float32BufferAttribute(ts, 1));
    g.setAttribute('aLift', new THREE.Float32BufferAttribute(lifts, 1));
    g.setIndex(index);
    const uniforms = {
      tLand: { value: maps.land.texture }, uSun: sunUniforms.uSun, uCam: sunUniforms.uCam, uTime: sunUniforms.uTime,
      uState: { value: 0 }, uThin: { value: 1 }, uGrow: { value: 1 }, uLen: { value: angle }, uColor: { value: new THREE.Color() },
    };
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG }));
    mesh.frustumCulled = false;
    group.add(mesh);
    edges.push({ a, b, uniforms, mesh, radius: (w) => scale(g, off, w) });
  });
  /** tube thickness is baked into aOff; set it once, per state */
  function scale(g, unit, w) {
    const attr = g.attributes.aOff;
    for (let i = 0; i < unit.length; i++) attr.array[i] = unit[i] * w;
    attr.needsUpdate = true;
  }
  return {
    group, edges,
    dispose() { for (const m of group.children) { m.geometry.dispose(); m.material.dispose(); } },
  };
}
