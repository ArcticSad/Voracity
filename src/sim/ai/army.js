// Army control: scouting, nest clearing, staging, waves, retreat, defence, harassment and powers.
// Enemy knowledge comes only from this team's vis map; orders are issued in batches.
import { LAW_BY_ID } from '../../config/laws.js';
import { UNITS } from '../../config/units.js';
import { BUILDINGS } from '../../config/buildings.js';
import { POWERS } from '../../config/boons.js';
import { dist } from '../util.js';

export function unitStrength(kind) {
  const d = UNITS[kind];
  const dps = d.heal ? d.heal : (d.dmg / d.cd) * (d.aoe ? 1.8 : 1) * (d.chains ? 1.7 : 1) * (d.range > 3 ? 1.2 : 1);
  return Math.sqrt(d.hp * (1 + d.armor * 0.1) * dps);
}
const STR = Object.fromEntries(Object.keys(UNITS).map((k) => [k, unitStrength(k)]));
const sumStr = (list) => list.reduce((s, u) => s + STR[u.kind] * (u.maxHp ? 0.4 + 0.6 * u.hp / u.maxHp : 1), 0);
const NEST_STR = [0, 220, 400, 650];

function centroid(units) {
  let x = 0, y = 0;
  for (const u of units) { x += u.x; y += u.y; }
  const n = units.length || 1;
  return { x: x / n, y: y / n };
}

export class Army {
  constructor(world, team, params, rng, difficulty) {
    Object.assign(this, { world, team, params, rng, difficulty });
    this.enemy = 1 - team;
    this.home = world.map.starts[team];
    this.foe = world.map.starts[this.enemy];
    this.seenUnits = new Map();
    this.seenOrgans = new Map();
    this.nests = world.map.nests.map((n) => ({ ...n, alive: true }));
    this.wantNest = null;
    this.wave = new Set();
    this.harass = new Set();
    this.clearing = new Set();
    this.clearNest = null;
    this.seek = new Set(); // bodies sent to claim an Omen
    this.seekN = 0;
    this.scout = null;
    this.scoutAt = 25;
    this.state = 'gather';
    this.waves = 0;
    this.waveStart = 0;
    this.lastWave = 0;
    this.lastFlank = -1;
    this.flank = null;
    this.threat = null;
    this.threatStr = 0;
    this.hpSeen = new Map();
    this.orderAt = {};
    this.rallyAt = -99;
    this.homeStr = 0;
    this.totalStr = 0;
    this.enemyStr = 0;
    this.enemyAir = false;
    this.mine = [];
    this.foesVisible = [];
    this.log = { firstWave: null, firstContact: null };
    this.ease = Math.max(0, Math.min(1, (1.15 - difficulty) / 0.45));
    this.harassAt = 240 + 360 * this.ease;
    this.final = false;
    this.allIn = false;
    this.packAt = 0;
    // 1 for a rival at 0.8 or below, fading out by 1.0
    this.gentle = Math.max(0, Math.min(1, (0.95 - difficulty) / 0.15));
    this.proxy = false; // stand-in for a mid-skill human: no scout, no flank, slow to react
    this.threatSince = null;
    this.rushAt = 0; // scripted opponent: nothing moves before this, then everything, for ever
  }

  issue(cmd) { this.world.issue(this.team, cmd); }

  openPoint(x, y) {
    const { world } = this, W = world.W;
    for (let r = 0; r < 10; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const tx = Math.floor(x) + dx, ty = Math.floor(y) + dy;
          if (tx < 1 || ty < 1 || tx >= W - 1 || ty >= world.H - 1) continue;
          const i = ty * W + tx;
          if (world.map.tile[i] === 0 && !(world.occ[i] && world.buildings.get(world.occ[i])?.team === this.team)) return { x: tx + 0.5, y: ty + 0.5 };
        }
      }
    }
    return { x, y };
  }

  rallyPoint() {
    const dx = this.foe.x - this.home.x, dy = this.foe.y - this.home.y, d = Math.hypot(dx, dy);
    return this.openPoint(this.home.x + (dx / d) * 13, this.home.y + (dy / d) * 13);
  }

  visibleAt(x, y) { return this.world.vis[this.team][Math.floor(y) * this.world.W + Math.floor(x)] === 2; }

  observe() {
    const { world, team } = this, t = world.time;
    this.mine = [];
    this.foesVisible = [];
    this.neutrals = [];
    for (const u of world.units.values()) {
      if (u.team === team) { if (!u.grand) this.mine.push(u); } // a champion takes no orders
      else if (this.visibleAt(u.x, u.y) && (!u.hidden || (u.spotted >> team) & 1)) {
        if (u.team === 2) this.neutrals.push(u);
        else {
          this.foesVisible.push(u);
          this.seenUnits.set(u.id, { kind: u.kind, x: u.x, y: u.y, t });
          if (UNITS[u.kind].fly) this.enemyAir = true;
        }
      }
    }
    const visibleNow = new Set(this.foesVisible.map((u) => u.id));
    for (const [id, m] of this.seenUnits) {
      // forget old sightings, and ones whose spot we can see is now empty
      if (t - m.t > 90 || (!visibleNow.has(id) && t - m.t > 3 && this.visibleAt(m.x, m.y))) this.seenUnits.delete(id);
    }
    for (const b of world.buildings.values()) {
      if (b.team !== this.enemy || !this.visibleAt(b.cx, b.cy)) continue;
      this.seenOrgans.set(b.id, { id: b.id, kind: b.kind, x: b.cx, y: b.cy });
    }
    for (const [id, m] of this.seenOrgans) if (this.visibleAt(m.x, m.y) && !world.buildings.has(id)) this.seenOrgans.delete(id);
    this.enemyStr = sumStr([...this.seenUnits.values()]);
    for (const n of this.nests) {
      if (n.alive && this.visibleAt(n.x, n.y) && !this.neutrals.some((u) => dist(u.x, u.y, n.x, n.y) < 7)) n.alive = false;
    }
  }

  turretStr(x, y, r) {
    let s = 0;
    for (const o of this.seenOrgans.values()) {
      if (BUILDINGS[o.kind].turret && dist(o.x, o.y, x, y) < r) s += o.kind === 'heart' ? 200 : o.kind === 'mortar' ? 140 : 130;
    }
    return s;
  }

  findThreat() {
    const { world, team } = this;
    let at = null, str = 0, worst = 0;
    const counted = new Set();
    for (const b of world.buildings.values()) {
      if (b.team !== team) continue;
      const prev = this.hpSeen.get(b.id);
      this.hpSeen.set(b.id, b.hp);
      const hurt = prev !== undefined && b.hp < prev - 0.5;
      if (BUILDINGS[b.kind].cat === 'logistics' && !hurt) continue;
      let local = 0;
      for (const u of this.foesVisible) {
        if (dist(u.x, u.y, b.cx, b.cy) < 9) {
          local += STR[u.kind];
          if (!counted.has(u.id)) { counted.add(u.id); str += STR[u.kind]; }
        }
      }
      if (hurt) for (const u of this.neutrals) if (dist(u.x, u.y, b.cx, b.cy) < 8) local += STR[u.kind];
      let weight = local + (hurt ? 30 : 0);
      if (b.kind === 'heart') weight *= 4;
      if (weight > worst) { worst = weight; at = { x: b.cx, y: b.cy }; }
    }
    if (at) { this.threat = at; this.threatUntil = world.time + 4; this.threatStr = Math.max(str, 40); }
    else if (world.time > (this.threatUntil ?? 0)) { this.threat = null; this.threatStr = 0; }
  }

  /** Re-send an order to a group: at once on change, later only to newcomers and idle bodies. */
  order(tag, units, t, x, y, every = 3) {
    if (!units.length) return;
    const now = this.world.time;
    const prev = this.orderAt[tag];
    const changed = !prev || prev.t !== t || dist(prev.x, prev.y, x, y) > 4;
    let send = units;
    if (!changed) {
      send = units.filter((u) => !prev.ids.has(u.id));
      if (now - prev.at >= every) send = send.concat(units.filter((u) => prev.ids.has(u.id) && u.order.t === 'idle' && dist(u.x, u.y, x, y) > 4));
    }
    if (!send.length) return;
    this.issue({ t, units: send.map((u) => u.id), x, y });
    const ids = changed ? new Set() : prev.ids;
    for (const u of send) ids.add(u.id);
    this.orderAt[tag] = { t, x, y, ids, at: now };
  }

  chooseFlank() {
    const { world } = this, W = world.W, H = world.H, off = W * 0.28 * 0.707;
    const opts = [{ x: W / 2 + off, y: H / 2 - off }, { x: W / 2 - off, y: H / 2 + off }, { x: W / 2, y: H / 2 }];
    let k = Math.floor(this.rng() * 3);
    if (k === this.lastFlank) k = (k + 1) % 3;
    this.lastFlank = k;
    return this.openPoint(opts[k].x, opts[k].y);
  }

  pickTarget(from) {
    // nothing reaches a sealed Heart: first the ones that keep it
    if (this.team === 0 && this.world.boss?.sealed) {
      const [l] = this.world.lists.lesser.map((b) => ({ x: b.cx, y: b.cy, id: b.id, d: dist(b.cx, b.cy, from.x, from.y) })).sort((a, b) => a.d - b.d);
      if (l) return l;
    }
    if (this.allIn) {
      const h = [...this.seenOrgans.values()].find((o) => o.kind === 'heart');
      return h ? { x: h.x, y: h.y, id: h.id } : { x: this.foe.x, y: this.foe.y };
    }
    // in the last push nothing matters but the Heart
    if (this.final && dist(from.x, from.y, this.foe.x, this.foe.y) < 30) {
      const h = [...this.seenOrgans.values()].find((o) => o.kind === 'heart');
      if (h) return { x: h.x, y: h.y, id: h.id };
    }
    // nearest known turret or hatchery near the enemy base, else the Heart itself
    let best = null, bd = Infinity;
    for (const o of this.seenOrgans.values()) {
      const cat = BUILDINGS[o.kind].cat;
      const w = o.kind === 'heart' ? 0.7 : cat === 'hatch' ? 0.85 : cat === 'defend' ? 1 : this.rushAt && cat === 'extract' ? 0.9 : 0;
      if (!w) continue;
      const d = dist(o.x, o.y, from.x, from.y) * w;
      if (d < bd) { bd = d; best = o; }
    }
    return best ? { x: best.x, y: best.y, id: best.id } : { x: this.foe.x, y: this.foe.y };
  }

  step() {
    const { world } = this, t = world.time;
    this.observe();
    this.findThreat();
    if (this.proxy) {
      if (!this.threat) this.threatSince = null;
      else if (t - (this.threatSince ??= t) < 8) this.threat = null;
    }
    const alive = new Map(this.mine.map((u) => [u.id, u]));
    const group = (set) => {
      const out = [];
      for (const id of set) { const u = alive.get(id); if (u) out.push(u); else set.delete(id); }
      return out;
    };
    const wave = group(this.wave), harass = group(this.harass), clearing = group(this.clearing);
    if (this.scout && !alive.has(this.scout)) { this.scout = null; this.scoutAt = t + 90; }
    const home = this.mine.filter((u) => u.id !== this.scout && !this.wave.has(u.id) && !this.harass.has(u.id) && !this.clearing.has(u.id) && !this.seek.has(u.id));
    this.homeStr = sumStr(home);
    this.totalStr = sumStr(this.mine);
    const rally = this.rallyPoint();

    if (t - this.rallyAt > 8) {
      this.rallyAt = t;
      const ids = [];
      for (const kind of ['broodpit', 'warden', 'crucible']) for (const b of world.lists[kind]) if (b.team === this.team) ids.push(b.id);
      if (ids.length) this.issue({ t: 'rally', ids, x: rally.x, y: rally.y });
    }

    // scouting
    if (!this.proxy && !this.scout && t >= this.scoutAt) {
      const s = home.find((u) => u.kind === 'skitter' || u.kind === 'stinger');
      if (s) {
        this.scout = s.id;
        home.splice(home.indexOf(s), 1);
        const nodes = world.map.nodes
          .filter((n) => dist(n.x, n.y, this.foe.x, this.foe.y) < dist(n.x, n.y, this.home.x, this.home.y))
          .sort((a, b) => a.id - b.id);
        const route = [];
        for (let k = 0; k < 2 && nodes.length; k++) route.push(nodes.splice(Math.floor(this.rng() * nodes.length), 1)[0]);
        route.push(this.foe);
        route.forEach((p, i) => this.issue({ t: 'move', units: [s.id], x: p.x, y: p.y, queue: i > 0 }));
        this.scoutSent = t;
      }
    } else if (this.scout) {
      const s = alive.get(this.scout);
      if (s && s.order.t === 'idle' && !s.queue.length && t - this.scoutSent > 3) { this.scout = null; this.scoutAt = t + 75; }
    }

    // a game may not last for ever: pressure mounts after 13 minutes, everything goes after 17
    const pace = Math.min(1, this.difficulty);
    this.escalation = Math.max(0, Math.min(1, (t * pace - 720) / 180));
    this.allIn = !this.rushAt && ((this.gentle < 0.5 && t * pace > 900) || !!world.quickening);

    // defence first
    if (this.threat && !this.allIn) {
      const nearFoe = wave.length && wave.every((u) => dist(u.x, u.y, this.foe.x, this.foe.y) < 30);
      const atHeart = dist(this.threat.x, this.threat.y, this.home.x, this.home.y) < 14;
      if (wave.length && this.threatStr > this.homeStr * 1.2 && (!nearFoe || atHeart) && !this.final) {
        this.wave.clear();
        this.state = 'gather';
      }
      if (clearing.length && this.threatStr > this.homeStr) { this.clearing.clear(); this.clearNest = null; }
      this.order('home', home, 'amove', this.threat.x, this.threat.y, 2);
    } else if (!this.allIn) this.order('home', home, 'amove', rally.x, rally.y, 6);

    this.stepOmen(home, group(this.seek));
    this.stepNest(home.filter((u) => !this.seek.has(u.id)), group(this.clearing));
    this.stepWave(home.filter((u) => !this.clearing.has(u.id) && !this.seek.has(u.id)), group(this.wave), rally);
    this.stepHarass(home, group(this.harass));
    this.stepPowers(group(this.wave));
  }

  /** Omens are announced to everyone. Send what can be spared, and leave when it is a losing fight. */
  stepOmen(home, seek) {
    const a = this.world.omens?.active, t = this.world.time;
    if (!a || this.final || this.allIn || (this.threat && this.threatStr > this.homeStr) || this.rushAt) {
      this.seek.clear();
      delete this.orderAt.omen;
      return;
    }
    if (seek.length) {
      let local = 0;
      for (const u of this.foesVisible) if (dist(u.x, u.y, a.x, a.y) < 12) local += STR[u.kind];
      if (local > sumStr(seek) * 1.6) { this.seek.clear(); this.seekN = a.n; delete this.orderAt.omen; return; }
      this.order('omen', seek, 'amove', a.x, a.y, 2);
      return;
    }
    if (this.seekN === a.n || this.threat) return;
    // walk so as to arrive as it opens; a gentle mind sometimes lets one go by
    if (a.phase === 'warn' && a.left > dist(this.home.x, this.home.y, a.x, a.y) / 2.6) return;
    this.seekN = a.n;
    const race = LAW_BY_ID[this.world.law]?.omens?.race;
    if (this.rng() < (race ? 0.3 : 1) * (0.15 + this.gentle * 0.35)) return;
    const able = home.filter((u) => !UNITS[u.kind].heal).sort((p, q) => dist(p.x, p.y, a.x, a.y) - dist(q.x, q.y, a.x, a.y) || p.id - q.id);
    const share = sumStr(able) * ((race ? 0.6 : 0.45) + this.params.aggression * 0.25);
    if (able.length < 5) return;
    let s = 0;
    for (const u of able) { if (s >= share && this.seek.size >= 5) break; this.seek.add(u.id); s += STR[u.kind]; }
    this.seekAt = t;
  }

  stepNest(home, clearing) {
    const n = this.clearNest;
    if (n) {
      if (!n.alive || this.final || this.world.time - this.clearAt > 100 || !clearing.length || sumStr(clearing) < this.clearStart * 0.5) {
        this.clearing.clear();
        this.clearNest = null;
        delete this.orderAt.nest;
        if (n.alive) this.nestCooldown = this.world.time + 60;
        return;
      }
      this.order('nest', clearing, 'amove', n.x, n.y, 3);
      return;
    }
    const want = this.wantNest;
    if (!want?.alive || this.final || this.threat || this.world.time < (this.nestCooldown ?? 0)) return;
    const usable = home.filter((u) => !UNITS[u.kind].heal);
    if (sumStr(usable) < NEST_STR[want.level] * (want.level === 3 ? 1.25 : 1.5)) return;
    this.clearNest = want;
    this.clearStart = sumStr(usable);
    this.clearAt = this.world.time;
    for (const u of usable) this.clearing.add(u.id);
  }

  stepWave(home, wave, rally) {
    const { world, params } = this, t = world.time;
    const esc = this.escalation;
    this.final = !!world.quickening || this.gentle < 0.5 && (t * Math.min(1, this.difficulty) > 1260 || (this.waves >= 6 && t > 1140));
    const rushing = this.rushAt > 0 && t >= this.rushAt;
    if (rushing) this.final = true;
    if (this.allIn || rushing) {
      this.clearing.clear();
      this.clearNest = null;
      // fresh bodies march in packs, not one by one into the turrets
      if (home.length >= (rushing && this.state !== 'attack' ? 6 : 10) || t - this.packAt > 35) {
        this.packAt = t;
        for (const u of home) if (!this.wave.has(u.id)) { this.wave.add(u.id); wave.push(u); }
      }
      if (this.state !== 'attack' && wave.length) {
        this.state = 'attack';
        this.waves++;
        this.waveStart = sumStr(wave);
        this.flank = null;
        delete this.orderAt.wave;
      }
    }
    const ready = home.filter((u) => dist(u.x, u.y, this.home.x, this.home.y) < 34);
    const readyStr = sumStr(ready);
    const team = world.teams[this.team];
    const capped = team.psyche >= team.psycheCap - 3;
    // hold back the waves for a while when a guardian blocks the way to brimstone
    const hunting = this.wantNest?.alive && this.wantNest.level === 3 && t > 420 && t < 660 && this.waves >= 1;
    if (this.state !== 'attack' && !this.threat && !this.clearNest && !hunting) {
      const keen = (340 - params.aggression * 60) / Math.max(1, Math.min(1.15, this.difficulty));
      const first = keen + (360 - keen) * this.ease;
      const need = Math.min(900, 220 + this.waves * 180 + Math.max(0, t - 420) * 0.3) * (1.35 - params.aggression * 0.35) * (1 - 0.5 * esc);
      const known = this.enemyStr + this.turretStr(this.foe.x, this.foe.y, 22);
      const ratio = (1.55 - params.aggression * 0.35) * (1 - 0.45 * esc);
      const eager = !this.rushAt && t >= first && ready.length >= 6 && t - this.lastWave >= 150 * this.gentle
        && (readyStr >= Math.max(need, known * ratio)
          || (capped && readyStr > need * 0.5)
          || (t - this.lastWave > 150 && readyStr >= need * 0.8 && readyStr > known * 0.7)
          || (t - this.lastWave > 240 && ready.length >= 12));
      if (this.state === 'retreat') {
        const c = centroid(wave);
        if (!wave.length || dist(c.x, c.y, rally.x, rally.y) < 9 || t > this.retreatUntil) {
          this.wave.clear();
          this.state = 'gather';
          delete this.orderAt.wave;
        } else this.order('wave', wave, 'move', rally.x, rally.y, 4);
      } else if (eager || (this.final && ready.length >= 6 && (capped || readyStr >= need || t - this.lastWave > 80))) {
        this.state = 'attack';
        this.waves++;
        this.lastWave = t;
        this.log.firstWave ??= t;
        // early waves leave a few bodies at home against a rush
        const keep = t < 480 && !this.final ? Math.floor(ready.length * 0.25) : 0;
        if (keep) ready.splice(0, keep);
        // gentle minds send a little at a time
        if (this.gentle) ready.length = Math.min(ready.length, Math.round(8 + this.waves * 2 + (1 - this.gentle) * 30));
        for (const u of ready) this.wave.add(u.id);
        this.waveStart = readyStr;
        this.flank = this.proxy ? null : this.chooseFlank();
        delete this.orderAt.wave;
        wave = ready;
      }
    }
    if (this.state !== 'attack') return;
    if (!wave.length) { this.state = 'gather'; this.lastWave = t; return; }
    const c = centroid(wave);
    const str = sumStr(wave);
    // reinforce with fresh batches
    if (!this.threat && this.gentle < 0.5 && (this.final ? home.length >= 12 : home.length >= 10 && sumStr(home) > 260)) {
      for (const u of home) if (!this.wave.has(u.id)) { this.wave.add(u.id); wave.push(u); }
    }
    if (this.flank && (dist(c.x, c.y, this.flank.x, this.flank.y) < 10 || dist(c.x, c.y, this.foe.x, this.foe.y) < 34)) this.flank = null;
    let local = this.turretStr(c.x, c.y, 12);
    for (const u of this.foesVisible) if (dist(u.x, u.y, c.x, c.y) < 13) local += STR[u.kind];
    if (local > 0) this.log.firstContact ??= t;
    if (!this.final && local > str * 1.35 && str < this.waveStart * 0.65 && dist(c.x, c.y, this.home.x, this.home.y) > 30) {
      this.state = 'retreat';
      this.retreatUntil = t + 35;
      this.lastWave = t;
      this.order('wave', wave, 'move', rally.x, rally.y);
      return;
    }
    if (this.flank) { this.order('wave', wave, 'amove', this.flank.x, this.flank.y, 3); return; }
    const tg = this.pickTarget(c);
    // at the end nothing distracts from the Heart
    if (this.allIn && tg.id && this.visibleAt(tg.x, tg.y)) {
      const close = wave.filter((u) => u.targetId !== tg.id && !UNITS[u.kind].heal && dist(u.x, u.y, tg.x, tg.y) < 11);
      if (close.length) this.issue({ t: 'attack', units: close.map((u) => u.id), target: tg.id });
      this.order('wave', wave.filter((u) => u.targetId !== tg.id && dist(u.x, u.y, tg.x, tg.y) >= 11), 'move', tg.x, tg.y, 3);
      return;
    }
    // bodies that have arrived at a visible organ are told to tear it down
    if (tg.id && this.visibleAt(tg.x, tg.y)) {
      const idle = wave.filter((u) => u.order.t === 'idle' && u.targetId == null && dist(u.x, u.y, tg.x, tg.y) < 12);
      if (idle.length) this.issue({ t: 'attack', units: idle.map((u) => u.id), target: tg.id });
    }
    // the last push runs past the other army and straight for the Heart
    this.order('wave', wave, this.allIn && dist(c.x, c.y, tg.x, tg.y) > 16 ? 'move' : 'amove', tg.x, tg.y, 3);
  }

  stepHarass(home, harass) {
    const { world, params } = this, t = world.time;
    if (harass.length) {
      const p = this.harassPoint;
      this.order('harass', harass, 'amove', p.x, p.y, 4);
      if (t > this.harassUntil) { this.harass.clear(); delete this.orderAt.harass; }
      return;
    }
    if (this.rushAt || this.gentle || params.aggression < 0.6 || t < this.harassAt || this.threat) return;
    const raiders = home.filter((u) => (u.kind === 'skitter' || u.kind === 'stinger') && !this.wave.has(u.id) && !this.seek.has(u.id) && !this.clearing.has(u.id));
    if (raiders.length < 9) return;
    const soft = [...this.seenOrgans.values()].filter((o) => (o.kind === 'gnawer' || o.kind === 'proboscis' || o.kind === 'polyp')
      && dist(o.x, o.y, this.foe.x, this.foe.y) > 9);
    const pool = soft.length ? soft : world.map.nodes.filter((n) => dist(n.x, n.y, this.foe.x, this.foe.y) < 26);
    if (!pool.length) return;
    this.harassPoint = pool[Math.floor(this.rng() * pool.length)];
    this.harassUntil = t + 55;
    this.harassAt = t + 110;
    for (const u of raiders.slice(0, 5)) this.harass.add(u.id);
  }

  stepPowers(wave) {
    const team = this.world.teams[this.team];
    for (const p of team.powers) {
      if (p.cd > 0) continue;
      const def = POWERS[p.id];
      // the spot with most enemy bodies (or, for rage, most of ours in a fight)
      const prey = p.id === 'rage' ? wave.filter((u) => u.targetId != null) : this.foesVisible;
      let best = null, n = 0;
      for (const a of prey) {
        let k = 0;
        for (const b of prey) if (dist(a.x, a.y, b.x, b.y) <= def.r) k++;
        if (k > n) { n = k; best = a; }
      }
      if (n >= 5) this.issue({ t: 'power', id: p.id, x: best.x, y: best.y });
      else if (p.id === 'spawnrain' && this.threat) this.issue({ t: 'power', id: p.id, x: this.threat.x, y: this.threat.y });
    }
  }
}
