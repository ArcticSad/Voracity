// The rival mind speaks: a line under the banners, a few times in a battle and never twice for the same reason.
import { el, text, show } from './dom.js';
import { STRAINS } from './cfg.js';
import { sigil } from './icons.js';
import { lineOf } from '../config/voices.js';

const HOLD = 6.5, QUIET = 14;

export function createVoice(game) {
  const mark = el('span', 'v-mark'), who = el('b'), says = el('q'), node = el('div', { class: 'voice', hidden: true, role: 'status' }, mark, el('span', null, who, says));
  let world = null, said, until = 0, free = 0;
  const strainOf = (w) => w.teams[1 - (game.local || 0)].strain;

  function say(moment, urgent = false) {
    if (!world || said.has(moment) || (!urgent && world.time < free)) return;
    const id = strainOf(world), line = lineOf(id, moment, world.seed);
    if (!line) return;
    said.add(moment);
    until = world.time + HOLD; free = until + QUIET;
    mark.innerHTML = sigil(STRAINS[id].name.replace(/^The /, ''), STRAINS[id].color);
    node.style.setProperty('--voice', STRAINS[id].accent);
    text(who, STRAINS[id].name); text(says, line);
    show(node, true);
    node.classList.remove('in'); void node.offsetWidth; node.classList.add('in');
  }
  return {
    node,
    update() {
      const w = game.world, me = game.local || 0;
      if (!w) return;
      if (w !== world) { world = w; said = new Set(); until = free = 0; show(node, false); }
      if (w.time > 5 && w.time < 60) say('arrive');
      if (w.teams[me].stats.kills >= 3 && w.time > 60) say('blood');
      if (!node.hidden && w.time > until) show(node, false);
    },
    event(e) {
      const me = game.local || 0;
      if (!world || world !== game.world) return;
      if (e.type === 'throes') say(e.team === me ? 'yours' : 'theirs', true);
      else if (e.type === 'boss' && e.phase === 'roar') say('theirs', true);
      else if (e.type === 'omen' && e.phase === 'claimed') say(e.team === me ? 'omenLost' : 'omenWon');
      else if (e.type === 'quickening') say('late', true);
      else if (e.type === 'hatch' && e.team === me && (e.kind === 'behemoth' || e.kind === 'mindreaver')) say('titan');
    },
  };
}
