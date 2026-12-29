// Planet bench: the real UI and engine renderer over a made-up run.
// ?layer=2 &seed=7 &strain=choir &grow=1 (watch the last victory spread) &fallback=1
import { createEngine } from '../render/engine.js';
import { createUI } from '../ui/ui.js';
import { newRun, available, completeRegion } from '../meta/run.js';

const q = new URLSearchParams(location.search);
const run = newRun(Number(q.get('seed') || 7), q.get('strain') || 'choir');
const take = () => {
  const n = available(run)[Math.floor(run.seed % available(run).length)];
  run.pending = n.id;
  completeRegion(run);
  delete run.reward;
};
for (let i = 0; i < Number(q.get('layer') || 0); i++) take();

const game = {
  engine: createEngine(document.getElementById('view')),
  run, world: null, loading: false, settings: { uiScale: Number(q.get('ui') || 1), quality: 'high' },
  planetFallback: q.get('fallback') === '1',
  entered: null,
  audio: { ui() {} },
  enterRegion(id) { this.entered = { id, at: performance.now() }; document.title = 'entered ' + id; },
  showTitle() {}, setSetting() {}, continueRun() {},
};
game.ui = createUI(game);
window.game = game;
window.bench = {
  /** win the next region and come back to the map, as after a battle */
  win() { game.ui.show('codex'); take(); game.ui.show('planet', run); },
};
if (q.get('grow')) { game.ui.show('planet', run); window.bench.win(); } else game.ui.show('planet', run);
