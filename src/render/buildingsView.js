// Draws organs, veins, the matter moving through them, and the placement ghost.
import * as THREE from 'three';
import { BUILDINGS } from '../config/buildings.js';
import { RES, RES_INFO } from '../config/resources.js';
import { getBuildingModel, getVeinGeometries } from './models.js';
import { createCreatureMaterial } from './models/material.js';
import { Pool, createOverlay, teamColors, selectionOf } from './models/pool.js';
import { applyFogOfWar } from './terrain.js';

const UP = new THREE.Vector3(0, 1, 0);
const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
const COLLAPSE = 0.9, GLOBS = 4000;
const VEIN_SCALE = 1.0;

export function createBuildingsView(ctx, world) {
  const scene = ctx.scene, local = ctx.localTeam ?? 0;
  const time = { value: 0 };
  const colors = teamColors(world);
  const { material, depth } = createCreatureMaterial({ organ: true, time });
  applyFogOfWar(material, ctx.fogUniforms || ctx.terrain?.fogUniforms);
  const pools = new Map(), state = new Map(), collapsing = [];
  const overlay = createOverlay(scene);
  const heightAt = (x, y) => ctx.heightAt ? ctx.heightAt(x, y) : 0;
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion();
  let frame = 0;

  const pool = (key, geometry, cap) => {
    let e = pools.get(key);
    if (!e) pools.set(key, e = new Pool(scene, geometry(), material, depth, cap));
    return e;
  };
  const organPool = kind => pool(kind, () => getBuildingModel(kind).geometry, 8);
  const headPool = kind => pool(kind + ':head', () => getBuildingModel(kind).head, 8);
  const veinPool = shape => pool('vein:' + shape, () => getVeinGeometries()[shape], 256);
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

  // ---------- matter globs ----------
  const globGeo = new THREE.IcosahedronGeometry(1, 1);
  const globMat = new THREE.MeshStandardMaterial({ roughness: 0.18, metalness: 0.05 });
  globMat.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.16;');
  };
  const globs = new THREE.InstancedMesh(globGeo, globMat, GLOBS);
  globs.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(GLOBS * 3), 3);
  globs.frustumCulled = false; globs.receiveShadow = true; globs.count = 0;
  scene.add(globs);
  // muted a little so the matter reads as wet tissue rather than candy
  const resColors = RES.map(id => new THREE.Color(RES_INFO[id].color).offsetHSL(0, -0.1, -0.04));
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

  const gp = new THREE.Vector3(), gs = new THREE.Vector3(), gq = new THREE.Quaternion();
  function drawItems(b, alpha) {
    if (b.team !== local && !seen(b, 2)) return;
    let link = null;
    if (b.kind === 'tendon' && b.link) link = world.buildings.get(b.link);
    for (const item of b.items) {
      if (nGlob >= GLOBS) return;
      let rec = itemMemo.get(item);
      if (!rec) itemMemo.set(item, rec = { tick: world.tick, prev: Math.max(0, item.p - 0.35), cur: item.p });
      else if (rec.tick !== world.tick) { rec.prev = rec.cur; rec.cur = item.p; rec.tick = world.tick; }
      const t = Math.max(0, Math.min(1, rec.prev + (rec.cur - rec.prev) * alpha));
      let h = 0.1;
      if (link) {
        gp.x = b.cx + (link.cx - b.cx) * t; gp.z = b.cy + (link.cy - b.cy) * t;
        h = 0.3 + Math.sin(t * Math.PI) * 0.55;
        gq.setFromAxisAngle(UP, -Math.atan2(link.cy - b.cy, link.cx - b.cx));
      } else {
        itemPoint(b, item, t, gp);
        const dir = t < 0.5 || b.kind === 'crossvein' ? item.from : b.rot;
        gq.setFromAxisAngle(UP, -dir * Math.PI / 2);
        if (b.kind === 'crossvein' && item.from % 2) h = 0.1 + Math.sin(t * Math.PI) * 0.26;
        else if (b.kind !== 'vein' && b.kind !== 'crossvein') h = 0.2 + Math.sin(t * Math.PI) * 0.16;
      }
      gp.y = heightAt(gp.x, gp.z) + h;
      gs.set(0.23, 0.17, 0.19);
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

  function rebuildVeins() {
    const shapes = ['straight', 'corner', 'stub'].map(veinPool);
    shapes.forEach(sh => sh.begin());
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
      const put = (shape, k, lift = 0) => {
        q.setFromAxisAngle(UP, -k * Math.PI / 2);
        p.y += lift;
        m.compose(p, q, s.set(1, grow * VEIN_SCALE, grow));
        p.y -= lift;
        shapes[shape].push(m, colors[b.team], (b.x + b.y) * 0.9, 0.35, 0, 0, Math.max(0, 1 - b.hp / b.maxHp) * (b.progress >= 1 ? 1 : 0));
      };
      if (sides.length === 1 && sides[0] !== back) {
        put(1, sides[0] === (rot + 1) % 4 ? (rot + 3) % 4 : (rot + 2) % 4);
      } else {
        put(0, rot);
        // stub model runs from its west edge to the centre
        for (const side of sides) if (side !== back) put(2, (side + 2) % 4, 0.004);
      }
    }
    shapes.forEach(sh => sh.end());
  }

  // ---------- frame ----------
  function update(w, alpha = 1, dt = 1 / 60) {
    if (w) world = w;
    frame++;
    time.value += dt;
    const selection = selectionOf(ctx);
    for (const [key, e] of pools) if (!key.startsWith('vein:')) e.begin();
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
      if (!st) state.set(b.id, st = { hp: b.hp, flash: 0, work: 0, yaw: (b.rot || 0) * Math.PI / 2, cd: 0, recoil: 0, matrix: new THREE.Matrix4() });
      st.seen = frame;
      const model = getBuildingModel(b.kind);
      if (b.progress >= 1 && b.hp < st.hp - 0.5) st.flash = 1;
      st.hp = b.hp;
      st.flash = Math.max(0, st.flash - dt * 5);
      st.work += ((b.working ? 1 : 0) - st.work) * Math.min(1, dt * 3);
      const g = Math.min(1, b.progress);
      const ground = heightAt(b.cx, b.cy);
      const swell = g < 1 ? Math.sin(time.value * 9 + b.id) * 0.03 * (1 - g) : 0;
      p.set(b.cx, ground - (1 - g) * 0.05, b.cy);
      q.setFromAxisAngle(UP, -(b.rot || 0) * Math.PI / 2);
      s.set(0.4 + 0.6 * g + swell, 0.12 + 0.88 * g - swell, 0.4 + 0.6 * g + swell);
      st.matrix.compose(p, q, s);
      st.kind = b.kind; st.color = colors[b.team];
      const damage = g >= 1 ? Math.max(0, 1 - b.hp / b.maxHp) : 0;
      organPool(b.kind).push(st.matrix, st.color, b.id * 1.7, st.work, 0, st.flash, damage);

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

    for (let i = collapsing.length - 1; i >= 0; i--) {
      const c = collapsing[i];
      c.t += dt / COLLAPSE;
      if (c.t >= 1) { collapsing.splice(i, 1); continue; }
      c.matrix.decompose(p, q, s);
      const k = 1 - c.t;
      p.x += Math.sin(c.t * 60) * 0.05 * k;
      s.set(s.x * (1 + c.t * 0.25), s.y * (k * k + 0.04), s.z * (1 + c.t * 0.25));
      m.compose(p, q, s);
      organPool(c.kind).push(m, c.color, 0, 0, 0, k * 0.4, Math.min(1, 0.4 + c.t));
    }

    for (const [key, e] of pools) if (!key.startsWith('vein:')) e.end();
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
      pools.clear(); state.clear(); collapsing.length = 0;
      globGeo.dispose(); globMat.dispose(); globs.dispose();
      material.dispose(); depth.dispose(); ghostMat.dispose(); rangeMat.dispose(); footMat.dispose();
      overlay.dispose();
    },
  };
}
