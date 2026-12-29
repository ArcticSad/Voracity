// Behind the loading veil: draw one frame with everything a fight will show, so that no shader
// compiles, texture uploads or first-use allocations land in the middle of the first battle.
import * as THREE from 'three';
import { UNIT_KINDS, UNITS } from './config/units.js';
import { BUILDING_KINDS } from './config/buildings.js';

const tick = () => new Promise((r) => setTimeout(r, 0));

/** compileAsync against a float target, the kind the scene is really drawn into */
export async function compileScene({ renderer, scene, camera }) {
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  renderer.setRenderTarget(target);
  const done = renderer.compileAsync(scene, camera); // compiles now, polls until linked
  renderer.setRenderTarget(null);
  try { await done; } finally { target.dispose(); }
}

/** stand-ins for one of every creature, a volley of effects, the build ghost: drawn once, then cleared */
export async function warmBattle(game, session) {
  const { world, units, buildings, fx } = session;
  const { engine, ctx, rig } = game;
  const heart = world.buildings.get(world.teams[game.local].heartId);
  if (!heart) return;
  const x = heart.cx, y = heart.cy + 5;
  rig.focus(x, y, true);
  rig.update(0);
  engine.camera.updateMatrixWorld();

  // a copy of the world holding only the stand-ins: the real one (and its dice) is not touched
  const stand = new Map();
  [...UNIT_KINDS, 'ghost'].forEach((kind, i) => {
    const real = kind === 'ghost' ? 'hollow' : kind;
    const px = x - 5 + (i % 6) * 2, py = y - 2 + Math.floor(i / 6) * 1.6, id = -1 - i;
    stand.set(id, { id, team: kind === 'ghost' ? 0 : i % 2, kind: real, hidden: kind === 'ghost', x: px, y: py, px, py, a: 0, hp: 1, maxHp: 2, atk: 0, cd: 1, moving: true, root: 0 });
  });
  stand.set(-99, { ...stand.get(-1), id: -99, kind: 'sower', root: 1, hidden: false });
  const fake = Object.create(world, { units: { value: stand }, vis: { value: null } });
  for (const id of stand.keys()) game.selection.add(id);
  units.update(fake, 1, 0.016);
  game.selection.clear();

  const at = { x, y, team: 1, targetTeam: 1, e: 1 };
  const volley = [
    { type: 'hit' }, { type: 'death', kind: 'ravager' }, { type: 'explode', r: 2 }, { type: 'explode', kind: 'bile' },
    { type: 'explode', kind: 'volatile' }, { type: 'destroyed', kind: 'spine', size: 2 }, { type: 'hatch' },
    { type: 'place', kind: 'spine' }, { type: 'shoot', tx: x + 3, ty: y }, { type: 'attack', kind: 'behemoth' },
    { type: 'heal' }, { type: 'arc', pts: [[x, y], [x + 3, y + 1]] },
  ];
  const decals = ctx.decals;
  ctx.decals = null; // no stains left behind
  for (const e of volley) fx.handle({ ...at, ...e }, world);
  fx.update(0.05, world, 1);

  buildings.setGhost?.({ kind: 'spine', x: Math.floor(x), y: Math.floor(y), rot: 0, ok: true });
  buildings.update(world, 1, 0.016);
  // pools that are empty right now still have a program and a shadow program to make
  const hidden = [];
  engine.scene.traverse((o) => {
    if (!o.isMesh || (o.visible && o.count !== 0)) return;
    hidden.push([o, o.visible, o.count]);
    o.visible = true;
    if (o.count === 0) o.count = 1;
  });
  await compileScene(engine);
  engine.render(0);
  await tick();
  buildings.setGhost?.({ cells: [[Math.floor(x), Math.floor(y)], [Math.floor(x) + 1, Math.floor(y)]] });
  engine.render(0);
  buildings.setGhost?.(null);
  for (const [o, visible, count] of hidden) { o.visible = visible; if (count !== undefined) o.count = count; }

  // let the effects burn out before anyone looks
  for (let i = 0; i < 300; i++) fx.update(0.1, world, 1); // 30 s: the longest debris lasts 24
  ctx.decals = decals;
  units.update(world, 1, 0.016);
  engine.render(1);

  // portraits come from their own renderer, one by one as the HUD first asks: ask now
  let last = performance.now();
  for (const kind of [...Object.keys(UNITS), ...BUILDING_KINDS]) {
    game.portrait(kind);
    if (performance.now() - last > 40) { await tick(); last = performance.now(); }
  }
}
