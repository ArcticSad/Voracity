// Draws organs, veins, the matter moving through them, and the placement ghost.
import * as THREE from 'three';
import { BUILDINGS } from '../config/buildings.js';
import { RES, RES_INFO } from '../config/resources.js';
import { getBuildingModel, getVeinGeometries, getSacGeometry, getLumpGeometry } from './models.js';
import { createCreatureMaterial } from './models/material.js';
import { Pool, createOverlay, teamColors, selectionOf, cull } from './models/pool.js';
import { applyFogOfWar } from './terrain.js';

const UP = new THREE.Vector3(0, 1, 0);
const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
const COLLAPSE = 0.9, GLOBS = 4000;
// shader motion per kind: how a working organ visibly works
const MODE = { gizzard: 1, cortex: 2, bilevat: 3, helix: 4, gnawer: 5, proboscis: 6, broodpit: 7, warden: 7, crucible: 7 };
const STARVES = new Set(['extract', 'refine', 'hatch']);
const SHED = 1.4;

export function createBuildingsView(ctx, world) {
  const scene = ctx.scene, local = ctx.localTeam ?? 0;
  const time = { value: 0 };
  const colors = teamColors(world);
  const { material, depth } = createCreatureMaterial({ organ: true, time });
  applyFogOfWar(material, ctx.fogUniforms || ctx.terrain?.fogUniforms);
  const veinMat = createCreatureMaterial({ organ: true, vein: true, time });
  applyFogOfWar(veinMat.material, ctx.fogUniforms || ctx.terrain?.fogUniforms);
  const pools = new Map(), state = new Map(), collapsing = [], shedding = [];
  const overlay = createOverlay(scene, 1200, 0.962);
  const heightAt = (x, y) => ctx.heightAt ? ctx.heightAt(x, y) : 0;
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion();
  let frame = 0;

  let level = 0;
  const pool = (key, geometry, cap, mat = material, dep = depth) => {
    let e = pools.get(key);
    if (!e) {
      pools.set(key, e = new Pool(scene, geometry(), mat, dep, cap));
      e.setLod(level);
      e.begin();
    }
    return e;
  };
  const organPool = kind => pool(kind, () => getBuildingModel(kind).geometry, 8);
  const headNames = {};
  const headPool = kind => pool(headNames[kind] ||= kind + ':head', () => getBuildingModel(kind).head, 8);
  const veinShapes = ['straight', 'corner', 'stub', 'plug'];
  const veinPools = () => veinShapes.map(shape => pool('vein:' + shape, () => getVeinGeometries()[shape], 256, veinMat.material, veinMat.depth));
  const sacPool = () => {
    const e = pool('sac', getSacGeometry, 8);
    e.mesh.receiveShadow = false; // the thin skins shadow themselves into noise
    return e;
  };
  const linkPool = () => pool('link', () => {
    // arched sinew between a tendon and its partner, unit length along +X
    const curve = new THREE.CatmullRomCurve3([0, 0.2, 0.5, 0.8, 1].map(t => new THREE.Vector3(t, 0.3 + Math.sin(t * Math.PI) * 0.55, 0)));
    const g = new THREE.TubeGeometry(curve, 24, 0.11, 7);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3), anim = new Float32Array(n * 4), surf = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const rib = ((i / 8) | 0) % 2 ? 0.7 : 1;
      col.set([0.2 * rib, 0.055 * rib, 0.045 * rib], i * 3);
      surf.set([0.35, 0], i * 2);
      anim[i * 4 + 3] = 0.25;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aAnim', new THREE.BufferAttribute(anim, 4));
    g.setAttribute('aSurf', new THREE.BufferAttribute(surf, 2));
    g.setAttribute('aReg', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    return g;
  }, 16);

  // ---------- matter globs: soft fleshy gobbets, darker at the heart, light bleeding round the edge ----------
  const globGeo = getLumpGeometry();
  const globMat = new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0 });
  globMat.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 vLump;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLump = position;');
    sh.fragmentShader = 'varying vec3 vLump;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float edge = 1.0 - saturate(dot(normalize(vViewPosition), normal));
      float blot = sin(vLump.x * 7.0 + vLump.z * 3.0) * sin(vLump.y * 8.0 - vLump.x * 4.0) * sin(vLump.z * 7.0 + 1.0);
      vec3 base = diffuseColor.rgb;
      diffuseColor.rgb = base * mix(0.55 + 0.45 * edge, 0.25, smoothstep(0.1, 0.45, blot));
      totalEmissiveRadiance += base * (0.05 + edge * edge * 0.3);`);
  };
  const globs = new THREE.InstancedMesh(globGeo, globMat, GLOBS);
  globs.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(GLOBS * 3), 3);
  globs.frustumCulled = false; globs.receiveShadow = true; globs.count = 0;
  scene.add(globs);
  // muted a little so the matter reads as wet tissue rather than candy
  // calcite is a dull bone-grey stone: at its catalogue colour it reads as popcorn
  const resColors = RES.map(id => id === 'calcite' ? new THREE.Color('#8e877a') : new THREE.Color(RES_INFO[id].color).offsetHSL(0, -0.1, -0.04));
  const itemMemo = new WeakMap();
  let nGlob = 0;

  const seen = (b, level) => {
    const v = world.vis?.[local];
    if (!v || b.team === local) return true;
    for (let y = b.y; y < b.y + b.size; y++) for (let x = b.x; x < b.x + b.size; x++) if (v[y * world.W + x] >= level) return true;
    return false;
  };

  function itemPoint(b, item, t, out) {
    const cross = b.kind === 'crossvein';
    const from = (item.from + 2) % 4;                 // side the item came in by
    const exit = cross ? item.from : b.rot ?? 0;
    const a = t < 0.5 ? from : exit, k = t < 0.5 ? (0.5 - t) : (t - 0.5);
    // bend smoothly through the centre on corners
    const corner = (exit - from + 4) % 4 !== 2 && !cross;
    if (corner) {
      const u = (1 - t) * (1 - t) * 0.5, v = t * t * 0.5;
      out.x = b.cx + DX[from] * u + DX[exit] * v;
      out.z = b.cy + DY[from] * u + DY[exit] * v;
    } else {
      out.x = b.cx + DX[a] * k;
      out.z = b.cy + DY[a] * k;
    }
  }

  const gp = new THREE.Vector3(), gs = new THREE.Vector3(), gq = new THREE.Quaternion(), ge = new THREE.Euler();
  // position of an item along its tile, smoothed between sim ticks
  function itemT(item, alpha) {
    let rec = itemMemo.get(item);
    if (!rec) itemMemo.set(item, rec = { tick: world.tick, prev: Math.max(0, item.p - 0.35), cur: item.p, spin: Math.random() * 6.28 });
    else if (rec.tick !== world.tick) { rec.prev = rec.cur; rec.cur = item.p; rec.tick = world.tick; }
    return Math.max(0, Math.min(1, rec.prev + (rec.cur - rec.prev) * alpha));
  }
  function drawItems(b, alpha) {
    if (b.team !== local && !seen(b, 2)) return;
    let link = null;
    if (b.kind === 'tendon' && b.link) link = world.buildings.get(b.link);
    if (!link && !cull.sees(b.cx, heightAt(b.cx, b.cy), b.cy, 1.2)) return;
    for (const item of b.items) {
      if (nGlob >= GLOBS) return;
      const t = itemT(item, alpha), rec = itemMemo.get(item);
      // a lump rides half sunk in whatever carries it: h is that skin's height over the organ's own footing
      let h, base = heightAt(b.cx, b.cy);
      if (link) {
        gp.x = b.cx + (link.cx - b.cx) * t; gp.z = b.cy + (link.cy - b.cy) * t;
        h = 0.4 + Math.sin(t * Math.PI) * 0.55;
        base += (heightAt(link.cx, link.cy) - base) * t;
        gq.setFromAxisAngle(UP, -Math.atan2(link.cy - b.cy, link.cx - b.cx));
      } else {
        itemPoint(b, item, t, gp);
        const dir = t < 0.5 || b.kind === 'crossvein' ? item.from : b.rot;
        gq.setFromEuler(ge.set(rec.spin, -dir * Math.PI / 2, rec.spin * 0.3 + t * 2, 'YXZ'));
        // the vein tube tops out at 0.22, plus the peristaltic swelling under each lump
        if (b.kind === 'vein') h = 0.27;
        else if (b.kind === 'crossvein') h = item.from % 2 !== (b.rot | 0) % 2 ? 0.2 + Math.sin(t * Math.PI) ** 2 * 0.27 : 0.235;
        else h = 0.23 + Math.sin(t * Math.PI) * 0.12;
      }
      gp.y = base + h;
      const wob = Math.sin(time.value * 9 + rec.spin) * 0.08;
      gs.set(0.14 * (1 + wob), 0.115 * (1 - wob), 0.125); // one size for every kind of matter
      m.compose(gp, gq, gs);
      globs.setMatrixAt(nGlob, m);
      globs.setColorAt(nGlob++, resColors[item.r] || resColors[0]);
    }
  }

  // ---------- veins (rebuilt only when the network changes) ----------
  const veinList = [];
  let veinSig = NaN, sigTick = -1;

  const feeds = (n, side) => {
    const k = n.kind, back = (side + 2) % 4;
    if (k === 'vein' || k === 'tendon') return n.rot === back;
    if (k === 'crossvein' || k === 'ganglion' || k === 'valve' || k === 'siphon') return true;
    const cat = BUILDINGS[k]?.cat;
    return cat === 'extract' || cat === 'refine';
  };
  const neighbour = (b, side) => {
    const x = b.x + DX[side], y = b.y + DY[side];
    if (x < 0 || y < 0 || x >= world.W || y >= world.H) return null;
    const id = world.occ[y * world.W + x];
    return id ? world.buildings.get(id) : null;
  };

  const veinRecs = [];
  const organAt = n => n && !n.dead && n.kind !== 'vein' && (BUILDINGS[n.kind]?.cat !== 'logistics' || n.kind === 'ventricle');

  function rebuildVeins() {
    veinRecs.length = 0;
    for (const b of veinList) {
      const rot = b.rot ?? 0, back = (rot + 2) % 4;
      const sides = [];
      for (let side = 0; side < 4; side++) {
        if (side === rot) continue;
        const n = neighbour(b, side);
        if (n && !n.dead && n.team === b.team && feeds(n, side)) sides.push(side);
      }
      const grow = 0.3 + 0.7 * Math.min(1, b.progress);
      p.set(b.cx, heightAt(b.cx, b.cy), b.cy);
      const up = sides.length === 1 ? neighbour(b, sides[0]) : neighbour(b, back);
      const down = neighbour(b, rot);
      const put = (shape, k, flip = false, lift = 0) => {
        q.setFromAxisAngle(UP, -k * Math.PI / 2);
        p.y += lift;
        m.compose(p, q, s.set(1, grow, grow));
        p.y -= lift;
        veinRecs.push({
          b, shape, flip, matrix: m.clone(), color: colors[b.team], y: p.y,
          up: up?.kind === 'vein' ? up : null, down: down?.kind === 'vein' ? down : null,
        });
      };
      if (sides.length === 1 && sides[0] !== back) {
        const k = sides[0] === (rot + 1) % 4 ? (rot + 3) % 4 : (rot + 2) % 4;
        // the corner model runs from its west edge (entry) to its south edge (exit)
        put(1, k, (1 + k) % 4 !== rot);
      } else {
        put(0, rot);
        // stub model runs from its west edge to the centre
        for (const side of sides) if (side !== back) put(2, (side + 2) % 4, false, 0.004);
      }
      // sucker joints wherever the hose meets an organ, so it never stops short
      if (b.progress >= 1) {
        if (organAt(down)) put(3, rot, false, 0.006);
        for (const side of sides) if (organAt(neighbour(b, side))) put(3, side, true, 0.008);
      }
    }
  }

  const bulge = [-9, -9, -9, -9];
  let nb4 = 0;
  const addBulge = t => { if (nb4 < 4) bulge[nb4++] = t; };
  function drawVeins(alpha) {
    const shapes = veinPools();
    let last = null;
    for (const r of veinRecs) {
      const b = r.b;
      if (!cull.sees(b.cx, r.y, b.cy, 1.3)) continue;
      if (b !== last) {
        last = b;
        nb4 = 0; bulge[0] = bulge[1] = bulge[2] = bulge[3] = -9;
        for (let i = 0; i < b.items.length && i < 3; i++) addBulge(itemT(b.items[i], alpha));
        if (r.up) for (const it of r.up.items) { const t = itemT(it, alpha); if (t > 0.7) addBulge(t - 1); }
        if (r.down) for (const it of r.down.items) { const t = itemT(it, alpha); if (t < 0.3) addBulge(t + 1); }
      }
      const damage = b.progress >= 1 ? Math.max(0, 1 - b.hp / b.maxHp) : 0;
      const at = k => bulge[k] < -5 ? -9 : r.flip ? 1 - bulge[k] : bulge[k];
      shapes[r.shape].push(r.matrix, r.color, (b.x + b.y) * 0.9, 0.35, 0, 0, damage,
        r.shape === 3 ? -9 : at(0), r.shape === 3 ? -9 : at(1), r.shape === 3 ? -9 : at(2), r.shape === 3 ? -9 : at(3));
    }
  }

  // ---------- frame ----------
  function update(w, alpha = 1, dt = 1 / 60) {
    if (w) world = w;
    frame++;
    time.value += dt;
    const selection = selectionOf(ctx);
    cull.begin(ctx.camera);
    level = cull.dist > 38 || (cull.dist > 30 && world.buildings.size > 220) ? 1 : 0;
    for (const e of pools.values()) { e.setLod(level); e.begin(); }
    overlay.begin();
    nGlob = 0;
    const newTick = world.tick !== sigTick;
    let sig = 0;
    if (newTick) veinList.length = 0;

    for (const b of world.buildings.values()) {
      if (b.dead) continue;
      const cat = BUILDINGS[b.kind]?.cat;
      const selected = selection?.has(b.id), hostile = b.team !== local;
      const visible = seen(b, 1);
      if (b.items?.length && cat === 'logistics') drawItems(b, alpha);
      if (b.kind === 'vein') {
        if (newTick && visible) {
          veinList.push(b);
          sig = (Math.imul(sig, 31) + b.id * 7 + (b.rot | 0) + ((b.progress * 8) | 0) * 101 + ((b.hp / b.maxHp * 4) | 0) * 1009) | 0;
        }
        if (visible && (selected || (b.progress >= 1 && b.hp < b.maxHp - 0.5))) overlayFor(b, heightAt(b.cx, b.cy), 0.5, selected, hostile);
        continue;
      }
      if (!visible) continue;
      let st = state.get(b.id);
      if (!st) state.set(b.id, st = { hp: b.hp, flash: 0, work: 0, slack: 0, grew: b.progress < 1, yaw: (b.rot || 0) * Math.PI / 2, cd: 0, recoil: 0, matrix: new THREE.Matrix4() });
      st.seen = frame;
      const model = getBuildingModel(b.kind);
      if (b.progress >= 1 && b.hp < st.hp - 0.5) st.flash = 1;
      st.hp = b.hp;
      st.flash = Math.max(0, st.flash - dt * 5);
      st.work += ((b.working ? 1 : 0) - st.work) * Math.min(1, dt * 3);
      const g = Math.min(1, b.progress);
      const starved = g >= 1 && !b.working && STARVES.has(cat);
      st.slack += ((starved ? 1 : 0) - st.slack) * Math.min(1, dt * 1.5);
      const ground = heightAt(b.cx, b.cy);
      // large organs gestate inside a sac; small logistics pieces just swell
      const sacked = cat !== 'logistics' && b.kind !== 'carapace';
      const open = THREE.MathUtils.smoothstep(g, 0.74, 1);
      const inner = g >= 1 ? 1 : sacked ? THREE.MathUtils.smoothstep(g, 0.6, 1) : g;
      p.set(b.cx, ground - (1 - inner) * 0.05, b.cy);
      q.setFromAxisAngle(UP, -(b.rot || 0) * Math.PI / 2);
      s.set(0.4 + 0.6 * inner, 0.12 + 0.88 * inner, 0.4 + 0.6 * inner);
      st.matrix.compose(p, q, s);
      st.kind = b.kind; st.color = colors[b.team];
      const damage = g >= 1 ? Math.max(0, 1 - b.hp / b.maxHp) : 0;
      if (st.grew && g >= 1) {
        st.grew = false;
        if (sacked && shedding.length < 40) shedding.push({ x: b.cx, y: ground, z: b.cy, size: b.size, id: b.id, color: st.color, t: 0 });
      }
      const inView = cull.sees(b.cx, ground + 1, b.cy, b.size * 0.75 + 1.8) || (b.kind === 'tendon' && !!b.link);
      if (!inView) continue;
      if (sacked && g < 1) {
        const pulse = Math.pow(Math.max(0, Math.sin(time.value * (3 + g * 6) + b.id)), 3) * 0.05 * (1 - open);
        const r = b.size * 0.46 * (0.5 + 0.5 * THREE.MathUtils.smoothstep(g, 0, 0.72));
        m.compose(p.set(b.cx, ground, b.cy), q, gs.set(r * (1 + pulse), r * (0.85 - pulse), r * (1 + pulse)));
        sacPool().push(m, st.color, b.id, 0, 0, st.flash, 0, 0, 0, open);
      }
      if (!sacked || g > 0.55) organPool(b.kind).push(st.matrix, st.color, b.id * 1.7, st.work, 0, st.flash, damage, g >= 1 ? MODE[b.kind] || 0 : 0, st.slack);
      // gas breaking on the surface of a working vat
      if (b.kind === 'bilevat' && st.work > 0.4) for (let i = 0; i < 4 && nGlob < GLOBS; i++) {
        const c = (time.value * (0.55 + i * 0.09) + i * 0.27 + b.id * 0.13) % 1, a = i * 2.4 + Math.floor(time.value * (0.55 + i * 0.09) + i * 0.27) * 1.9;
        const r = 0.05 + 0.07 * Math.sin(c * Math.PI);
        m.compose(gp.set(b.cx + Math.cos(a) * 0.14 * c, ground + 1.6 + c * 0.75, b.cy + Math.sin(a) * 0.14 * c), gq.identity(), gs.setScalar(r * st.work));
        globs.setMatrixAt(nGlob, m);
        globs.setColorAt(nGlob++, resColors[5]);
      }

      if (model.head) {
        const target = b.targetId ? (world.units.get(b.targetId) || world.buildings.get(b.targetId)) : null;
        let want = st.yaw;
        // buildings carry a min-corner x/y, so prefer their centre
        if (target) want = Math.atan2((target.cy ?? target.y) - b.cy, (target.cx ?? target.x) - b.cx);
        let da = want - st.yaw;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        st.yaw += da * Math.min(1, dt * 10);
        if (b.cd > st.cd + 0.05) st.recoil = 1;
        st.cd = b.cd || 0;
        st.recoil = Math.max(0, st.recoil - dt * 5);
        q.setFromAxisAngle(UP, -st.yaw);
        p.set(b.cx - Math.cos(st.yaw) * st.recoil * 0.16, ground + model.headY * s.y, b.cy - Math.sin(st.yaw) * st.recoil * 0.16);
        m.compose(p, q, s);
        headPool(b.kind).push(m, st.color, b.id, st.work, 0, st.flash, damage);
      }
      if (b.kind === 'tendon' && b.link) {
        const to = world.buildings.get(b.link);
        if (to) {
          const len = Math.hypot(to.cx - b.cx, to.cy - b.cy);
          q.setFromAxisAngle(UP, -Math.atan2(to.cy - b.cy, to.cx - b.cx));
          m.compose(p.set(b.cx, ground, b.cy), q, s.set(len, g, 1));
          linkPool().push(m, st.color, b.id, st.work, 0, st.flash, damage);
        }
      }
      if (selected || (g >= 1 && b.hp < b.maxHp - 0.5)) overlayFor(b, ground, model.height * g, selected, hostile);
    }

    if (newTick) {
      sigTick = world.tick;
      sig = (sig + veinList.length * 65537) | 0;
      // neighbouring organs change vein shapes too
      sig = (Math.imul(sig, 31) + world.buildings.size) | 0;
      if (sig !== veinSig) { veinSig = sig; rebuildVeins(); }
    }
    drawVeins(alpha);
    // split sac skins wither away around the newborn organ
    for (let i = shedding.length - 1; i >= 0; i--) {
      const c = shedding[i];
      c.t += dt / SHED;
      if (c.t >= 1) { shedding.splice(i, 1); continue; }
      const r = c.size * 0.46;
      m.compose(p.set(c.x, c.y - c.t * c.t * 0.25, c.z), q.identity(), s.set(r * (1 - c.t * 0.15), r * 0.85 * (1 - c.t * 0.7), r * (1 - c.t * 0.15)));
      sacPool().push(m, c.color, c.id, 0, 0, 0, c.t * 0.6, 0, 0, 1);
    }

    for (let i = collapsing.length - 1; i >= 0; i--) {
      const c = collapsing[i];
      c.t += dt / COLLAPSE;
      if (c.t >= 1) { collapsing.splice(i, 1); continue; }
      c.matrix.decompose(p, q, s);
      const k = 1 - c.t;
      p.x += Math.sin(c.t * 60) * 0.05 * k;
      s.set(s.x * (1 + c.t * 0.25), s.y * (k * k + 0.04), s.z * (1 + c.t * 0.25));
      m.compose(p, q, s);
      organPool(c.kind).push(m, c.color, 0, 0, 0, k * 0.4, Math.min(1, 0.4 + c.t), 0, c.t);
    }

    for (const e of pools.values()) e.end();
    overlay.end();
    globs.count = nGlob; globs.visible = nGlob > 0;
    globs.instanceMatrix.needsUpdate = globs.instanceColor.needsUpdate = true;
    if (frame % 60 === 0) for (const [id, st] of state) if (st.seen < frame - 2) state.delete(id);
  }

  function overlayFor(b, ground, height, selected, hostile) {
    if (selected) overlay.ring(b.cx, ground, b.cy, b.size * 0.64 + 0.1, hostile);
    overlay.bar(b.cx, ground + height + 0.35, b.cy, Math.max(0.7, b.size * 0.62), b.hp / b.maxHp, hostile);
  }

  function onEvent(e) {
    if (e.type !== 'destroyed' && e.type !== 'demolished') return;
    const st = state.get(e.id);
    if (!st || st.seen < frame - 1) return;
    if (collapsing.length > 60) collapsing.shift();
    collapsing.push({ kind: st.kind, matrix: st.matrix.clone(), color: st.color, t: 0.001 });
    state.delete(e.id);
  }

  // ---------- ghost ----------
  const ghostMat = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.45, depthWrite: false, roughness: 0.6, emissiveIntensity: 0.6 });
  const rangeMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false });
  const footMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.16, depthWrite: false, toneMapped: false });
  const ghost = new THREE.Group();
  ghost.renderOrder = 5;
  scene.add(ghost);
  let ghostGeos = [];

  function setGhost(g) {
    ghost.clear();
    ghostGeos.forEach(x => x.dispose());
    ghostGeos = [];
    if (!g) return;
    const good = g.ok !== false;
    const tint = good ? 0x8cff6a : 0xff4a34;
    ghostMat.color.set(tint); ghostMat.emissive.set(good ? 0x1d4a10 : 0x5a1008);
    rangeMat.color.set(tint); footMat.color.set(tint);
    const add = (geo, mat, x, y, z, ry = 0) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 2;
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      ghost.add(mesh);
      return mesh;
    };
    if (g.cells) {
      const geo = getVeinGeometries().straight;
      g.cells.forEach((c, i) => {
        const [x, y] = Array.isArray(c) ? c : [c.x, c.y];
        const next = g.cells[i + 1] || null, prev = g.cells[i - 1] || null;
        const [ax, ay] = next ? (Array.isArray(next) ? next : [next.x, next.y]) : [x, y];
        const [bx, by] = prev ? (Array.isArray(prev) ? prev : [prev.x, prev.y]) : [x, y];
        const dx = next ? ax - x : x - bx, dy = next ? ay - y : y - by;
        add(geo, ghostMat, x + 0.5, heightAt(x + 0.5, y + 0.5) + 0.04, y + 0.5, -Math.atan2(dy, dx));
      });
      return;
    }
    const def = BUILDINGS[g.kind];
    if (!def) return;
    const size = def.size, cx = g.x + size / 2, cy = g.y + size / 2, h = heightAt(cx, cy), ry = -(g.rot || 0) * Math.PI / 2;
    const model = getBuildingModel(g.kind);
    add(model.geometry, ghostMat, cx, h + 0.02, cy, ry);
    if (model.head) add(model.head, ghostMat, cx, h + model.headY, cy, ry);
    const foot = new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2);
    ghostGeos.push(foot);
    add(foot, footMat, cx, h + 0.08, cy);
    const ring = (r, width = 0.09) => {
      if (!r) return;
      const geo = new THREE.RingGeometry(r - width, r, 96).rotateX(-Math.PI / 2);
      // drape the range ring over the terrain
      const a = geo.attributes.position;
      for (let i = 0; i < a.count; i++) a.setY(i, heightAt(cx + a.getX(i), cy + a.getZ(i)) + 0.12);
      ghostGeos.push(geo);
      add(geo, rangeMat, cx, 0, cy);
    };
    ring(def.turret?.range || def.heal?.radius || def.creepRadius);
    ring(def.turret?.minRange);
    if (g.kind === 'valve' || g.kind === 'tendon' || g.kind === 'vein') {
      const arrow = new THREE.ConeGeometry(0.18, 0.5, 8).rotateZ(-Math.PI / 2).translate(0.75, 0, 0);
      ghostGeos.push(arrow);
      add(arrow, rangeMat, cx, h + 0.2, cy, ry);
    }
  }

  return {
    update, onEvent, setGhost,
    dispose() {
      setGhost(null);
      scene.remove(ghost, globs);
      for (const e of pools.values()) e.dispose();
      pools.clear(); state.clear(); collapsing.length = veinRecs.length = shedding.length = 0;
      globMat.dispose(); globs.dispose(); veinMat.material.dispose(); veinMat.depth.dispose();
      material.dispose(); depth.dispose(); ghostMat.dispose(); rangeMat.dispose(); footMat.dispose();
      overlay.dispose();
    },
  };
}
