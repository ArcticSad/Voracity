// Sparse stars and the broken moon.
import * as THREE from 'three';
import { mulberry32 } from '../../sim/util.js';
import { NOISE } from './glsl.js';

export function createStars() {
  const rng = mulberry32(911), pos = [], col = [];
  for (let i = 0; i < 1500; i++) {
    const z = rng() * 2 - 1, a = rng() * Math.PI * 2, s = Math.sqrt(1 - z * z);
    pos.push(s * Math.cos(a) * 80, z * 80, s * Math.sin(a) * 80);
    const b = 0.04 + Math.pow(rng(), 6) * 0.75, warm = rng();
    col.push(b * (0.85 + warm * 0.3), b * 0.9, b * (1.15 - warm * 0.3));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const points = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.8, sizeAttenuation: false, vertexColors: true, depthWrite: false }));
  points.frustumCulled = false;
  return { points, dispose() { g.dispose(); points.material.dispose(); } };
}

const VERT = 'attribute float aCut; varying vec3 vP, vW; varying float vCut; void main(){ vP = position; vCut = aCut; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }';
const FRAG = /* glsl */`
${NOISE}
uniform vec3 uSun; varying vec3 vP, vW; varying float vCut;
void main(){
  vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
  float n = fbm(vP*3.0, 5), m = fbm(vP*9.0 + 4.0, 4);
  float e = 0.04;
  vec3 g = vec3(fbm((vP+vec3(e,0,0))*7.0, 3), fbm((vP+vec3(0,e,0))*7.0, 3), fbm((vP+vec3(0,0,e))*7.0, 3)) - fbm(vP*7.0, 3);
  vec3 S = normalize(mix(normalize(vP), N, 0.35 + vCut*0.6));
  S = normalize(S - (g - S*dot(g, S)) * 1.6);
  vec3 albedo = mix(vec3(0.09, 0.085, 0.085), vec3(0.3, 0.27, 0.23), smoothstep(-0.25, 0.3, n)) * (1.0 + m*0.5);
  albedo = mix(albedo, vec3(0.085, 0.05, 0.042), vCut);   // the torn face
  float d = max(dot(S, uSun), 0.0);
  gl_FragColor = vec4(albedo * (vec3(1.0, 0.85, 0.68)*d*2.3 + vec3(0.012, 0.016, 0.028)), 1.0);
}`;

export function createMoon(sun) {
  const rng = mulberry32(37);
  const group = new THREE.Group();
  const material = new THREE.ShaderMaterial({ uniforms: { uSun: { value: sun } }, vertexShader: VERT, fragmentShader: FRAG });
  const bumps = Array.from({ length: 70 }, () => {
    const v = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize();
    return { v, r: 0.08 + Math.pow(rng(), 3) * 0.45 };
  });
  const body = (radius, detail, cut) => {
    const g = new THREE.IcosahedronGeometry(1, detail);
    const p = g.attributes.position, v = new THREE.Vector3(), flags = new Float32Array(p.count);
    const axis = new THREE.Vector3(0.75, 0.55, 0.36).normalize();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      let r = 1;
      for (const b of bumps) {
        const d = v.angleTo(b.v) / b.r;
        if (d < 1.3) r += b.r * 0.09 * (d < 1 ? d * d - 1 + 0.25 * d * d * d * d : 0.25 * (1.3 - d) / 0.3);
      }
      v.multiplyScalar(r * radius);
      if (cut) {
        // shear a great wedge away along a jagged plane
        const jag = Math.sin(v.y * 17) * 0.05 + Math.sin(v.z * 29 + v.x * 11) * 0.035 + Math.sin(v.x * 7 - v.y * 5) * 0.08;
        const over = v.dot(axis) - radius * (0.22 + jag);
        if (over > 0) { v.addScaledVector(axis, -over * (1 - 0.06 * Math.sin(v.y * 40))); flags[i] = 1; }
      }
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.setAttribute('aCut', new THREE.BufferAttribute(flags, 1));
    return new THREE.Mesh(g, material);
  };
  group.add(body(1, 24, true));
  const shards = [];
  for (let i = 0; i < 46; i++) {
    const r = i < 4 ? 0.13 - i * 0.018 : 0.012 + Math.pow(rng(), 3) * 0.05;
    const m = body(r, 1, false);
    const t = rng();
    m.position.set(0.75 + t * 0.8 + (rng() - 0.5) * 0.3, 0.55 + t * 0.35 - t * t * 0.7 + (rng() - 0.5) * 0.3, 0.3 + (rng() - 0.5) * 0.5);
    m.scale.set(1, 0.55 + rng() * 0.4, 0.7 + rng() * 0.3);
    m.rotation.set(rng() * 6, rng() * 6, rng() * 6);
    m.userData.spin = (rng() - 0.5) * 0.12;
    shards.push(m);
    group.add(m);
  }
  return {
    group,
    update(dt) { for (const s of shards) s.rotation.y += s.userData.spin * dt; },
    dispose() { for (const m of group.children) m.geometry.dispose(); material.dispose(); },
  };
}
