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
  market: at('market'),
  elite: `(() => { const g=${G}, r=g.run, n=r.nodes.find(x=>x.type==='elite')??r.nodes.find(x=>x.champion); r.reward=null; r.current=r.edges.find(e=>e[1]===n.id)[0]; r.layer=n.layer-1; r.front=n.front; r.pending=null; g.ui.show('planet',{run:r}); setTimeout(() => [...document.querySelectorAll('.node')].find(x => x.textContent.includes(n.name))?.click(), 900); })()`,
  parcel: `${at('market')}; setTimeout(() => document.querySelector('.gene.k-wrapped')?.click(), 300)`,
  reward: `${G}.ui.show('event',{id:'x',type:'reward',name:'The Salted Pans',label:'Spoils',event:{id:'spoils',art:'husk',title:'Spoils of the Entrenched',text:'Its Heart was old and well fed. Take one thing from its code.'},choices:[{text:'',effect:{boon:'genesis'}},{text:'',effect:{boon:'corrosive_x'}},{text:'',effect:{plasmid:'golden_base'}}].filter(c=>c.effect.boon!=='corrosive_x')})`,
  chimera: `${G}.ui.show('event',{id:'x',type:'reward',name:'x',label:'A choice',event:{id:'pick',art:'helix',title:'Three Readings',text:'The same strand, read three ways. Only one can be kept.'},choices:['toxic_litter','open_genome','coral_reef'].map(b=>({text:'',effect:{boon:b}}))})`,
  chimeras: `${G}.ui.show('codex',{back:'title'}); [...document.querySelectorAll('.tab')].find(t=>t.textContent==='Chimeras').click()`,
  tale: `(() => { const g=${G}; g.run.tales=[{id:'lender',due:0}]; g.run.reward=null; g.ui.show(...g.nextPage()); })()`,
  foundling: `(() => { const g=${G}, n=g.run.nodes.find(x=>x.type==='mutation'); return import('/src/config/events.js').then(m=>{ const e=m.EVENT_BY_ID.foundling; g.run.reward=null; g.ui.show('event',{...n,event:e,choices:e.choices}); }); })()`,
  planetlate: `(() => { const g=${G}, r=g.run, n=r.nodes.filter(x=>x.type==='elite'||x.type==='battle').at(-1); g.run.reward=null; r.current=r.edges.find(e=>e[1]===n.id)[0]; r.layer=n.layer; r.front=n.front; g.ui.show('planet',{run:r}); })()`,
  bed: `(() => { const g=${G}; g.run.reward=null; g.ui.show('bed',{id:'b9',name:'The Square Garden',type:'bed',seed:91}); const m=()=>document.querySelectorAll('.bed .mate'); m()[0].click(); m()[4].click(); })()`,
  born: `(() => { document.querySelector('.bed .strike:not([disabled])')?.click(); document.querySelector('.bed .act.primary').click(); })()`,
  echoes: `(() => { const g=${G}; return import('/src/meta/run.js').then(m=>{ const n={id:'e9',name:'The Listening Gallery',type:'echoes',seed:77}; m.openEchoes(g.run,n); const e=n.echo; const a=0, b=e.cells.findIndex((c,i)=>i>0&&c.kind===e.cells[0].kind&&c.id===e.cells[0].id&&c.n===e.cells[0].n); e.cells[a].found=e.cells[b].found=true; e.tries=5; e.first=e.cells.findIndex((c)=>!c.found); g.ui.show('echoes',n); }); })()`,
  tangle: `(() => { const g=${G}; return import('/src/config/tangle.js').then(m=>{ g.run.reward=null; g.ui.show('tangle',{id:'t9',name:'The Knotted Gene',type:'tangle',tangle:m.newTangle(5,2)}); }); })()`,
  deeds: `localStorage.setItem('voracity.meta', JSON.stringify({...JSON.parse(localStorage.getItem('voracity.meta')||'{}'), deeds:['first_meal','six_giants','menagerie','devoured']})); ${G}.ui.show('deeds')`,
  waiting: `(() => { const g=${G}; g.run.reward=null; g.run.tales=[{id:'slow_seed',due:9},{id:'lender',due:9}]; g.ui.show('planet',{run:g.run}); })()`,
  settings: `${G}.ui.show('settings',{back:'title'})`,
  result: `${G}.ui.show('result',{won:true,deeds:['six_giants'],time:1290,rival:'glass',strain:'choir',samples:Array.from({length:40},(_,i)=>({t:i*33,army:[Math.round(4+i*1.4+Math.sin(i/2)*7),Math.round(5+i*1.1+Math.cos(i/3)*6)],organs:[10+i,i===20||i===33?8:12+i]})),stats:[{delivered:[1200,400],produced:[80],hatched:96,kills:120,unitsLost:70,organsLost:3,organsKilled:18},{delivered:[900],produced:[60],hatched:130,kills:70,unitsLost:120,organsLost:18,organsKilled:3}],gained:['quick_clutch','deep_well','genesis','thick_hide'],codons:63,codonsTotal:293,essence:[['Region taken',2],['Hungers sated',4]],essenceTotal:30})`,
  runend: `${G}.run.history=[{name:'The Black Vents',time:900,hatched:80,kills:60,losses:40,organs:9},{name:'The Salted Pans',time:1290,hatched:120,kills:90,losses:60,organs:12}]; ${G}.ui.show('runEnd',{won:true})`,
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
