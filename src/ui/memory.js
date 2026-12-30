// Ancestral Memory: seven chromosomes of eight genes, turning in the dark. What is remembered burns; what is not, waits.
import { el, btn } from './dom.js';
import { MEMORY, MEMORY_BY_ID, BRANCHES, canRemember, GENES } from '../config/memory.js';
import { loadMeta, remember } from '../meta/save.js';
import { GENE } from '../render/geneart.js';

export const HUE = { minds: GENE.swarm, will: GENE.mind, gut: GENE.bloom, ancestors: GENE.carapace, sight: GENE.helix, trade: ['#f0c04a', '#fff2c0'], land: GENE.venom, road: ['#ff9a5a', '#ffe2c8'] };
const KEYS = Object.keys(BRANCHES);
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
/** where gene i sits down the chromosome, 0..1 */
const geneAt = (i) => 0.05 + (i / (GENES - 1)) * 0.9;
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const BARK = [96, 74, 70];

export function memoryPage(ui) {
  const node = el('div', 'screen memory');
  const canvas = el('canvas', { class: 'mem-canvas', 'aria-hidden': 'true' });
  const columns = el('div', 'chromosomes');
  const info = el('aside', 'mem-info');
  const purse = el('p', 'num');
  let chosen = null, meta = loadMeta(), burst = null;
  const heat = Object.fromEntries(MEMORY.map((m) => [m.id, meta.memory.includes(m.id) ? 1 : 0]));

  const describe = () => {
    const owned = meta.memory, m = MEMORY_BY_ID[chosen];
    purse.textContent = `${meta.essence} essence unspent  ·  ${owned.length} of ${MEMORY.length} genes remembered`;
    if (!m) {
      info.replaceChildren(el('div', 'lbl', 'The permanent genome'), el('h3', null, 'What the dead remember'),
        el('p', null, 'Essence outlives a run. Spend it here to switch a gene on. It stays on for every run that follows.'),
        el('p', 'dim', 'Each chromosome is read from the top: a gene can only be woken once the one above it burns.'),
        el('p', 'dim', 'Regions, entrenched rivals, the First Hunger and every other sated Hunger leave essence, even in a lost battle.'));
      return;
    }
    const can = canRemember(owned, meta.essence, m.id), b = BRANCHES[m.branch];
    const buy = btn('act mem-buy', () => {
      if (!remember(m.id)) return;
      ui.audio?.ui('boon');
      meta = loadMeta();
      burst = { id: m.id, t: 0 };
      states(); describe();
    }, `Wake this gene · ${m.cost} essence`);
    buy.disabled = !can.ok;
    info.style.setProperty('--gene', HUE[m.branch][0]);
    info.replaceChildren(el('div', 'lbl', `Chromosome ${ROMAN[KEYS.indexOf(m.branch)]} · ${b.name}`), el('h3', null, m.name), el('p', 'mem-desc', m.desc),
      owned.includes(m.id) ? el('p', 'mem-have', 'Awake') : el('div', null, buy, can.ok ? '' : el('p', 'dim', can.reason)),
      el('p', 'dim', b.line));
  };

  const knots = new Map();
  for (const [c, key] of KEYS.entries()) {
    const col = el('section', 'chromosome', el('header', null, el('span', 'roman', ROMAN[c]), el('h2', null, BRANCHES[key].name), el('p', null, BRANCHES[key].line)));
    col.style.setProperty('--gene', HUE[key][0]);
    col.style.setProperty('--gene-hi', HUE[key][1]);
    const strand = el('div', 'strand');
    for (const m of MEMORY.filter((x) => x.branch === key)) {
      const b = btn('locus', () => { chosen = m.id; states(); describe(); }, el('i', 'num'), el('span', null, m.name));
      b.style.top = geneAt(m.gene) * 100 + '%';
      b.dataset.mem = m.id;
      knots.set(m.id, b);
      strand.append(b);
    }
    col.append(strand);
    columns.append(col);
  }
  function states() {
    for (const m of MEMORY) {
      const b = knots.get(m.id), have = meta.memory.includes(m.id), can = canRemember(meta.memory, meta.essence, m.id).ok;
      b.className = `locus ${have ? 'have' : can ? 'can' : m.needs.every((q) => meta.memory.includes(q)) ? 'near' : 'far'}${chosen === m.id ? ' on' : ''}`;
      b.firstChild.textContent = have ? '' : m.cost;
      b.setAttribute('aria-label', `${m.name}, ${have ? 'awake' : `${m.cost} essence`}. ${m.desc}`);
    }
  }

  // ---------- the strands ----------
  const g = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const motes = Array.from({ length: 70 }, (_, i) => ({ x: (i * 0.618) % 1, y: (i * 0.377) % 1, s: 0.4 + ((i * 7) % 10) / 9, k: i % KEYS.length }));
  let time = 3, last = 0, lit = false;
  function paint(now) {
    if (node.isConnected) lit = true; else if (lit) return; // the page is gone
    requestAnimationFrame(paint);
    if (now - last < 30 && lit) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!still) time += dt;
    const box = canvas.parentNode?.getBoundingClientRect();
    if (!box?.width) return;
    const dpr = Math.min(devicePixelRatio || 1, 1.5), W = Math.round(box.width * dpr), H = Math.round(box.height * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    g.clearRect(0, 0, W, H);
    for (const m of MEMORY) heat[m.id] += ((meta.memory.includes(m.id) ? 1 : 0) - heat[m.id]) * Math.min(1, dt * 2.4);
    g.globalCompositeOperation = 'lighter';
    for (const p of motes) {
      const y = ((p.y - time * 0.008 * p.s) % 1 + 1) % 1, x = p.x + Math.sin(time * 0.2 + p.k + p.y * 9) * 0.01;
      g.fillStyle = css(rgb(HUE[KEYS[p.k]][0]), 0.1 + 0.16 * p.s);
      g.beginPath(); g.arc(x * W, y * H, p.s * 1.9 * dpr, 0, 7); g.fill();
    }
    [...columns.children].forEach((col, c) => chromosome(col, c, box, dpr));
    if (burst) {
      const b = knots.get(burst.id).getBoundingClientRect(), k = (burst.t += dt) / 0.9;
      const x = (b.left - box.left + spine(b)) * dpr, y = (b.top - box.top + b.height / 2) * dpr, hue = rgb(HUE[MEMORY_BY_ID[burst.id].branch][1]);
      for (let i = 0; i < 26; i++) {
        const a = i * 2.4, d = (20 + (i % 7) * 14) * dpr * Math.sqrt(k);
        g.fillStyle = css(hue, Math.max(0, 1 - k));
        g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 2.4 * dpr * (1 - k * 0.7), 0, 7); g.fill();
      }
      if (k >= 1) burst = null;
    }
    g.globalCompositeOperation = 'source-over';
  }
  /** the helix runs behind the round knob at the left of each gene */
  const spine = (r) => r.height * 0.5 + 0;
  function chromosome(col, c, box, dpr) {
    const s = col.lastChild.getBoundingClientRect(), ui0 = s.width / col.lastChild.offsetWidth || 1;
    const cx = (s.left - box.left + 34 * ui0) * dpr, top = (s.top - box.top) * dpr, len = s.height * dpr, R = 20 * ui0 * dpr;
    const genes = MEMORY.filter((m) => m.branch === KEYS[c]), hot = rgb(HUE[KEYS[c]][0]), pale = rgb(HUE[KEYS[c]][1]);
    /** how awake the strand is at t */
    const wake = (t) => {
      let w = 0;
      for (const m of genes) { const d = Math.abs(t - geneAt(m.gene)) / (0.45 / (GENES - 1)); w = Math.max(w, heat[m.id] * Math.max(0, Math.min(1, 1.5 - d))); }
      return w;
    };
    const STEP = 3.2 * dpr, n = Math.floor(len / STEP), twist = 0.052 / ui0, turn = time * 0.55 + c * 1.3;
    const pinch = (t) => 1 - 0.55 * Math.exp(-(((t - 0.42) / 0.035) ** 2)); // the centromere
    const back = [], front = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, y = top + i * STEP, a = (i * STEP / dpr) * twist + turn, w = wake(t), r = R * pinch(t) * Math.min(1, Math.min(t, 1 - t) * 22 + 0.25);
      for (const [off, tone] of [[0, hot], [2.25, pale]]) {
        const z = Math.sin(a + off), p = { x: cx + Math.cos(a + off) * r, y, z, w, tone };
        (z < 0 ? back : front).push(p);
      }
      if (i % 4 === 0) {
        const x1 = cx + Math.cos(a) * r, x2 = cx + Math.cos(a + 2.25) * r, shine = 0.5 + 0.5 * Math.sin(time * 2 - t * 26);
        g.lineWidth = (1.6 + w * 0.9) * ui0 * dpr;
        const letter = mix(mix(hot, pale, (i / 4) % 3 / 2), [255, 255, 255], 0.12);
        g.strokeStyle = w > 0.02 ? css(mix(BARK, letter, w), 0.35 + w * (0.35 + 0.25 * shine)) : css(BARK, 0.34);
        g.beginPath(); g.moveTo(x1, y); g.lineTo(x2, y); g.stroke();
      }
    }
    const bead = (p, near) => {
      const d = 0.55 + 0.45 * (p.z * 0.5 + 0.5), size = (near ? 3.6 : 2.6) * ui0 * dpr * d * (1 + p.w * 0.18);
      g.fillStyle = css(mix(BARK, mix(p.tone, [255, 255, 255], near ? 0.18 : 0), p.w), (near ? 0.75 : 0.32) * (0.45 + p.w * 0.55));
      g.beginPath(); g.arc(p.x, p.y, size, 0, 7); g.fill();
      if (p.w > 0.3 && near) { g.fillStyle = css(p.tone, 0.05 * p.w); g.beginPath(); g.arc(p.x, p.y, size * 4.2, 0, 7); g.fill(); }
    };
    for (const p of back) bead(p, false);
    for (const p of front) bead(p, true);
  }

  states();
  describe();
  node.append(
    el('div', 'page-head row', el('div', null, el('h1', null, 'Ancestral Memory'), purse),
      el('button', { class: 'act back', type: 'button', onclick: () => ui.show('title') }, 'Back', el('kbd', null, 'Esc'))),
    el('div', 'mem-wrap', el('div', 'mem-plate', canvas, columns), info));
  requestAnimationFrame(paint);
  return node;
}
