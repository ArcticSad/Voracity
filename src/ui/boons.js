// Evolution choice: aged bone-paper specimen plates.
import { el, btn, cap } from './dom.js';
import { BOONS } from './cfg.js';
import { ornament } from './icons.js';

const FAMILY = { swarm: 'Swarm', carapace: 'Carapace', venom: 'Venom', mind: 'Mind', bloom: 'Bloom' };
const RARITY = { common: 'Common', rare: 'Rare', apex: 'Apex' };
const ROMAN = ['I', 'II', 'III', 'IV'];
const numbers = (s) => String(s).split(/([+\-−]?\d+(?:\.\d+)?%?)/).map((p, i) => (i % 2 ? el('b', 'num', p) : p));

export function createBoonScreen(game) {
  const node = el('div', { class: 'overlay boons', hidden: true, role: 'dialog', tabindex: '-1', 'aria-modal': 'true', 'aria-label': 'Choose an evolution' });
  let options = null, wasPaused = false, openedAt = 0;

  function pick(i) {
    if (!options || performance.now() - openedAt < 350) return false;
    const id = options[i];
    if (!id) return false;
    options = null;
    game.audio?.ui('boon');
    game.pickBoon(id);
    update();
    return true;
  }

  function open(ids) {
    if (!options) { if (node.hidden) wasPaused = game.paused; }
    options = [...ids];
    openedAt = performance.now();
    const team = game.world.teams[game.local || 0];
    game.setPaused(true);
    game.audio?.ui('offer');
    const cards = options.map((id, i) => {
      const b = BOONS[id] || { name: id, family: 'bloom', rarity: 'common', desc: '' };
      const owned = team.boons.filter((x) => x === id).length;
      const c = btn(`specimen rar-${b.rarity} fam-${b.family}`, () => pick(i),
        el('span', 'plate-no', `Pl. ${ROMAN[i]}`),
        el('span', 'rarity', RARITY[b.rarity] || cap(b.rarity)),
        el('span', { class: 'art', html: ornament(b.family, id) }),
        el('span', 'family', `${FAMILY[b.family] || b.family} lineage`),
        el('span', 'bname', b.name),
        el('span', 'bdesc', numbers(b.desc)),
        el('span', 'flavor', b.flavor || ''),
        el('span', 'owned', owned ? `Already grown ×${owned}` : ''),
        el('kbd', null, i + 1));
      c.style.setProperty('--i', i);
      return c;
    });
    node.replaceChildren(
      el('div', 'boon-head', el('h2', null, 'The flesh demands a shape'), el('p', null, `Choose one evolution. It stays with you for the rest of the run.${team.picks.length > 1 ? `  ${team.picks.length - 1} more waiting.` : ''}`)),
      el('div', 'cards', cards));
    node.hidden = false;
    document.activeElement?.blur?.();
    node.focus({ preventScroll: true });
  }

  function update() {
    const world = game.world;
    const picks = world?.teams[game.local || 0]?.picks?.[0];
    if (picks && !world.over) {
      if (!options || options.join() !== picks.join()) open(picks);
    } else if (!node.hidden) {
      options = null;
      node.hidden = true;
      game.setPaused(wasPaused);
    }
  }
  return {
    node, update, pick,
    get open() { return !node.hidden; },
    close() { node.hidden = true; options = null; },
  };
}
