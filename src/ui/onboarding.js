// First-battle guidance. Every step is completed by what is really in the world.
import { el, btn, keyed, show } from './dom.js';

const KEY = 'voracity.guide';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const write = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private mode */ } };

function facts(world, me) {
  const mine = [...world.buildings.values()].filter((b) => b.team === me);
  const of = (k) => mine.filter((b) => b.kind === k);
  const stats = world.teams[me].stats;
  return { of, stats, count: (k) => of(k).length };
}
const STEPS = [
  { id: 'gnaw', title: 'Feed', body: 'Press B then Q to place a Gnawer on the red biomass near your Heart. It must touch your creep.', done: (f) => f.count('gnawer') > 0 },
  { id: 'vein', title: 'Carry it home', body: 'Press V and drag from the Gnawer’s side to the Heart. Matter only moves along veins.', done: (f) => f.count('vein') >= 2 && (f.stats.delivered?.[0] || 0) > 0 },
  { id: 'pit', title: 'A womb for war', body: 'Open the Hatch tab and grow a Brood Pit on your creep.', done: (f) => f.count('broodpit') > 0 },
  { id: 'feed', title: 'Draw from the stores', body: 'Place a Siphon (B, H) against the Heart, set it to biomass, and vein it into the Brood Pit.', done: (f) => (f.stats.hatched || 0) > 0 },
  { id: 'rally', title: 'Gather the brood', body: 'Select the Brood Pit and right-click the ground to set where newborns go.', done: (f) => f.of('broodpit').some((b) => b.rally) },
  { id: 'polyp', title: 'Spread', body: 'Organs grow only on creep. Plant a Polyp toward the next deposits.', done: (f) => f.count('polyp') > 0 },
  { id: 'chitin', title: 'Refine chitin', body: 'Gnaw the pale calcite, then vein calcite and biomass into a Gizzard. Chitin opens heavier forms.', done: (f) => (f.stats.produced?.[4] || 0) > 0 },
  { id: 'war', title: 'Exterminate', body: 'F2 selects your whole army. Press A and click toward the rival: they will fight everything on the way.', done: (f) => (f.stats.kills || 0) >= 5 },
];

export function createOnboarding(game) {
  const node = el('div', { class: 'guide panel', hidden: true, role: 'status' });
  let state = read();
  const step = () => STEPS.find((s) => !state[s.id]);
  function mark(id) { state[id] = 1; write(state); update(); }
  function update() {
    if (!game.world || state.off) { show(node, false); return; }
    const f = facts(game.world, game.local || 0);
    let s = step();
    while (s && s.done(f)) { state[s.id] = 1; write(state); s = step(); }
    show(node, !!s);
    if (!s) return;
    const i = STEPS.indexOf(s);
    keyed(node, s.id, () => [
      el('div', 'guide-h', el('span', 'num dim', `${i + 1}/${STEPS.length}`), el('b', null, s.title)),
      el('p', null, s.body),
      el('div', 'guide-b', btn('link', () => mark(s.id), 'Next'), btn('link', () => { state.off = 1; write(state); update(); }, 'Silence guidance')),
    ]);
  }
  return { node, update, reset() { state = {}; write(state); node._sig = null; } };
}
