// Draws all units: one instanced pool per kind, limb animation in the vertex shader, body motion here.
import { CHAMPION } from '../config/champions.js';
import * as THREE from 'three';
import { UNITS } from '../config/units.js';
import { getUnitModel } from './models.js';
import { perceives } from '../sim/signatures.js';
import { createCreatureMaterial, createSilhouetteMaterial } from './models/material.js';
import { markOf, withGrowths } from './models/growths.js';
import { Pool, createOverlay, teamColors, selectionOf, cull } from './models/pool.js';

const HOVER = 2;
const FALL = 0.55, LIE = 6, SINK = 1.8; // corpse: collapse, rest, sink into the ground
const BIRTH = 0.9, DROPS = 240;
const UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
const clamp = THREE.MathUtils.clamp;
const hash = n => { const v = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); };

export function createUnitsView(ctx, world) {
  const scene = ctx.scene, local = ctx.localTeam ?? 0;
  const time = { value: 0 };
  const colors = teamColors(world);
  const discColors = colors.map((c, i) => i === 2 ? c.clone().multiplyScalar(0.6) : c.clone().offsetHSL(0, 0.2, i === local ? 0.14 : 0.08));
  const pools = new Map(), state = new Map(), births = new Map(), corpses = [];
  const overlay = createOverlay(scene);
  const blotGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const blotMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vUv; void main(){ float a = 0.34 * (1.0 - smoothstep(0.25, 1.0, length(vUv))); gl_FragColor = vec4(0.015, 0.008, 0.004, a); }',
  });
  const blots = new THREE.InstancedMesh(blotGeo, blotMat, 256);
  blots.frustumCulled = false; blots.count = 0; blots.renderOrder = -1;
  scene.add(blots);
  let nBlot = 0;
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3(), n = new THREE.Vector3();
  const qYaw = new THREE.Quaternion(), qTilt = new THREE.Quaternion(), qRoll = new THREE.Quaternion(), q = new THREE.Quaternion();
  const heightAt = (x, y) => ctx.heightAt ? ctx.heightAt(x, y) : 0;
  let frame = 0, level = 0;
  const marks = ['', '', ''], genes = ['', '', ''];

  // ---------- birth fluid ----------
  const dropGeo = new THREE.IcosahedronGeometry(1, 1);
  const dropMat = new THREE.MeshStandardMaterial({ color: 0x4a0f0a, roughness: 0.12, metalness: 0.05 });
  const dropMesh = new THREE.InstancedMesh(dropGeo, dropMat, DROPS);
  dropMesh.frustumCulled = false; dropMesh.count = 0; dropMesh.visible = false;
  scene.add(dropMesh);
  const drops = Array.from({ length: DROPS }, () => ({ t: 9, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, floor: 0 }));
  let nextDrop = 0;
  function splash(x, y, z, count, size) {
    for (let i = 0; i < count; i++) {
      const d = drops[nextDrop = (nextDrop + 1) % DROPS];
      const a = hash(nextDrop + frame) * 6.283, v = 0.6 + hash(nextDrop * 3 + frame) * 1.4;
      d.t = 0; d.x = x; d.y = y + 0.15; d.z = z; d.floor = y + 0.03;
      d.vx = Math.cos(a) * v; d.vz = Math.sin(a) * v; d.vy = 1.5 + hash(nextDrop * 7) * 2;
      d.r = size * (0.5 + hash(nextDrop * 5));
    }
  }
  function drawDrops(dt) {
    let k = 0;
    for (const d of drops) {
      if (d.t > 2.4) continue;
      d.t += dt;
      const air = d.y > d.floor || d.vy > 0;
      if (air) { d.vy -= 11 * dt; d.x += d.vx * dt; d.y = Math.max(d.floor, d.y + d.vy * dt); d.z += d.vz * dt; if (d.y === d.floor) d.vy = 0; }
      const fade = Math.min(1, (2.4 - d.t) * 1.4), flat = air ? 1 : 0.25;
      m.makeScale(d.r * fade * (air ? 1 : 1.8), d.r * fade * flat, d.r * fade * (air ? 1 : 1.8)).setPosition(d.x, d.y, d.z);
      dropMesh.setMatrixAt(k++, m);
    }
    dropMesh.count = k; dropMesh.visible = k > 0;
    if (k) dropMesh.instanceMatrix.needsUpdate = true;
  }

  function poolFor(kind, ghost = false, mark = '') {
    const key = `${kind}${ghost ? '~' : ''}|${mark}`;
    let e = pools.get(key);
    if (!e) {
      const base = getUnitModel(kind), model = mark ? { ...base, geometry: withGrowths(base.geometry, mark) } : base;
      const { material, depth } = createCreatureMaterial({ gait: model.gait, neck: model.neck, ghost, time });
      const sil = ghost ? null : createSilhouetteMaterial({ gait: model.gait, neck: model.neck, time });
      pools.set(key, e = { model, material, depth, sil, mark, used: frame, pool: new Pool(scene, model.geometry, material, depth, 32, sil) });
      e.pool.setLod(level);
      e.pool.begin();
    }
    e.used = frame;
    return e;
  }

  function newState(u, x, y) {
    const seed = hash(u.id);
    const st = {
      x, y, yaw: u.a || 0, turn: 0, move: 0, phase: seed, seed, hp: u.hp, flash: 0, nx: 0, nz: 0,
      atk: u.atk || 0, hitT: 9, sig: 0, head: 0, headTo: 0, glance: seed * 3, born: 9, ox: 0, oy: 0,
      kind: u.kind, team: u.team, color: colors[u.team], base: new THREE.Vector3(), rot: new THREE.Quaternion(), scale: 1, seen: 0, drawn: 0,
    };
    const from = births.get(u.id);
    if (from !== undefined) {
      births.delete(u.id);
      const b = world.buildings?.get(from);
      if (b) { st.born = 0; st.ox = b.cx; st.oy = b.cy; }
    }
    state.set(u.id, st);
    return st;
  }

  /** A lineage that comes to expression changes every body of the team at once. */
  function readGenes() {
    for (const t of [0, 1]) {
      const ids = world.teams?.[t]?.boons ?? [], now = ids.join();
      if (now === genes[t]) continue;
      genes[t] = now;
      const mark = markOf(ids);
      if (mark === marks[t]) continue;
      marks[t] = mark;
      for (const st of state.values()) if (st.team === t && st.born > BIRTH) st.born = BIRTH; // wet again
    }
    // shapes nobody wears any more
    if (frame % 120 === 0) for (const [key, e] of pools) if (e.mark && frame - e.used > 600) { drop(e); pools.delete(key); }
  }
  const drop = (e) => { e.pool.dispose(); e.material.dispose(); e.depth.dispose(); e.sil?.dispose(); if (e.mark) e.model.geometry.dispose(); };

  // wind up as the cooldown runs out, snap into the strike, ease back
  function attackSignal(st, u, dt) {
    const atk = u.atk || 0;
    if (atk - st.atk > 0.3) st.hitT = 0;
    st.atk = atk;
    st.hitT += dt;
    let want = 0;
    if (st.hitT < 0.42) {
      const k = 1 - st.hitT / 0.42;
      want = st.hitT < 0.1 ? 1 : k * k * 1.25 - 0.12 * Math.sin(k * Math.PI);
    } else if (atk > 0.99) want = Math.sin(time.value * 5 + st.seed * 6) * 0.35; // weavers knitting
    else if (!u.moving && u.targetId && u.cd > 0 && u.cd < 0.34) want = -Math.min(1, (0.34 - u.cd) / 0.26);
    // strikes are instant, everything else is eased
    st.sig = st.hitT < 0.1 ? Math.min(1, st.sig + dt * 30) : st.sig + (want - st.sig) * Math.min(1, dt * 18);
    return st.sig;
  }

  function update(w, alpha = 1, dt = 1 / 60) {
    if (w) world = w;
    frame++;
    time.value += dt;
    readGenes();
    const vis = world.vis?.[local], selection = selectionOf(ctx);
    cull.begin(ctx.camera);
    level = cull.dist > 38 || (cull.dist > 30 && world.units.size > 220) ? 1 : 0;
    for (const e of pools.values()) { e.pool.setLod(level); e.pool.begin(); }
    overlay.begin();
    nBlot = 0;
    const damp = 1 - Math.exp(-dt * 12);
    for (const u of world.units.values()) {
      if (u.dead) continue;
      let x = u.px + (u.x - u.px) * alpha, y = u.py + (u.y - u.py) * alpha;
      // a rooted Sower is its own shape; a hidden Hollow is a ghost to its owner
      const draw = u.root > 0.5 ? 'sower_rooted' : u.kind;
      const { model, pool } = poolFor(draw, !!u.hidden && u.team === local, marks[u.team]);
      const st = state.get(u.id) || newState(u, x, y);
      st.seen = frame;
      st.draw = draw; st.mark = marks[u.team];
      const dist = Math.hypot(x - st.x, y - st.y);
      st.x = x; st.y = y;
      const radius = UNITS[u.kind]?.radius ?? 0.5;
      const size = model.scale * (0.92 + ((u.id * 0.3819) % 1) * 0.16) * (1 + 0.045 * (u.pages ?? 0)) * (u.grand ? CHAMPION.size[u.kind] ?? 2 : 1);
      // one gait cycle covers four stride amplitudes, so planted feet hold the ground
      st.phase = (st.phase + dist / (Math.max(0.08, model.gait[0]) * size * 4)) % 1000;
      const walking = dt > 0 && dist / dt > 0.25 ? 1 : u.moving ? 0.7 : 0;
      st.move += (walking - st.move) * damp;
      let da = (u.a || 0) - st.yaw;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      st.yaw += da * damp;
      st.turn += (clamp(da * damp / Math.max(dt, 1e-3), -6, 6) - st.turn) * damp * 0.7;
      if (u.hp < st.hp - 0.5) st.flash = 1;
      st.hp = u.hp;
      st.flash = Math.max(0, st.flash - dt * 6);
      const sig = attackSignal(st, u, dt);
      // glance about when nothing else is going on
      st.glance -= dt;
      if (st.glance <= 0) {
        st.glance = 0.6 + hash(u.id + frame) * 2.6;
        st.headTo = (hash(u.id * 3 + frame) - 0.5) * 1.3;
      }
      st.head += ((st.move > 0.3 || sig !== 0 && Math.abs(sig) > 0.1 ? 0 : st.headTo) - st.head) * Math.min(1, dt * 11);
      st.born += dt;
      if (u.team !== local && (!perceives(local, u) || (vis && vis[(y | 0) * world.W + (x | 0)] !== 2))) continue;

      let ground = heightAt(x, y), lift = model.fly ? HOVER : 0, grow = 1, goo = 0;
      if (st.born < 2.4) goo = Math.min(1, (2.4 - st.born) / 1.6);
      if (st.born < BIRTH) {
        // heave up out of the pit and hop to the exit
        const k = st.born / BIRTH, e = k * k * (3 - 2 * k);
        if (k - dt / BIRTH <= 0) splash(st.ox, heightAt(st.ox, st.oy) + 0.6, st.oy, 9, 0.09);
        if (k >= 0.82 && k - dt / BIRTH < 0.82) splash(x, ground, y, 5, 0.07);
        x = st.ox + (x - st.ox) * e; y = st.oy + (y - st.oy) * e;
        ground = heightAt(x, y);
        lift = lift * e + Math.sin(k * Math.PI) * 0.9 + (1 - e) * 0.25 - (k < 0.25 ? (0.25 - k) * 2.4 : 0);
        grow = 0.3 + 0.7 * Math.min(1, k * 1.5) + Math.sin(Math.min(1, k) * Math.PI) * 0.12;
      }
      if (!cull.sees(x, ground + lift + model.height * 0.5, y, radius * 2 + 1.8)) continue;
      if (model.fly) { st.nx *= 1 - damp; st.nz *= 1 - damp; } else {
        const e = 0.35;
        st.nx += ((heightAt(x - e, y) - heightAt(x + e, y)) / (2 * e) - st.nx) * damp * 0.6;
        st.nz += ((heightAt(x, y - e) - heightAt(x, y + e)) / (2 * e) - st.nz) * damp * 0.6;
      }
      p.set(x, ground + lift, y);
      qYaw.setFromAxisAngle(UP, -st.yaw);
      qTilt.setFromUnitVectors(UP, n.set(st.nx, 1, st.nz).normalize());
      q.multiplyQuaternions(qTilt, qYaw);
      // bank into turns: flyers hard, walkers a little
      const lean = model.fly ? clamp(st.turn * 0.22, -0.7, 0.7) + Math.sin(time.value * 1.7 + st.seed * 9) * 0.07
        : clamp(st.turn * 0.07, -0.2, 0.2) * st.move;
      q.multiply(qRoll.setFromAxisAngle(X, lean));
      if (model.fly) q.multiply(qRoll.setFromAxisAngle(Z, -0.16 * st.move - sig * 0.2));
      s.setScalar(size * grow);
      if (u.root > 0 && u.root < 1) s.y *= 1 - Math.sin(u.root * Math.PI) * 0.3;
      m.compose(p, q, s);
      st.base.copy(p); st.rot.copy(q); st.scale = size;
      pool.push(m, colors[u.team], st.phase, st.move, sig, st.flash, 0, st.head, 0, goo, st.seed);

      if (model.fly && nBlot < 256) {
        const r = radius * 1.5 * grow;
        m.makeScale(r, 1, r * 0.8).setPosition(x, ground + 0.07, y);
        blots.setMatrixAt(nBlot++, m);
      }
      const selected = selection?.has(u.id), hostile = u.team !== local;
      if (u.team !== 2) overlay.disc(x, ground, y, (radius * 1.25 + 0.14) * grow, discColors[u.team], qTilt, (hostile ? 1 : 0) + (selected ? 2 : 0));
      if (selected) overlay.ring(x, ground, y, radius * 1.35 + 0.12, hostile);
      if (selected || u.hp < u.maxHp - 0.5) overlay.bar(x, p.y + model.height + 0.18, y, radius * 1.6 + 0.2, u.hp / u.maxHp, hostile);
      st.drawn = frame;
    }
    drawCorpses(dt);
    drawDrops(dt);
    for (const e of pools.values()) e.pool.end();
    overlay.end();
    blots.count = nBlot; blots.visible = nBlot > 0;
    if (nBlot) blots.instanceMatrix.needsUpdate = true;
    if (frame % 30 === 0) for (const [id, st] of state) if (st.seen < frame - 2) state.delete(id);
  }

  function drawCorpses(dt) {
    for (let i = corpses.length - 1; i >= 0; i--) {
      const c = corpses[i];
      c.t += dt;
      if (c.t >= FALL + LIE + SINK) { corpses[i] = corpses[corpses.length - 1]; corpses.pop(); continue; }
      const { model, pool } = poolFor(c.draw, false, c.mark);
      const k = Math.min(1, c.t / FALL), sunk = Math.max(0, c.t - FALL - LIE) / SINK;
      if (!cull.sees(c.base.x, c.base.y, c.base.z, 3)) continue;
      p.copy(c.base);
      q.copy(c.rot);
      if (c.fly) {
        // tumble out of the sky
        const f = Math.min(1, c.t * c.t * 3.2);
        p.y -= HOVER * f;
        q.multiply(qRoll.setFromAxisAngle(X, c.dir * f * 2.6)).multiply(qRoll.setFromAxisAngle(Z, f * 0.7));
        p.y += model.height * 0.55 * f;
      } else if (c.variant === 0) {
        // over onto its side or back with a little bounce
        const e = 1 - (1 - k) * (1 - k);
        const bounce = Math.sin(k * Math.PI) * 0.3 + (k >= 1 ? Math.max(0, Math.sin((c.t - FALL) * 14)) * 0.07 * Math.max(0, 1 - (c.t - FALL) * 3) : 0);
        q.multiply(qRoll.setFromAxisAngle(X, c.dir * e * c.tumble));
        p.y += bounce * model.height + e * (c.tumble > 2 ? model.height * 0.82 : c.radius * 0.55);
        p.x += Math.cos(c.drift) * e * 0.22; p.z += Math.sin(c.drift) * e * 0.22;
      } else {
        // knees buckle, nose into the dirt
        const e = k * k;
        q.multiply(qRoll.setFromAxisAngle(Z, -e * 0.22)).multiply(qRoll.setFromAxisAngle(X, c.dir * e * 0.3));
        p.y -= e * 0.05;
      }
      p.y -= sunk * sunk * (model.height + 0.25);
      s.setScalar(c.scale);
      m.compose(p, q, s);
      pool.push(m, c.color, c.phase, 0, 0, Math.max(0, 0.3 - c.t * 2), 0.001 + k * 0.999, 0, c.variant, 0, c.seed);
    }
  }

  function onEvent(e) {
    if (e.type === 'hatch') { if (births.size > 200) births.clear(); births.set(e.id, e.from); return; }
    if (e.type !== 'death') return;
    const st = state.get(e.id);
    if (!st || st.drawn !== frame) return;
    if (corpses.length >= 160) { let old = 0; for (let i = 1; i < corpses.length; i++) if (corpses[i].t > corpses[old].t) old = i; corpses.splice(old, 1); }
    const r = hash(e.id * 7 + 1);
    corpses.push({
      kind: st.kind, draw: st.draw, mark: st.mark, color: st.color, phase: st.phase, seed: st.seed, base: st.base, rot: st.rot, scale: st.scale, t: 0,
      fly: getUnitModel(st.draw).fly, radius: UNITS[st.kind].radius, variant: r < 0.55 && UNITS[st.kind].radius < 0.8 ? 0 : 1, dir: hash(e.id * 11) < 0.5 ? -1 : 1,
      tumble: r < 0.2 ? 2.85 : 1.45, drift: hash(e.id * 13) * 6.283,
    });
    state.delete(e.id);
  }

  return {
    update, onEvent,
    dispose() {
      for (const e of pools.values()) drop(e);
      pools.clear(); state.clear(); births.clear(); corpses.length = 0;
      scene.remove(dropMesh); dropGeo.dispose(); dropMat.dispose(); dropMesh.dispose();
      overlay.dispose();
      scene.remove(blots); blotGeo.dispose(); blotMat.dispose(); blots.dispose();
    },
  };
}
