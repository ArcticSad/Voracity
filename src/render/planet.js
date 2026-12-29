// The conquest planet: a real world seen from orbit, drawn on the battle renderer's canvas.
// The camera and sun stay put; the planet turns under them.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { STRAINS } from '../config/strains.js';
import { BIOMES } from '../config/biomes.js';
import { available } from '../meta/run.js';
import { getNoiseTextures } from './noiseTex.js';
import { GRADE_FRAG, AMP, SEA } from './planet/glsl.js';
import { layout, biomeSeeds, MAX_NODES, REGION_R } from './planet/layout.js';
import { bakePlanet } from './planet/bake.js';
import { createSurface } from './planet/surface.js';
import { createArteries } from './planet/arteries.js';
import { createStars, createMoon } from './planet/sky.js';

const FIGHT = new Set(['battle', 'elite', 'boss']);
const FOV = 28;
const FACE = new THREE.Vector3(-0.1, 0.03, 1).normalize(); // where a focused region is turned to: lit, a little left
const ease = (t) => t * t * (3 - 2 * t);
const clamp = THREE.MathUtils.clamp;

export function createPlanetView({ renderer, run, reduced = false, grow = null }) {
  const t0 = performance.now();
  const at = layout(run);
  const maps = bakePlanet(renderer, biomeSeeds(run, at), run.seed);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0.0021, 0.0019, 0.0024);
  const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.01, 200);
  const planet = new THREE.Group();
  const surface = createSurface(maps);
  const arteries = createArteries(run, at, maps, surface.uniforms);
  planet.add(surface.group, arteries.group);
  const stars = createStars();
  const sun = new THREE.Vector3(-0.6, 0.38, 0.7).normalize();
  const moon = createMoon(sun);
  scene.add(planet, stars.points, moon.group);

  // ---------- conquest state ----------
  const u = surface.uniforms;
  const nodes = run.nodes.slice(0, MAX_NODES);
  const index = new Map(nodes.map((n, i) => [n.id, i]));
  const taken = new Set(run.history.map((h) => h.id));
  const open = new Set(available(run).map((n) => n.id));
  const mine = new THREE.Color(STRAINS[run.strain].color);
  const growing = grow && taken.has(grow) ? { id: grow, t: reduced ? 9 : 0 } : null;
  const reachOf = (n) => {
    if (taken.has(n.id)) return 0.21;
    if (n.type === 'boss') return 0;
    return FIGHT.has(n.type) ? (n.type === 'elite' ? 0.11 : 0.085) : 0;
  };
  nodes.forEach((n, i) => {
    const d = at.get(n.id).dir;
    u.uSeeds.value[i].set(d.x, d.y, d.z, reachOf(n));
    const c = taken.has(n.id) ? mine : new THREE.Color(STRAINS[n.rival]?.color || '#777');
    // rival colours sit duller than the player's own
    const k = taken.has(n.id) ? 1 : 0.6;
    u.uTint.value[i].set(c.r * k, c.g * k, c.b * k, taken.has(n.id) ? 1 : 0);
  });
  const boss = nodes.find((n) => n.type === 'boss');
  if (boss) {
    const d = at.get(boss.id).dir;
    // it festers wider with every front that falls
    u.uWound.value.set(d.x, d.y, d.z, 0.085 + run.layer * 0.024);
  }
  for (const e of arteries.edges) {
    const walked = taken.has(e.a) && taken.has(e.b);
    const next = e.a === run.current && open.has(e.b);
    e.uniforms.uState.value = walked ? 2 : next ? 1 : 0;
    e.uniforms.uColor.value.copy(mine);
    e.radius(walked ? 0.0074 : next ? 0.0064 : 0.0044);
  }

  // ---------- orientation ----------
  const aim = { yaw: 0, pitch: 0 };
  const cur = { yaw: 0, pitch: 0 };
  let vel = { yaw: 0, pitch: 0 }, dragging = false, zoom = 1, zoomTo = 1, time = 0, dive = null;
  const orient = (dir) => ({
    yaw: -Math.atan2(dir.x, dir.z) + Math.atan2(FACE.x, FACE.z),
    pitch: clamp(Math.asin(clamp(dir.y, -1, 1)) - Math.asin(FACE.y), -1.15, 1.15),
  });
  function setAim(dir, snap) {
    const o = orient(dir);
    // go the short way round
    aim.yaw = cur.yaw + Math.atan2(Math.sin(o.yaw - cur.yaw), Math.cos(o.yaw - cur.yaw));
    aim.pitch = o.pitch;
    vel.yaw = vel.pitch = 0;
    if (snap) { cur.yaw = aim.yaw; cur.pitch = aim.pitch; }
  }
  // on opening: every open region and the front beyond it, with the ground just taken at the edge
  const home = () => {
    const mean = (ids) => {
      const c = new THREE.Vector3();
      for (const id of ids) if (at.has(id)) c.add(at.get(id).dir);
      return c.lengthSq() ? c.normalize() : null;
    };
    const now = mean(open.size ? open : [boss?.id]);
    const next = mean(run.edges.filter(([a]) => open.has(a)).map(([, b]) => b));
    const behind = mean(run.current ? [run.current] : []);
    const c = (now || FACE).clone();
    if (next) c.addScaledVector(next, 0.75);
    // a victory being watched pulls the eye back toward the ground it won
    if (behind) c.addScaledVector(behind, grow ? 0.9 : next ? 0.15 : 0.7);
    return c.normalize();
  };
  setAim(home(), true);
  if (!reduced && !growing) cur.yaw += 0.35; // settle in from a turn away

  // ---------- post ----------
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const noise = getNoiseTextures().detail;
  const grade = new THREE.ShaderMaterial({
    uniforms: { tColor: { value: rt.texture }, tNoise: { value: noise }, uTime: { value: 0 }, uVeil: { value: 0 }, uVeilCol: { value: new THREE.Color() }, uCentre: { value: new THREE.Vector2(0.5, 0.5) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: GRADE_FRAG, depthTest: false, depthWrite: false,
  });
  const quad = new FullScreenQuad(grade);

  // ---------- framing: canvas size and where on it the globe belongs, in CSS px ----------
  const frame = { W: 1600, H: 900, cx: 800, cy: 450, r: 360 };
  const size = new THREE.Vector2(), buf = new THREE.Vector2();
  const tmp = new THREE.Vector3(), q = new THREE.Quaternion(), inv = new THREE.Quaternion(), eu = new THREE.Euler();
  const cloudM = new THREE.Matrix4();

  function place() {
    renderer.getSize(size);
    frame.W = size.x; frame.H = size.y;
    const f = frame.H / 2 / Math.tan((FOV * Math.PI) / 360);
    let dist = Math.hypot(f / (frame.r * zoom), 1);
    let ox = frame.W / 2 - frame.cx, oy = frame.H / 2 - frame.cy;
    if (dive) {
      const k = dive.k, fall = k * k * (3 - 2 * k);
      dist = THREE.MathUtils.lerp(dist, 1.13, Math.pow(fall, 0.8));
      ox *= 1 - fall; oy *= 1 - fall;
    }
    camera.aspect = frame.W / frame.H;
    camera.position.set(0, 0, dist);
    camera.lookAt(0, 0, 0);
    camera.setViewOffset(frame.W, frame.H, ox, oy, frame.W, frame.H);
    camera.updateMatrixWorld();
    // the moon hangs beyond the limb, upper right, wherever the planet is framed
    const mx = frame.cx + frame.r * 1.02, my = Math.max(frame.cy - frame.r * 0.8, 190);
    tmp.set((mx / frame.W) * 2 - 1, 1 - (my / frame.H) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
    const reach = dist + 3;
    moon.group.position.copy(camera.position).addScaledVector(tmp, reach);
    moon.group.scale.setScalar((frame.r * 0.085 * reach) / f);
    moon.group.visible = !dive || dive.k < 0.5;
  }

  function update(dt) {
    time += dt;
    if (dive) {
      dive.t += dt;
      dive.k = Math.min(1, dive.t / dive.dur);
    } else if (!dragging) {
      aim.yaw += vel.yaw * dt;
      aim.pitch = clamp(aim.pitch + vel.pitch * dt, -1.15, 1.15);
      const drag = Math.exp(-dt * 2.6);
      vel.yaw *= drag; vel.pitch *= drag;
    }
    const k = 1 - Math.exp(-dt * (dragging ? 30 : 4.5));
    cur.yaw += (aim.yaw - cur.yaw) * k;
    cur.pitch += (aim.pitch - cur.pitch) * k;
    zoom += (zoomTo - zoom) * (1 - Math.exp(-dt * 8));
    // the slow drift of an orbit: a sway, so nothing wanders out of reach
    const sway = reduced || dive ? 0 : 1;
    eu.set(cur.pitch + Math.sin(time * 0.09) * 0.012 * sway, cur.yaw + Math.sin(time * 0.055) * 0.05 * sway, 0, 'XYZ');
    planet.quaternion.setFromEuler(eu);
    if (dive) planet.quaternion.slerpQuaternions(dive.from, dive.to, ease(Math.min(1, dive.k * 1.6)));
    stars.points.quaternion.copy(planet.quaternion);
    place();
    inv.copy(planet.quaternion).invert();
    u.uSun.value.copy(sun).applyQuaternion(inv);
    u.uCam.value.copy(camera.position).applyQuaternion(inv);
    u.uTime.value = time;
    u.uCloudRot.value.setFromMatrix4(cloudM.makeRotationY(reduced ? 0 : time * 0.0065));
    u.uThick.value = dive ? 1 + dive.k * 1.6 : 1;
    // the arteries wither from sight as we fall past them
    if (dive) for (const e of arteries.edges) e.uniforms.uThin.value = Math.max(0, 1 - dive.k * 2.8);
    if (growing) {
      growing.t += dt;
      const g = ease(clamp((growing.t - 0.5) / 3.4, 0, 1));
      const i = index.get(growing.id);
      if (i !== undefined) u.uSeeds.value[i].w = THREE.MathUtils.lerp(0.012, 0.21, g);
      // the artery arrives first, then the ground takes
      for (const e of arteries.edges) if (e.b === growing.id && taken.has(e.a)) e.uniforms.uGrow.value = clamp(growing.t / 1.1, 0, 1);
    }
    moon.update(dt);
    moon.group.rotation.y = Math.sin(time * 0.03) * 0.15;
    grade.uniforms.uTime.value = time;
    grade.uniforms.uVeil.value = dive ? clamp((dive.k - 0.45) / 0.55, 0, 1) : 0;
  }

  function render(dt) {
    update(dt);
    renderer.getDrawingBufferSize(buf);
    if (rt.width !== buf.x || rt.height !== buf.y) rt.setSize(buf.x, buf.y);
    renderer.info.reset?.();
    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    quad.render(renderer);
  }

  // ---------- queries ----------
  const world = (id, r) => tmp.copy(at.get(id).dir).multiplyScalar(r).applyQuaternion(planet.quaternion);
  /** canvas CSS px, and how squarely the spot faces us (<= 0: round the back) */
  function project(id) {
    const p = world(id, 1.016);
    const vx = camera.position.x - p.x, vy = camera.position.y - p.y, vz = camera.position.z - p.z;
    const facing = (p.x * vx + p.y * vy + p.z * vz) / (p.length() * Math.hypot(vx, vy, vz));
    p.project(camera);
    return { x: (p.x + 1) / 2 * frame.W, y: (1 - p.y) / 2 * frame.H, facing };
  }
  const ray = new THREE.Raycaster(), ball = new THREE.Sphere(new THREE.Vector3(), 1 + (0.55 - SEA) * AMP), hit = new THREE.Vector3();
  /** the region under a canvas point, or null */
  function pick(x, y) {
    ray.setFromCamera({ x: (x / frame.W) * 2 - 1, y: 1 - (y / frame.H) * 2 }, camera);
    if (!ray.ray.intersectSphere(ball, hit)) return null;
    hit.applyQuaternion(q.copy(planet.quaternion).invert()).normalize();
    let best = null, d = REGION_R;
    for (const n of nodes) {
      const a = hit.angleTo(at.get(n.id).dir);
      if (a < d) { d = a; best = n.id; }
    }
    return best;
  }

  const view = {
    render, project, pick, frame,
    get diving() { return !!dive; },
    get landed() { return !!dive && dive.k >= 1; },
    get settled() { return !growing || growing.t > 4; },
    /** how squarely every open region faces the eye, for tests */
    facing: (id) => project(id).facing,
    hover(id) { u.uHover.value = id != null && index.has(id) ? index.get(id) : -1; },
    drag(on) { dragging = on; if (on) { vel.yaw = vel.pitch = 0; aim.yaw = cur.yaw; aim.pitch = cur.pitch; } },
    /** dx, dy in CSS px of pointer travel */
    rotate(dx, dy, dt) {
      const k = 1 / (frame.r * zoom);
      aim.yaw += dx * k;
      aim.pitch = clamp(aim.pitch + dy * k, -1.15, 1.15);
      vel = { yaw: clamp((dx * k) / Math.max(dt, 0.012), -3, 3), pitch: clamp((dy * k) / Math.max(dt, 0.012), -3, 3) };
    },
    release(stale) { dragging = false; if (stale || reduced) vel.yaw = vel.pitch = 0; },
    zoomBy(step) { zoomTo = clamp(zoomTo * step, 0.82, 1.35); },
    /** turn a region toward the eye if it is not already comfortably in view */
    focus(id, always) { if (at.has(id) && (always || project(id).facing < 0.72)) setAim(at.get(id).dir); },
    dive(id, dur = 1.2) {
      const n = nodes.find((x) => x.id === id);
      const d = at.get(id).dir;
      const to = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.asin(clamp(d.y, -1, 1)), -Math.atan2(d.x, d.z), 0, 'XYZ'));
      dive = { t: 0, k: 0, dur, from: planet.quaternion.clone(), to };
      const fog = new THREE.Color(BIOMES[n?.biome]?.fog || '#8a7060').multiplyScalar(0.9);
      grade.uniforms.uVeilCol.value.setRGB(fog.r, fog.g, fog.b, THREE.SRGBColorSpace).convertLinearToSRGB();
      u.uHover.value = -1;
    },
    dispose() {
      surface.dispose(); arteries.dispose(); stars.dispose(); moon.dispose(); maps.dispose();
      rt.dispose(); grade.dispose(); quad.dispose();
      camera.clearViewOffset();
    },
  };
  view.genMs = performance.now() - t0;
  return view;
}
