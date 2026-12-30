// Omens in the world: a ring that fills with whoever is claiming it, a strand standing out of the ground,
// and what lies at its foot. Reads world.omens, never changes it.
import * as THREE from 'three';
import { doubleHelix, relicModel } from '../geneart.js';
import { modelGroup } from '../models.js';
import { OMEN_BY_ID } from '../../config/omens.js';
import { STRAINS } from '../../config/strains.js';
import { F } from './atlas.js';

const TAU = Math.PI * 2, R = (a, b) => a + Math.random() * (b - a);
const RING = /* glsl */`
uniform float uTime, uClaim, uAlpha, uFight, uOpen; uniform vec3 uColor, uTeam; varying vec2 vUv;
void main(){
  float r = vUv.x, a = vUv.y;                       // a: 0..1 round the circle
  float rim = smoothstep(0.035, 0.0, abs(r - 0.955));
  float track = smoothstep(0.055, 0.03, abs(r - 0.86));
  float full = track * step(a, uClaim);
  float notch = track * step(0.82, fract(a * 36.0)) * (1.0 - step(a, uClaim));
  float wave = smoothstep(0.93, 1.0, sin(r * 13.0 - uTime * 2.2)) * (1.0 - r) * 0.35;
  float glow = pow(r, 5.0) * 0.16 * step(r, 0.99);
  float beat = mix(1.0, 0.55 + 0.45 * sin(uTime * 14.0), uFight);
  float dash = mix(step(0.5, fract(a * 24.0 + uTime * 0.25)), 1.0, uOpen);
  vec3 col = uColor * (rim * dash * 1.1 + wave + glow + notch * 0.45);
  col += uTeam * full * 1.5 * beat;
  float al = clamp(max(rim * dash, max(full, notch * 0.6)) + wave + glow, 0.0, 1.0) * uAlpha;
  if (al < 0.01) discard;
  gl_FragColor = vec4(col, al);
}`;
const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

function ringGeo(x, z, r, ground) {
  const nu = 14, nv = 96, pos = [], uv = [], ind = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const a = (j / nv) * TAU, k = (i / nu) * r, px = x + Math.cos(a) * k, pz = z + Math.sin(a) * k;
    pos.push(px, ground(px, pz) + 0.12, pz); uv.push(i / nu, j / nv);
    if (i < nu && j < nv) { const p = i * (nv + 1) + j, q = p + nv + 1; ind.push(p, p + 1, q, q, p + 1, q + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind);
  return g;
}

/** What lies at the foot of each: [model, x, z, size, yaw, roll] */
const AT_FOOT = {
  carcass: [['behemoth', 0, 0, 2.9, 0.6, 1.35]],
  strays: [['alpha', 0, 0.2, 1.3, 0.4, 0], ['prowler', -1.7, 0.7, 0.62, 1.4, 0], ['prowler', 1.6, 0.9, 0.62, -0.7, 0], ['spitjaw', 0.4, -1.7, 0.7, 2.6, 0]],
  geyser: [['spire*', 0.9, 0.2, 1.0, 0, 0], ['spire*', -0.8, -0.5, 0.8, 2, 0], ['boulder*', 0.1, 1.0, 0.6, 1, 0]],
  rain: [['coil*', 0, 0, 1.0, 0.4, 0], ['coil*', 1.3, -0.8, 0.6, 2.2, 0.2]],
  egg: [['behemoth', 0, 0, 0.9, 0.8, 0], ['fungus*', 1.5, 0.6, 0.6, 1, 0], ['fungus*', -1.4, -0.8, 0.5, 2, 0]],
  salve: [['fungus*', 1.1, 0.4, 0.8, 0, 0], ['fungus*', -1.0, -0.6, 0.65, 2, 0], ['fungus*', -0.5, 1.1, 0.5, 4, 0]],
};

export function createOmenFx(ctx, kit) {
  const { P, fx, ground, shake } = kit, root = new THREE.Group();
  root.name = 'fx-omens';
  ctx.scene.add(root);
  let cur = null, dying = [], time = 0;

  function build(a) {
    const def = OMEN_BY_ID[a.id], color = def.color, pale = new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.65).getStyle();
    const g = new THREE.Group(), y = ground(a.x, a.y);
    const ring = new THREE.Mesh(ringGeo(a.x, a.y, a.r, ground), new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: RING, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      uniforms: { uTime: { value: 0 }, uClaim: { value: 0 }, uAlpha: { value: 0 }, uFight: { value: 0 }, uOpen: { value: 0 }, uColor: { value: new THREE.Color(color) }, uTeam: { value: new THREE.Color('#fff') } },
    }));
    ring.renderOrder = 6; ring.frustumCulled = false;
    const tall = { bloom: 5.6, geyser: 4.2, cyst: 0, carcass: 3.4, strays: 0, salve: 3.2 }[a.id] ?? 0;
    const body = new THREE.Group();
    body.position.set(a.x, y, a.y);
    let strand = null;
    if (tall) {
      strand = doubleHelix({ path: (t) => new THREE.Vector3(Math.sin(t * 3) * 0.12, t * (tall + 0.8) - 0.8, 0), turns: tall * 0.3, radius: a.id === 'bloom' ? 0.6 : 0.42, tube: a.id === 'bloom' ? 0.1 : 0.07, color, accent: pale, rungs: 15, glow: 1.5, r: Math.random, up: [1, 0, 0.1] });
      if (a.id === 'carcass') strand.position.set(0.3, 0, 0);
      body.add(strand);
    }
    if (a.id === 'cyst') for (const [x, z, s] of [[0, 0, 2.6], [1.25, 0.5, 1.5], [-1.1, 0.75, 1.3], [-0.5, -1.2, 1.6], [0.95, -0.95, 1.05], [0.3, 1.4, 0.9]]) { const c = relicModel('orb', color, pale, s); c.position.set(x, s * 0.36, z); c.scale.set(1, 1.12, 1); c.rotation.y = x * 5; body.add(c); }
    for (const [kind, x, z, size, yaw, roll] of AT_FOOT[a.id] ?? []) {
      const m = modelGroup(kind, { color, size, yaw, phase: Math.random() });
      m.children[0].rotation.set(roll, yaw, 0, 'YXZ');
      // models are centred on their own middle: stand them on the ground, or lay them down in it
      m.position.set(x, ground(a.x + x, a.y + z) - y + size * (roll ? 0.3 : kind.endsWith('*') ? 0.62 : 0.5), z);
      m.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      body.add(m);
    }
    g.add(ring, body);
    root.add(g);
    cur = { n: a.n, id: a.id, x: a.x, z: a.y, r: a.r, g, ring, body, strand, color: new THREE.Color(color), rise: 0, acc: 0, fade: 1 };
    shake?.(0.25, a.x, a.y);
  }

  function dispose(o) {
    root.remove(o.g);
    // creature and prop geometry is cloned per group, so it is ours to free
    o.g.traverse((m) => { m.geometry?.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((k) => k?.dispose?.()); });
  }

  const mote = (o, big) => {
    const a = R(0, TAU), d = big ? R(0, 0.7) : Math.sqrt(Math.random()) * o.r * 0.9, x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d, y = ground(x, z);
    P.spawn({ x, z, y: y + 0.15, ground: y, frame: F.GLOW ?? F.SPARK ?? F.DUST, soft: 0, s0: R(0.06, 0.16) * (big ? 2 : 1), s1: 0.02, life: R(1.2, 2.6), a: 0.9, vy: R(0.5, 1.5) * (big ? 3 : 1), drag: 0.4, fadeIn: 0.15, hold: 0.3, add: 1, lit: 0, ...fx.rgb([o.color.r * 1.4, o.color.g * 1.4, o.color.b * 1.4]) });
  };

  function update(world, dt) {
    time += dt;
    const a = world.omens?.active;
    if (cur && (!a || a.n !== cur.n)) { dying.push(cur); cur = null; }
    if (a && !cur) build(a);
    if (cur) {
      const u = cur.ring.material.uniforms, open = a.phase === 'open';
      cur.rise = Math.min(1, cur.rise + dt / (open ? 2 : 14));
      const k = 1 - (1 - cur.rise) ** 2;
      cur.body.scale.set(1, Math.max(0.02, k), 1);
      u.uTime.value = time; u.uAlpha.value = Math.min(1, u.uAlpha.value + dt); u.uClaim.value += (a.claim - u.uClaim.value) * Math.min(1, dt * 8);
      u.uFight.value = a.contested ? 1 : 0; u.uOpen.value = open ? 1 : 0;
      if (a.by >= 0) u.uTeam.value.set(STRAINS[world.teams[a.by]?.strain]?.color ?? '#ffffff');
      if (cur.strand) cur.strand.rotation.y = time * 0.5;
      cur.acc += dt * (open ? 16 : 7);
      while (cur.acc > 1) { cur.acc--; mote(cur, cur.id === 'geyser' || Math.random() < 0.25); }
    }
    for (const o of dying) {
      o.fade -= dt / 1.4;
      o.ring.material.uniforms.uAlpha.value = Math.max(0, o.fade);
      o.body.scale.y = Math.max(0.01, o.fade);
      if (o.strand) o.strand.rotation.y += dt * 9;
      if (o.fade <= 0) dispose(o);
    }
    dying = dying.filter((o) => o.fade > 0);
  }

  function handle(e) {
    if (e.type !== 'omen' || e.phase !== 'claimed') return;
    const o = cur ?? dying.at(-1);
    if (o) for (let i = 0; i < 60; i++) mote(o, i % 2);
  }
  return { update, handle, dispose() { if (cur) dispose(cur); dying.forEach(dispose); cur = null; dying = []; ctx.scene.remove(root); } };
}
