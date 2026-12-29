// The player: it reads the world to decide, and acts only with the mouse and the keyboard,
// the way a competent person would. Used by campaign.mjs.

// ---------- what can be seen ----------
const look = (page) => page.evaluate(async () => {
  const g = window.__game.game, w = g.world;
  if (!w) return { screen: g.state };
  const { BUILDINGS } = window.__bot.cfg;
  const t = w.teams[0], heart = w.buildings.get(t.heartId);
  const own = [], belts = [];
  for (const b of w.buildings.values()) {
    if (b.team !== 0) continue;
    const o = { id: b.id, kind: b.kind, x: b.x, y: b.y, size: b.size, cx: b.cx, cy: b.cy, progress: b.progress, make: b.make, rally: !!b.rally, res: b.res, stall: b.stall, working: b.working, hp: b.hp / b.maxHp };
    (BUILDINGS[b.kind].cat === 'logistics' && !['siphon', 'ventricle'].includes(b.kind) ? belts : own).push(o);
  }
  const army = {}, pos = [];
  const one = {};
  for (const u of w.units.values()) if (u.team === 0) { army[u.kind] = (army[u.kind] || 0) + 1; pos.push([u.x, u.y]); (one[u.kind] ??= []).push([u.x, u.y]); }
  const seen = (x, y) => w.vis[0][Math.floor(y) * w.W + Math.floor(x)] === 2;
  const foes = [...w.units.values()].filter((u) => u.team === 1 && seen(u.x, u.y)).map((u) => [u.x, u.y]);
  const rival = w.buildings.get(w.teams[1].heartId);
  return {
    screen: g.state, time: w.time, over: w.over, winner: w.winner, pool: Array.from(t.pool).map(Math.floor), psyche: t.psyche, cap: t.psycheCap,
    heart: heart && { x: heart.x, y: heart.y, cx: heart.cx, cy: heart.cy, hp: heart.hp / heart.maxHp },
    foe: rival && { x: rival.cx, y: rival.cy, hp: rival.hp / rival.maxHp, known: w.vis[0][Math.floor(rival.cy) * w.W + Math.floor(rival.cx)] >= 1 },
    own, belts: belts.length, army, one, pos, foes, lost: t.stats.unitsLost || 0, organsLost: t.stats.organsLost || 0, kills: t.stats.kills || 0, hatched: t.stats.hatched || 0,
    offer: t.picks?.[0] ? [...t.picks[0]] : null, toasts: [...document.querySelectorAll('.toast')].map((e) => e.textContent),
    guide: document.querySelector('.guide:not([hidden]) b')?.textContent || '',
    W: w.W, H: w.H, paused: g.paused,
  };
});

async function prepare(page) {
  await page.evaluate(async () => {
    window.__bot ??= { cfg: await import('/src/config/buildings.js') };
  });
}

// ---------- hands ----------
/** screen position of a ground point, and whether the canvas is really under it */
const screenOf = (page, x, y) => page.evaluate(([x, y]) => {
  const g = window.__game.game, cam = g.ctx.camera, dom = g.ctx.renderer.domElement, r = dom.getBoundingClientRect();
  const v = cam.position.clone().set(x, g.ctx.heightAt(x, y), y).project(cam);
  const p = { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
  p.free = v.z < 1 && p.x > 8 && p.y > 8 && p.x < innerWidth - 8 && p.y < innerHeight - 8 && document.elementFromPoint(p.x, p.y) === dom;
  return p;
}, [x, y]);

/** where on the minimap a ground point is */
const onMap = (page, x, y) => page.evaluate(([x, y]) => {
  const g = window.__game.game, w = g.world, rig = g.rig;
  const c = document.querySelector('.mm-canvas'), r = c.getBoundingClientRect(), d = g.ctx.renderer.domElement.getBoundingClientRect();
  const pts = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => rig.screenToGround(d.left + u * d.width, d.top + v * d.height));
  let rot = -Math.PI / 2 - Math.atan2(Math.PI / 4, 0);
  if (pts.every(Boolean)) {
    const P = pts.map((p) => ({ x: p.x, y: p.z ?? p.y }));
    rot = -Math.PI / 2 - Math.atan2(P[0].y + P[1].y - P[2].y - P[3].y, P[0].x + P[1].x - P[2].x - P[3].x);
  }
  const size = c.clientWidth, scale = size / (w.W * (Math.abs(Math.cos(rot)) + Math.abs(Math.sin(rot))));
  const dx = x - w.W / 2, dy = y - w.H / 2;
  const px = (dx * Math.cos(rot) - dy * Math.sin(rot)) * scale + size / 2, py = (dx * Math.sin(rot) + dy * Math.cos(rot)) * scale + size / 2;
  return { x: r.left + px / size * r.width, y: r.top + py / size * r.height };
}, [x, y]);

async function lookAt({ page, sleep }, x, y) {
  const p = await onMap(page, x, y);
  if (!Number.isFinite(p.x + p.y)) return;
  await page.mouse.click(p.x, p.y);
  await sleep(350);
}

/** bring every point onto free canvas, scrolling by the minimap and zooming out if needed */
async function frame(ctx, points) {
  const { page, sleep } = ctx;
  const get = () => Promise.all(points.map(([x, y]) => screenOf(page, x, y)));
  let s = await get();
  if (s.every((p) => p.free)) return s;
  const cx = points.reduce((a, p) => a + p[0], 0) / points.length, cy = points.reduce((a, p) => a + p[1], 0) / points.length;
  for (let k = 0; k < 4; k++) {
    await lookAt(ctx, cx + [0, 3, -3, 0][k], cy + [0, 3, 3, -4][k]);
    s = await get();
    if (s.every((p) => p.free)) return s;
    await page.mouse.move(800, 400);
    await page.mouse.wheel(0, 250);
    await sleep(450);
  }
  return null;
}

async function calm(page) {
  // put any tool down
  const busy = await page.evaluate(() => !!window.__game.game.controls.mode || window.__game.game.ui.buildArmed);
  if (busy) await page.keyboard.press('Escape');
}

/** find ground for an organ near a point, reading what the ghost would show */
const spot = (page, kind, near, opts = {}) => page.evaluate(([kind, near, o]) => {
  const w = window.__game.world, { BUILDINGS } = window.__bot.cfg, def = BUILDINGS[kind];
  const heart = w.buildings.get(w.teams[0].heartId);
  let best = null, score = -Infinity;
  const R = o.radius || 24;
  for (let y = Math.floor(near[1] - R); y <= near[1] + R; y++) for (let x = Math.floor(near[0] - R); x <= near[0] + R; x++) {
    if (x < 1 || y < 1 || x + def.size >= w.W || y + def.size >= w.H) continue;
    if (!w.canPlace(0, kind, x, y, 0).ok) continue;
    const cx = x + def.size / 2, cy = y + def.size / 2;
    let s = -Math.hypot(cx - near[0], cy - near[1]);
    if (def.ores) {
      let n = 0;
      for (let j = 0; j < def.size; j++) for (let i = 0; i < def.size; i++) if (w.map.ore[(y + j) * w.W + x + i] === o.ore) n++;
      if (n < 2) continue;
      s += n * 2.5;
    } else if (kind !== 'siphon' && kind !== 'polyp') {
      // leave a lane around organs so veins can get by
      let crowd = 0;
      for (let ty = y - 1; ty <= y + def.size; ty++) for (let tx = x - 1; tx <= x + def.size; tx++) {
        const t = ty * w.W + tx;
        if (w.occ[t]) crowd++;
        if (w.map.ore[t]) crowd += 0.3;
      }
      s -= crowd * 1.5;
    }
    if (kind === 'siphon') {
      const beside = (x === heart.x - 1 || x === heart.x + heart.size) ? y >= heart.y && y < heart.y + heart.size : (y === heart.y - 1 || y === heart.y + heart.size) && x >= heart.x && x < heart.x + heart.size;
      const port = w.lists.ventricle.some((v) => v.team === 0 && ((x === v.x - 1 || x === v.x + v.size) ? y >= v.y && y < v.y + v.size : (y === v.y - 1 || y === v.y + v.size) && x >= v.x && x < v.x + v.size));
      if (!beside && !port) continue;
    }
    if (s > score) { score = s; best = { x, y, cx, cy, size: def.size }; }
  }
  return best;
}, [kind, near, opts]);

async function build(ctx, kind, at) {
  const { page, sleep, log, mem } = ctx;
  await calm(page);
  const s = await frame(ctx, [[at.cx, at.cy]]);
  if (!s) { log(`cannot see where to grow ${kind}`); return false; }
  const key = await page.evaluate((k) => window.__bot.cfg.BUILDINGS[k].hotkey, kind);
  await page.keyboard.press('b');
  await page.keyboard.press(key);
  await page.mouse.move(s[0].x, s[0].y);
  await sleep(120);
  const p = await page.evaluate(() => window.__game.game.controls.preview);
  if (!p?.ok) { log(`${kind}: ghost refused (${p?.reason || 'no preview'})`); await page.keyboard.press('Escape'); return false; }
  await page.mouse.down();
  await page.mouse.up();
  await sleep(200);
  await calm(page);
  mem.actions = (mem.actions || 0) + 1;
  log(`grew ${kind} at ${p.x},${p.y}`);
  return true;
}

/** drag a vein from one tile to another */
async function vein(ctx, from, to, label) {
  const { page, sleep, log } = ctx;
  await calm(page);
  const s = await frame(ctx, [from, to]);
  if (!s) { log(`cannot frame a vein ${label}`); return false; }
  await page.keyboard.press('v');
  await page.mouse.move(s[0].x, s[0].y);
  await page.mouse.down();
  await page.mouse.move((s[0].x + s[1].x) / 2, (s[0].y + s[1].y) / 2, { steps: 4 });
  await page.mouse.move(s[1].x, s[1].y, { steps: 4 });
  await sleep(150);
  const p = await page.evaluate(() => window.__game.game.controls.preview);
  await page.mouse.up();
  await sleep(150);
  await page.keyboard.press('Escape');
  log(`vein ${label}: ${p?.ok ? p.cost + ' biomass' : p?.reason || 'no preview'}`);
  return !!p?.ok;
}

async function clickOrgan(ctx, b, button = 'left') {
  const s = await frame(ctx, [[b.cx, b.cy]]);
  if (!s) return false;
  await calm(ctx.page);
  await ctx.page.mouse.click(s[0].x, s[0].y, { button });
  await ctx.sleep(200);
  return true;
}

/**
 * Room for a consumer one tile off a port (the Heart or a Ventricle): siphons sit in the gap and
 * feed it directly, so no two kinds of matter ever share a vein and jam it.
 */
const dock = (page, kind, wantPort = false) => page.evaluate(([kind, wantPort]) => {
  const w = window.__game.world, { BUILDINGS } = window.__bot.cfg, s = BUILDINGS[kind].size;
  const h = w.buildings.get(w.teams[0].heartId), foe = w.buildings.get(w.teams[1].heartId);
  const free = (x, y) => x >= 0 && y >= 0 && x < w.W && y < w.H && !w.occ[y * w.W + x] && !w.map.tile[y * w.W + x] && w.creep[y * w.W + x] === 1;
  // the best consumer site beside one port
  const around = (p, fits) => {
    let best = null, score = -Infinity;
    for (let side = 0; side < 4; side++) for (let k = 1 - s; k < p.size; k++) {
      const x = side === 0 ? p.x + p.size + 1 : side === 2 ? p.x - s - 1 : p.x + k;
      const y = side === 1 ? p.y + p.size + 1 : side === 3 ? p.y - s - 1 : p.y + k;
      if (!fits(x, y)) continue;
      const gap = [];
      for (let i = 0; i < s; i++) {
        const gx = side === 0 ? p.x + p.size : side === 2 ? p.x - 1 : x + i;
        const gy = side === 1 ? p.y + p.size : side === 3 ? p.y - 1 : y + i;
        const beside = (gx >= p.x && gx < p.x + p.size) || (gy >= p.y && gy < p.y + p.size);
        if (beside && free(gx, gy)) gap.push([gx, gy]);
      }
      if (gap.length < 2) continue;
      const cx = x + s / 2, cy = y + s / 2;
      const v = gap.length + Math.hypot(cx - foe.cx, cy - foe.cy) / 100;
      if (v > score) { score = v; best = { x, y, cx, cy, size: s, gap }; }
    }
    return best;
  };
  const ports = [h, ...w.lists.ventricle.filter((v) => v.team === 0 && v.progress >= 1)];
  if (!wantPort) {
    for (const p of ports) { const at = around(p, (x, y) => w.canPlace(0, kind, x, y, 0).ok); if (at) return at; }
    return null;
  }
  // nowhere left: a Ventricle where a consumer would fit beside it
  let port = null, near = 1e9;
  for (let y = h.y - 16; y <= h.y + 20; y++) for (let x = h.x - 16; x <= h.x + 20; x++) {
    if (!w.canPlace(0, 'ventricle', x, y, 0).ok) continue;
    const d = Math.hypot(x + 1 - h.cx, y + 1 - h.cy);
    if (d >= near) continue;
    const room = around({ x, y, size: 2 }, (ax, ay) => { for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) if (!free(ax + i, ay + j)) return false; return true; });
    if (room) { near = d; port = { x, y, cx: x + 1, cy: y + 1, size: 2 }; }
  }
  return port;
}, [kind, wantPort]);

// ---------- head ----------
const WANT = ['iron_court', 'plated_ravager', 'symbiosis', 'twinbirth', 'bloodtithe', 'cannibal', 'volatile', 'homecreep', 'frenzy', 'longspine'];

async function pickBoon(ctx, st) {
  const names = await ctx.page.evaluate(() => [...document.querySelectorAll('.boons:not([hidden]) .specimen .bname')].map((e) => e.textContent));
  if (!names.length) return false;
  let i = st.offer ? WANT.map((id) => st.offer.indexOf(id)).find((n) => n >= 0) : undefined;
  if (i === undefined) i = 0;
  if (!ctx.mem.boonShot) { ctx.mem.boonShot = true; await ctx.shot('boon'); }
  await ctx.page.keyboard.press(String(i + 1));
  await ctx.sleep(500);
  ctx.log(`evolved ${names[i]}`);
  return true;
}

const ORE = { biomass: 1, calcite: 2 };

/** one decision, one gesture */
async function act(ctx, st) {
  const { page, mem, log } = ctx;
  const h = st.heart, pool = { biomass: st.pool[0], calcite: st.pool[1] };
  const of = (k) => st.own.filter((b) => b.kind === k);
  const toward = (d, side = 0) => {
    const dx = st.foe.x - h.cx, dy = st.foe.y - h.cy, l = Math.hypot(dx, dy) || 1;
    return [h.cx + (dx * d - dy * side) / l, h.cy + (dy * d + dx * side) / l];
  };
  const center = [h.cx, h.cy];
  const oreOf = (o) => page.evaluate(([x, y, s]) => {
    const w = window.__game.world, n = [0, 0, 0, 0, 0];
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) n[w.map.ore[(y + j) * w.W + x + i]]++;
    return n[1] >= n[2] ? 'biomass' : 'calcite';
  }, [o.x, o.y, o.size]);
  mem.ore ??= {};
  for (const g of of('gnawer')) mem.ore[g.id] ??= await oreOf(g);
  const gnaw = (r) => of('gnawer').filter((g) => mem.ore[g.id] === r).length;
  mem.linked ??= {};
  mem.tried ??= {};
  const soon = (key, secs) => { if (st.time < (mem.tried[key] || 0)) return false; mem.tried[key] = st.time + secs; return true; };

  // 1. every extractor and siphon needs its vein
  for (const g of of('gnawer')) {
    if (!mem.linked[g.id] && g.progress >= 0.3 && pool.biomass >= 14 && soon('v' + g.id, 8)) {
      if (await vein(ctx, [g.cx - 0.5, g.cy - 0.5], [h.cx, h.cy], `gnawer(${mem.ore[g.id]}) to Heart`)) mem.linked[g.id] = 1;
      return true;
    }
  }
  const pits = of('broodpit');
  // every consumer draws what it eats through siphons beside the Heart
  mem.feeds ??= {};
  const gizzard = of('gizzard')[0], den = of('warden')[0];
  const eaters = [
    [pits[0], ['biomass'], 'pit 1'], [pits[1], ['biomass', 'calcite'], 'pit 2'],
    ...of('gizzard').map((o) => [o, ['calcite', 'biomass'], 'gizzard']), ...of('warden').map((o) => [o, ['biomass', 'chitin'], 'war den']),
  ];
  const RESN = ['biomass', 'calcite', 'ichor', 'brimstone', 'chitin'];
  for (const [organ, need, name] of eaters) {
    if (!organ) continue;
    for (const r of need) {
      const key = `${organ.id}:${r}`;
      const f = mem.feeds[key];
      const sip = f && of('siphon').find((b) => b.x === f.x && b.y === f.y);
      const gap = mem.gaps?.[`${organ.x},${organ.y}`];
      if (!f || (!sip && st.time > f.at + 6)) {
        if (pool.biomass < 32 || pool.calcite < 15) continue;
        if (gap) {
          const t = gap[need.indexOf(r)];
          if (!soon('sip' + key, 6)) continue;
          if (await build(ctx, 'siphon', { x: t[0], y: t[1], cx: t[0] + 0.5, cy: t[1] + 0.5, size: 1 })) mem.feeds[key] = { x: t[0], y: t[1], at: st.time, linked: true, laidAt: 1e9 };
          return true;
        }
        const at = await spot(page, 'siphon', [organ.cx, organ.cy], { radius: 40 });
        if (!at) {
          if (!soon('ventricle', 20)) continue;
          const v = await spot(page, 'ventricle', [organ.cx, organ.cy], { radius: 20 });
          if (v && await build(ctx, 'ventricle', v)) return true;
          log('no room for a siphon beside the Heart');
          continue;
        }
        if (await build(ctx, 'siphon', at)) mem.feeds[key] = { x: at.x, y: at.y, at: st.time, linked: false };
        return true;
      }
      if (sip && sip.progress >= 1) {
        const have = sip.res === undefined || sip.res === null ? null : RESN[sip.res] ?? sip.res;
        if (have !== r && soon('cfg' + key, 5)) {
          // choose what it draws in its panel
          if (await clickOrgan(ctx, sip)) {
            const btn = page.locator(`.sel .rpick[data-r="${r}"]`);
            if (await btn.count()) await btn.click();
          }
          return true;
        }
        const fed = await page.evaluate(([id, r]) => import('/src/ui/flow.js').then((m) => m.suppliedTo(window.__game.world, window.__game.world.buildings.get(id)).has(r)), [organ.id, r]);
        if (!fed && st.time > (f.laidAt ?? -99) + 8) f.linked = false;
        if (!f.linked && pool.biomass >= 8 && soon('v' + key, 6)) {
          if (await vein(ctx, [sip.x + 0.5, sip.y + 0.5], [organ.cx, organ.cy], `${r} siphon to ${name}`)) { f.linked = true; f.laidAt = st.time; }
          return true;
        }
      }
    }
  }
  mem.spat ??= {};
  for (const g of of('gizzard').slice(1)) {
    if (g.progress >= 1 && !mem.spat[g.id] && pool.biomass >= 20 && soon('chitin' + g.id, 8)) {
      if (await vein(ctx, [g.cx, g.cy], [h.cx, h.cy], 'chitin: second gizzard to Heart')) mem.spat[g.id] = 1;
      return true;
    }
  }
  // the gizzard's chitin goes back to the Heart
  if (gizzard && gizzard.progress >= 1 && pool.biomass >= 20 && (!mem.chitinVein || (st.pool[4] === 0 && !den && st.time > mem.chitinVein + 30)) && soon('chitin', 8)) {
    if (await vein(ctx, [gizzard.cx, gizzard.cy], [h.cx, h.cy], 'chitin: gizzard to Heart')) mem.chitinVein = st.time;
    return true;
  }
  // the second pit hatches quills
  if (pits[1] && pits[1].progress >= 1 && pits[1].make !== 'quill' && soon('quill', 5)) {
    if (await clickOrgan(ctx, pits[1])) {
      const b = page.locator('.sel .brood[data-k="quill"]');
      if (await b.count()) { await b.click(); log('second pit: Quillbacks'); }
    }
    return true;
  }
  // enough small ones: rest the first pit so the mind has room for Ravagers
  const small = st.army.skitter || 0;
  if (den?.progress >= 1 && pits[0] && ((pits[0].make && small >= 30) || (!pits[0].make && small < 14)) && soon('halt', 8)) {
    if (await clickOrgan(ctx, pits[0])) {
      const b = page.locator(pits[0].make ? '.sel .brood.stop' : '.sel .brood[data-k="skitter"]');
      if (await b.count()) { await b.click(); log(pits[0].make ? 'first pit rests' : 'first pit wakes'); }
    }
    return true;
  }
  // newborns gather forward of the base
  for (const pit of pits) {
    if (pit.progress >= 1 && !pit.rally && soon('rally' + pit.id, 8)) {
      const [x, y] = toward(10);
      const s = await frame(ctx, [[pit.cx, pit.cy], [x, y]]);
      if (s) {
        await page.mouse.click(s[0].x, s[0].y);
        await ctx.sleep(150);
        await page.mouse.click(s[1].x, s[1].y, { button: 'right' });
        log('rally set');
      }
      return true;
    }
  }

  // 2. what to grow next
  const grow = async (kind, near, opts) => {
    if (!soon('b' + kind + (opts?.ore || ''), 3)) return false;
    const at = await spot(page, kind, near, opts);
    if (!at) return false;
    return build(ctx, kind, at);
  };
  const extractor = async (r) => {
    if (pool.biomass < 45) return false;
    if (await grow('gnawer', center, { ore: ORE[r], radius: 30 })) return true;
    // no creep on that ore yet: walk polyps toward the nearest patch
    if (pool.biomass < 40 || pool.calcite < 10 || !soon('polyp' + r, 9)) return false;
    const goal = await page.evaluate(([ore, hx, hy]) => {
      const w = window.__game.world;
      let best = null, bd = 1e9;
      for (let i = 0; i < w.W * w.H; i++) {
        if (w.map.ore[i] !== ore || w.occ[i] || w.creep[i] === 1) continue;
        const x = i % w.W, y = (i / w.W) | 0, d = Math.hypot(x - hx, y - hy);
        if (d < bd) { bd = d; best = [x, y]; }
      }
      return best;
    }, [ORE[r], h.cx, h.cy]);
    if (!goal) return false;
    const at = await spot(page, 'polyp', goal, { radius: 30 });
    if (!at) return false;
    return build(ctx, 'polyp', at);
  };
  const docked = async (kind) => {
    if (!soon('b' + kind, 3)) return false;
    const at = await dock(page, kind);
    if (!at) {
      if (of('ventricle').some((v) => v.progress < 1)) return false;
      const port = await dock(page, kind, true);
      if (!port) { if (soon('noroom', 30)) log(`no room for a ${kind}`); return false; }
      return pool.biomass >= 50 && pool.calcite >= 30 ? build(ctx, 'ventricle', port) : false;
    }
    if (!await build(ctx, kind, at)) return false;
    (mem.gaps ??= {})[`${at.x},${at.y}`] = at.gap;
    return true;
  };
  const psycheTight = (st.cap < 66 ? st.psyche >= st.cap - 10 : st.psyche >= st.cap - 4 || st.pool[0] > 300) && st.cap < (of('warden').length ? 160 : 112) && !of('synapse').some((b) => b.progress < 1);

  if (gnaw('biomass') < 1) return extractor('biomass');
  if (gnaw('biomass') < 2 && await extractor('biomass')) return true;
  if (gnaw('calcite') < 1 && await extractor('calcite')) return true;
  if (pits.length < 1) return pool.biomass >= 85 && pool.calcite >= 30 ? docked('broodpit') : false;
  // the factory comes before a wider mind: nothing small gets through an armoured Heart
  if (pits.length >= 2 && !gizzard && st.time > 100 && pool.biomass >= 75 && pool.calcite >= 45 && await docked('gizzard')) return true;
  if (gizzard && !den && st.pool[4] >= 80 && pool.biomass >= 130 && await docked('warden')) return true;
  // a surplus wants a second Gizzard and a second Den
  if (den && of('gizzard').length < 2 && pool.biomass >= 250 && pool.calcite >= 150 && await docked('gizzard')) return true;
  if (den && of('warden').length < 2 && st.pool[4] >= 80 && pool.biomass >= 400 && await docked('warden')) return true;
  if (psycheTight && pool.biomass >= 65 && pool.calcite >= 30 && await grow('synapse', toward(-7), { radius: 18 })) return true;
  if (gnaw('biomass') < 4 && await extractor('biomass')) return true;
  if (gnaw('calcite') < 3 && await extractor('calcite')) return true;
  if (pits.length < 2 && st.time > 75 && pool.biomass >= 110 && pool.calcite >= 45) return docked('broodpit');
  if (gizzard && gnaw('calcite') < 4 && pool.biomass >= 90 && await extractor('calcite')) return true;
  if (of('spine').length < 2 && st.time > 110 && pool.biomass >= 60 && pool.calcite >= 40) {
    if (await grow('spine', toward(10, of('spine').length ? -4 : 4), { radius: 10 })) return true;
  }
  if (gnaw('biomass') < 5 && pool.biomass >= 120 && await extractor('biomass')) return true;
  if (gnaw('calcite') < 3 && pool.biomass >= 150 && await extractor('calcite')) return true;
  if (pits.length < 3 && pool.biomass >= 300 && pool.calcite >= 100) return grow('broodpit', toward(8, -7), { radius: 16 });
  return false;
}

/** F2, A, and a click on the map */
async function order(ctx, x, y, why) {
  const { page, sleep, log } = ctx;
  await calm(page);
  await page.keyboard.press('F2');
  await page.keyboard.press('a');
  const p = await onMap(page, x, y);
  await page.mouse.click(p.x, p.y);
  await sleep(150);
  // let go of the army so clicks do not order it about
  const h = await page.evaluate(() => { const w = window.__game.world, b = w.buildings.get(w.teams[0].heartId); return [b.cx, b.cy]; });
  const s = await screenOf(page, h[0], h[1]);
  if (s.free) await page.mouse.click(s.x, s.y);
  log(why);
}

async function command(ctx, st) {
  const { mem } = ctx;
  const n = Object.values(st.army).reduce((a, b) => a + b, 0);
  const h = st.heart;
  const home = st.foes.filter(([x, y]) => Math.hypot(x - h.cx, y - h.cy) < 24);
  if (home.length >= (mem.attacking ? 14 : 3) && n >= 4 && st.time > (mem.defendAt || 0)) {
    mem.defendAt = st.time + 12;
    mem.attacking = false;
    mem.holdUntil = st.time + 45;
    await order(ctx, home[0][0], home[0][1], `defend: ${home.length} rivals at home, ${n} of mine`);
    return true;
  }
  // a ready power goes where the fighting is: its key, then a click on the map
  const near = st.pos.filter(([x, y]) => Math.hypot(x - st.foe.x, y - st.foe.y) < 16).length;
  if (near >= 8 && st.time > (mem.powerAt || 0) && await ctx.page.locator('.power.ready').count()) {
    mem.powerAt = st.time + 20;
    await calm(ctx.page);
    await ctx.page.keyboard.press('z');
    const p = await onMap(ctx.page, st.foe.x, st.foe.y);
    await ctx.page.mouse.click(p.x, p.y);
    ctx.log('power on the rival Heart');
    return true;
  }
  // mass first, then one blow: Ravagers lead as group 1, the small ones follow as groups 2 and 3
  const rav = st.army.ravager || 0;
  const full = st.psyche >= st.cap - 4;
  if (!mem.attacking && st.time > (mem.holdUntil || 0) && (rav >= 16 || (full && rav >= 12) || (st.time > 960 && n >= 46))) {
    mem.attacking = true;
    mem.sent = st.time;
    ctx.log(`ATTACK with ${n} (${rav} Ravagers) at ${Math.round(st.time)}s`);
    await bindGroups(ctx, st);
    await march(ctx, st.foe.x, st.foe.y);
    return true;
  }
  if (mem.attacking && st.time > mem.sent + 45 && near < 6) { mem.attacking = false; ctx.log(`wave spent, gathering again with ${n}`); }
  return false;
}

/** double-click one of a kind to take all of them on screen, then Ctrl+digit */
async function bindGroups(ctx, st) {
  const { page, sleep, mem } = ctx;
  mem.groups = [];
  for (const [digit, kind] of [[1, 'ravager'], [2, 'skitter'], [3, 'quill']]) {
    const list = st.one[kind];
    if (!list?.length) continue;
    // the one in the thick of its kind
    const [mx, my] = list.reduce((a, p) => [a[0] + p[0] / list.length, a[1] + p[1] / list.length], [0, 0]);
    const [x, y] = [...list].sort((a, b) => Math.hypot(a[0] - mx, a[1] - my) - Math.hypot(b[0] - mx, b[1] - my))[0];
    await calm(page);
    await lookAt(ctx, x, y);
    const now = await page.evaluate(([k, x, y]) => {
      const us = [...window.__game.world.units.values()].filter((u) => u.team === 0 && u.kind === k);
      const u = us.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
      return u && [u.x, u.y];
    }, [kind, x, y]);
    if (!now) continue;
    const s = await screenOf(page, now[0], now[1]);
    if (!s.free) continue;
    await page.mouse.click(s.x, s.y - 6);
    await page.mouse.click(s.x, s.y - 6);
    await sleep(120);
    const got = await page.evaluate(() => window.__game.game.selection.size);
    if (!got) continue;
    await page.keyboard.press(`Control+${digit}`);
    mem.groups.push(digit);
    ctx.log(`group ${digit}: ${got} ${kind}`);
  }
}

async function march(ctx, x, y) {
  const { page, sleep, log } = ctx;
  // the whole army first, so none is left behind; then the plated ones are sent again to lead
  await order(ctx, x, y, 'F2 attack-move on the rival Heart');
  for (const digit of ctx.mem.groups ?? []) {
    await page.keyboard.press(String(digit));
    await page.keyboard.press('a');
    const p = await onMap(page, x, y);
    await page.mouse.click(p.x, p.y);
    await sleep(digit === 1 ? 1200 : 200);
  }
  log(`groups sent: ${(ctx.mem.groups ?? []).join(', ') || 'none'}`);
}

// ---------- moves ----------
async function resume(page) {
  const paused = await page.evaluate(() => window.__game.game.paused);
  if (paused) await page.locator('button[aria-label="Double speed"]').click();
  const fast = await page.evaluate(() => window.__game.game.speed);
  if (fast !== 2) await page.locator('button[aria-label="Double speed"]').click();
}

export async function play(ctx, seconds) {
  const { page, mem, sleep, log, shot } = ctx;
  await prepare(page);
  let st = await look(page);
  if (st.screen !== 'battle') { log(`screen: ${st.screen}`); await shot(st.screen); return; }
  await page.bringToFront();
  await resume(page);
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    st = await look(page);
    if (st.screen !== 'battle') break;
    if (st.over) { await sleep(1000); continue; }
    for (const t of st.toasts) if (!(mem.heard ??= []).includes(t)) { mem.heard.push(t); log(`  toast: ${t}`); }
    if (st.guide && st.guide !== mem.guide) { mem.guide = st.guide; log(`  guide: ${st.guide}`); }
    if (await pickBoon(ctx, st)) continue;
    if (st.time >= (mem.shotAt ?? 20)) { mem.shotAt = st.time + 90; await shot(`t${Math.round(st.time)}`); }
    if (await command(ctx, st)) continue;
    if (!(await act(ctx, st))) await sleep(500);
  }
  st = await look(page);
  if (st.screen === 'battle' && !st.over) {
    await calm(page);
    await page.keyboard.press('p');
  }
  report(ctx, st);
  await shot(st.screen === 'battle' ? 'end' : st.screen);
}

function report({ log }, st) {
  if (!st.heart) { log(`screen ${st.screen}`); return; }
  const n = (k) => st.own.filter((b) => b.kind === k).length;
  log(`t=${Math.round(st.time)}s screen=${st.screen} over=${st.over} winner=${st.winner} pool=${st.pool.slice(0, 5).join('/')} psyche=${st.psyche}/${st.cap} army=${JSON.stringify(st.army)}`);
  log(`organs gizzard=${n('gizzard')} den=${n('warden')} chitin=${st.pool[4]} gnawer=${n('gnawer')} pit=${n('broodpit')} siphon=${n('siphon')} synapse=${n('synapse')} spine=${n('spine')} polyp=${n('polyp')} belts=${st.belts}`);
  log(`heart=${Math.round(st.heart.hp * 100)}% foe=${st.foe ? Math.round(st.foe.hp * 100) + '%' : 'dead'} kills=${st.kills} hatched=${st.hatched} lost=${st.lost} organsLost=${st.organsLost}`);
}

export async function state(ctx) {
  await prepare(ctx.page);
  report(ctx, await look(ctx.page));
  await ctx.shot('state');
}

/** title → New Run → strain → first region, all by clicking */
export async function begin(ctx) {
  const { page, shot, sleep, log, mem } = ctx;
  for (const k of Object.keys(mem)) delete mem[k];
  await page.getByRole('button', { name: 'New Run' }).click();
  await sleep(700);
  await shot('strains');
  await page.locator('button.strain:not(.locked)').first().click();
  await sleep(900);
  await shot('planet');
  await page.locator('button.node.open').first().click();
  await page.waitForFunction(() => window.__game.game.state === 'battle' && !window.__game.game.loading, null, { timeout: 60000 });
  await sleep(4000);
  await prepare(page);
  const info = await page.evaluate(() => { const g = window.__game.game; return { difficulty: g.world.difficulty, seed: g.world.seed, biome: g.world.biome, rival: g.session.node.rival, boons: g.run.boons }; });
  log('region one: ' + JSON.stringify(info));
  await page.keyboard.press('p');
  await shot('landed');
}

/** result → what follows → the next region, by clicking */
export async function next(ctx) {
  const { page, shot, sleep, log, mem } = ctx;
  for (const k of Object.keys(mem)) delete mem[k];
  if (await page.evaluate(() => window.__game.game.state === 'result')) {
    await shot('result');
    await page.getByRole('button', { name: 'Continue' }).click();
    await sleep(1200);
  }
  await shot('after');
  for (let i = 0; i < 4; i++) {
    const screen = await page.evaluate(() => window.__game.game.state);
    if (screen === 'event') { await page.locator('button.choice').first().click(); await sleep(1000); await shot('after-event'); continue; }
    if (screen === 'planet') {
      await page.locator('button.node.open').first().click();
      await sleep(1500);
      if (await page.evaluate(() => window.__game.game.state === 'planet' || window.__game.game.state === 'event')) continue;
      break;
    }
    break;
  }
  await page.waitForFunction(() => window.__game.game.state === 'battle' && !window.__game.game.loading, null, { timeout: 60000 });
  await sleep(4000);
  await prepare(page);
  const info = await page.evaluate(() => {
    const g = window.__game.game, w = g.world, run = g.run;
    return {
      region: run.history.length + 1, difficulty: w.difficulty, nodeDifficulty: g.session.node.difficulty, size: w.W,
      boonsRun: run.boons, boonsTeam: w.teams[0].boons, startBonus: run.startBonus, pool: Array.from(w.teams[0].pool).slice(0, 8).map(Math.floor), essence: run.essence, rivalBoons: w.teams[1].boons,
    };
  });
  log('next region: ' + JSON.stringify(info));
  await page.keyboard.press('p');
  await shot('region2');
}

/** from a lost or won battle back to the title, by clicking */
export async function again(ctx) {
  const { page, sleep, shot } = ctx;
  for (const name of ['Continue', 'Return to the surface']) {
    const b = page.getByRole('button', { name, exact: true });
    if (await b.count()) { await b.click(); await sleep(1500); await shot(name === 'Continue' ? 'runend' : 'title'); }
  }
  await begin(ctx);
}
