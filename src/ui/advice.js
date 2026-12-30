// What the guide should say right now, read from the world alone. No DOM.
import { BUILDINGS } from '../config/buildings.js';
import { RES, RES_INFO } from '../config/resources.js';
import { HAZARDS } from '../config/hazards.js';
import { needsOf, suppliedTo } from './flow.js';

const mine = (world, me) => [...world.buildings.values()].filter((b) => b.team === me);
const armyOf = (world, me) => { let n = 0; for (const u of world.units.values()) if (u.team === me) n++; return n; };

export function facts(world, me) {
  const own = mine(world, me);
  const of = (k) => own.filter((b) => b.kind === k);
  return { world, me, own, of, count: (k) => of(k).length, stats: world.teams[me].stats, army: armyOf(world, me) };
}

const attacking = (f) => [...f.world.units.values()].some((u) => u.team === f.me && u.order?.t === 'amove');

/** Opening steps. Each is skipped as soon as the world shows it is behind the player. */
export const STEPS = [
  { id: 'gnaw', title: 'Feed', body: 'Press B then Q and place a Gnawer on the red biomass near your Heart. It must touch your creep.', done: (f) => f.count('gnawer') > 0 },
  { id: 'vein', title: 'Carry it home', body: 'Drag from the Gnawer to the Heart to lay a vein. It follows your hand; hold Shift to pull it straight. Matter only moves along veins.', done: (f) => (f.stats.delivered?.[0] || 0) > 0 || (f.stats.delivered?.[1] || 0) > 0 },
  { id: 'pit', title: 'A womb for war', body: 'Press B then 1 and grow a Brood Pit on your creep. Newborns slip through your own organs, but not through Carapace walls. One Spine Cluster already guards your Heart.', done: (f) => f.count('broodpit') + f.count('warden') > 0 },
  { id: 'feed', title: 'Feed the womb', body: 'Place a Siphon (B, H) against the Heart, then drag from it into the Brood Pit.', done: (f) => (f.stats.hatched || 0) > 0 },
  { id: 'rally', title: 'Gather the brood', body: 'Select the Brood Pit and right-click the ground to set where newborns go.', done: (f) => f.of('broodpit').some((b) => b.rally) || (f.stats.hatched || 0) >= 14 || (f.stats.kills || 0) > 0 || attacking(f) },
  { id: 'polyp', title: 'Spread', body: 'Organs grow only on creep. Plant a Polyp (B, P) toward the next deposits. A Ventricle (B, K) beside them saves a long vein home.', done: (f) => f.count('polyp') > 0 },
  { id: 'chitin', keep: true, title: 'Refine chitin', body: 'Ravagers need chitin. Feed a Gizzard (B, Z) calcite and biomass, then drag from it back to the Heart. If biomass never piles up, click a Brood Pit and let it rest.', done: (f) => (f.stats.produced?.[4] || 0) > 0 || (f.stats.kills || 0) >= 30 },
  { id: 'war', title: 'Exterminate', body: 'F2 selects your whole army. Press A and click the rival on the map: they fight everything on the way. Plated organs need Ravagers or Bombards, and an idle Heart regrows.', done: (f) => (f.stats.kills || 0) >= 5 },
];

const ESSENTIAL = 4;

const HOW = {
  biomass: 'a Gnawer on red ore, or a Siphon at the Heart',
  calcite: 'a Gnawer on pale ore, or a Siphon at the Heart',
  ichor: 'a Proboscis on an amber vent, or a Siphon at the Heart',
  brimstone: 'a Proboscis on a yellow vent, or a Siphon at the Heart',
  chitin: 'a Gizzard, or a Siphon if the Heart holds some',
  acid: 'a Bile Vat, or a Siphon if the Heart holds some',
  neurogel: 'a Cortex, or a Siphon if the Heart holds some',
  strand: 'a Helix Womb, or a Siphon if the Heart holds some',
};
const HAZARD_HELP = {
  worm: 'The furrow shows its path and the circles where it breaches. Move your army off them.',
  eruption: 'Leave the glowing circles before they burst.',
  leech: 'Ground beside the pools floods, slows and drains. Keep your army on higher ground.',
  spores: 'Inside a cloud bodies mend but sight is halved.',
  crossing: 'Bodies on the ground inside a ring change places with whatever stands in the ring opposite. Use it, or step out.',
  whiteout: 'On bare ground bodies crawl. On your own creep they do not.',
  bonewind: 'Sight and ranged reach are halved. Close in with teeth.',
};
const name = (r) => RES_INFO[r].name.toLowerCase();

/** An organ that has been going without for a while, and what to connect. */
export function starving(world, me, since, now, patience = 14) {
  let found = null;
  for (const b of mine(world, me)) {
    const cat = BUILDINGS[b.kind].cat;
    const stuck = b.progress >= 1 && !b.working && (cat === 'refine' || cat === 'hatch') && b.stall === 'inputs';
    if (!stuck) { since.delete(b.id); continue; }
    if (!since.has(b.id)) since.set(b.id, now);
    if (found || now - since.get(b.id) < patience) continue;
    const lines = suppliedTo(world, b);
    const lack = needsOf(b).filter(([r, n]) => b.inv[RES.indexOf(r)] < n);
    const unlinked = lack.find(([r]) => !lines.has(r));
    const [res] = unlinked || lack[0] || [];
    if (res) found = { b, res, linked: !unlinked };
  }
  return found;
}

/**
 * Trouble worth interrupting for, most urgent first: {id, title, body, urgent}.
 * `ctx`: {wave, hungry}
 */
export function troubles(f, ctx = {}) {
  const { world, me } = f, team = world.teams[me], out = [];
  if (ctx.wave && f.army < 5) {
    out.push({ id: 'noarmy', urgent: true, title: 'A wave, and no army', body: `Rival bodies are coming from the ${ctx.wave.from}. Keep a Brood Pit fed, and grow Spine Clusters (B, R) in their path.` });
  }
  const hz = world.hazards?.active;
  if (hz && HAZARD_HELP[hz.kind]) out.push({ id: 'hz-' + hz.kind, urgent: true, title: HAZARDS[hz.kind].name, body: HAZARD_HELP[hz.kind] });
  if (team.psycheCap < 160 && team.psyche >= team.psycheCap - 0.5 && f.own.some((b) => BUILDINGS[b.kind].cat === 'hatch') && !f.of('synapse').some((b) => b.progress < 1)) {
    out.push({ id: 'psyche', title: 'Your mind is full', body: 'No more creatures until it widens. Grow a Synapse (B, O) for 12 more psyche, or send the army to be spent.' });
  }
  if (ctx.hungry) {
    const { b, res, linked } = ctx.hungry, organ = BUILDINGS[b.kind].name;
    out.push({ id: 'starve', title: `The ${organ} is starving`, body: linked
      ? `Its ${name(res)} line is too thin. Add another source: ${HOW[res]}.`
      : `No vein brings it ${name(res)}. Lay one from ${HOW[res]}.`, at: { x: b.cx, y: b.cy } });
  }
  for (const [id, title, body, t] of [['throes', 'It is not dead yet', 'The rival Heart has clenched shut: nothing hurts it for a while. Turn on the brood it has just born, then go back to the Heart.', 1 - me], ['mythroes', 'Your Heart fights back', 'It has clenched shut and born a last brood. Those bodies are yours: press F2 and throw them at the attackers while nothing can hurt it.', me]]) {
    const h = world.buildings.get(world.teams[t].heartId);
    if (h && world.time < h.clenchUntil) out.push({ id, title, body, urgent: true, at: { x: h.cx, y: h.cy } });
  }
  const store = BUILDINGS.heart.storage ?? 3000;
  const full = RES.findIndex((r, i) => team.pool[i] >= store * 0.98);
  if (full >= 0) out.push({ id: 'full', title: 'The Heart is gorged', body: `It cannot hold more ${name(RES[full])}. Spend it: more hatcheries, defences, or a refinery that eats it.` });
  return out;
}

/**
 * One hint at a time. `mem` persists (what was already said), `now` is sim seconds.
 * Returns {kind:'trouble'|'step', ...} or null.
 */
export function advise(mem, f, ctx, now) {
  const list = troubles(f, ctx);
  const cur = mem.current;
  if (cur) {
    const live = list.find((t) => t.id === cur.id);
    // a more urgent matter may push in; otherwise it stays until resolved
    const urgent = list.find((t) => t.urgent && !mem.seen[t.id]);
    if (live && !(urgent && !live.urgent)) return { kind: 'trouble', ...live };
    mem.seen[cur.id] = 1;
    mem.current = null;
    mem.quietUntil = now + 25;
  }
  const next = list.find((t) => !mem.seen[t.id] && (t.urgent || now >= (mem.quietUntil || 0)));
  if (next) { mem.current = { id: next.id }; return { kind: 'trouble', ...next }; }
  for (const s of STEPS) if (!mem.done[s.id] && s.done(f)) mem.done[s.id] = 1;
  let i = STEPS.findIndex((s) => !mem.done[s.id]);
  // suggestions, unlike the four essentials, are dropped after a minute and a half
  if (i >= ESSENTIAL && !STEPS[i].keep) {
    if (mem.step !== STEPS[i].id) { mem.step = STEPS[i].id; mem.since = now; }
    else if (now - mem.since > 90 || now < mem.since) { mem.done[STEPS[i].id] = 1; i = STEPS.findIndex((s) => !mem.done[s.id]); }
  }
  return i < 0 ? null : { kind: 'step', n: i + 1, of: STEPS.length, ...STEPS[i] };
}

/** Screen-relative compass: `up` and `right` are world vectors of the screen axes. */
export function compass(dx, dy, up, right) {
  const a = dx * up.x + dy * up.y, b = dx * right.x + dy * right.y;
  return Math.abs(a) >= Math.abs(b) ? (a > 0 ? 'north' : 'south') : (b > 0 ? 'east' : 'west');
}

/** A body of rival creatures, in sight and closing on my organs: {x, y, n} or null. */
export function findWave(world, me, { near = 40, min = 5 } = {}) {
  const vis = world.vis?.[me];
  const organs = mine(world, me).filter((b) => BUILDINGS[b.kind].cat !== 'logistics');
  const foe = world.buildings.get(world.teams[1 - me].heartId);
  const pack = [];
  for (const u of world.units.values()) {
    if (u.team !== 1 - me || (vis && vis[Math.floor(u.y) * world.W + Math.floor(u.x)] !== 2)) continue;
    if (foe && Math.hypot(u.x - foe.cx, u.y - foe.cy) < 20) continue;
    if (organs.some((b) => Math.hypot(u.x - b.cx, u.y - b.cy) < near)) pack.push(u);
  }
  if (pack.length < min) return null;
  return { x: pack.reduce((s, u) => s + u.x, 0) / pack.length, y: pack.reduce((s, u) => s + u.y, 0) / pack.length, n: pack.length };
}
