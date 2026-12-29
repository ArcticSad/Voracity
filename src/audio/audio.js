// WebAudio only. Every method is safe before unlock() and where AudioContext does not exist.
// setMood(0..1) plays the battle score; the title theme plays until then, or on setMood('title').
import { createSynth } from './synth.js';
import { SOUNDS, UI_SOUNDS } from './sounds.js';
import { createMusic } from './music.js';

export function createAudio() {
  let ac = null, synth = null, music = null, master = null;
  const bus = {};
  const vol = { master: 0.8, music: 0.6, sfx: 0.8, ui: 0.7 };
  const active = new Map(), lastStart = new Map();
  let mood = 'title';

  function unlock() {
    try {
      if (!ac) {
        const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!AC) return;
        ac = new AC();
        const comp = ac.createDynamicsCompressor();
        comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 6;
        comp.attack.value = 0.004; comp.release.value = 0.25;
        master = ac.createGain();
        master.gain.value = vol.master;
        master.connect(comp); comp.connect(ac.destination);
        for (const k of ['music', 'sfx', 'ui']) {
          bus[k] = ac.createGain();
          bus[k].gain.value = vol[k];
          bus[k].connect(master);
        }
        synth = createSynth(ac);
        music = createMusic(ac, synth, bus.music);
        music.setMood(mood);
      }
      if (ac.state === 'suspended') ac.resume()?.catch?.(() => {});
    } catch { ac = null; music = null; }
  }

  const running = () => ac && ac.state === 'running';

  // gain and stereo position relative to the camera focus; camera yaw is 45 degrees
  function place(e, listener) {
    if (e.x === undefined || !listener) return { gain: 1, pan: 0 };
    const dx = e.x - listener.x, dy = e.y - listener.y;
    const z = listener.zoom || 1;
    const reach = 14 * (z > 4 ? Math.max(0.6, z / 30) : 1 / Math.max(0.4, z));
    const gain = 1 / (1 + (Math.hypot(dx, dy) / reach) ** 3);
    const pan = Math.max(-0.85, Math.min(0.85, (dx - dy) * 0.707 / reach));
    return { gain, pan };
  }

  function play(name, e, gain, pan) {
    const def = SOUNDS[name];
    if (!def) return;
    const [max, gap, len, fn] = def;
    const t = ac.currentTime;
    if (t - (lastStart.get(name) ?? -1e9) < gap) return;
    const ends = (active.get(name) || []).filter(x => x > t);
    active.set(name, ends);
    if (ends.length >= max) return;
    ends.push(t + len);
    lastStart.set(name, t);
    const g = ac.createGain();
    g.gain.value = gain * synth.R(0.85, 1.1);
    let tail = g;
    if (ac.createStereoPanner) {
      tail = ac.createStereoPanner();
      tail.pan.value = pan;
      g.connect(tail);
    }
    tail.connect(bus.sfx);
    fn(synth, g, t + 0.005, e);
    setTimeout(() => { g.disconnect(); tail.disconnect(); }, (len + 2) * 1000);
  }

  function soundFor(e) {
    switch (e.type) {
      case 'shoot': return SOUNDS['shoot_' + e.kind] ? 'shoot_' + e.kind : e.kind === 'mortar' ? 'shoot_bile' : 'shoot_quill';
      case 'destroyed': return (e.size ?? 2) <= 1 ? 'demolished' : 'boom';
      case 'explode': return e.kind === 'bile' ? 'bile' : e.kind === 'volatile' ? 'volatile' : 'boom';
      case 'power': return 'power_' + e.id;
      case 'hazard': return SOUNDS[`hazard_${e.kind}`] && e.phase === 'strike' ? `hazard_${e.kind}` : e.phase === 'strike' ? 'boom' : e.phase === 'warn' ? 'power_quake' : e.type;
      case 'boss': return e.phase === 'roar' || e.phase === 'tendril-warn' ? 'power_quake' : e.phase === 'quake' || e.phase === 'tendril' ? 'boom' : e.type;
      case 'gameover': return e.winner === 0 ? 'win' : 'lose';
      default: return e.type;
    }
  }
  const GLOBAL = new Set(['milestone', 'offer', 'evolved', 'alert', 'heartHit', 'reject', 'gameover']);
  // events that are feedback for one team only
  const OWN_ONLY = new Set(['milestone', 'offer', 'evolved', 'alert', 'reject', 'heartHit']);

  return {
    unlock,
    handle(e, listener) {
      if (!e || !running()) return;
      if (OWN_ONLY.has(e.type) && e.team !== undefined && e.team !== 0) return;
      const { gain, pan } = GLOBAL.has(e.type) ? { gain: 1, pan: 0 } : place(e, listener);
      if (gain < 0.03) return;
      try { play(soundFor(e), e, gain, pan); } catch { /* audio must never break the game */ }
    },
    setMood(v) { mood = v; music?.setMood(v); },
    ui(name) {
      if (!running() || !UI_SOUNDS[name]) return;
      const t = ac.currentTime;
      if (t - (lastStart.get('ui_' + name) ?? -1e9) < 0.04) return;
      lastStart.set('ui_' + name, t);
      try { UI_SOUNDS[name](synth, bus.ui, t + 0.003); } catch { /* ignore */ }
    },
    setVolume(kind, v) {
      if (!(kind in vol)) return;
      vol[kind] = Math.max(0, Math.min(1, +v || 0));
      const node = kind === 'master' ? master : bus[kind];
      node?.gain.setTargetAtTime(vol[kind], ac.currentTime, 0.05);
    },
    getVolume: kind => vol[kind],
    update(dt) {
      if (!running()) return;
      try { music.update(dt || 0.016); } catch { /* ignore */ }
    },
  };
}
