// Bench for card and page art: art.html?set=cards|scenes
import { genePlate, sceneArt, GENE, hashOf } from '../render/geneart.js';
const set = new URLSearchParams(location.search).get('set') || 'cards';
document.body.style.cssText = 'margin:0;background:#111;display:flex;flex-wrap:wrap;gap:8px;color:#ccc;font:12px sans-serif';
const add = (url, w) => { const i = new Image(); i.src = url; i.width = w; document.body.append(i); };
const t = performance.now();
if (set === 'cards') {
  for (const [fam, sub, count, form] of [['swarm', 'skitter', 5], ['carapace', 'ravager', 1], ['venom', 'quill', 2], ['mind', 'mindreaver', 1], ['bloom', 'gnawer', 1], ['helix', null, 1, 'open'], ['swarm', 'broodpit', 1], ['carapace', 'behemoth', 1, 'column'], ['venom', 'spine', 3], ['mind', 'synapse', 1], ['bloom', 'polyp', 1, 'ring'], ['helix', 'helix', 1, 'ring']]) {
    add(genePlate({ subject: sub, count, form, color: GENE[fam][0], accent: GENE[fam][1], seed: hashOf(fam + sub) }), 380);
  }
} else for (const n of ['titan', 'spores', 'husk', 'egg', 'vent', 'worm', 'bones', 'pool', 'helix', 'eye', 'amber', 'feast', 'rest', 'market', 'splice']) add(sceneArt(n, hashOf(n)), 520);
document.title = 'done ' + Math.round(performance.now() - t);
console.log(document.title);
