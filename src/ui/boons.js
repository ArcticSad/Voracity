// Evolution choice: three readings of the genome, each a card.
import { el, btn } from './dom.js';
import { BOONS, UNITS, BUILDINGS } from './cfg.js';
import { geneCard, lineageRow } from './genecard.js';

const plural = (n, name) => `${n} ${name}${n === 1 || name.endsWith('s') ? '' : 's'}`;
const TURRETS = ['spine', 'mortar'];

/** Why a card builds on what the player already has, or ''. Units named by the card come first, then lineage. */
export function synergy(b, team, world) {
  const keys = [...Object.keys(b.mods || {}).filter((k) => b.mods[k] > 1 || k === 'hatch.time'), ...Object.keys(b.adds || {}).filter((k) => b.adds[k] > 0)];
  for (const kind of new Set(keys.map((k) => k.split('.')[0]))) {
    if (UNITS[kind]) {
      const n = [...world.units.values()].filter((u) => u.team === team.id && u.kind === kind).length;
      if (n) return `You have ${plural(n, UNITS[kind].name)}`;
    } else if (kind === 'turret') {
      const n = TURRETS.reduce((s, k) => s + (world.lists[k]?.filter((o) => o.team === team.id).length || 0), 0);
      if (n) return `You have ${plural(n, 'turret')}`;
    }
  }
  return '';
}

export function createBoonScreen(game) {
  const node = el('div', { class: 'overlay boons', hidden: true, role: 'dialog', tabindex: '-1', 'aria-modal': 'true', 'aria-label': 'Choose an evolution' });
  let options = null, wasPaused = false, openedAt = 0, banishing = false;

  function pick(i) {
    if (!options || performance.now() - openedAt < 350) return false;
    const id = options[i];
    if (!id) return false;
    if (banishing) {
      setBanishing(false);
      game.audio?.ui('click');
      game.banishBoon(id);
      update();
      return true;
    }
    options = null;
    game.audio?.ui('boon');
    game.pickBoon(id);
    update();
    return true;
  }

  function setBanishing(on) {
    banishing = on;
    node.classList.toggle('banishing', on);
    const b = node.querySelector('.banish');
    if (b) b.firstChild.textContent = on ? 'Choose a card to banish' : `Banish (${game.world.teams[game.local || 0].banishes})`;
  }
  function reroll() {
    if (!options || !(game.world.teams[game.local || 0].rerolls > 0) || performance.now() - openedAt < 350) return;
    setBanishing(false);
    game.audio?.ui('click');
    game.rerollBoons();
    update();
  }
  function banish() {
    if (game.world?.teams[game.local || 0].banishes > 0) setBanishing(!banishing);
  }

  function open(ids) {
    if (!options) { if (node.hidden) wasPaused = game.paused; }
    options = [...ids];
    openedAt = performance.now();
    banishing = false;
    node.classList.remove('banishing');
    const team = game.world.teams[game.local || 0];
    game.setPaused(true);
    game.audio?.ui('offer');
    const cards = options.map((id, i) => {
      const c = geneCard('boon', id, { owned: team.boons, onclick: () => pick(i), no: i + 1, note: synergy(BOONS[id] || {}, team, game.world) });
      c.style.setProperty('--i', i);
      return c;
    });
    node.replaceChildren(
      el('div', 'boon-head', el('h2', null, 'The genome opens'), el('p', null, `Choose one evolution. It stays with you for the rest of the run.${team.picks.length > 1 ? `  ${team.picks.length - 1} more waiting.` : ''}`), team.boons.length ? lineageRow(team.boons) : ''),
      el('div', 'cards genes', cards),
      el('div', 'boon-acts',
        team.rerolls !== undefined && (team.rerolls > 0 || team.banishes > 0) ? [
          Object.assign(btn('act reroll', reroll, el('span', null, `Reroll (${team.rerolls})`), el('kbd', null, 'R')), { disabled: !(team.rerolls > 0) }),
          Object.assign(btn('act banish', banish, el('span', null, `Banish (${team.banishes})`), el('kbd', null, 'X')), { disabled: !(team.banishes > 0) }),
        ] : []));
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
    node, update, pick, reroll, banish,
    get open() { return !node.hidden; },
    close() { node.hidden = true; options = null; },
  };
}
