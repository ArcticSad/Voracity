// Full-screen pages: title, strains, planet atlas, events, results, pause, settings, codex.
import { CHAMPIONS } from '../config/champions.js';
import { el, btn, text, fmtTime, cap } from './dom.js';
import { RULE } from './wither.js';
import { autoScale } from './ui.js';
import { QUICKENING } from '../sim/world.js';
import { VOW_BY_ID } from '../config/vows.js';
import { SIGNATURE } from '../config/units.js';
import { BUILDINGS, UNITS, RES, RES_INFO, STRAINS, BIOMES, BOONS, PLAYER_STRAINS, resName, recipeOf } from './cfg.js';
import { glyph, resIcon, sigil } from './icons.js';
import { portraitNode, costNode, recipeNode } from './buildmenu.js';
import { DEPTHS, MAX_DEPTH, deepest, depthEffects } from '../config/depths.js';
import { loadRun, loadSettings, loadMeta, unlockedStrains } from '../meta/save.js';
import { runSummary } from '../meta/chronicle.js';
import { createPlanetScreen } from './planet.js';
import { memoryPage } from './memory.js';
import { geneCard, codon, lineageRow, plateFor, lazyPlate, numbers, FAMILY, CODON } from './genecard.js';
import { genePlate, sceneArt, hashOf, GENE } from '../render/geneart.js';
import { PLASMIDS, PLASMID_BY_ID, VIAL_BY_ID } from '../config/plasmids.js';
import { FACES } from '../config/faces.js';
import { DEEDS, DEED_BY_ID } from '../config/deeds.js';
import { lineOf } from '../config/voices.js';
import { THROES } from '../sim/throes.js';
import { mended, spent, SPARE, TANGLE_PRIZES, TANGLE_SCRAP } from '../config/tangle.js';
import { TRAITS, TRAIT_AT, FAMILIES, CHIMERA_AT } from '../config/boons.js';
import { canChoose, dailyOf, costOf, openMarket, brood, strikePrice, sellPrice, echoOver, restockPrice, splicePrice, canSplice, SPLICES } from '../meta/run.js';

const UNLOCK = { bloomkin: 'Win 2 regions to awaken', silence: 'Reach the fourth front, or win a run', unwritten: 'Digest the First Hunger once', grafted: 'Kill a rival\'s champion, and win that battle' };
/** how far each locked strain is, from the meta record */
const progressText = (id, meta) => ({
  bloomkin: `Win 2 regions, across any runs (${Math.min(2, meta.regions)}/2)`,
  silence: `Reach the fourth front in one run (best: front ${Math.min(6, meta.bestLayer + 1)}), or win a run`,
  unwritten: 'Digest the First Hunger once', grafted: 'Kill a rival\'s champion, and win that battle',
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
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => `<path d="M${x(end * f)} ${H - B}v3" stroke="#a58a80"/><text x="${x(end * f)}" y="${H - 4}" text-anchor="${f === 1 ? 'end' : 'middle'}">${clock(end * f)}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Army sizes over the battle" style="width:100%;font:10px Georgia,serif;fill:#5a3a24">
    <path d="M${L} ${T}V${H - B}H${W - 4}" fill="none" stroke="#a58a80" stroke-width="1.2"/>${ticks}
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
        el('div', { class: 'title-strand', html: titleStrand() }),
        el('p', 'tagline', 'A planet of apex predators. Only one mind will keep it.'),
        el('nav', 'menu',
          btn('big primary', () => ui.show('strains'), 'New Run'),
          cont ? btn('big', () => game.continueRun(), 'Continue', el('small', null, `${STRAINS[saved.strain]?.name || ''} · front ${Math.min(6, (saved.front ?? saved.layer) + 1)}`)) : '',
          btn('big day', () => game.startDaily(), 'Today\'s Strand', el('small', null, todayLine(meta))),
          btn('big mem', () => ui.show('memory'), 'Ancestral Memory', el('small', 'num', `${meta.essence} essence`)),
          btn('big', () => ui.show('deeds'), 'Deeds', el('small', 'num', `${meta.deeds.length} of ${DEEDS.length}`)),
          btn('big', () => ui.show('codex', { back: 'title' }), 'Codex'),
          btn('big', () => ui.show('settings', { back: 'title' }), 'Settings')),
        record(meta)));
  }

  function todayLine(meta) {
    const d = dailyOf(), mine = meta.daily?.day === d.day ? meta.daily : null;
    return `${STRAINS[d.strain].name}${mine ? mine.won ? ' · devoured' : ` · reached front ${Math.min(6, mine.best + 1)}` : ''}`;
  }

  function deeds() {
    const done = new Set(loadMeta().deeds), list = [...DEEDS].sort((a, b) => done.has(b.id) - done.has(a.id));
    return page('codex deeds', el('div', 'page-head row', el('div', null, el('h1', null, 'Deeds'), el('p', null, `${done.size} of ${DEEDS.length} done · ${DEEDS.reduce((s, d) => s + (done.has(d.id) ? d.essence : 0), 0)} essence earned. Each pays once.`)), btn('act', () => ui.show('title'), 'Back', el('kbd', null, 'Esc'))),
      el('div', 'codex-body', list.map((d) => {
        const has = done.has(d.id), n = el('article', `entry of-gene deed${has ? ' done' : ''}`, lazyPlate('deed', d.id), el('div', null, el('h3', null, d.name), el('div', 'lbl', has ? 'Remembered' : `${d.essence} essence`), el('p', null, d.desc)));
        n.style.setProperty('--gene', GENE[d.family][0]);
        return n;
      })));
  }

  function record(meta) {
    const open = new Set(unlockedStrains(meta));
    return el('div', 'record num',
      el('p', null, el('b', null, `Essence ${meta.essence}`), '  ·  ', `Runs ${meta.runs}  ·  Planets devoured ${meta.wins}  ·  Regions taken ${meta.regions}`),
      el('p', 'dim', 'Essence outlives a run. It wakes genes in Ancestral Memory.'),
      el('ul', 'unlocks', PLAYER_STRAINS.map((id) => el('li', open.has(id) ? 'open' : null,
        el('b', null, STRAINS[id].name), el('span', null, open.has(id) ? 'awake' : progressText(id, meta))))));
  }

  let depth = null; // the last one chosen, while the page lives
  function depthPicker() {
    const max = deepest(loadMeta());
    if (!max) return '';
    depth = Math.min(depth ?? 0, max);
    const name = el('b'), rules = el('ol'), box = el('div', { class: 'depths', role: 'radiogroup', 'aria-label': 'Depth' });
    const pips = Array.from({ length: MAX_DEPTH + 1 }, (_, d) => {
      const b = btn('pip', () => { if (d <= max) { depth = d; draw(); game.audio?.ui('click'); } }, d);
      b.setAttribute('role', 'radio'); b.title = d > max ? `Win at depth ${d - 1} to open` : d ? DEPTHS[d - 1].name : 'The surface';
      if (d > max) b.setAttribute('aria-disabled', 'true');
      return b;
    });
    const draw = () => {
      pips.forEach((b, d) => { b.classList.toggle('on', d === depth); b.classList.toggle('in', d <= depth); b.setAttribute('aria-checked', d === depth); });
      text(name, depth ? `Depth ${depth}: ${DEPTHS[depth - 1].name}` : 'The surface');
      rules.replaceChildren(...(depth ? DEPTHS.slice(0, depth).map((x) => el('li', null, x.desc)) : [el('li', null, 'The planet as you first met it.')]), depth ? el('li', 'good', `+${depthEffects(depth).essence} essence for every battle won.`) : '');
    };
    draw();
    box.append(el('div', 'dhead', el('span', 'lbl', 'Depth'), el('div', 'pips-row', pips), name), rules);
    return box;
  }

  function strains() {
    const open = new Set(unlockedStrains());
    return page('strains',
      head('Choose your genome', 'Each strain grows the same bodies, and wants different things from them.'),
      el('div', 'cards', PLAYER_STRAINS.map((id) => {
        const s = STRAINS[id];
        const locked = !open.has(id);
        let art = '';
        try { art = genePlate({ subject: SIGNATURE[id], color: s.color, accent: s.accent, seed: hashOf(id), form: 'column', behind: 'heart', w: 640, h: 600, zoom: 0.92 }); } catch (e) { console.warn('[strain art]', e.message); }
        const genes = strainGenes(s);
        const c = btn('strain' + (locked ? ' locked' : ''), () => { if (!locked) game.startRun(id, depth ?? 0); },
          el('span', 'gart', el('img', { src: art, alt: '', draggable: 'false' })),
          el('span', 'sbody',
            el('span', 'bname', s.name),
            el('span', 'family', s.title),
            el('span', 'bdesc', s.desc),
            el('span', 'genome', genes.map(([k, v, up]) => el('span', up ? 'up' : 'down', el('i'), k, el('b', 'num', v)))),
            el('span', 'sig', el('b', null, s.signature.split(':')[0] + ':'), s.signature.split(':').slice(1).join(':')),
            el('span', 'go', locked ? `${progressText(id, loadMeta()) || UNLOCK[id] || 'Dormant'}.${id === 'grafted' ? '' : ' Or remember it.'}` : 'Awaken')));
        c.style.setProperty('--strain', s.color);
        c.style.setProperty('--strain-hi', s.accent);
        if (locked) c.setAttribute('aria-disabled', 'true');
        return c;
      })),
      depthPicker(),
      btn('link back', () => ui.show('title'), 'Back'));
  }

  const planet = createPlanetScreen(game, ui, { page, chips, title, extras: { codon, lineageRow, plateFor } });

  /** where the run goes next: a waiting reward, an evolution to alter, or the planet */
  const onward = () => ui.show(...game.nextPage());
  const purse = (run) => el('div', 'purse', codon(run.codons ?? 0), el('span', 'num dim', `${run.vials?.length || 0}/3 vials`));
  const art = (name, seed) => { try { return sceneArt(name || 'helix', seed); } catch (e) { console.warn('[scene art]', e.message); return ''; } };
  const KIND = { feast: 'Feast', mutation: 'Mutation', rest: 'Dormancy', vault: 'Vault', vow: 'A vow' };

  function event(data) {
    const run = game.run;
    const node = data?.choices ? data : data?.node || run?.nodes.find((n) => n.id === run.pending);
    if (!node) return planet();
    const choose = (i) => {
      game.audio?.ui('click');
      const out = game.resolveEvent(i);
      if (!out) return;
      // one line each way: only two toasts fit, and a gain must never be pushed out by the losses
      const names = (ids) => ids.map((id) => BOONS[id]?.name || id).join(', ');
      if (out.lost?.length) ui.toast(`Shed: ${names(out.lost)}`);
      const got = [out.gained?.length ? `Evolved: ${names(out.gained)}` : '', ...(out.notes || [])].filter(Boolean).join('  ·  ');
      if (got) ui.toast(got);
    };
    // gifts that can be shown are shown as cards; everything else is a line to choose
    const cards = node.choices.every((c) => c.effect.boon || c.effect.plasmid);
    const row = (c, i) => {
      const can = canChoose(run, c);
      const b = btn('choice' + (can.ok ? '' : ' cannot'), () => { if (can.ok) choose(i); }, el('kbd', null, i + 1),
        c.effect.plasmid || c.effect.boon ? el('img', { class: 'thumb', src: plateFor(c.effect.plasmid ? 'plasmid' : 'boon', c.effect.plasmid || c.effect.boon), alt: '' }) : '',
        el('span', null, c.text, c.effect.tale ? el('em', 'returns', 'This will come back to you') : ''), c.cost ? codon(can.price) : '', can.ok ? '' : el('small', null, can.reason));
      if (!can.ok) b.setAttribute('aria-disabled', 'true');
      return b;
    };
    return page('event',
      el('article', 'scene' + (cards ? ' brief' : ''),
        el('img', { class: 'vista', src: art(node.event?.art, hashOf(node.id + node.event?.id)), alt: '', draggable: 'false' }),
        el('div', 'scene-body',
          el('div', 'lbl', `${node.name} · ${node.label || KIND[node.type] || 'Mutation'}`),
          el('h1', null, node.event?.title || 'Something stirs'),
          el('p', 'story', node.event?.text || ''),
          cards ? '' : el('div', 'choices', node.choices.map(row)),
          purse(run))),
      cards ? el('div', 'cards genes', node.choices.map((c, i) => geneCard(c.effect.boon ? 'boon' : 'plasmid', c.effect.boon || c.effect.plasmid, { owned: run.boons, onclick: () => choose(i), no: i + 1 }))) : '');
  }

  // ---------- the Gene Market ----------
  const STALL_LINES = [
    'Everything here was once part of someone. The stallkeeper has no mouth, and will not lower the price.',
    'The stallkeeper has laid its wares out by how loudly they were screaming.',
    'A sign in four letters reads: no refunds, no returns, no resurrections.',
    'The stallkeeper is wearing something that was for sale the last time you came.',
    'It weighs each Codon in its palm, and hums the letters back to you.',
    'Somebody has haggled here before. They are on the second shelf.',
  ];
  function market(data) {
    const node = data?.node || data;
    const root = page('market');
    const draw = () => {
      const run = game.run, stock = openMarket(run, node);
      const shelf = (kind, title, sub) => el('section', 'shelf s-' + kind, el('div', 'shelf-head', el('h2', null, title), el('span', 'dim', sub)),
        el('div', 'genes', stock.map((item, i) => {
          const parcel = item.kind === 'wrapped';
          if (item.kind !== kind && !(parcel && kind === 'boon')) return '';
          const seen = parcel && item.sold ? item.inside : item;
          const price = costOf(run, item.base), short = run.codons < price;
          const c = geneCard(seen.kind, seen.id, {
            owned: item.sold && seen.kind === 'boon' ? run.boons.filter((x, k) => k !== run.boons.lastIndexOf(seen.id)) : run.boons, small: true, disabled: short || item.sold,
            foot: el('span', 'price' + (short ? ' short' : ''), item.sold ? parcel ? 'Unwrapped' : 'Taken' : codon(price), item.deal && !item.sold ? el('em', null, 'Half price') : ''),
            onclick: () => {
              const out = game.shop('buy', node, i);
              if (!out.ok) { ui.toast(out.reason); return; }
              game.audio?.ui('boon');
              if (out.back) ui.toast('You had one already. The stallkeeper takes it back.');
              draw();
            },
          });
          if (parcel && item.sold) c.classList.add('unwrapped');
          else if (item.sold) c.classList.add('sold');
          return c;
        })));
      const mine = run.plasmids.length ? el('section', 'shelf s-sell', el('div', 'shelf-head', el('h2', null, 'Yours, to sell'), el('span', 'dim', 'A stall never pays what it asks')),
        el('div', 'sold-list', run.plasmids.map((id) => {
          const b = btn('sell', () => { const out = game.shop('sell', node, id); if (!out.ok) { ui.toast(out.reason); return; } game.audio?.ui('click'); ui.toast(`${PLASMID_BY_ID[id].name} sold for ${out.price} Codons`); draw(); }, PLASMID_BY_ID[id].name, codon(sellPrice(id, run)));
          b.title = PLASMID_BY_ID[id].desc;
          return b;
        }))) : '';
      const again = restockPrice(run, node);
      const fresh = btn('act', () => { if (game.shop('restock', node)) { game.audio?.ui('click'); draw(); } else ui.toast('Not enough Codons'); }, 'Restock ', again ? codon(again) : 'free');
      const cut = splicePrice(run, { cuts: 1 + (node.cuts ?? 0) });
      const excise = btn('act', () => (run.boons.length ? pool({ node, op: 'excise', market: true }) : ui.toast('Nothing to cut')), 'Excise an evolution ', codon(cut));
      const keep = root.scrollTop;
      root.replaceChildren(
        el('header', 'stall', el('img', { class: 'vista', src: art('market', 3), alt: '' }),
          el('div', null, el('div', 'lbl', node.name), el('h1', null, 'The Gene Market'), el('p', 'story', STALL_LINES[(node.seed ?? 0) % STALL_LINES.length]),
            el('div', 'stall-row', el('span', 'big-purse', codon(run.codons)), fresh, excise, btn('act primary', () => { game.shop('leave', node); onward(); }, 'Move on')))),
        el('div', 'shelves', shelf('boon', 'Evolutions', 'Yours for the run'), shelf('plasmid', 'Plasmids', 'Rings of borrowed code, carried for the run'), shelf('vial', 'Vials', `Spent on the next battle · ${run.vials.length} of 3 carried`), mine));
      root.scrollTop = keep;
    };
    const pool = (d) => ui.show('splice', { ...d, back: () => ui.show('market', node) });
    draw();
    return root;
  }

  // ---------- a gene in the wrong order ----------
  function echoes(data) {
    const node = data?.node || data, e = node.echo, root = page('echoes');
    const thing = (c) => (c.kind === 'boon' ? BOONS[c.id] : c.kind === 'plasmid' ? PLASMID_BY_ID[c.id] : c.kind === 'vial' ? VIAL_BY_ID[c.id] : { name: `${c.n} Codons`, desc: 'Loose letters.' });
    const hue = (c) => (c.kind === 'boon' ? GENE[BOONS[c.id].family][0] : c.kind === 'plasmid' ? '#e8c37a' : c.kind === 'vial' ? '#7fd8e8' : '#f0c04a');
    const open = new Set(e.first == null ? [] : [e.first]);
    let busy = false;
    const say = el('p', 'turns'), note = el('p', 'said'), hall = el('div', { class: 'hall', role: 'group', 'aria-label': 'Twelve cells' });
    const cells = e.cells.map((c, i) => {
      const t = thing(c), b = btn('cell', () => ask(i),
        el('span', 'flip', el('span', 'back', el('i')), el('span', 'face', c.kind === 'codons' ? el('span', { class: 'coins', html: CODON }) : lazyPlate(c.kind, c.id), el('b', null, t.name))));
      b.style.setProperty('--gene', hue(c)); b.style.setProperty('--d', `${-(i * 0.37)}s`);
      return b;
    });
    hall.append(...cells);
    function draw() {
      const over = echoOver(e);
      cells.forEach((b, i) => {
        const c = e.cells[i], up = c.found || open.has(i) || over;
        b.classList.toggle('up', up); b.classList.toggle('found', !!c.found); b.classList.toggle('late', over && !c.found);
        b.setAttribute('aria-label', up ? `Cell ${i + 1}: ${thing(c).name}${c.found ? ', yours' : ''}` : `Cell ${i + 1}, closed`);
        b.disabled = over || !!c.found;
        b.title = up ? thing(c).desc : '';
      });
      const got = e.cells.filter((c) => c.found).length / 2;
      say.textContent = over ? (got === 6 ? 'You have heard all of it.' : got ? `The hall goes quiet. ${got} of its six voices ${got === 1 ? 'is' : 'are'} yours.` : 'The hall goes quiet, and keeps what it knows.') : `${e.tries} ${e.tries === 1 ? 'try' : 'tries'} left${got ? ` · ${got} yours` : ''}`;
    }
    function ask(i) {
      if (busy || open.has(i)) return;
      const out = game.echo(node, i);
      if (!out) return;
      open.add(i);
      game.audio?.ui(out.match ? 'boon' : 'click');
      if (out.match) { const t = thing(e.cells[i]); note.textContent = `${t.name}: ${out.gained[0] && out.gained[0] !== e.cells[i].id ? BOONS[out.gained[0]].name : out.notes[0] ?? t.desc}`; open.clear(); }
      else note.textContent = thing(e.cells[i]).name + (out.heard ? ' …' : ' does not answer it.');
      if (!out.miss) return draw();
      // let both be seen before they close
      busy = true;
      const over = echoOver(e);
      cells[i].classList.add('up');
      setTimeout(() => { busy = false; open.clear(); draw(); }, over ? 600 : 1150);
    }
    root.append(el('article', 'scene echoing', el('div', 'scene-body', el('div', 'lbl', `${node.name} · Echoing hall`), el('h1', null, 'The Hall of Echoes'),
      el('p', 'story', 'Everything here was said twice. Open two cells; if they say the same thing, it was always yours.'), hall,
      el('div', 'echo-foot', el('div', null, say, note), btn('act primary', () => { game.echo(node); ui.show(...game.nextPage()); }, 'Leave the hall')))));
    draw();
    return root;
  }

  // ---------- the Crossing Bed: a Punnett square for two evolutions ----------
  function bed(data) {
    const node = data?.node || data, root = page('bed');
    let pair = [], born = null, last = null;
    const PART = { both: 'Something of both', plain: 'Two plain ones' };
    const tint = (n, id) => { n.style.setProperty('--gene', GENE[BOONS[id].family][0]); return n; };
    const draw = () => {
      const run = game.run, four = born ? last : pair.length === 2 ? brood(run, node, ...pair) : null, struck = node.bed?.struck, done = node.bed?.child != null, price = strikePrice(run);
      const parent = (k) => { const id = (born?.lost ?? pair)[k]; return id ? tint(el('div', 'parent', lazyPlate('boon', id), el('b', null, BOONS[id].name)), id) : el('div', 'parent empty', el('b', null, k ? 'A second parent' : 'A first parent')); };
      const cell = (i) => {
        const c = four?.[i];
        if (!c) return el('div', 'child empty', el('span', 'dim', '?'));
        const out = struck === i, can = !born && struck == null && run.codons >= price;
        return tint(el('div', 'child' + (out ? ' struck' : '') + (born ? born.child === i ? ' born' : ' unborn' : ''),
          el('small', null, c.after ? `Takes after ${BOONS[c.after].name}` : PART[c.kind], out ? '' : el('em', 'num', born ? '' : struck == null ? ' 1 in 4' : ' 1 in 3')),
          ...c.ids.map((id) => el('div', 'heir', lazyPlate('boon', id), el('div', null, el('b', null, BOONS[id].name), el('p', null, BOONS[id].desc)))),
          born || out || struck != null ? '' : (() => { const b = btn('act strike', () => { if (game.bed('strike', node, i)) { game.audio?.ui('click'); draw(); } else ui.toast('Not enough Codons'); }, 'Rule it out ', codon(price)); b.disabled = !can; return b; })()), c.ids[0] ?? pair[0]);
      };
      const ids = [...new Set(run.boons)].sort((a, b) => FAMILIES.indexOf(BOONS[a].family) - FAMILIES.indexOf(BOONS[b].family));
      const go = btn('act primary', () => {
        if (done) { game.bed('leave', node); onward(); return; }
        last = brood(game.run, node, ...pair);
        born = game.bed('cross', node, ...pair);
        if (!born) return;
        game.audio?.ui('boon');
        draw();
      }, done ? 'Move on' : 'Lay them down together');
      go.disabled = !done && pair.length < 2;
      const keep = root.scrollTop;
      root.replaceChildren(el('article', 'scene bedding', el('div', 'scene-body', el('div', 'lbl', `${node.name} · Crossing bed`), el('h1', null, 'The Crossing Bed'),
        el('p', 'story', born ? 'One of them gets up. It has your eyes, all of them.' : 'Two of your evolutions go into the ground, and neither comes back. One of these four does.'),
        el('div', 'square', el('div', 'corner', codon(run.codons)), parent(0), parent(1), cell(0), cell(1), cell(2), cell(3)),
        done ? '' : el('div', 'mates', ids.length > 1 ? ids.map((id) => {
          const b = tint(btn('mate' + (pair.includes(id) ? ' on' : ''), () => { pair = pair.includes(id) ? pair.filter((x) => x !== id) : [...pair, id].slice(-2); game.audio?.ui('click'); draw(); }, BOONS[id].name), id);
          b.title = BOONS[id].desc; b.setAttribute('aria-pressed', pair.includes(id));
          return b;
        }) : el('p', 'dim', 'It takes two, and you do not carry two.')),
        el('div', 'echo-foot', el('p', 'turns', born ? `${born.gained.map((id) => BOONS[id].name).join(' and ')} ${born.gained.length > 1 ? 'are' : 'is'} yours.` : pair.length < 2 ? 'Choose two parents.' : 'Both parents will be spent.'),
          el('div', 'stall-row', done ? '' : btn('act', () => { game.bed('leave', node); onward(); }, 'Leave them be'), go)))));
      root.scrollTop = keep;
    };
    draw();
    return root;
  }

  function tangle(data) {
    const node = data?.node || data, root = page('tangle'), n = node.tangle.order.length;
    const HUES = ['#ff4a30', '#ff8a2a', '#f2c230', '#9bd62c', '#2fd6a0', '#38b6e8', '#6d7dff', '#d560ff'];
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let first = null;
    const strip = el('div', { class: 'strip', role: 'group', 'aria-label': 'The strand' }), joins = Array.from({ length: n - 1 }, (_, i) => { const x = el('i', 'join'); x.style.left = `${(i + 1) * 100 / n}%`; return x; });
    const segs = Array.from({ length: n }, (_, g) => {
      const b = btn('seg', () => pickSeg(g), el('span', { class: 'coil', html: segment(HUES[g], g) }), el('b', null, ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][g]));
      b.style.width = `${100 / n}%`;
      b.style.setProperty('--gene', HUES[g]);
      b.addEventListener('pointerenter', () => span(g));
      b.addEventListener('focus', () => span(g));
      return b;
    });
    strip.append(...segs, ...joins);
    strip.addEventListener('pointerleave', () => span(null));
    const place = (g) => node.tangle.order.indexOf(g);
    /** light the stretch that would turn */
    function span(g) {
      const a = first == null ? null : place(first), b = g == null ? a : place(g);
      segs.forEach((s, k) => { const p = place(k); s.classList.toggle('held', a != null && p >= Math.min(a, b) && p <= Math.max(a, b)); });
    }
    function pickSeg(g) {
      if (spent(node.tangle)) return;
      if (first == null || first === g) { first = first === g ? null : g; game.audio?.ui('click'); span(g); return; }
      const from = segs.map((_, k) => place(k));
      if (!game.tangle(node, place(first), place(g))) return;
      first = null;
      segs.forEach((s, k) => {
        const to = place(k), d = to - from[k];
        if (!d || still) return;
        s.animate([{ transform: `translateX(${from[k] * 100}%)` }, { transform: `translate(${(from[k] + d / 2) * 100}%, ${-Math.sign(d) * Math.abs(d) * 17}px) scale(${d > 0 ? 1.08 : 0.92})`, zIndex: d > 0 ? 3 : 1 }, { transform: `translateX(${to * 100}%)` }], { duration: 420, easing: 'ease-in-out' });
      });
      game.audio?.ui(mended(node.tangle.order) ? 'boon' : 'click');
      draw();
    }
    const foot = el('div', 'tangle-foot');
    function draw() {
      const t = node.tangle, done = mended(t.order), over = spent(t), left = t.par + SPARE - t.turns;
      segs.forEach((s, k) => { s.style.transform = `translateX(${place(k) * 100}%)`; s.disabled = over; s.classList.remove('held'); s.setAttribute('aria-label', `Segment ${k + 1}, in place ${place(k) + 1}`); });
      joins.forEach((x, i) => x.classList.toggle('on', Math.abs(t.order[i] - t.order[i + 1]) === 1));
      strip.classList.toggle('whole', done);
      const now = done ? t.turns - t.par : Math.max(0, t.turns + 1 - t.par);
      foot.replaceChildren(
        el('p', 'turns', done ? (t.turns <= t.par ? 'Mended, and not a turn wasted.' : 'Mended.') : over ? 'It will not turn again. Some of it can still be read.' : `${left} turn${left === 1 ? '' : 's'} left. It can be mended in ${t.par}.`),
        el('ol', 'prizes', TANGLE_PRIZES.map((p, i) => el('li', { class: (done ? i === Math.max(0, now) : !over && i >= now) ? (i === Math.max(0, now) ? 'now' : '') : 'gone' }, el('span', 'num', i ? `${t.par + i} turns` : `${t.par} turns or fewer`), p.text)),
          el('li', { class: over && !done ? 'now' : done ? 'gone' : '' }, el('span', null, 'Left tangled'), TANGLE_SCRAP.text)),
        btn('act primary', () => { const out = game.tangle(node); if (!out) return; const got = [out.gained.length ? `Evolved: ${out.gained.map((id) => BOONS[id].name).join(', ')}` : '', ...out.notes].filter(Boolean).join('  ·  '); if (got) ui.toast(got); onward(); }, done ? 'Read it' : over ? 'Gather the letters' : 'Leave it tangled'));
    }
    root.append(
      el('article', 'scene tangled', el('img', { class: 'vista', src: art('helix', hashOf(node.id)), alt: '', draggable: 'false' }),
        el('div', 'scene-body', el('div', 'lbl', `${node.name} · Tangled strand`), el('h1', null, 'The Tangled Strand'),
          el('p', 'story', 'A gene, put back in the wrong order. Choose two segments: everything from one to the other turns around. Set them in order, I to ' + ['VI', 'VII', 'VIII'][n - 6] + '.'),
          strip, foot)));
    draw();
    return root;
  }

  // ---------- altering evolutions: the splicing pool, the market's knife, and events that ask ----------
  function splice(data = {}) {
    const run = game.run, node = data.node, once = !!run.splice && !node;
    let op = data.op || run.splice?.op || 'excise';
    const root = page('splice');
    const draw = () => {
      const ids = [...new Set(run.boons)].sort((a, b) => FAMILIES.indexOf(BOONS[a]?.family) - FAMILIES.indexOf(BOONS[b]?.family));
      const price = once ? 0 : splicePrice(run, data.market ? { cuts: 1 + (node.cuts ?? 0) } : node);
      const ops = once || data.market ? [op] : ['excise', 'copy', 'transmute'];
      const leave = () => {
        if (once) { game.shop('unsplice'); onward(); } else if (data.market) data.back(); else { game.shop('leave', node); onward(); }
      };
      root.replaceChildren(
        el('header', 'stall', el('img', { class: 'vista', src: art('splice', 5), alt: '' }),
          el('div', null, el('div', 'lbl', node?.name || 'An alteration'), el('h1', null, once || data.market ? SPLICES[op].name : 'The Splicing Pool'),
            el('p', 'story', once || data.market ? SPLICES[op].desc : 'Lie in it long enough and the strand comes loose in your hands. The first cut is free.'),
            el('div', 'stall-row', el('span', 'big-purse', codon(run.codons)),
              ops.length > 1 ? el('div', 'tabs', ops.map((o) => { const b = btn('tab' + (o === op ? ' on' : ''), () => { op = o; draw(); }, SPLICES[o].name); b.title = SPLICES[o].desc; return b; })) : '',
              el('span', 'dim', ops.length > 1 ? SPLICES[op].desc : '', price ? el('span', null, '  This one costs ', codon(price)) : ''),
              btn('act primary', leave, once ? 'Leave it be' : data.market ? 'Back to the market' : 'Move on')))),
        ids.length ? el('div', 'genes pool', ids.map((id) => geneCard('boon', id, {
          owned: run.boons.filter((x, i) => run.boons.indexOf(id) !== i), small: true, disabled: !canSplice(run, op, id) || run.codons < price,
          onclick: () => {
            const out = game.shop('splice', node, { op, id, once, market: data.market });
            if (!out) { ui.toast(run.codons < price ? 'Not enough Codons' : 'That one cannot be changed this way'); return; }
            game.audio?.ui('boon');
            const names = (list) => list.map((x) => BOONS[x].name).join(', ');
            ui.toast([out.lost.length ? `Cut: ${names(out.lost)}` : '', out.gained.length ? `Grown: ${names(out.gained)}` : ''].filter(Boolean).join('  ·  '));
            if (once) onward(); else if (data.market) data.back(); else draw();
          },
        }))) : el('p', 'story', 'You carry no evolutions yet. The pool lies still.'));
    };
    draw();
    return root;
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
    const mine = STRAINS[data.strain || game.run?.strain]?.accent || '#ff9a80';
    const rival = STRAINS[data.rival];
    const samples = data.samples || [];
    const peak = samples.reduce((m, p) => (p.army[0] > m.n ? { n: p.army[0], t: p.t } : m), { n: 0, t: 0 });
    const spared = data.reprieve;
    const gain = (data.essence || []).reduce((s, [, n]) => s + n, 0);
    return page('result ' + (won ? 'won' : 'lost'),
      el('article', 'plate wide',
        el('img', { class: 'plate-strand', src: art(won ? 'egg' : 'bones', won ? 11 : 4), alt: '' }),
        el('h1', null, won ? 'Their Heart is yours' : spared ? 'Something survives' : 'Your Heart is still'),
        el('p', 'story', won ? `${rival?.name || 'The rival mind'} goes quiet after ${clock(data.time ?? world?.time)}, and its code becomes yours.${data.withered ? ' Its Heart was the weaker, and withered.' : data.heard ? ' The ground had chosen you.' : ''}` : `Your brood falls still after ${clock(data.time ?? world?.time)}. ${data.withered ? 'Your Heart was the weaker, and withered. ' : data.heard ? 'The ground had chosen the rival. ' : ''}Voracity feeds on what you were.`),
        lineOf(data.rival, won ? 'dead' : 'won', data.seed ?? 0) ? el('p', { class: 'last-word', style: `color:${rival?.accent}` }, `“${lineOf(data.rival, won ? 'dead' : 'won', data.seed ?? 0)}”`) : '',
        spared ? el('p', 'story', `${spared.spore ? 'The Undying Spore opens' : 'The memory holds'}: the run goes on${spared.lost ? `, but ${BOONS[spared.lost]?.name || spared.lost} is gone` : ''}. The region still stands.`) : '',
        (data.deeds ?? []).map((id) => { const d = DEED_BY_ID[id], n = el('div', 'deed-done', lazyPlate('deed', id), el('div', null, el('div', 'lbl', 'A deed, for the first time'), el('b', null, d.name), el('span', 'dim', d.desc)), el('span', 'num', `+${d.essence} essence`)); n.style.setProperty('--gene', GENE[d.family][0]); return n; }),
        samples.length > 1 ? el('figure', 'chart', el('div', { html: chart(samples, mine, '#e8d2b8') }),
          el('figcaption', null, el('span', { style: `color:${mine}` }, '— your army'), el('span', null, `- - ${rival?.name || 'rival'}`), el('span', null, '× an organ torn down'), peak.n ? el('span', null, `peak ${peak.n} at ${clock(peak.t)}`) : '')) : '',
        el('table', 'num',
          el('thead', null, el('tr', null, el('th', null, ''), el('th', null, 'You'), el('th', null, 'Rival'))),
          el('tbody', null, rows.map(([k, x, y]) => el('tr', null, el('th', { scope: 'row' }, k), el('td', null, Math.round(x || 0)), el('td', null, Math.round(y || 0)))))),
        el('div', null, el('div', 'lbl', 'Evolved in this battle'), data.gained?.length ? chips(data.gained) : el('span', 'dim', 'Nothing')),
        data.sworn ? el('div', `sworn ${data.sworn.kept ? 'kept' : 'broken'}`, el('b', null, VOW_BY_ID[data.sworn.id].name), el('span', null, data.sworn.kept ? `Kept. ${[...data.sworn.gained.map((id) => BOONS[id]?.name ?? id), ...data.sworn.notes].join(' · ') || 'Paid'}` : `Broken: ${VOW_BY_ID[data.sworn.id].say.toLowerCase()}. ${data.sworn.cost ? `${data.sworn.cost} Codons lost.` : 'The knot holds: nothing lost.'}`)) : '',
        data.codons ? el('div', 'essence-gain num', el('span', 'lbl', 'Codons'), codon(`+${data.codons}`), el('b', null, `${data.codonsTotal} in hand`)) : '',
        data.essence ? el('div', 'essence-gain num', el('span', 'lbl', 'Essence'), data.essence.map(([k, n]) => el('span', null, `+${n} ${k}`)),
          el('b', null, gain ? `${data.essenceTotal} in memory` : `none gained · ${data.essenceTotal} in memory`)) : '',
        el('div', 'pin', btn('big primary', () => game.leaveResult(), 'Continue'))));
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
        el('img', { class: 'plate-strand tall', src: art(won ? 'titan' : 'husk', 7), alt: '' }),
        el('h1', null, won ? 'Voracity is one mind' : 'The hunt goes on without you'),
        el('p', 'story', won ? 'The First Hunger is digested. Every root, rib and predator on the planet now breathes when you do.' : 'Another mind will read what is left of you. Grow again, differently.'),
        el('p', 'num', `${runSummary(run).rows.filter((r) => !r.lost).length} rival hives digested · essence ${run?.essence || 0} gathered · ${loadMeta().essence} in all`),
        won && (run.depth ?? 0) < MAX_DEPTH ? el('p', 'opened', el('b', null, `Depth ${(run.depth ?? 0) + 1} is open: ${DEPTHS[run.depth ?? 0].name}. `), DEPTHS[run.depth ?? 0].desc) : '',
        summaryTable(run),
        run?.boons.length ? el('div', null, el('div', 'lbl', 'Evolutions at the end'), chips(run.boons)) : '',
        run?.plasmids?.length ? el('div', null, el('div', 'lbl', 'Plasmids'), el('div', 'chips', run.plasmids.map((id) => el('span', { class: 'chip', title: PLASMID_BY_ID[id]?.desc }, PLASMID_BY_ID[id]?.name)))) : '',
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
    const gene = (kind, b, sub) => {
      const n = entry(lazyPlate(kind, b.id), b.name, sub, numbers(b.desc));
      n.classList.add('of-gene', `rar-${b.rarity || 'common'}`);
      n.style.setProperty('--gene', kind === 'boon' ? GENE[b.family][0] : kind === 'vial' ? '#ff6d8d' : { common: '#c79a5e', rare: '#4fc3d9', apex: '#ffb52e' }[b.rarity]);
      return n;
    };
    const stat = (list) => el('div', 'stats num', list.filter((x) => x[1]).map(([k, v]) => el('span', null, `${k} ${v}`)));
    const heart = BUILDINGS.heart, port = BUILDINGS.ventricle;
    const notes = [
      ['Through living organs', 'Your creatures slip through your own organs, though they prefer open ground. Carapace walls stop them.'],
      ['The first guard', 'Every Heart, yours and the rival\'s, starts with one free Spine Cluster facing the enemy.'],
      ['Ventricle', `Press B then K. It takes any matter into storage and lets Siphons draw beside it. It grows within ${port.heartRange} tiles of your Heart, ${port.max} at most.`],
      ['The Heart\'s coat', 'A Heart wears a coat that thins as the battle ages. Skitters and Quillbacks barely mark it, Ravagers and their kin do better, and Behemoths and Mindreavers ignore it. Grow the great shapes before you go for the Heart.'],
      ['Laws of the ground', 'Some regions have a law of their own, written on the planet map. It binds both broods alike, so choose the ground that suits what you have become.'],
      ['Throes', `Twice as it fails, and three times in the deeper regions, a Heart clenches shut for ${THROES.clench} seconds, stuns what is near it and births a last brood to match your army. Yours does the same for you. Keep something back.`],
      ['Tangled strands', 'A gene in the wrong order. Choose two segments and everything between them turns around. The fewer turns you need to mend it, the better what it reads as.'],
      ['Champions', 'Every entrenched rival has one, and later some others do too: a single named body, sent for your Heart about nine minutes in. The planet map names it. Killing it pays 40 Codons and a choice of evolution. ' + CHAMPIONS.map((c) => `${c.name}: ${c.desc}`).join(' ')],
      ['Crossing beds', 'Lay two of your evolutions down together. Both are spent, and one of the four children in the square is born: a rare one after either parent, something of both, or two plain ones. For Codons you can rule one out first.'],
      ['Vows', 'The Old Witness offers three. Swear one, and it is judged on the next battle you win: kept, it pays; broken, it costs 40 Codons. How it stands is shown beside the battle.'],
      ['Echoing halls', 'Twelve cells, six things, each said twice. Open two at a time: if they are the same, it is yours. You have seven tries and your own memory.'],
      ['The three faces', 'The First Hunger wears one of three faces, and the planet map says which from your first step. ' + Object.values(FACES).map((f) => `${f.name}: ${f.desc}`).join(' ')],
      ['Tales', 'Some choices between battles are not finished when you leave them. They come back once the next battle is won, or at the latest before the First Hunger. What still follows you is listed on the planet page.'],
      ['Chimeras', `Once two lineages both run ${CHIMERA_AT} deep in you, evolutions that belong to both can be offered. There is one for every pair, and each counts toward the traits of both.`],
      ['Omens', 'A few times in every battle something happens on ground neither Heart owns, and both broods are told. Stand in the circle to claim it; it will not answer while both sides are standing there. Each gives something different: an evolution, matter, a wild pack, healing, or Codons to take home.'],
      ['Depths', 'Digest the First Hunger and the planet offers a deeper version of itself. Every Depth keeps the rules of those above it, and pays more essence.'],
      ['Home ground', 'Bodies and organs near a young Heart are sheltered: lesser creatures do far less to them for the first half of a battle, and the shelter fades until the Quickening. Behemoths and Mindreavers ignore it.'],
      ['Lineages', 'Every evolution belongs to a lineage. Carry three of one and it expresses a trait; carry six and it expresses a second.'],
      ['Codons', 'Battles, sated Hungers and strange places leave Codons. Spend them in a Gene Market on evolutions, plasmids and vials. One market always waits before the First Hunger.'],
      ['Straight veins', 'A vein follows your hand exactly. Hold Shift to pull it straight, and drag back along it to undo.'],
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
      Evolutions: () => FAMILIES.flatMap((f) => [
        el('h2', 'fam-head', `${FAMILY[f]} lineage`, el('small', null, TRAITS[f].map((t, i) => `At ${TRAIT_AT[i]}, ${t.name}: ${t.desc}`).join('   '))),
        ...Object.values(BOONS).filter((b) => b.family === f && !b.cross).map((b) => gene('boon', b,  `${cap(b.rarity)}${b.strain ? ` · ${STRAINS[b.strain].name}` : ''}${b.locked ? ' · from Ancestral Memory' : ''}`))]),
      Chimeras: () => [el('h2', 'fam-head', 'Chimeras', el('small', null, `Offered only once both lineages run at least ${CHIMERA_AT} deep. Each counts toward both.`)),
        ...Object.values(BOONS).filter((b) => b.cross).map((b) => gene('boon', b, b.cross.map((f) => FAMILY[f]).join(' × ')))],
      Plasmids: () => [...PLASMIDS.map((b) => gene('plasmid', b, `${cap(b.rarity)} plasmid`)),
        ...Object.values(VIAL_BY_ID).map((b) => gene('vial', b, 'Vial'))],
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

  return { deeds, echoes, bed, memory, title, strains, planet, event, feast: event, market, tangle, splice, result, runEnd, victory: (d) => runEnd({ ...d, won: true }), defeat: (d) => runEnd({ ...d, won: false }), pause, settings, codex };
}

const GENE_NAME = { 'hatch.time': 'Hatching time', 'refine.rate': 'Refining', 'creep.radius': 'Creep reach', 'build.cost': 'Organ cost', 'unit.hp': 'Body health', 'extract.rate': 'Extraction', 'stinger.dmg': 'Stinger damage', 'stinger.hp': 'Stinger health', 'weaver.heal': 'Weaver mending', 'weaver.hp': 'Weaver health', 'mindreaver.dmg': 'Mindreaver damage', 'mindreaver.hp': 'Mindreaver health' };
/** a strain's own numbers: [what, how much, good for you] */
/** a length of double helix in one hue, that joins its neighbours at both ends */
function segment(hue, g) {
  const W = 120, H = 84, y = (x, o) => (H / 2 + Math.cos(x / W * Math.PI * 2 + o) * 27).toFixed(1), xs = Array.from({ length: 25 }, (_, i) => i * W / 24);
  const path = (o) => 'M' + xs.map((x) => `${x} ${y(x, o)}`).join('L');
  const rungs = xs.filter((_, i) => i % 3 === 1).map((x, i) => `<path d="M${x} ${y(x, 0)}V${y(x, Math.PI)}" stroke="${(i + g) % 3 ? '#f3e6d8' : hue}" stroke-width="4" opacity=".62"/>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" fill="none" stroke-linecap="round" aria-hidden="true">${rungs}<path d="${path(Math.PI)}" stroke="${hue}" stroke-width="8" opacity=".55"/><path d="${path(0)}" stroke="${hue}" stroke-width="10"/><path d="${path(0)}" stroke="#fff" stroke-width="2.500" opacity=".45" transform="translate(0 -2.500)"/></svg>`;
}
function strainGenes(s) {
  const out = Object.entries(s.mods).map(([k, v]) => [GENE_NAME[k] || k, `${v > 1 ? '+' : '−'}${Math.round(Math.abs(v - 1) * 100)}%`, k === 'build.cost' || k === 'hatch.time' ? v < 1 : v > 1]);
  for (const [k, v] of Object.entries(s.adds)) out.unshift([k === 'psyche.cap' ? 'Psyche' : k, `+${v}`, true]);
  if (s.flags.includes('unwritten')) out.push(['Each evolution', '+0.8%', true], ['Rerolls', '+1', true]);
  if (s.flags.includes('grafted')) out.unshift(['Evolutions taken', '+1', true]);
  if (!out.length) return [['Every gene', 'as it was', true], ['Weakness', 'none', true]];
  return out.length > 5 ? [...out.slice(0, 4), out.find((x) => !x[2])].filter((x, i, a) => x && a.indexOf(x) === i) : out;
}

// Great engraved ribcage, knotted heart and reaching veins behind the title.
/** one long strand under the name, a lineage to every turn */
function titleStrand() {
  const hues = Object.values(GENE).map((g) => g[0]), T = 96, n = hues.length, W = T * n * 2, H = 40, A = 13;
  const y = (x, off) => H / 2 + Math.sin(x / T * Math.PI * 2 + off) * A;
  let rungs = '', back = '', front = '';
  for (let i = 0; i < n * 2; i++) {
    const hue = hues[i % n];
    for (let k = 0; k < 12; k++) { const x = i * T + (k + 0.5) * T / 12; rungs += `<path d="M${x} ${y(x, 0).toFixed(1)}V${y(x, 2.4).toFixed(1)}" stroke="${k % 3 ? '#e8d8c8' : hue}" opacity=".5"/>`; }
    for (const off of [0, 2.4]) for (let k = 0; k < 12; k++) {
      const a = i * T + k * T / 12, b = a + T / 12 + 0.6, m = Math.cos((a + b) / 2 / T * Math.PI * 2 + off);
      const d = `<path d="M${a} ${y(a, off).toFixed(1)}L${b} ${y(b, off).toFixed(1)}" stroke="${hue}" stroke-width="${(3 + m * 1.3).toFixed(1)}" opacity="${m > 0 ? 1 : 0.5}"/>`;
      if (m > 0) front += d; else back += d;
    }
  }
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true" fill="none" stroke-linecap="round"><g>${back}<g stroke-width="1.8">${rungs}</g>${front}</g></svg>`;
}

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
