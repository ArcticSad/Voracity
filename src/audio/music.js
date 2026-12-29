// Generative score: drones + bowed metal (calm), bone percussion + ostinato (battle), a sparse title motif.
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
const ROOTS = [38, 38, 34, 36, 38, 39, 33, 36]; // D phrygian-ish
const SCALE = [0, 1, 3, 5, 7, 8, 10];
// title motif: [beat, midi, beats] over a 32-beat loop
const TITLE = [[0, 62, 3], [3, 65, 2], [5, 63, 3], [8, 62, 5], [16, 69, 3], [19, 70, 2], [21, 67, 3], [24, 63, 2], [26, 62, 6]];

export function createMusic(ac, s, out, now = () => ac.currentTime) {
  const bus = () => { const g = ac.createGain(); g.gain.value = 0; g.connect(out); return g; };
  const calm = bus(), battle = bus(), title = bus(), drone = ac.createGain();
  drone.gain.value = 0;
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 260; lp.Q.value = 4;
  drone.connect(lp); lp.connect(out);
  const voices = [[0, -6], [0, 7], [7, 3], [12, -9]].map(([semi, cents], i) => {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = i === 3 ? 'triangle' : 'sawtooth';
    o.frequency.value = hz(ROOTS[0] + semi);
    o.detune.value = cents;
    g.gain.value = i === 3 ? 0.5 : 0.28;
    o.connect(g); g.connect(drone); o.start();
    return { o, semi };
  });
  const lfo = ac.createOscillator(), lfoG = ac.createGain();
  lfo.frequency.value = 0.07; lfoG.gain.value = 110;
  lfo.connect(lfoG); lfoG.connect(lp.frequency); lfo.start();

  let mood = 0, target = 0, isTitle = true;
  let step = 0, nextTime = -1, root = ROOTS[0];
  const note = (oct = 0) => root + SCALE[(Math.random() * SCALE.length) | 0] + oct * 12;

  function schedule(i, t, beat) {
    const bar = Math.floor(i / 16), k = i % 16;
    if (i % 64 === 0) {
      root = ROOTS[Math.floor(i / 64) % ROOTS.length];
      for (const v of voices) v.o.frequency.setTargetAtTime(hz(root + v.semi), t, 1.5);
    }
    if (isTitle) {
      const b = (i / 4) % 32;
      for (const [at, m, len] of TITLE) if (at === b) {
        s.bowed(title, t, { f: hz(m), dur: len * beat * 1.6, gain: 0.11, partials: [1, 2.003, 3.01] });
        s.tone(title, t, { type: 'triangle', f: hz(m - 12), dur: len * beat * 1.3, gain: 0.07, attack: 0.3 });
      }
      if (k === 0 && bar % 2 === 0) { s.thump(title, t, 62, 0.9, 0.35); s.thump(title, t + beat * 0.6, 55, 1, 0.25); }
      return;
    }
    // calm: heartbeat, far bowed metal, stray bone ticks
    if (k === 0 || k === 8) { s.thump(calm, t, 58, 0.35, 0.34); s.thump(calm, t + 0.24, 50, 0.45, 0.22); }
    if (k === 0 && bar % 3 === 0) s.bowed(calm, t, { f: hz(note(2)), dur: s.R(6, 10), gain: 0.075 });
    if (k % 4 === 2 && Math.random() < 0.12) s.bone(calm, t, s.R(500, 1100), 0.08);
    if (k === 6 && bar % 4 === 1) s.growl(calm, t, { f: hz(root - 12), dur: 3, gain: 0.1, formants: [[250, 500], [700, 400]], rough: 11, attack: 1.2 });
    if (mood < 0.05) return;
    // battle: war drums, bone clatter, low ostinato, chitter
    if (k === 0 || k === 6 || k === 8 || (k === 14 && bar % 2)) { s.thump(battle, t, 95, 0.4, 0.75); s.noise(battle, t, { dur: 0.18, gain: 0.25, f: 500, src: 'brown' }); }
    if (k === 4 || k === 12) { s.noise(battle, t, { dur: 0.16, gain: 0.22, type: 'bandpass', f: 1500, q: 1 }); s.bone(battle, t, 330, 0.18); }
    if (k % 2 === 1 && Math.random() < 0.55) s.bone(battle, t, s.R(600, 1400), 0.07);
    if ([0, 3, 6, 10, 12].includes(k)) s.tone(battle, t, { type: 'sawtooth', f: hz(root + (k === 10 ? 1 : k === 12 ? 3 : 0)), dur: beat * 0.6, gain: 0.2, lp: 420 });
    if (k === 10 && Math.random() < 0.4) s.chitter(battle, t, { n: 12, span: beat, f: 2600, gain: 0.08 });
    if (k === 0 && bar % 4 === 0) s.bowed(battle, t, { f: hz(note(2) + 1), dur: 4, gain: 0.09 });
  }

  return {
    setMood(v) {
      if (v === 'title' || v < 0) { isTitle = true; return; }
      isTitle = false;
      target = Math.min(1, Math.max(0, +v || 0));
    },
    update(dt) {
      const t = now();
      mood += (target - mood) * Math.min(1, dt * (target > mood ? 0.9 : 0.25));
      calm.gain.setTargetAtTime(isTitle ? 0 : 1 - mood * 0.7, t, 0.5);
      battle.gain.setTargetAtTime(isTitle ? 0 : mood, t, 0.5);
      title.gain.setTargetAtTime(isTitle ? 1 : 0, t, 0.8);
      drone.gain.setTargetAtTime(0.11 + (isTitle ? 0 : mood * 0.04), t, 2);
      const beat = 60 / (isTitle ? 62 : 70 + mood * 34);
      if (nextTime < t - 0.3 || nextTime < 0) nextTime = t + 0.05;
      while (nextTime < t + 0.25) {
        schedule(step++, nextTime, beat);
        nextTime += beat / 4;
      }
    },
  };
}
