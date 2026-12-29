// Ancestral Memory: the permanent tree, drawn as an atlas plate of one great nerve.
import { el, btn } from './dom.js';
import { MEMORY, MEMORY_BY_ID, BRANCHES, canRemember } from '../config/memory.js';
import { loadMeta, remember } from '../meta/save.js';

const W = 1000, H = 600, ROOT = [500, 545];

/** A nerve from a to b that leaves a upwards, thinning as it goes, with a few fine hairs. */
function nerve([x1, y1], [x2, y2], lit, seed) {
  const my = y1 - Math.abs(y2 - y1) * 0.55 - 14;
  const d = `M${x1} ${y1}C${x1} ${my} ${x2} ${(y1 + y2) / 2 + 30} ${x2} ${y2}`;
  const ink = lit ? '#8c2a20' : '#6d543c';
  let hairs = '';
  for (let i = 1; i < 6; i++) {
    const t = i / 6, u = 1 - t;
    const x = u * u * u * x1 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x2;
    const y = u * u * u * y1 + 3 * u * u * t * my + 3 * u * t * t * ((y1 + y2) / 2 + 30) + t * t * t * y2;
    const side = (seed + i) % 2 ? 1 : -1, len = 12 + ((seed * 7 + i * 13) % 17);
    hairs += `M${x.toFixed(0)} ${y.toFixed(0)}q${side * len * 0.6} ${-len * 0.15} ${side * len} ${-len * 0.8}`;
  }
  return `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${lit ? 5.5 : 3}" stroke-linecap="round" ${lit ? '' : 'stroke-dasharray="9 5"'} opacity="${lit ? 0.95 : 0.7}"/>`
    + `<path d="${hairs}" fill="none" stroke="${ink}" stroke-width="1" stroke-linecap="round" opacity="${lit ? 0.7 : 0.35}"/>`;
}

export function memoryPage(ui) {
  const node = el('div', 'screen memory');
  let chosen = null;

  function draw() {
    const meta = loadMeta();
    const owned = meta.memory;
    let art = '';
    MEMORY.forEach((m, i) => {
      const from = m.needs.length ? MEMORY_BY_ID[m.needs[0]] : null;
      art += nerve(from ? [from.x, from.y] : ROOT, [m.x, m.y], owned.includes(m.id), i);
    });
    // the root ganglion
    art += `<g fill="none" stroke="#2c1a10" stroke-width="1.4"><path d="M${ROOT[0] - 34} ${ROOT[1]}c6-22 62-22 68 0c-8 18-60 18-68 0z" fill="#8c2a20" fill-opacity=".8"/>
      <path d="M${ROOT[0] - 18} ${ROOT[1] + 11}q-20 22-60 30M${ROOT[0]} ${ROOT[1] + 13}v34M${ROOT[0] + 18} ${ROOT[1] + 11}q24 20 62 26"/></g>`;

    const info = el('aside', 'mem-info');
    const describe = (id) => {
      const m = MEMORY_BY_ID[id];
      if (!m) {
        info.replaceChildren(el('div', 'lbl', 'Plate IX'), el('h3', null, 'What the dead remember'),
          el('p', null, 'Essence outlives a run. Spend it here; what is remembered stays for every run that follows.'),
          el('p', 'dim', 'Regions, entrenched rivals, the First Hunger and every other milestone leave essence, even in a lost battle.'));
        return;
      }
      const can = canRemember(owned, meta.essence, id);
      const buy = btn('act mem-buy', () => { if (remember(id)) { ui.audio?.ui('boon'); draw(); } }, `Remember · ${m.cost} essence`);
      buy.disabled = !can.ok;
      info.replaceChildren(el('div', 'lbl', BRANCHES[m.branch]), el('h3', null, m.name), el('p', null, m.desc),
        owned.includes(id) ? el('p', 'mem-have', 'Remembered') : el('div', null, buy, can.ok ? '' : el('p', 'dim', can.reason)),
        m.needs.length ? el('p', 'dim', `Grows from ${m.needs.map((q) => MEMORY_BY_ID[q].name).join(', ')}.`) : '');
    };

    const knots = MEMORY.map((m) => {
      const have = owned.includes(m.id);
      const can = canRemember(owned, meta.essence, m.id).ok;
      const state = have ? 'have' : can ? 'can' : m.needs.every((q) => owned.includes(q)) ? 'near' : 'far';
      const b = btn(`knot ${state}${chosen === m.id ? ' on' : ''}`, () => {
        chosen = m.id;
        node.querySelectorAll('.knot').forEach((k) => k.classList.toggle('on', k === b));
        describe(m.id);
      }, el('span', 'cost num', have ? '✓' : m.cost), el('span', 'kname', m.name));
      b.dataset.mem = m.id;
      b.style.left = (m.x / W) * 100 + '%';
      b.style.top = (m.y / H) * 100 + '%';
      b.setAttribute('aria-label', `${m.name}, ${have ? 'remembered' : `${m.cost} essence`}`);
      return b;
    });
    describe(chosen);

    node.replaceChildren(
      el('div', 'page-head row',
        el('div', null, el('h1', null, 'Ancestral Memory'), el('p', 'num', `${meta.essence} essence unspent  ·  ${owned.length} of ${MEMORY.length} remembered`)),
        el('button', { class: 'act back', type: 'button', onclick: () => ui.show('title') }, 'Back', el('kbd', null, 'Esc'))),
      el('div', 'mem-wrap',
        el('div', 'mem-plate', el('div', { class: 'mem-art', html: `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${art}</svg>` }), knots),
        info));
  }

  draw();
  return node;
}
