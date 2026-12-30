// The rival mind (and the balance bot): an economy planner over layout.js plus the army in army.js.
// It acts only through world.issue / world.canPlace.
import { BUILDINGS } from '../../config/buildings.js';
import { UNITS, SIGNATURE } from '../../config/units.js';
import { RI } from '../../config/resources.js';
import { STRAINS } from '../../config/strains.js';
import { mulberry32, dist } from '../util.js';
import { Layout } from './layout.js';
import { Army } from './army.js';

const DEFAULT_PARAMS = { aggression: 0.5, expand: 0.5, tech: 0.5, air: 0.3, turtle: 0.3 };
const HATCH = new Set(['broodpit', 'warden', 'crucible']);
const REFINERY = new Set(['gizzard', 'cortex', 'bilevat', 'helix']);
// balance-harness corrections to the strain leanings: barbs and wings break on plated organs
const TUNE = { glass: { air: 0.35, tech: 0.55 } };

export function createAI(world, teamId, opts = {}) {
  const team = world.teams[teamId];
  const params = { ...DEFAULT_PARAMS, ...STRAINS[team.strain]?.ai, ...TUNE[team.strain], ...opts.params };
  const difficulty = opts.difficulty ?? world.difficulty ?? 1;
  const rng = mulberry32((world.seed * 7919 + teamId * 104729 + 17) >>> 0);
  const layout = new Layout(world, teamId);
  const army = new Army(world, teamId, params, rng, difficulty);
  army.rushAt = opts.rush ?? 0;
  army.proxy = !!opts.proxy;
  const slow = opts.proxy ? 2.5 : 1;
  const gentle = army.gentle;
  // how far below full skill this mind is: 0 from 1.15, 1 at 0.7. Everything it is slow at scales by this.
  const ease = army.ease;
  const lerp = (hard, easy) => hard + (easy - hard) * ease;
  const projects = [];
  const bad = new Map();      // extractor spots that could not be routed
  const cooldown = new Map(); // goal id -> time it may be tried again
  const heading = new Map(), headingAt = new Map(); // resource -> patch the polyp chain is growing toward
  const thinkEvery = (opts.proxy ? 2.5 : 1) * 0.6 / Math.max(0.3, difficulty);
  let thinkT = 0.3 + teamId * 0.25, armyT = 0.2 + teamId * 0.15;
  let pauseUntil = 0, pauseReady = 0;
  let cramped = -1e9;         // last time an organ found no room
  let glut = false;           // more plate banked than the dens can use: the gizzards rest
  let job = null;             // the thought being worked on, a slice per tick
  const BUDGET = 2;           // rough milliseconds of planning per tick
  const debug = { params, projects, army, goals: '', built: [], reached: {}, thinks: 0 };

  const issue = (cmd) => world.issue(teamId, cmd);
  const pool = (r) => team.pool[RI[r]];
  const count = (kind, f) => projects.reduce((n, p) => n + (p.kind === kind && (!f || f(p)) ? 1 : 0), 0);
  const organOf = (p) => {
    const b = world.buildings.get(world.occ[p.organ.y * world.W + p.organ.x]);
    return b && b.team === teamId && b.kind === p.kind && b.x === p.organ.x && b.y === p.organ.y ? b : null;
  };
  const done = (kind) => projects.filter((p) => p.kind === kind && organOf(p)?.progress >= 1).length;
  const extractors = (res) => projects.filter((p) => p.res === res).length;

  // ---------------- building ----------------

  const affords = (cost, reserved) => Object.entries(cost).every(([r, n]) => pool(r) - (reserved[r] ?? 0) >= n);

  function emitPiece(p) {
    if (p.kind === 'cross') {
      const b = world.buildings.get(world.occ[p.y * world.W + p.x]);
      issue({ t: 'build', kind: b ? 'vein' : 'crossvein', x: p.x, y: p.y, rot: p.rot });
    } else issue({ t: 'build', kind: p.kind, x: p.x, y: p.y, rot: p.rot ?? 0, res: p.res });
  }

  function execute(plan, info) {
    // lines first (downstream end first), so the organ never emits into a half-built path
    for (let i = plan.pieces.length - 1; i >= 0; i--) emitPiece(plan.pieces[i]);
    projects.push({ kind: plan.organ.kind, organ: plan.organ, pieces: plan.pieces, born: world.time, broken: null, ...info });
    debug.built.push([Math.round(world.time), plan.organ.kind, info.role ?? info.res ?? '']);
    debug.reached[plan.organ.kind] ??= Math.round(world.time);
  }

  /** Is a planned piece present? */
  function present(p) {
    const b = world.buildings.get(world.occ[p.y * world.W + p.x]);
    if (!b || b.team !== teamId) return false;
    if (p.kind === 'cross') return b.kind === 'crossvein';
    if (p.kind === 'vein') return b.kind === 'crossvein' || b.kind === 'ganglion' || (b.kind === 'vein' && b.rot === p.rot);
    return b.kind === p.kind;
  }

  function drop(project) {
    projects.splice(projects.indexOf(project), 1);
    const used = new Set();
    for (const p of projects) for (const q of p.pieces) used.add(q.y * world.W + q.x);
    const ids = [];
    for (const q of project.pieces) {
      const i = q.y * world.W + q.x;
      if (used.has(i) || q.kind === 'cross' || !present(q)) continue;
      // trunks that others may have joined stay; unused feeds and organs are reclaimed
      if (q.kind === 'vein' && layout.cls[i] === 1) continue;
      ids.push(world.occ[i]);
    }
    if (ids.length) issue({ t: 'demolish', ids });
  }

  /** Rebuild what was destroyed; give up on projects that cannot be restored. */
  function maintain(reserved) {
    for (const p of [...projects]) {
      const missing = p.pieces.filter((q) => !present(q));
      if (!missing.length) {
        p.broken = null;
        // whole, yet full of its own make: the way out no longer leads anywhere. Tear it up and lay it anew.
        const b = REFINERY.has(p.kind) ? organOf(p) : null;
        const out = b && RI[Object.keys(BUILDINGS[p.kind].recipe.out)[0]];
        if (!b || b.progress < 1 || b.inv[out] < 4) p.jammed = null;
        else if (world.time - (p.jammed ??= world.time) > 40) drop(p);
        continue;
      }
      if (p.broken === null) p.losses = (p.losses ?? 0) + 1;
      p.broken ??= world.time;
      // something that keeps being torn down is not worth feeding forever
      let hopeless = world.time - p.broken > 75 || p.losses > 3;
      let budget = 40;
      for (let k = missing.length - 1; k >= 0 && budget > 0; k--) {
        const q = missing[k];
        const kind = q.kind === 'cross' ? 'crossvein' : q.kind;
        const cost = layout.cost(kind);
        if (!affords(cost, reserved)) continue;
        if (army.threat && dist(q.x, q.y, army.threat.x, army.threat.y) < 6) { hopeless = false; continue; }
        if (q.kind !== 'cross' && !world.canPlace(teamId, kind, q.x, q.y, q.rot ?? 0).ok) continue;
        emitPiece(q);
        budget--;
        for (const r in cost) reserved[r] = (reserved[r] ?? 0) + cost[r];
      }
      // turrets lost late in a battle stay lost
      if (hopeless || (p.kind === 'spine' && world.time > 480)) {
        if (p.key) bad.set(p.key, world.time);
        drop(p);
      }
    }
    // old routing failures get another chance
    for (const [k, t] of bad) if (world.time - t > 90) bad.delete(k);
  }

  // ---------------- expansion ----------------

  function* expand(res, reserved) {
    // gentle minds are late to spread beyond their doorstep
    if (world.time < 330 * gentle && res !== 'biomass' && res !== 'calcite') return 'skip';
    const h = layout.heart, foe = world.map.starts[1 - teamId];
    const mine = teamId + 1;
    if (projects.some((p) => p.kind === 'polyp' && organOf(p) && organOf(p).progress < 1)) return 'wait';
    if (world.time < (cooldown.get('polyp') ?? 0)) return 'wait';
    const nodes = world.map.nodes.filter((n) => n.res === res)
      .map((n) => ({ n, d: dist(n.x, n.y, h.cx, h.cy), e: dist(n.x, n.y, foe.x, foe.y) }))
      .filter((o) => o.d < o.e * 1.15)
      .sort((a, b) => (b.n === heading.get(res)) - (a.n === heading.get(res)) || a.d - b.d);
    let spots = null;
    for (const { n } of nodes) {
      const i = Math.floor(n.y) * world.W + Math.floor(n.x);
      // covered but full: move on to the next patch
      if (world.creep[i] === mine) {
        spots ??= layout.extractorSpots(res);
        if (!spots.some((s) => dist(s.x, s.y, n.x, n.y) < n.r + 3 && !bad.has(s.kind + s.x + ',' + s.y))) continue;
      }
      // guarded patches are worked from the far side; the army clears the nest when it can
      const nest = army.nests.find((m) => m.alive && dist(m.x, m.y, n.x, n.y) < 12);
      // brimstone is the road to the apex bodies: its guardian comes first
      if (nest && (res === 'brimstone' || !army.wantNest?.alive)) army.wantNest = nest;
      const cost = layout.cost('polyp');
      if (!affords(cost, reserved)) return 'save';
      cooldown.set('polyp', world.time + 7);
      yield 1;
      const field = layout.distanceField(n.x, n.y);
      const plan = layout.planPolyp(field, 3);
      yield 1;
      if (!plan) {
        // still creeping toward this patch: wait rather than start a second chain elsewhere
        if (heading.get(res) === n && world.time - headingAt.get(res) < 40) return 'wait';
        continue;
      }
      heading.set(res, n);
      headingAt.set(res, world.time);
      execute(plan, { role: 'to ' + res });
      return 'built';
    }
    return 'skip';
  }

  // ---------------- goals ----------------

  function extractorGoal(res) {
    return function* (reserved) {
      const cost = layout.cost(res === 'biomass' || res === 'calcite' ? 'gnawer' : 'proboscis');
      // biomass gnawers pay for themselves in seconds: never make them wait behind a saving goal
      if (res === 'biomass') reserved = { ...reserved, biomass: 0 };
      if (!affords(cost, reserved)) return ['save', cost];
      if (world.time < (cooldown.get(res) ?? 0)) return ['skip'];
      const plan = yield* layout.planExtractor(res, bad);
      if (!plan) {
        const status = yield* expand(res, reserved);
        if (status === 'skip') cooldown.set(res, world.time + 12);
        return [status, layout.cost('polyp')];
      }
      if (!affords(plan.cost, reserved)) return ['save', plan.cost];
      execute(plan, { res, key: plan.key });
      return ['built'];
    };
  }

  function consumerGoal(kind, inputs, info = {}) {
    return function* (reserved) {
      const cost = layout.cost(kind);
      if (!affords(cost, reserved)) return ['save', cost];
      const id = kind + inputs.join('');
      if (world.time < (cooldown.get(id) ?? 0)) return ['skip'];
      const plan = yield* layout.planConsumer(kind, inputs);
      if (!plan) {
        cramped = world.time;
        cooldown.set(id, world.time + 15);
        // the Bile Vat opens the apex road: tear down a brood pit to make room for it
        if (kind === 'bilevat' && count('broodpit') > 1) drop(projects.findLast((p) => p.kind === 'broodpit'));
        return ['skip'];
      }
      if (!affords(plan.cost, reserved)) return ['save', plan.cost];
      execute(plan, info);
      return ['built'];
    };
  }

  function nearGoal(kind, where) {
    return function* (reserved) {
      const cost = layout.cost(kind);
      if (!affords(cost, reserved)) return ['save', cost];
      if (world.time < (cooldown.get(kind) ?? 0)) return ['skip'];
      const at = where();
      const plan = yield* layout.planNear(kind, at.x, at.y, 14, kind === 'synapse' ? 6 : 3);
      if (!plan) { cooldown.set(kind, world.time + 12); return ['skip']; }
      execute(plan, {});
      return ['built'];
    };
  }

  /** Another port for the Heart, when its rim or the ground around it runs out. */
  function* portGoal(reserved) {
    const cost = layout.cost('ventricle');
    if (!affords(cost, reserved)) return ['save', cost];
    if (world.time < (cooldown.get('port') ?? 0)) return ['skip'];
    cooldown.set('port', world.time + 20);
    const plan = yield* layout.planPort();
    if (!plan) return ['skip'];
    execute(plan, {});
    cramped = -1e9;
    return ['built'];
  }

  const hatchGoal = (kind, unit) => consumerGoal(kind, Object.keys(UNITS[unit].cost), { role: unit });

  function goals() {
    const t = world.time, g = [];
    const add = (prio, id, fn, tech = false) => g.push({ prio, id, fn, tech });
    const bio = extractors('biomass'), cal = extractors('calcite'), ich = extractors('ichor'), bri = extractors('brimstone');
    const pits = count('broodpit'), giz = count('gizzard'), dens = count('warden');
    const cortex = count('cortex'), vat = count('bilevat'), helix = count('helix'), cruc = count('crucible');
    const techT = (base) => base * (1.3 - params.tech * 0.55);

    const ports = count('ventricle');
    if (ports < BUILDINGS.ventricle.max && giz >= 1 && projects.every((p) => p.kind !== 'ventricle' || organOf(p)?.progress >= 1)
      && (layout.freeRim() < 6 || t - cramped < 45)) add(87, 'port', portGoal);
    if (bio < 2) add(100, 'bio', extractorGoal('biomass'));
    if (bio >= 1 && pits < 1) add(96, 'pit', hatchGoal('broodpit', 'skitter'));
    if (cal < 1) add(94, 'cal', extractorGoal('calcite'));
    if (bio >= 2 && cal >= 1 && giz < 1 && t > lerp(30, 390)) add(90, 'gizzard', consumerGoal('gizzard', ['calcite', 'biomass']), true);
    if (giz >= 1 && cal < 2) add(88, 'cal2', extractorGoal('calcite'));
    // weaker minds are slow to spread
    const lazy = ease > 0.5;
    if (bio < (lazy ? 3 : 4) && t > 60) add(82, 'bio+', extractorGoal('biomass'));
    if (giz >= 1 && dens < 1) add(86, 'warden', hatchGoal('warden', 'ravager'), true);

    const cap = team.psycheCap;
    if (cap < lerp(160, 80) && (cap - team.psyche < 7 || (t > 540 && count('synapse') < 6 && pool('calcite') > 100) || (pool('biomass') > 300 && team.psyche > cap * 0.65)) && pits + dens > 0 && count('synapse') < 11
      && projects.every((p) => p.kind !== 'synapse' || !organOf(p) || organOf(p).progress >= 1)) {
      add(84, 'synapse', nearGoal('synapse', () => ({ x: layout.heart.cx, y: layout.heart.cy })));
    }

    const spines = count('spine');
    const wantSpines = Math.round(params.turtle * 2) + (army.threat ? 2 : 0); // besides the one every Heart starts with
    if (spines < Math.min(wantSpines, 2) && (t < 780 || army.threat) && (t > 200 - params.turtle * 80 || army.threat)) {
      add(army.threat ? 92 : 54 + params.turtle * 20, 'spine', nearGoal('spine', () => (army.threat && spines % 2 === 0 ? army.threat : army.rallyPoint())));
    }

    if (giz >= 1 && t > techT(200)) {
      if (ich < 1) add(80, 'ichor', extractorGoal('ichor'), true);
      else if (ich < 3 && (cortex || vat)) add(ich < 2 ? 71 : 59, 'ichor+', extractorGoal('ichor'));
    }
    if (ich >= 1 && cortex < 1) add(81, 'cortex', consumerGoal('cortex', ['ichor', 'biomass']), true);
    if (ich >= 1 && t > techT(300)) {
      if (bri < 1) add(t > techT(380) ? 85 : 74, 'brim', extractorGoal('brimstone'), true);
      else if (bri < (helix ? 3 : 2) && vat) add(66, 'brim+', extractorGoal('brimstone'));
    }
    const apex = done('cortex') && done('bilevat') && t > lerp(techT(400), 660);
    if (bri >= 1 && ich >= 1 && vat < 1) add(83, 'bilevat', consumerGoal('bilevat', ['brimstone', 'ichor']), true);
    if (giz >= 1 && dens >= 1 && giz < 2 && t > 210) add(68, 'gizzard2', consumerGoal('gizzard', ['calcite', 'biomass']), true);
    if (pits >= 1 && pits < 2 && gentle < 1 && t > lerp(210 - params.aggression * 60, 300)) {
      add(66, 'pit2', hatchGoal('broodpit', 'quill'));
    }
    // banked meat means too few throats to feed
    const wantPits = lazy ? 2 : 2 + (pool('biomass') > 350 ? 1 : 0) + (pool('biomass') > 700 ? 2 : 0);
    if (pits >= 2 && pits < wantPits && t > 300) add(65, 'pit3', hatchGoal('broodpit', 'skitter'));
    if (dens >= 3 && dens < 5 && t > 660 && pool('chitin') > 60) add(46, 'warden+', hatchGoal('warden', 'ravager'));
    if (dens === 1 && (cortex || vat || t > 420)) {
      const air = params.air > 0.45 || army.enemyAir;
      const unit = done('cortex') && (air || !done('bilevat')) ? 'stinger' : done('bilevat') ? 'bombard' : t > 420 ? 'ravager' : null;
      if (unit) add(64, 'warden2', hatchGoal('warden', unit), true);
    }
    if (dens === 2 && t > 480) {
      const have = (u) => count('warden', (p) => p.role === u) > 0;
      // a strain with a signature creature gives it the third den
      const own = SIGNATURE[team.strain];
      const unit = own && (done('cortex') || !UNITS[own].cost.neurogel) && !have(own) ? own
        : done('bilevat') && !have('bombard') ? 'bombard' : done('cortex') && !have('stinger') ? 'stinger' : 'ravager';
      add(62, 'warden3', hatchGoal('warden', unit));
    }
    // the crucible goes first: once a helix runs, plate and acid never pile up enough to grow it
    if (apex && cruc < 1) add(78, 'crucible', hatchGoal('crucible', params.air > 0.45 ? 'mindreaver' : 'behemoth'), true);
    if (helix && cruc === 1 && team.stats.hatchedT3 >= 1 && t > 900) add(63, 'crucible2', hatchGoal('crucible', 'mindreaver'));
    if (helix === 1 && team.stats.hatchedT3 >= 1 && t > 840) add(63.5, 'helix2', consumerGoal('helix', ['chitin', 'neurogel', 'acid']));
    if (apex && helix < 1) add(75, 'helix', consumerGoal('helix', ['chitin', 'neurogel', 'acid']), true);
    if (cal < Math.min(Math.round(lerp(8, 4)), 3 + giz + (t > 360 ? 2 : 0)) && pool('calcite') < 220) add(pool('calcite') < 80 ? 89.5 : 58, 'cal+', extractorGoal('calcite'));
    if (bio < (lazy ? 5 : pool('biomass') < 60 && t > 420 ? 13 : 8) && t > 90 && pool('biomass') < 450) add(pool('biomass') < 80 ? 89 : 42, 'bio++', extractorGoal('biomass'));
    if (dens >= 1 && giz >= 2 && giz < 4 && pool('chitin') < 60 && pool('calcite') > 150 && t > 420) add(67, 'gizzard3', consumerGoal('gizzard', ['calcite', 'biomass']));
    if (params.turtle > 0.5 && done('bilevat') && count('mortar') < 2) add(41, 'mortar', nearGoal('mortar', () => army.rallyPoint()));
    if (opts.rush) {
      if (pits >= 2 && pits < 4 && t > 90) add(67, 'pit3', hatchGoal('broodpit', pits % 2 ? 'quill' : 'skitter'));
      return g.filter((x) => /^(bio|pit|cal|synapse|port)/.test(x.id)).sort((a, b) => b.prio - a.prio);
    }
    return g.sort((a, b) => b.prio - a.prio);
  }

  // ---------------- hatchery throttle ----------------

  /** While saving for tech, stop bodies from eating the matter it needs (never when exposed). */
  let hushed = false;
  function throttle(saving) {
    const t = world.time;
    let lacking = [];
    const guard = Math.min(700, 60 + t * 0.9);
    if (saving && !army.threat && army.totalStr >= guard && t >= pauseReady) {
      lacking = Object.entries(saving).filter(([r, n]) => pool(r) < n).map(([r]) => r);
    }
    if (lacking.length) {
      if (!pauseUntil) pauseUntil = t + 35;
      else if (t > pauseUntil) { pauseReady = t + 45; pauseUntil = 0; lacking = []; }
    } else pauseUntil = 0;
    // with plate in store and no meat to go with it, the cheap broods wait: brutes are worth far more
    const brutes = pool('biomass') < (pool('chitin') > 80 ? 110 : 45) && !army.threat && projects.some((p) => (p.role === 'ravager' && pool('chitin') > 60)
      || (p.role === 'stinger' && pool('neurogel') > 60));
    const plate = pool('chitin');
    glut = plate > 140 || (glut && plate > 60);
    // the apex organs: whatever would drink their price waits for them, however long it takes
    const owed = !army.threat && done('cortex') && done('bilevat') && t > 420
      ? (!count('crucible') ? BUILDINGS.crucible.cost : !count('helix') ? BUILDINGS.helix.cost
        // then the first apex body gets first call on the plate and the helix its feed
        : team.stats.hatchedT3 ? { chitin: 34 } : { chitin: 30, neurogel: 10, acid: 10 }) : null;
    // late on, organs are plated: small fry may not crowd the siege bodies out of the mind
    let fry = 0;
    for (const u of army.mine) if (u.kind === 'skitter' || u.kind === 'quill') fry++;
    const crowded = !army.threat && t > 330 && fry > team.psycheCap * (t > 720 ? 0.22 : 0.32) && done('warden') > 0;
    // a gentle rival keeps its mind small: 22 psyche of bodies early, 40 later
    const room = t < 480 ? 30 : t < 780 ? 45 : t < 1020 ? 60 : 80;
    const full = gentle > 0 && (world.used?.[teamId] ?? team.psyche) >= room + (1 - gentle) * 60;
    // a mind with room to spare and matter banked feeds its broods before its ambitions
    const thin = t > 420 && team.psyche < team.psycheCap * 0.6;
    // an apex body needs a large piece of mind: once its strand is spun, the lesser broods leave that open
    const throne = done('crucible') && pool('strand') >= 5 && team.psycheCap - (world.used?.[teamId] ?? team.psyche) < 10;
    for (const p of projects) {
      if (!HATCH.has(p.kind)) continue;
      const b = organOf(p);
      if (!b) continue;
      let want = p.role;
      // plated organs fall to siege: once there is bile to lob, a den turns to bombards
      if (p.kind === 'warden' && t > 540 && done('bilevat') && pool('acid') > 30 && pool('chitin') > 12 && (want === 'ravager' || want === 'stinger')) want = 'bombard';
      // a quill pit has a biomass line too: fall back to skitters while calcite is dry
      if (want === 'quill' && (pool('calcite') < 90 || glut)) want = 'skitter';
      if (lacking.some((r) => r in UNITS[want].cost)) want = want === 'quill' && !lacking.includes('biomass') ? 'skitter' : null;
      // a calcite mountain is better thrown as barbs
      if (want === 'skitter' && pool('calcite') > 500 && pool('biomass') < 250) want = 'quill';
      if ((brutes || (crowded && (!thin || t > 600))) && p.kind === 'broodpit') want = null;
      if (throne && p.kind !== 'crucible') want = null;
      if (want && owed && p.kind !== 'crucible' && !(thin && pool('biomass') > 250) && team.psyche > team.psycheCap * 0.3 && Object.keys(UNITS[want].cost).some((r) => owed[r] && pool(r) < owed[r] + 10)) want = null;
      if (full) want = null;
      if (b.make !== want) issue({ t: 'make', id: b.id, unit: want });
    }
    // calcite is what every new siphon costs: shut the calcite taps while it is being saved
    // (even under attack: without that trickle no polyp or siphon is ever paid for again)
    const shut = glut || lacking.includes('calcite') || (!!saving?.calcite && pool('calcite') < saving.calcite && t % 45 < 30);
    // thought to spare and no bile: the Cortex goes thirsty until the Vat has caught up
    const vat = done('bilevat') && pool('neurogel') > 60 && pool('acid') < 60 && pool('ichor') < 20;
    const sips = vat || hushed ? projects.filter((p) => p.kind === 'cortex').flatMap((p) => p.pieces.filter((q) => q.kind === 'siphon' && q.res === 'ichor').map((q) => world.occ[q.y * world.W + q.x])) : [];
    if (vat !== hushed) {
      hushed = vat;
      for (const id of sips) if (world.buildings.get(id)?.kind === 'siphon') issue({ t: 'config', id, res: vat ? null : 'ichor' });
    }
    for (const b of world.lists.siphon) {
      if (b.team !== teamId) continue;
      if (shut && b.res === 'calcite') { layout.resOf.set(b.id, b.res); issue({ t: 'config', id: b.id, res: null }); }
      else if (!shut && b.res == null && layout.resOf.has(b.id)) issue({ t: 'config', id: b.id, res: layout.resOf.get(b.id) });
    }
  }

  // ---------------- main loop ----------------

  function income(r) {
    if (r === 'biomass') return true;
    if (r === 'calcite' || r === 'ichor' || r === 'brimstone') return extractors(r) > 0;
    return count({ chitin: 'gizzard', neurogel: 'cortex', acid: 'bilevat', strand: 'helix' }[r]) > 0;
  }

  function* think() {
    layout.danger = army.nests.filter((n) => n.alive);
    layout.analyze();
    if (!layout.heart) return;
    yield 1.2;
    const reserved = {};
    maintain(reserved);
    // surplus taps only clog the veins and take ground that meat could use
    if (pool('calcite') > 700 && extractors('calcite') > 3 && world.time > (cooldown.get('trim') ?? 0)) {
      cooldown.set('trim', world.time + 20);
      drop(projects.findLast((p) => p.res === 'calcite'));
    }
    let saving = null, tried = 0;
    const trace = [];
    for (const goal of goals()) {
      if (tried >= 3) break;
      const [status, cost] = yield* goal.fn(reserved);
      trace.push(goal.id + ':' + status);
      if (status === 'built') break;
      if (status === 'save' && cost) {
        if (!saving && (goal.tech || goal.id === 'cal' || goal.id === 'cal2')) saving = cost;
        // hold back only what is actually coming in, so nothing waits on a resource we never make
        for (const [r, n] of Object.entries(cost)) if (income(r)) reserved[r] = (reserved[r] ?? 0) + n;
      } else if (status === 'skip') tried++;
    }
    debug.goals = trace.join(' ');
    throttle(army.allIn ? null : saving);
    // with a strong idle army, clear the nearest nest on our side
    if (!army.wantNest?.alive && army.homeStr > 700 && world.time > 240) {
      const near = (n) => dist(n.x, n.y, army.home.x, army.home.y);
      army.wantNest = army.nests.filter((n) => n.alive && near(n) < dist(n.x, n.y, army.foe.x, army.foe.y) * 0.9)
        .sort((a, b) => near(a) - near(b))[0] ?? null;
    }
  }

  return {
    debug,
    step(dt) {
      if (world.over) return;
      // the hardest minds are also the best fed (the only cheat, and only above 1.5)
      if (difficulty > 1.5) {
        team.pool[RI.biomass] += (difficulty - 1.5) * 5 * dt;
        team.pool[RI.calcite] += (difficulty - 1.5) * 2 * dt;
      }
      armyT -= dt;
      thinkT -= dt;
      let spent = 0;
      if (armyT <= 0) {
        armyT = slow * Math.max(0.4, 0.5 / difficulty);
        army.step();
        spent = 1.5;
      }
      if (!job && thinkT <= 0) {
        thinkT = thinkEvery;
        // weaker minds dawdle
        if (difficulty < 1 && rng() > difficulty) { thinkT += 4.5 * (1 - difficulty); return; }
        debug.thinks++;
        job = think();
      }
      while (job && spent < BUDGET) {
        const r = job.next();
        if (r.done) job = null;
        else spent += r.value;
      }
    },
  };
}
