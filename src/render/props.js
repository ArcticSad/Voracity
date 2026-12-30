// Instanced map props plus dense ground clutter (pebbles, grass tufts, bone shards).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { applyFogOfWar } from './terrain.js';
import { getBiome } from './engine.js';
import { vnoise, getNoiseTextures } from './noiseTex.js';

const models = import.meta.glob('./models.js');
const SOFT = { tuft: 0.11, thornbush: 0.035, fungus: 0.018, deadtree: 0.012 };
const STONE = new Set(['boulder', 'spire', 'stone', 'talus', 'pebble', 'rock']);

// world-space triplanar grain so rocks stay sharp up close
function stoneDetail(mat, type) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    const tex = getNoiseTextures();
    sh.uniforms.uStoneD = { value: tex.detail };
    sh.uniforms.uStoneN = { value: tex.normals };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vStP; varying vec3 vStN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
{ vec4 sp = vec4(transformed, 1.0); vec3 sn = objectNormal;
#ifdef USE_INSTANCING
  sp = instanceMatrix * sp; sn = mat3(instanceMatrix) * sn;
#endif
  vStP = (modelMatrix * sp).xyz; vStN = normalize(mat3(modelMatrix) * sn); }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uStoneD, uStoneN; varying vec3 vStP; varying vec3 vStN;')
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 sw = vStN * vStN; sw /= sw.x + sw.y + sw.z + 1e-4;
vec4 sg = texture2D(uStoneD, vStP.zy / 1.7) * sw.x + texture2D(uStoneD, vStP.xy / 1.7 + 0.37) * sw.z + texture2D(uStoneD, vStP.xz / 1.7 + 0.11) * sw.y;
diffuseColor.rgb *= (0.62 + 0.8 * sg.r) * (1.0 - sg.a * 0.32) * (1.0 - sg.b * 0.25);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec2 a = texture2D(uStoneN, vStP.zy / 1.1).ba * 2.0 - 1.0, b = texture2D(uStoneN, vStP.xy / 1.1 + 0.6).ba * 2.0 - 1.0, c = texture2D(uStoneN, vStP.xz / 1.1).ba * 2.0 - 1.0;
  vec3 sb = vec3(0.0, a.y, a.x) * sw.x + vec3(b.x, b.y, 0.0) * sw.z + vec3(c.x, 0.0, c.y) * sw.y;
  normal = normalize(normal + (viewMatrix * vec4(sb * 0.7, 0.0)).xyz); }`);
  };
  mat.customProgramCacheKey = () => `stone-${type}`;
}

const rnd = (x, y, s) => vnoise(x * 13.37 + 0.5, y * 9.73 + 0.5, 4096, s);

function colored(geo, a, b, h) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, col = new Float32Array(p.count * 3), ca = new THREE.Color(a), cb = new THREE.Color(b), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    c.copy(ca).lerp(cb, THREE.MathUtils.clamp(p.getY(i) / h, 0, 1));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
function rockGeo(r, detail, seed, a, b) {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 0.65 + vnoise(x / r * 2.1 + 9, (z + y * 0.7) / r * 2.1 + 9, 512, seed) * 0.75;
    p.setXYZ(i, x * k, y * k * 0.62 + r * 0.22, z * k);
  }
  g.computeVertexNormals();
  return colored(g, a, b, r);
}
function tuftGeo(n, h, spread, a, b, seed) {
  const pos = [], nrm = [];
  for (let i = 0; i < n; i++) {
    const ang = i * 2.4 + rnd(i, seed, 1) * 2, d = rnd(i, seed, 2) * spread, hh = h * (0.55 + rnd(i, seed, 3) * 0.7);
    const cx = Math.cos(ang) * d, cz = Math.sin(ang) * d, lx = Math.cos(ang) * hh * 0.55, lz = Math.sin(ang) * hh * 0.55;
    const wx = -Math.sin(ang) * 0.016, wz = Math.cos(ang) * 0.016;
    const tip = [cx + lx, hh, cz + lz], mid = [cx + lx * 0.3, hh * 0.65, cz + lz * 0.3];
    const l0 = [cx - wx, 0, cz - wz], r0 = [cx + wx, 0, cz + wz];
    const l1 = [mid[0] - wx * 0.7, mid[1], mid[2] - wz * 0.7], r1 = [mid[0] + wx * 0.7, mid[1], mid[2] + wz * 0.7];
    pos.push(...l0, ...r0, ...r1, ...l0, ...r1, ...l1, ...l1, ...r1, ...tip);
    for (let k = 0; k < 9; k++) nrm.push(Math.cos(ang) * 0.3, 0.95, Math.sin(ang) * 0.3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  return colored(g, a, b, h);
}
function boneGeo(a, b) {
  const shaft = new THREE.CylinderGeometry(0.022, 0.03, 0.32, 5);
  shaft.rotateZ(Math.PI / 2).translate(0, 0.03, 0);
  const e1 = new THREE.IcosahedronGeometry(0.045, 0); e1.translate(0.17, 0.035, 0);
  const e2 = new THREE.IcosahedronGeometry(0.038, 0); e2.translate(-0.17, 0.03, 0.01);
  return mergeGeometries([shaft, e1, e2].map((g) => colored(g, a, b, 0.07)));
}
function fallbackProp(type, biome) {
  const bone = ['#8a7a5c', '#e6dcc0'];
  switch (type) {
    case 'boulder': return rockGeo(0.6, 3, 3, new THREE.Color(biome.rock).multiplyScalar(0.55), biome.rock);
    case 'spire': { const g = rockGeo(0.5, 3, 5, new THREE.Color(biome.rock).multiplyScalar(0.5), biome.rock); g.scale(0.7, 3.4, 0.7); return g; }
    case 'tuft': return biome.id === 'redmarsh' ? tuftGeo(26, 0.72, 0.18, '#55563a', '#ddd6a8', 4) : tuftGeo(22, 0.42, 0.2, '#4a3818', '#c2a152', 4);
    case 'thornbush': return tuftGeo(46, 0.62, 0.22, '#1c130c', '#6a4a2c', 8);
    case 'deadtree': {
      const parts = [new THREE.CylinderGeometry(0.05, 0.14, 1.4, 6).translate(0, 0.7, 0)];
      for (let i = 0; i < 5; i++) {
        parts.push(new THREE.CylinderGeometry(0.012, 0.04, 0.75, 5).translate(0, 0.37, 0).rotateZ(0.6 + i * 0.13).rotateY(i * 2.4).translate(0, 0.55 + i * 0.18, 0));
      }
      return mergeGeometries(parts.map((g) => colored(g, '#1d1410', '#6b5844', 1.6)));
    }
    case 'fungus': {
      const stem = new THREE.CylinderGeometry(0.07, 0.13, 0.8, 8).translate(0, 0.4, 0);
      const cap = new THREE.SphereGeometry(0.42, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(1, 0.62, 1).translate(0, 0.74, 0);
      return mergeGeometries([colored(stem, '#5a4a30', '#c2b184', 0.8), colored(cap, '#4a1c10', '#b0702c', 1.05)]);
    }
    case 'rib': {
      const parts = [];
      for (let i = 0; i < 3; i++) parts.push(colored(new THREE.TorusGeometry(0.75 - i * 0.1, 0.06, 6, 16, Math.PI * 0.8).translate(0, 0, i * 0.42 - 0.42), ...bone, 0.8));
      return mergeGeometries(parts);
    }
    case 'skull': {
      const h = new THREE.IcosahedronGeometry(0.28, 2).scale(1.2, 0.8, 0.9).translate(0, 0.18, 0);
      const j = new THREE.ConeGeometry(0.16, 0.42, 6).rotateZ(-Math.PI / 2).translate(0.4, 0.12, 0);
      return mergeGeometries([colored(h, ...bone, 0.4), colored(j, ...bone, 0.3)]);
    }
    default: return colored(new THREE.ConeGeometry(0.16, 0.8, 6).translate(0, 0.38, 0).rotateZ(0.2), ...bone, 0.8);
  }
}

function propMaterial(type, src, time) {
  const mat = src ? src.clone() : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
  if (type === 'tuft' || type === 'thornbush') mat.side = THREE.DoubleSide;
  const amp = SOFT[type];
  if (amp) {
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      prev.call(mat, sh, r);
      sh.uniforms.uWind = time;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uWind;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
{ float ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.45;
  float bend = max(position.y, 0.0); bend *= bend;
  float w = sin(uWind * 1.7 + ph) + 0.45 * sin(uWind * 3.9 + ph * 2.3);
  transformed.x += w * bend * ${(amp / 0.2).toFixed(3)} * 0.22;
  transformed.z += w * bend * ${(amp / 0.2).toFixed(3)} * 0.13; }
#endif`);
    };
    mat.customProgramCacheKey = () => `wind-${type}`;
  }
  if (type === 'fungus') {
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      prev.call(mat, sh, r);
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))), diffuseColor.rgb, 0.5);`);
    };
    mat.customProgramCacheKey = () => 'wind-fungus-muted';
  }
  if (STONE.has(type)) stoneDetail(mat, 'detail');
  return applyFogOfWar(mat);
}

export function createProps(ctx, world) {
  const { W, H, map } = world;
  const biome = getBiome(world.biome);
  const heightAt = (x, y) => ctx.heightAt?.(x, y) ?? 0;
  const group = new THREE.Group();
  ctx.scene.add(group);
  const time = { value: 0 };
  const sets = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
  let dead = false;

  function addSet(type, geo, mat, list, shadow = true) {
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    const write = (i) => {
      const p = list[i];
      m4.compose(v.set(p.x, p.h, p.y), q.setFromEuler(e.set(0, p.rot, 0)), s.setScalar(p.hidden ? 0 : p.s));
      mesh.setMatrixAt(i, m4);
    };
    list.forEach((_, i) => write(i));
    if (type === 'fungus') {
      // muted, varied caps: moss, bruise, bone, slate, rust
      const tones = [[0.5, 0.62, 0.5], [0.5, 0.42, 0.55], [0.8, 0.8, 0.72], [0.4, 0.52, 0.55], [0.62, 0.42, 0.36], [0.55, 0.55, 0.42]];
      const c = new THREE.Color();
      list.forEach((p, i) => mesh.setColorAt(i, c.setRGB(...tones[(rnd(p.x, p.y, 7) * 97 | 0) % tones.length]).multiplyScalar(0.8 + rnd(p.x, p.y, 8) * 0.35)));
    } else if (list[0]?.tint != null) {
      const c = new THREE.Color();
      list.forEach((p, i) => mesh.setColorAt(i, c.setScalar(p.tint)));
    }
    group.add(mesh);
    const set = { type, mesh, list, write };
    sets.push(set);
    return set;
  }

  // ---- map props
  const byType = {};
  const skulls = [];
  for (const p of map.props || []) {
    let { x, y } = p, s = p.s ?? 1, sink = 0.04;
    if (p.type === 'skull') {
      // lone landmarks: never on top of cliffs or heaped together, and half buried
      const open = (ax, ay) => map.tile[Math.floor(ay) * W + Math.floor(ax)] === 0;
      if (!open(x, y)) {
        const spot = [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2], [2.2, 0], [-2.2, 0], [0, 2.2], [0, -2.2]].find(([dx, dy]) => open(x + dx, y + dy));
        if (!spot) continue;
        x += spot[0]; y += spot[1];
      }
      if (skulls.some((q) => Math.hypot(q.x - x, q.y - y) < 6)) continue;
      skulls.push({ x, y });
      s *= 1.45;
      sink = 0.17 * s;
    }
    (byType[p.type] ||= []).push({ x, y, s, rot: p.rot ?? 0, h: heightAt(x, y) - sink, hidden: false });
  }
  const propSets = Object.entries(byType).map(([type, list]) => addSet(type, fallbackProp(type, biome), propMaterial(type, null, time), list));

  // swap in authored models once available
  const loader = models['./models.js'];
  if (loader) {
    loader().then((m) => {
      if (dead || !m.getPropModel) return;
      for (const set of propSets) {
        try {
          const model = m.getPropModel(set.type);
          if (!model?.geometry) continue;
          set.mesh.geometry.dispose();
          set.mesh.material.dispose();
          set.mesh.geometry = model.geometry.clone();
          set.mesh.material = propMaterial(set.type, model.material || null, time);
        } catch (err) { console.warn('prop model failed', set.type, err.message); }
      }
    }).catch((err) => console.warn('models.js unavailable', err.message));
  }

  // ---- ground clutter
  const ground = new THREE.Color(biome.ground[1]), rock = new THREE.Color(biome.rock);
  const clutter = {
    pebble: { geo: rockGeo(0.14, 0, 11, rock.clone().multiplyScalar(0.45), rock.clone().lerp(ground, 0.2)), list: [], shadow: true },
    stone: { geo: rockGeo(0.3, 1, 17, rock.clone().multiplyScalar(0.35), rock.clone().lerp(ground, 0.15)), list: [], shadow: true },
    grass: {
      geo: { fungal: () => tuftGeo(11, 0.3, 0.13, '#2c3010', '#b0a84a', 6), caldera: () => tuftGeo(9, 0.24, 0.1, '#0e0a08', '#4a3a30', 6), reef: () => tuftGeo(10, 0.34, 0.12, '#1c3a3c', '#6fb0a4', 6), redmarsh: () => tuftGeo(16, 0.6, 0.11, '#55563a', '#ddd6a8', 6) }[biome.id]?.()
        || tuftGeo(14, 0.36, 0.14, '#3c2c12', '#c4a45c', 6), list: [], shadow: true,
    },
    bone: { geo: boneGeo('#8a7a5c', '#d8ccae'), list: [], shadow: true },
    talus: { geo: rockGeo(0.42, 1, 23, rock.clone().multiplyScalar(0.55), rock.clone().lerp(ground, 0.2)), list: [], shadow: true },
  };
  const dens = { dunes: [0.3, 0.07, 0.07, 0.014], boneflats: [0.36, 0.08, 0.05, 0.05], redmarsh: [0.18, 0.06, 0.22, 0.014], fungal: [0.18, 0.06, 0.36, 0.012], caldera: [0.45, 0.13, 0.045, 0.022], reef: [0.3, 0.08, 0.12, 0.03], archive: [0.3, 0.1, 0.02, 0.02] }[biome.id] || [0.3, 0.07, 0.12, 0.02];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (map.tile[i] === 2 || map.ore[i]) continue;
    let nearRock = 0, ring = 0;
    if (map.tile[i] === 0) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (map.tile[i + dy * W + dx] === 1) nearRock = 1;
      else if (map.tile[i + 2 * (dy * W + dx)] === 1) ring = 1;
    }
    const patch = vnoise(x * 0.13, y * 0.13, 4096, 101);
    const put = (name, p, seed, sMin, sVar, lift) => {
      if (rnd(x, y, seed) > p) return;
      const px = x + rnd(x, y, seed + 1), py = y + rnd(x, y, seed + 2);
      clutter[name].list.push({ x: px, y: py, h: heightAt(px, py) - lift, s: sMin + rnd(x, y, seed + 3) ** 2 * sVar, rot: rnd(x, y, seed + 4) * 12.6, tint: 0.75 + rnd(x, y, seed + 5) * 0.45, hidden: false, i });
    };
    const clump = patch > 0.55 ? 2.6 : 0.45;
    put('pebble', dens[0] * clump + nearRock * 0.5, 110, 0.35, 1.1, 0.02);
    put('pebble', dens[0] * 0.7 * clump + nearRock * 0.4, 117, 0.25, 0.7, 0.02);
    put('stone', dens[1] * clump + nearRock * 0.35, 124, 0.4, 1.2, 0.05);
    const veg = vnoise(x * 0.17 + 30, y * 0.17 + 30, 4096, 102) > 0.58 ? 4.5 : 0.18;
    put('grass', dens[2] * veg, 131, 0.55, 0.9, 0.02);
    put('grass', dens[2] * veg * 0.6, 138, 0.4, 0.7, 0.02);
    put('bone', dens[3], 145, 0.6, 1.0, 0.005);
    if (nearRock) {
      put('talus', 0.55, 152, 0.3, 1.2, 0.1);
      put('talus', 0.3, 159, 0.25, 0.7, 0.08);
      put('stone', 0.6, 166, 0.3, 0.8, 0.04);
    }
    if (nearRock || ring) put('pebble', 0.7, 173, 0.3, 1.0, 0.02);
  }
  const clutterSets = Object.entries(clutter).filter(([, c]) => c.list.length).map(([name, c]) => {
    const mat = propMaterial(name === 'grass' ? 'tuft' : name, null, time);
    return addSet(name, c.geo, mat, c.list, c.shadow);
  });

  // growing things wilt as soon as creep reaches the next tile: its ragged edge overruns the grid
  const PLANTS = new Set(['grass', 'tuft', 'thornbush']);
  const smothered = (x, y) => {
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const k = (y + j) * W + x + i;
      if (world.creep?.[k] > 0 && (world.creepAmt?.[k] ?? 1) > 0.15) return true;
    }
    return false;
  };

  let clock = 1;
  return {
    group,
    update(w, dt = 1 / 60) {
      if (w) world = w;
      time.value += dt;
      clock += dt;
      if (clock < 0.35 || !world.occ) return;
      clock = 0;
      for (const set of [...sets]) {
        const isClutter = clutterSets.includes(set);
        let dirty = false;
        set.list.forEach((p, i) => {
          const k = p.i ?? Math.floor(p.y) * W + Math.floor(p.x);
          const hide = world.occ[k] !== 0 || (PLANTS.has(set.type) ? smothered(k % W, Math.floor(k / W))
            : isClutter && world.creep?.[k] > 0 && (world.creepAmt?.[k] ?? 1) > 0.5);
          if (hide !== p.hidden) { p.hidden = hide; set.write(i); dirty = true; }
        });
        if (dirty) set.mesh.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      dead = true;
      ctx.scene.remove(group);
      for (const set of sets) { set.mesh.geometry.dispose(); set.mesh.material.dispose(); set.mesh.dispose(); }
    },
  };
}
