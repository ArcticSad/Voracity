// Full-screen pages: title, strains, planet atlas, events, results, pause, settings, codex.
import { el, btn, text, fmtTime, cap } from './dom.js';
import { RULE } from './wither.js';
import { autoScale } from './ui.js';
import { QUICKENING } from '../sim/world.js';
import { SIGNATURE } from '../config/units.js';
import { BUILDINGS, UNITS, RES, RES_INFO, STRAINS, BIOMES, BOONS, PLAYER_STRAINS, resName, recipeOf } from './cfg.js';
import { glyph, resIcon, sigil } from './icons.js';
import { portraitNode, costNode, recipeNode } from './buildmenu.js';
import { loadRun, loadSettings, loadMeta, unlockedStrains } from '../meta/save.js';
import { runSummary } from '../meta/chronicle.js';
import { createPlanetScreen } from './planet.js';
import { memoryPage } from './memory.js';

const UNLOCK = { bloomkin: 'Win 2 regions to awaken', silence: 'Reach the fourth front, or win a run' };
/** how far each locked strain is, from the meta record */
const progressText = (id, meta) => ({
  bloomkin: `Win 2 regions, across any runs (${Math.min(2, meta.regions)}/2)`,
  silence: `Reach the fourth front in one run (best: front ${Math.min(6, meta.bestLayer + 1)}), or win a run`,
})[id];
const clock = (s) => fmtTime(s);
/** army sizes over the battle, drawn like a pen chart in the atlas */
export function chart(samples, mine, theirs) {
  const W = 540, H = 130, L = 30, B = 18, T = 8;
  const end = Math.max(1, samples[samples.length - 1]?.t || 1);
  const top = Math.max(10, ...samples.flatMap((p) => p.army));
  const x = (t) => L + (t / end) * (W - L - 6), y = (n) => H - B - (n / top) * (H - B - T);
  const line = (team) => samples.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.army[team]).toFixed(1)}`).join('');
  const lost = (team) => samples.filter((p, i) => i && p.organs[team] < samples[i - 1].organs[team])
    .map((p) => `<path d="M${x(p.t) - 3} ${H - B - 3 - team * 8}l6 -6m-6 0l6 6" stroke="${team ? theirs : mine}" stroke-width="1.8"/>`).join('');
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => `<path d="M${x(end * f)} ${H - B}v3" stroke="#2c1a10"/><text x="${x(end * f)}" y="${H - 4}" text-anchor="${f === 1 ? 'end' : 'middle'}">${clock(end * f)}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Army sizes over the battle" style="width:100%;font:10px Georgia,serif;fill:#5a3a24">
    <path d="M${L} ${T}V${H - B}H${W - 4}" fill="none" stroke="#2c1a10" stroke-width="1.2"/>${ticks}
    <text x="${L - 4}" y="${y(top) + 8}" text-anchor="end">${top}</text><text x="${L - 4}" y="${H - B}" text-anchor="end">0</text>
    <path d="${line(1)}" fill="none" stroke="${theirs}" stroke-width="1.8" stroke-dasharray="5 3" stroke-linejoin="round"/>
    <path d="${line(0)}" fill="none" stroke="${mine}" stroke-width="2.4" stroke-linejoin="round"/>${lost(0)}${lost(1)}</svg>`;
}

const page = (cls, ...kids) => el('div', 'screen ' + cls, ...kids);
const head = (title, sub) => el('div', 'page-head', el('h1', null, title), sub ? el('p', null, sub) : '');
const chips = (ids) => {
  const count = {};
  (ids || []).forEach((id) => (count[id] = (count[id] || 0) + 1));
  return el('div', 'chips', Object.entries(count).map(([id, n]) => {
    const b = BOONS[id] || { name: id };
    return el('span', { class: `chip fam-${b.family}`, title: b.desc || '' }, b.name + (n > 1 ? ` ×${n}` : ''));
  }));
};

export function createScreens(game, ui) {
  function title() {
    const saved = loadRun();
    const cont = saved && !saved.won;
    const meta = loadMeta();
    return page('title',
      el('div', { class: 'title-art', html: titleArt() }),
      el('div', 'title-col',
        el('h1', 'wordmark', 'VORACITY'),
        el('p', 'tagline', 'A planet of apex predators. Only one mind will keep it.'),
        el('nav', 'menu',
          btn('big primary', () => ui.show('strains'), 'New Run'),
          cont ? btn('big', () => game.continueRun(), 'Continue', el('small', null, `${STRAINS[saved.strain]?.name || ''} · front ${saved.layer + 1}`)) : '',
          btn('big mem', () => ui.show('memory'), 'Ancestral Memory', el('small', 'num', `${meta.essence} essence`)),
          btn('big', () => ui.show('codex', { back: 'title' }), 'Codex'),
          btn('big', () => ui.show('settings', { back: 'title' }), 'Settings')),
        record(meta)));
  }

  function record(meta) {
    const open = new Set(unlockedStrains(meta));
    return el('div', 'record num',
      el('p', null, el('b', null, `Essence ${meta.essence}`), '  ·  ', `Runs ${meta.runs}  ·  Planets devoured ${meta.wins}  ·  Regions taken ${meta.regions}`),
      el('p', 'dim', 'Essence outlives a run: 2 a region, 4 entrenched, 10 the First Hunger, and half your milestones.'),
      el('ul', 'unlocks', PLAYER_STRAINS.map((id) => el('li', open.has(id) ? 'open' : null,
        el('b', null, STRAINS[id].name), el('span', null, open.has(id) ? 'awake' : progressText(id, meta))))));
  }

  function strains() {
    const open = new Set(unlockedStrains());
    return page('strains',
      head('Choose your mind', 'Each strain grows the same bodies, and wants different things from them.'),
      el('div', 'cards', PLAYER_STRAINS.map((id) => {
        const s = STRAINS[id];
        const locked = !open.has(id);
        const c = btn('strain' + (locked ? ' locked' : ''), () => { if (!locked) game.startRun(id); },
          el('span', { class: 'art', html: strainArt(s, id) }),
          el('span', 'bname', s.name),
          el('span', 'family', s.title),
          el('span', 'bdesc', s.desc),
          el('span', 'sig', el('img', { class: 'portrait', src: game.portrait?.(SIGNATURE[id]) || '', alt: '' }), el('span', null, s.signature)),
          el('span', 'go', locked ? `${progressText(id, loadMeta()) || UNLOCK[id] || 'Dormant'}. Or remember it.` : 'Awaken'));
        c.style.setProperty('--strain', s.color);
        if (locked) c.setAttribute('aria-disabled', 'true');
        return c;
      })),
      btn('link back', () => ui.show('title'), 'Back'));
  }

  const planet = createPlanetScreen(game, ui, { page, chips, title });

  function event(data) {
    const node = data?.choices ? data : data?.node || game.run?.nodes.find((n) => n.id === game.run.pending);
    if (!node) return planet();
    const feast = node.type === 'feast';
    return page('event',
      el('article', 'plate',
        el('span', { class: 'art', html: glyph(feast ? 'feast' : 'event') }),
        el('div', 'lbl', `${node.name} · ${feast ? 'Feast' : node.type === 'reward' ? 'Spoils' : 'Mutation'}`),
        el('h1', null, node.event?.title || 'Something stirs'),
        el('p', 'story', node.event?.text || ''),
        el('div', 'choices', node.choices.map((c, i) => btn('choice', () => {
          game.audio?.ui('click');
          const out = game.resolveEvent(i);
          // one line each way: only two toasts fit, and a gain must never be pushed out by the losses
          const names = (ids) => ids.map((id) => BOONS[id]?.name || id).join(', ');
          if (out?.lost?.length) ui.toast(`Shed: ${names(out.lost)}`);
          if (out?.gained?.length) ui.toast(`Evolved: ${names(out.gained)}`);
        }, el('kbd', null, i + 1), el('span', null, c.text))))));
  }

  function result(data = {}) {
    const world = game.world;
    const me = game.local || 0;
    const won = data.won ?? world?.winner === me;
    const a = data.stats || world?.teams[me]?.stats || {};
    const b = data.rivalStats || world?.teams[1]?.stats || {};
    const sum = (x) => (x ? Array.from(x).reduce((s, v) => s + v, 0) : 0);
    const rows = [['Matter delivered', sum(a.delivered), sum(b.delivered)], ['Matter refined', sum(a.produced), sum(b.produced)],
      ['Creatures hatched', a.hatched, b.hatched], ['Kills', a.kills, b.kills], ['Creatures lost', a.unitsLost, b.unitsLost], ['Organs and veins lost', a.organsLost, b.organsLost], ['Organs and veins destroyed', a.organsKilled, b.organsKilled]];
    const mine = STRAINS[data.strain || game.run?.strain]?.color || '#a02a20';
    const rival = STRAINS[data.rival];
    const samples = data.samples || [];
    const peak = samples.reduce((m, p) => (p.army[0] > m.n ? { n: p.army[0], t: p.t } : m), { n: 0, t: 0 });
    const spared = data.reprieve;
    const gain = (data.essence || []).reduce((s, [, n]) => s + n, 0);
    return page('result ' + (won ? 'won' : 'lost'),
      el('article', 'plate wide',
        el('h1', null, won ? 'Their Heart is yours' : spared ? 'Something survives' : 'Your Heart is still'),
        el('p', 'story', won ? `${rival?.name || 'The rival mind'} goes quiet after ${clock(data.time ?? world?.time)}, and its flesh becomes yours.${data.withered ? ' Its Heart was the weaker, and withered.' : ''}` : `Your brood falls still after ${clock(data.time ?? world?.time)}. ${data.withered ? 'Your Heart was the weaker, and withered. ' : ''}Voracity feeds on what you were.`),
        spared ? el('p', 'story', `The memory holds: the run goes on${spared.lost ? `, but ${BOONS[spared.lost]?.name || spared.lost} is gone` : ''}. The region still stands. It will not happen twice.`) : '',
        samples.length > 1 ? el('figure', 'chart', el('div', { html: chart(samples, mine, '#3b2a1c') }),
          el('figcaption', null, el('span', { style: `color:${mine}` }, '— your army'), el('span', null, `- - ${rival?.name || 'rival'}`), el('span', null, '× an organ torn down'), peak.n ? el('span', null, `peak ${peak.n} at ${clock(peak.t)}`) : '')) : '',
        el('table', 'num',
          el('thead', null, el('tr', null, el('th', null, ''), el('th', null, 'You'), el('th', null, 'Rival'))),
          el('tbody', null, rows.map(([k, x, y]) => el('tr', null, el('th', { scope: 'row' }, k), el('td', null, Math.round(x || 0)), el('td', null, Math.round(y || 0)))))),
        el('div', null, el('div', 'lbl', 'Evolved in this battle'), data.gained?.length ? chips(data.gained) : el('span', 'dim', 'Nothing')),
        data.essence ? el('div', 'essence-gain num', el('span', 'lbl', 'Essence'), data.essence.map(([k, n]) => el('span', null, `+${n} ${k}`)),
          el('b', null, gain ? `${data.essenceTotal} in memory` : `none gained · ${data.essenceTotal} in memory`)) : '',
        btn('big primary', () => game.leaveResult(), 'Continue')));
  }

  function summaryTable(run) {
    const { rows, total } = runSummary(run);
    if (!rows.length) return '';
    const line = (name, r, cls) => el('tr', cls, el('th', { scope: 'row' }, name), [clock(r.time), r.hatched, r.kills, r.losses, r.organs].map((v) => el('td', null, v)));
    return el('table', 'num',
      el('thead', null, el('tr', null, ['Battle', 'Time', 'Hatched', 'Kills', 'Lost', 'Organs taken'].map((h) => el('th', null, h)))),
      el('tbody', null, rows.map((r) => line(r.name + (r.lost ? ' (fell)' : ''), r)), rows.length > 1 ? line('In all', total, 'total') : ''));
  }

  function runEnd(data = {}) {
    const run = data.run || game.run;
    const won = data.won ?? run?.won;
    return page('runend ' + (won ? 'won' : 'lost'),
      el('article', 'plate',
        el('h1', null, won ? 'Voracity is one mind' : 'The hunt goes on without you'),
        el('p', 'story', won ? 'The First Hunger is digested. Every root, rib and predator on the planet now breathes when you do.' : 'Another mind will climb over your bones. Grow again, differently.'),
        el('p', 'num', `${run?.history.length || 0} region${run?.history.length === 1 ? '' : 's'} taken · essence ${run?.essence || 0} gathered · ${loadMeta().essence} in all`),
        summaryTable(run),
        run?.boons.length ? el('div', null, el('div', 'lbl', 'Evolutions at the end'), chips(run.boons)) : '',
        el('div', 'boon-acts', btn('big primary', () => ui.show('title'), 'Return to the surface'), btn('big mem', () => ui.show('memory'), 'Ancestral Memory'))));
  }

  function pause() {
    let armed = false;
    const sur = btn('big danger', () => {
      if (!armed) { armed = true; text(label, 'Confirm surrender'); return; }
      ui.closePause(); game.surrender();
    }, el('span', null, 'Surrender'));
    const label = sur.firstChild;
    return page('pause',
      el('article', 'plate',
        el('h1', null, 'Stillness'),
        el('nav', 'menu',
          btn('big primary', () => ui.closePause(), 'Resume'),
          btn('big', () => ui.show('codex', { back: 'pause' }), 'Codex'),
          btn('big', () => ui.show('settings', { back: 'pause' }), 'Settings'),
          sur),
        el('div', 'keys', [
          ['Drag / click', 'select'], ['Right-click', 'move, attack, rally'], ['A', 'attack-move'], ['S / H', 'stop / hold'], ['Ctrl+1-9', 'bind group'], ['F2', 'whole army'],
          ['B', 'build'], ['V', 'draw veins'], ['R', 'rotate organ'], ['Del', 'demolish'], ['Arrows', 'pan'], ['Q / E', 'turn'], ['Space', 'last alert'], ['P', 'pause'],
        ].map(([k, d]) => el('div', null, el('kbd', null, k), el('span', null, d))))));
  }

  function settings(data = {}) {
    const s = { ...loadSettings(), ...(game.settings || {}) };
    const set = (k, v) => { s[k] = v; game.setSetting(k, v); ui.applySetting(k, v); };
    const slider = (k, label, min, max, step, fmt) => {
      const out = el('output', 'num', fmt(s[k]));
      const input = el('input', { type: 'range', min, max, step, id: 'set-' + k });
      input.value = s[k];
      input.addEventListener('input', () => { text(out, fmt(+input.value)); set(k, +input.value); });
      return el('div', 'row', el('label', { for: 'set-' + k }, label), input, out);
    };
    const check = (k, label) => {
      const input = el('input', { type: 'checkbox', id: 'set-' + k });
      input.checked = !!s[k];
      input.addEventListener('change', () => set(k, input.checked));
      return el('div', 'row', el('label', { for: 'set-' + k }, label), input, el('span'));
    };
    /** Auto follows the window; unticking it hands the slider over, starting where Auto stood */
    function uiSize() {
      const auto = el('input', { type: 'checkbox', id: 'set-uiAuto' });
      auto.checked = s.uiScale === 'auto';
      const shown = () => (s.uiScale === 'auto' ? autoScale() : s.uiScale);
      const out = el('output', 'num', pct(shown()));
      const input = el('input', { type: 'range', min: 0.8, max: 2.4, step: 0.05, id: 'set-uiScale' });
      input.value = shown();
      input.disabled = auto.checked;
      input.addEventListener('change', () => set('uiScale', +input.value));
      input.addEventListener('input', () => text(out, pct(+input.value)));
      auto.addEventListener('change', () => {
        set('uiScale', auto.checked ? 'auto' : +input.value);
        input.disabled = auto.checked;
        input.value = shown();
        text(out, pct(shown()));
      });
      return [el('div', 'row', el('label', { for: 'set-uiAuto' }, 'Fit interface to window'), auto, el('span')),
        el('div', 'row', el('label', { for: 'set-uiScale' }, 'Interface size'), input, out)];
    }
    const quality = el('select', { id: 'set-quality' }, ['low', 'medium', 'high'].map((q) => el('option', { value: q }, cap(q))));
    quality.value = s.quality;
    quality.addEventListener('change', () => set('quality', quality.value));
    const pct = (v) => Math.round(v * 100) + '%';
    return page('settings',
      el('article', 'plate',
        el('h1', null, 'Settings'),
        slider('master', 'Volume', 0, 1, 0.05, pct), slider('sfx', 'Creatures and war', 0, 1, 0.05, pct), slider('music', 'Music', 0, 1, 0.05, pct),
        el('div', 'row', el('label', { for: 'set-quality' }, 'Picture quality'), quality, el('span')),
        check('edgePan', 'Scroll at screen edge'), check('shake', 'Camera shake'),
        ...uiSize(),
        el('div', 'row', el('span', null, 'First-battle guidance'), btn('act', () => { ui.resetGuide(); ui.toast('Guidance will return next battle'); }, 'Show again'), el('span')),
        btn('big primary', () => ui.back(data.back), 'Done')));
  }

  let codexTab = 'Creatures';
  function codex(data = {}) {
    const body = el('div', 'codex-body');
    const entry = (art, name, sub, desc, ...extra) => el('article', 'entry', art, el('div', null, el('h3', null, name), sub ? el('div', 'lbl', sub) : '', el('p', null, desc), ...extra));
    const stat = (list) => el('div', 'stats num', list.filter((x) => x[1]).map(([k, v]) => el('span', null, `${k} ${v}`)));
    const heart = BUILDINGS.heart, port = BUILDINGS.ventricle;
    const notes = [
      ['Through living flesh', 'Your creatures slip through your own organs, though they prefer open ground. Carapace walls stop them.'],
      ['The first guard', 'Every Heart, yours and the rival\'s, starts with one free Spine Cluster facing the enemy.'],
      ['Ventricle', `Press B then K. It takes any matter into storage and lets Siphons draw beside it. It grows within ${port.heartRange} tiles of your Heart, ${port.max} at most.`],
      ['Plated organs', 'Plate blunts small bites. Bring Ravagers or Bombards to tear organs down.'],
      ['Hearts regrow', `A Heart left unhurt for ${heart.regen.after} seconds mends ${heart.regen.rate} health a second. Press the attack until it stops.`],
      ['The Quickening', `At ${fmtTime(QUICKENING.at[0][1])} in the first regions, and as late as ${fmtTime(QUICKENING.at.at(-1)[1])} in the deepest, Hearts stop mending, organs soften more with every minute and broods hatch ${Math.round((QUICKENING.hatchRate - 1) * 100)}% faster.`],
      ['The withering', `${QUICKENING.witherAfter / 60} minutes after the Quickening the weaker Heart loses ${QUICKENING.wither * 100}% of its health a second until it dies. ${RULE} A warning comes a minute before, and the mark by the clock names it.`],
    ];
    const pages = {
      'Field Notes': () => notes.map(([name, desc]) => entry(el('span', { class: 'portrait', html: glyph('event') }), name, '', desc)),
      Creatures: () => Object.entries(UNITS).map(([k, u]) => entry(portraitNode(game, k, u.name), u.name, u.strain ? `Signature of ${STRAINS[u.strain].name}` : u.cost && Object.keys(u.cost).length ? (u.fly ? 'Flying brood' : 'Brood') : 'Wild fauna', u.desc || '',
        stat([['hp', u.hp], ['damage', u.dmg], ['range', u.range], ['speed', u.speed], ['armour', u.armor], ['psyche', u.psyche]]), costNode(u.cost || {}))),
      Organs: () => Object.entries(BUILDINGS).map(([k, b]) => entry(portraitNode(game, k, b.name), b.name, b.cat, b.desc, recipeNode(b) || '', stat([['hp', b.hp]]), costNode(b.cost))),
      Matter: () => RES.map((id) => entry(el('span', { class: 'portrait big-ri', html: resIcon(id) }), resName(id), ['Raw', 'Raw', 'Refined', 'Apex'][RES_INFO[id].tier] || `Tier ${RES_INFO[id].tier}`, RES_INFO[id].desc || '')),
      Strains: () => Object.values(STRAINS).map((s) => entry(el('span', { class: 'portrait', html: sigil(s.name.replace(/^The /, ''), s.color) }), s.name, s.title, s.desc, s.signature ? el('p', 'dim', s.signature) : '')),
    };
    const tabs = Object.keys(pages).map((name) => btn('tab', () => render(name), name));
    function render(name) {
      codexTab = name;
      tabs.forEach((t) => t.classList.toggle('on', t.textContent === name));
      body.replaceChildren(...pages[name]().filter(Boolean));
      body.scrollTop = 0;
    }
    render(codexTab);
    return page('codex', el('div', 'page-head row', el('h1', null, 'Codex'), el('div', 'tabs', tabs), btn('act', () => ui.back(data.back), 'Close', el('kbd', null, 'Esc'))), body);
  }

  const memory = () => memoryPage({ show: (n) => ui.show(n), audio: game.audio });

  return { memory, title, strains, planet, event, feast: event, result, runEnd, victory: (d) => runEnd({ ...d, won: true }), defeat: (d) => runEnd({ ...d, won: false }), pause, settings, codex };
}

function strainArt(s, id) {
  let body = '';
  const n = { choir: 9, bloomkin: 13, silence: 5 }[id] || 8;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 - 1.57;
    const x = 60 + Math.cos(a) * 48, y = 60 + Math.sin(a) * 48;
    const cx = 60 + Math.cos(a + 0.6) * 34, cy = 60 + Math.sin(a + 0.6) * 34;
    body += `<path d="M60 60Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}" stroke="${s.color}" stroke-width="${id === 'silence' ? 2 : 4}" fill="none" stroke-linecap="round"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${id === 'bloomkin' ? 5 : 3.5}" fill="${s.accent}"/>`;
  }
  return `<svg viewBox="0 0 120 120" aria-hidden="true">${body}<circle cx="60" cy="60" r="20" fill="${s.flesh}" stroke="${s.accent}" stroke-width="1.5"/><path d="M49 60c4-7 18-7 22 0-4 7-18 7-22 0z" fill="#140a08" stroke="${s.accent}"/><ellipse cx="60" cy="60" rx="2" ry="5" fill="${s.accent}"/></svg>`;
}

// Great engraved ribcage, knotted heart and reaching veins behind the title.
function titleArt() {
  let a = '';
  const bone = (d, w, o) => `<path d="${d}" stroke="#d9c9a8" stroke-width="${w}" fill="none" stroke-linecap="round" opacity="${o}"/>`;
  for (let i = 0; i < 9; i++) {
    const y = 80 + i * 80, w = 390 - Math.abs(i - 3) * 30;
    for (const k of [1, -1]) {
      const d = `M${600 + k * 18} ${y}C${600 + k * w * .55} ${y - 50} ${600 + k * w} ${y + 10} ${600 + k * w * .86} ${y + 112}`;
      a += bone(d, 17 - i, .1) + bone(d, 2, .16);
    }
    a += `<path d="M578 ${y - 14}q22 -10 44 0l-6 30q-16 8 -32 0z" fill="#d9c9a8" opacity=".12"/>`;
  }
  for (let i = 0; i < 38; i++) {
    const t = i * 2.39996, len = 170 + ((i * 97) % 280);
    const x = 600 + Math.cos(t) * len, y = 420 + Math.sin(t) * len * .8;
    const d = `M600 420C${600 + Math.cos(t + .9) * len * .4} ${420 + Math.sin(t + .9) * len * .35} ${600 + Math.cos(t - .5) * len * .7} ${420 + Math.sin(t - .5) * len * .6} ${x} ${y}`;
    a += `<path d="${d}" stroke="#8a2a20" stroke-width="${1 + (i % 4)}" fill="none" stroke-linecap="round" opacity=".5"/><circle cx="${x}" cy="${y}" r="${2 + (i % 3)}" fill="#b5443a" opacity=".6"/>`;
  }
  const tube = (d, w) => `<path d="${d}" stroke="#2a0c09" stroke-width="${w + 6}" fill="none" stroke-linecap="round"/><path d="${d}" stroke="#6b231b" stroke-width="${w}" fill="none" stroke-linecap="round"/>`;
  a += tube('M588 350C570 290 540 280 520 250', 24) + tube('M614 350C618 280 668 290 690 252', 30) + tube('M648 372C704 350 712 392 742 396', 18);
  a += '<path d="M590 334C640 312 704 352 700 420C696 470 668 480 660 510C640 556 594 566 566 536C520 528 486 478 498 420C500 368 546 330 590 334Z" fill="#511a14" stroke="#2a0c09" stroke-width="7"/><path d="M590 334C640 312 704 352 700 420C696 470 668 480 660 510C640 556 594 566 566 536C520 528 486 478 498 420C500 368 546 330 590 334Z" fill="none" stroke="#b5443a" stroke-width="2"/>';
  a += '<path d="M596 340C574 392 626 420 592 470C576 494 592 520 584 540M590 400C556 408 548 440 514 444M598 452C632 456 640 488 668 488M604 372C644 382 650 414 690 418M546 370C556 398 530 412 532 434" stroke="#d97d5e" stroke-width="3" fill="none" stroke-linecap="round" opacity=".75"/>';
  for (let i = 0; i < 40; i++) a += `<path d="M${520 + ((i * 37) % 70)} ${470 + ((i * 23) % 60) - 20}q14 8 26 2" stroke="#1c0806" stroke-width="1.5" fill="none" opacity=".6"/>`;
  return `<svg viewBox="0 0 1200 840" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${a}</svg>`;
}
