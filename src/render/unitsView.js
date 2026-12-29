// Draws all units: one instanced pool per kind, animation in the vertex shader.
import * as THREE from 'three';
import { UNITS } from '../config/units.js';
import { getUnitModel } from './models.js';
import { createCreatureMaterial } from './models/material.js';
import { Pool, createOverlay, teamColors, selectionOf } from './models/pool.js';

const DEATH_TIME = 0.75, HOVER = 2;
const UP = new THREE.Vector3(0, 1, 0);

export function createUnitsView(ctx, world) {
  const scene = ctx.scene, local = ctx.localTeam ?? 0;
  const time = { value: 0 };
  const colors = teamColors(world);
  // ground discs use a punchier version of the team colour so sides read in a melee
  const discColors = colors.map((c, i) => i === 2 ? c : c.clone().offsetHSL(0, 0.25, i === local ? 0.2 : 0.1));
  const pools = new Map(), state = new Map(), corpses = [];
  const overlay = createOverlay(scene);
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3(), n = new THREE.Vector3();
  const qYaw = new THREE.Quaternion(), qTilt = new THREE.Quaternion(), q = new THREE.Quaternion();
  const heightAt = (x, y) => ctx.heightAt ? ctx.heightAt(x, y) : 0;
  let frame = 0;

  function poolFor(kind) {
    let e = pools.get(kind);
    if (!e) {
      const model = getUnitModel(kind);
      const { material, depth } = createCreatureMaterial({ gait: model.gait, time });
      pools.set(kind, e = { model, material, depth, pool: new Pool(scene, model.geometry, material, depth, 32) });
    }
    return e;
  }

  function update(w, alpha = 1, dt = 1 / 60) {
    if (w) world = w;
    frame++;
    time.value += dt;
    const vis = world.vis?.[local], selection = selectionOf(ctx);
    for (const e of pools.values()) e.pool.begin();
    overlay.begin();
    const damp = 1 - Math.exp(-dt * 12);
    for (const u of world.units.values()) {
      if (u.dead) continue;
      const x = u.px + (u.x - u.px) * alpha, y = u.py + (u.y - u.py) * alpha;
      const { model, pool } = poolFor(u.kind);
      let st = state.get(u.id);
      if (!st) state.set(u.id, st = { x, y, yaw: u.a || 0, move: 0, phase: (u.id * 0.618) % 1, hp: u.hp, flash: 0, nx: 0, nz: 0, matrix: new THREE.Matrix4(), color: colors[u.team] });
      st.seen = frame;
      const dist = Math.hypot(x - st.x, y - st.y);
      st.x = x; st.y = y;
      const radius = UNITS[u.kind]?.radius ?? 0.5;
      // one gait cycle per body-length of foot travel, so planted feet barely slide
      st.phase = (st.phase + dist / (Math.max(0.08, model.gait[0]) * model.scale * 3.8)) % 1000;
      st.move += ((u.moving ? 1 : 0) - st.move) * damp;
      let da = (u.a || 0) - st.yaw;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      st.yaw += da * damp;
      if (u.hp < st.hp - 0.5) st.flash = 1;
      st.hp = u.hp;
      st.flash = Math.max(0, st.flash - dt * 6);
      if (u.team !== local && vis && vis[(y | 0) * world.W + (x | 0)] !== 2) continue;

      const ground = heightAt(x, y);
      if (model.fly) { st.nx *= 1 - damp; st.nz *= 1 - damp; } else {
        const e = 0.35;
        st.nx += ((heightAt(x - e, y) - heightAt(x + e, y)) / (2 * e) - st.nx) * damp * 0.6;
        st.nz += ((heightAt(x, y - e) - heightAt(x, y + e)) / (2 * e) - st.nz) * damp * 0.6;
      }
      p.set(x, ground + (model.fly ? HOVER : 0), y);
      qYaw.setFromAxisAngle(UP, -st.yaw);
      qTilt.setFromUnitVectors(UP, n.set(st.nx, 1, st.nz).normalize());
      q.multiplyQuaternions(qTilt, qYaw);
      // slight per-individual size variation keeps swarms from looking cloned
      s.setScalar(model.scale * (0.92 + ((u.id * 0.3819) % 1) * 0.16));
      st.matrix.compose(p, q, s);
      st.kind = u.kind;
      pool.push(st.matrix, colors[u.team], st.phase, st.move, u.atk || 0, st.flash, 0);

      const selected = selection?.has(u.id), hostile = u.team !== local;
      if (u.team !== 2) overlay.disc(x, ground, y, radius * 1.25 + 0.14, discColors[u.team], qTilt);
      if (selected) overlay.ring(x, ground, y, radius * 1.35 + 0.12, hostile);
      if (selected || u.hp < u.maxHp - 0.5) overlay.bar(x, p.y + model.height + 0.18, y, radius * 1.6 + 0.2, u.hp / u.maxHp, hostile);
      st.drawn = frame;
    }
    for (let i = corpses.length - 1; i >= 0; i--) {
      const c = corpses[i];
      c.t += dt / DEATH_TIME;
      if (c.t >= 1) { corpses.splice(i, 1); continue; }
      // flyers fall out of the sky while dissolving
      m.copy(c.matrix);
      if (c.fly) m.elements[13] -= HOVER * Math.min(1, c.t * c.t * 2.5);
      poolFor(c.kind).pool.push(m, c.color, c.phase, 0, 0, 0, c.t);
    }
    for (const e of pools.values()) e.pool.end();
    overlay.end();
    if (frame % 30 === 0) for (const [id, st] of state) if (st.seen < frame - 2) state.delete(id);
  }

  function onEvent(e) {
    if (e.type !== 'death') return;
    const st = state.get(e.id);
    if (!st || st.drawn !== frame) return;
    if (corpses.length > 160) corpses.shift();
    corpses.push({ kind: st.kind, matrix: st.matrix.clone(), color: st.color, phase: st.phase, t: 0.001, fly: getUnitModel(st.kind).fly });
    state.delete(e.id);
  }

  return {
    update, onEvent,
    dispose() {
      for (const e of pools.values()) { e.pool.dispose(); e.material.dispose(); e.depth.dispose(); }
      pools.clear(); state.clear(); corpses.length = 0;
      overlay.dispose();
    },
  };
}
