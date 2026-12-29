// The guide card: one hint at a time, following what is really happening. See advice.js.
import { el, btn, keyed, show, toggle } from './dom.js';
import { advise, facts, starving } from './advice.js';
import { readPref, writePref } from './prefs.js';

export function createOnboarding(game) {
  const node = el('div', { class: 'guide panel', hidden: true, role: 'status' });
  const load = () => ({ done: {}, seen: {}, ...readPref('guide'), current: null, quietUntil: 0 });
  let mem = load(), world = null, hungry = new Map(), saved = '';
  const save = () => {
    const s = JSON.stringify([mem.done, mem.seen, mem.off, mem.folded]);
    if (s !== saved) { saved = s; writePref('guide', { done: mem.done, seen: mem.seen, off: mem.off, folded: mem.folded }); }
  };

  function update(extra = {}) {
    if (!game.world || mem.off) { show(node, false); return; }
    if (world !== game.world) { world = game.world; hungry = new Map(); mem.current = null; mem.quietUntil = 0; }
    const me = game.local || 0, now = world.time;
    const tip = advise(mem, facts(world, me), { wave: extra.wave, hungry: starving(world, me, hungry, now) }, now);
    save();
    show(node, !!tip);
    if (!tip) return;
    toggle(node, 'trouble', tip.kind === 'trouble');
    keyed(node, [tip.id, tip.body, mem.folded].join('|'), () => [
      btn('guide-h', () => { mem.folded = !mem.folded; save(); update(extra); },
        tip.kind === 'step' ? el('span', 'num dim', `${tip.n}/${tip.of}`) : '', el('b', null, tip.title), el('span', 'fold', mem.folded ? '▸' : '▾')),
      mem.folded ? '' : el('p', null, tip.body),
      mem.folded ? '' : el('div', 'guide-b',
        btn('link', () => {
          if (tip.kind === 'step') mem.done[tip.id] = 1;
          else { mem.seen[tip.id] = 1; mem.current = null; mem.quietUntil = game.world.time + 25; }
          save(); update(extra);
        }, tip.kind === 'step' ? 'Skip this' : 'Understood'),
        btn('link', () => { mem.off = 1; save(); update(extra); }, 'Silence guidance')),
    ]);
  }
  return { node, update, reset() { mem = { done: {}, seen: {}, current: null, quietUntil: 0 }; saved = ''; save(); node._sig = null; } };
}
