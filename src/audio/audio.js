// WebAudio only. Every method is safe before unlock() and where AudioContext does not exist.
// setMood(0..1) plays the battle score; the title theme plays until then, or on setMood('title').
import { createSynth } from './synth.js';
import { SOUNDS, UI_SOUNDS, TRIM, BIG, HUGE } from './sounds.js';
import { createAmbience } from './ambience.js';
import { createMusic } from './music.js';

// opts.context / opts.clock let tools render everything through an OfflineAudioContext
export function createAudio(opts = {}) {
  let ac = null, synth = null, music = null, ambience = null, master = null, lastAlert = -1e9;
  const now = () => (opts.clock ? opts.clock() : ac.currentTime);
  const bus = {};
  const vol = { master: 0.8, music: 0.6, sfx: 0.8, ui: 0.7 };
  const active = new Map(), lastStart = new Map();
  let mood = 'title';

  function unlock() {
    try {
      if (!ac) {
        const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!AC && !opts.context) return;
        ac = opts.context || new AC();
        // master: glue compressor, DC block, then a soft ceiling that cannot pass -1.9 dBFS
        const comp = ac.createDynamicsCompressor();
        comp.threshold.value = -12; comp.knee.value = 8; comp.ratio.value = 5;
        comp.attack.value = 0.003; comp.release.value = 0.2;
        const dc = ac.createBiquadFilter();
        dc.type = 'highpass'; dc.frequency.value = 24; dc.Q.value = 0.5;
        const post = ac.createGain();
        post.gain.value = 0.7; // takes back the compressor's built-in make-up gain
        const ceil = ac.createWaveShaper();
        ceil.curve = ceiling(0.62, 0.8);
        master = ac.createGain();
        master.gain.value = vol.master;
        master.connect(comp); comp.connect(dc); dc.connect(post); post.connect(ceil); ceil.connect(ac.destination);
        for (const k of ['music', 'sfx', 'ui']) {
          bus[k] = ac.createGain();
          bus[k].gain.value = vol[k];
        }
        bus.music.connect(master); bus.ui.connect(master);
        // ease the harsh band out of the creature noises
        const soften = ac.createBiquadFilter();
        soften.type = 'peaking'; soften.frequency.value = 3200; soften.Q.value = 0.9; soften.gain.value = -4;
        bus.sfx.connect(soften); soften.connect(master);
        synth = createSynth(ac);
        music = createMusic(ac, synth, bus.music, now);
        ambience = createAmbience(ac, synth, bus.sfx, now);
        music.setMood(mood);
      }
      if (ac.state === 'suspended') ac.resume()?.catch?.(() => {});
    } catch { ac = null; music = null; }
  }

  // linear below `knee`, then bends over towards `top`
  function ceiling(knee, top) {
    const curve = new Float32Array(4097);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / 2048) - 1, a = Math.abs(x);
      curve[i] = Math.sign(x) * (a <= knee ? a : knee + (top - knee) * Math.tanh((a - knee) / (top - knee)));
    }
    return curve;
  }

  const running = () => ac && (opts.clock ? true : ac.state === 'running');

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
    const t = now();
    if (t - (lastStart.get(name) ?? -1e9) < gap) return;
    const ends = (active.get(name) || []).filter(x => x > t);
    active.set(name, ends);
    if (ends.length >= max) return;
    // the crowd thins itself: small sounds give way once many voices are sounding
    let busy = 0;
    for (const list of active.values()) for (const end of list) if (end > t) busy++;
    if (busy >= 26 && len < 1) return;
    ends.push(t + len);
    lastStart.set(name, t);
    const g = ac.createGain();
    g.gain.value = gain * ((opts.trim ?? TRIM)[name] ?? 1) * synth.R(0.9, 1.08) * (busy > 8 ? (8 / busy) ** 0.7 : 1);
    let tail = g;
    if (ac.createStereoPanner) {
      tail = ac.createStereoPanner();
      tail.pan.value = pan;
      g.connect(tail);
    }
    tail.connect(bus.sfx);
    fn(synth, g, t + 0.005, e);
    if (!opts.clock) setTimeout(() => { g.disconnect(); tail.disconnect(); }, (len + 2) * 1000);
  }

  function soundFor(e) {
    switch (e.type) {
      case 'shoot': return SOUNDS['shoot_' + e.kind] ? 'shoot_' + e.kind : e.kind === 'mortar' ? 'shoot_bile' : 'shoot_quill';
      case 'destroyed': return e.kind === 'heart' ? 'heart_death' : (e.size ?? 2) <= 1 ? 'demolished' : 'boom';
      case 'hatch': return HUGE.has(e.kind) ? 'hatch_huge' : BIG.has(e.kind) ? 'hatch_big' : 'hatch';
      case 'explode': return e.kind === 'bile' ? 'bile' : e.kind === 'volatile' ? 'volatile' : 'boom';
      case 'power': return 'power_' + e.id;
      case 'root': return 'grown';
      case 'ambush': return 'shoot_sting';
      case 'hazard': return e.breach ? 'worm_breach' : e.phase === 'warn' ? (e.kind === 'crossing' ? 'omen_warn' : `hazard_${e.kind === 'whiteout' ? 'bonewind' : e.kind}_warn`) : e.phase === 'strike' ? (e.kind === 'crossing' ? 'power_replicate' : `hazard_${e.kind === 'whiteout' ? 'bonewind' : e.kind}`) : e.type;
      case 'boss': return e.phase === 'roar' || e.phase === 'seal' ? 'boss_roar' : e.phase === 'rise' || e.phase === 'beat' ? 'power_replicate' : e.phase === 'tendril-warn' ? 'power_quake' : e.phase === 'quake' || e.phase === 'tendril' ? 'boom' : e.type;
      case 'throes': return 'throes';
      case 'champion': return e.phase === 'rise' ? 'boss_roar' : 'omen_ours';
      case 'omen': return e.phase === 'warn' ? 'omen_warn' : e.phase === 'claimed' ? (e.team === 0 ? 'omen_ours' : 'omen_theirs') : 'omen_open';
      case 'gameover': return e.winner === 0 ? 'win' : 'lose';
      default: return e.type;
    }
  }
  const GLOBAL = new Set(['milestone', 'offer', 'evolved', 'alert', 'heartHit', 'reject', 'gameover', 'omen', 'throes', 'champion']);
  // events that are feedback for one team only
  const OWN_ONLY = new Set(['milestone', 'offer', 'evolved', 'alert', 'reject', 'heartHit']);

  return {
    unlock,
    handle(e, listener) {
      if (!e || !running()) return;
      if (OWN_ONLY.has(e.type) && e.team !== undefined && e.team !== 0) return;
      if (e.type === 'alert') lastAlert = now();
      const name = soundFor(e);
      const at = e.breach ? e.breach : e;
      let { gain, pan } = GLOBAL.has(e.type) || e.type === 'hazard' && !e.breach || name === 'heart_death' || name === 'boss_roar' ? { gain: 1, pan: 0 } : place(at, listener);
      if (e.breach) gain = Math.max(0.35, gain);
      if (gain < 0.03) return;
      try { play(name, e, gain, pan); } catch { /* audio must never break the game */ }
    },
    setMood(v) { mood = v; music?.setMood(v); if (v === 'title') ambience?.set(null); },
    // per frame in battle: biome bed, plus the own Heart's beat when the camera is close to it
    ambience(world, rig) {
      if (!running() || !ambience) return;
      const h = world.buildings.get(world.teams[0].heartId);
      const near = h ? Math.max(0, 1 - Math.hypot(h.cx - rig.x, h.cy - rig.y) / 16) * Math.max(0, Math.min(1, (40 - rig.dist) / 20)) : 0;
      ambience.set(world.over ? null : world.biome, near);
    },
    ui(name) {
      if (!running() || !UI_SOUNDS[name]) return;
      const t = now();
      // an 'alert' with no alert event behind it is a rival wave: blow the horn
      if (name === 'alert' && t - lastAlert < 0.25) return;
      if (t - (lastStart.get('ui_' + name) ?? -1e9) < (name === 'alert' ? 3 : 0.04)) return;
      lastStart.set('ui_' + name, t);
      try {
        const g = ac.createGain();
        g.gain.value = (opts.trim ?? TRIM)["ui_" + name] ?? 1;
        g.connect(bus.ui);
        UI_SOUNDS[name](synth, g, t + 0.003);
        if (!opts.clock) setTimeout(() => g.disconnect(), 6000);
      } catch { /* ignore */ }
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
      try { music.update(dt || 0.016); ambience.update(dt || 0.016); } catch { /* ignore */ }
    },
  };
}
