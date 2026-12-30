// Pictures of every page of the run, without playing: node scripts/pages.mjs [url] [names,comma,separated] [WxH]
import { chromium } from 'playwright';
const [url = 'http://localhost:5199/', only = '', dims = '1600x900'] = process.argv.slice(2);
const [width, height] = dims.split('x').map(Number);
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width, height } });
let errors = 0;
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { errors++; console.log(`[${m.type()}] ${m.text().slice(0, 600)}`); } });
page.on('pageerror', (e) => { errors++; console.log(`[pageerror] ${e.stack?.slice(0, 700)}`); });
await page.addInitScript(() => localStorage.setItem('voracity.meta', JSON.stringify({ runs: 3, wins: 1, regions: 9, bestLayer: 5, essence: 24, memory: ['bloomkin', 'reroll1', 'banish', 'reroll2', 'calcite', 'veins', 'gnawer', 'deepgut', 'ancestors1', 'sight', 'purse', 'freestock'] })));
await page.goto(url, { waitUntil: 'load' });
await page.waitForFunction(() => window.__game?.game?.state === 'title' || document.querySelector('.screen.title'), null, { timeout: 60000 });
await page.waitForTimeout(2500);
const G = 'window.__game.game';
const boons = "['quick_clutch','razor_mandibles','pack_gene','deep_well','third_eye','junk_dna','thick_hide']";
const at = (type) => `(() => { const g=${G}; const n=g.run.nodes.find(x=>x.type==='${type}'); g.run.current = g.run.edges.find(e=>e[1]===n.id)[0]; g.run.pending=n.id; g.ui.show('${type === 'market' ? 'market' : type === 'splice' ? 'splice' : 'event'}', ${type === 'splice' ? '{node:n}' : 'n'}); })()`;
const STEPS = {
  title: '1', strains: `${G}.ui.show('strains')`, memory: `${G}.ui.show('memory')`,
  planet: `${G}.startRun('choir'); ${G}.run.boons=${boons}; ${G}.run.codons=230; ${G}.run.plasmids=['seer_stone','crown_of_eyes']; ${G}.run.vials=['vial_teeth']; ${G}.run.nodes.length`,
  planet2: `${G}.ui.show('planet',{run:${G}.run})`,
  market: at('market'), splice: at('splice'), mutation: at('mutation'), vault: at('vault'),
  reward: `${G}.ui.show('event',{id:'x',type:'reward',name:'The Salted Pans',label:'Spoils',event:{id:'spoils',art:'husk',title:'Spoils of the Entrenched',text:'Its Heart was old and well fed. Take one thing from its code.'},choices:[{text:'',effect:{boon:'genesis'}},{text:'',effect:{boon:'corrosive_x'}},{text:'',effect:{plasmid:'golden_base'}}].filter(c=>c.effect.boon!=='corrosive_x')})`,
  codex: `${G}.ui.show('codex',{back:'title'}); [...document.querySelectorAll('.tab')].find(t=>t.textContent==='Evolutions').click()`,
};
const want = only ? only.split(',') : Object.keys(STEPS);
for (const [name, js] of Object.entries(STEPS)) {
  if (!want.includes(name) && name !== 'planet') continue;
  const t = Date.now();
  await page.evaluate(js).catch((e) => console.log(name, e.message.slice(0, 500)));
  const ms = Date.now() - t;
  if (!want.includes(name)) continue;
  await page.waitForTimeout(name === 'title' ? 1500 : 1700);
  await page.screenshot({ path: `shots/pg-${name}.png` });
  console.log(name, ms + ' ms');
}
console.log('errors', errors);
await browser.close();
