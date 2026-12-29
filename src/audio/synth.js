// Layered synthesis primitives. Every voice takes (out, t) and cleans itself up when it stops.
export function createSynth(ac) {
  const len = ac.sampleRate * 2;
  const white = ac.createBuffer(1, len, ac.sampleRate), brown = ac.createBuffer(1, len, ac.sampleRate);
  const w = white.getChannelData(0), b = brown.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    w[i] = Math.random() * 2 - 1;
    last = (last + 0.02 * w[i]) / 1.02;
    b[i] = last * 3.5;
  }
  const R = (a, c) => a + Math.random() * (c - a);

  function env(out, t, peak, attack, dur) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, attack + 0.02));
    g.connect(out);
    return g;
  }
  const filt = (type, freq, q, out) => {
    const f = ac.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    f.connect(out);
    return f;
  };
  function osc(type, freq, t, dur, out, to) {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    o.connect(out);
    o.start(t); o.stop(t + dur + 0.05);
    return o;
  }

  // filtered noise burst with optional frequency sweep
  function noise(out, t, { dur = 0.2, gain = 0.5, type = 'lowpass', f = 1000, to, q = 0.8, attack = 0.004, src = 'white' } = {}) {
    const s = ac.createBufferSource();
    s.buffer = src === 'brown' ? brown : white;
    s.loop = true;
    const fl = filt(type, f, q, env(out, t, gain, attack, dur));
    if (to) { fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(to, t + dur); }
    s.connect(fl);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }

  function tone(out, t, { type = 'sine', f = 200, to, dur = 0.2, gain = 0.3, attack = 0.005, lp } = {}) {
    let dest = env(out, t, gain, attack, dur);
    if (lp) dest = filt('lowpass', lp, 0.7, dest);
    osc(type, f, t, dur, dest, to);
  }

  const thump = (out, t, f = 90, dur = 0.35, gain = 0.8) => tone(out, t, { f, to: f * 0.35, dur, gain });

  // wet FM squelch
  function squelch(out, t, { f = 220, dur = 0.22, gain = 0.3, rate = 34, depth = 1.4 } = {}) {
    const g = env(out, t, gain, 0.008, dur);
    const bp = filt('bandpass', f * 2.5, 2.5, g);
    bp.frequency.setValueAtTime(f * 4, t);
    bp.frequency.exponentialRampToValueAtTime(f, t + dur);
    const car = osc('sine', f * R(0.9, 1.1), t, dur, bp, f * 0.5);
    const mod = ac.createGain();
    mod.gain.value = f * depth;
    mod.connect(car.frequency);
    osc('triangle', rate * R(0.8, 1.3), t, dur, mod, rate * 0.4);
    noise(out, t, { dur: dur * 0.8, gain: gain * 0.6, type: 'bandpass', f: f * 6, to: f * 1.5, q: 3 });
  }

  // formant growl: buzzy source through moving vowel filters
  function growl(out, t, { f = 90, dur = 0.6, gain = 0.3, formants = [[500, 900], [1100, 700]], rough = 28, attack = 0.04 } = {}) {
    const g = env(out, t, gain, attack, dur);
    const am = ac.createGain();
    am.gain.value = 0.7;
    const lfo = ac.createGain();
    lfo.gain.value = 0.4;
    lfo.connect(am.gain);
    osc('square', rough * R(0.8, 1.2), t, dur, lfo);
    for (const [a, c] of formants) {
      const bp = filt('bandpass', a, 5, g);
      bp.frequency.setValueAtTime(a * R(0.9, 1.1), t);
      bp.frequency.linearRampToValueAtTime(c * R(0.9, 1.1), t + dur);
      am.connect(bp);
    }
    osc('sawtooth', f * R(0.95, 1.05), t, dur, am, f * 0.7);
  }

  // granular chitter: tiny resonant clicks
  function chitter(out, t, { n = 8, span = 0.25, f = 2400, gain = 0.2 } = {}) {
    for (let i = 0; i < n; i++) noise(out, t + Math.random() * span, { dur: R(0.008, 0.025), gain: gain * R(0.4, 1), type: 'bandpass', f: f * R(0.6, 1.6), q: 9, attack: 0.001 });
  }

  // bowed metal: slow inharmonic partials
  function bowed(out, t, { f = 220, dur = 6, gain = 0.08, partials = [1, 2.756, 5.404, 8.93] } = {}) {
    partials.forEach((p, i) => {
      const g = env(out, t, gain / (i + 1) ** 1.3, dur * 0.45, dur);
      const o = osc('sine', f * p, t, dur, g);
      const v = ac.createGain();
      v.gain.value = f * p * 0.004;
      v.connect(o.frequency);
      osc('sine', R(3, 6), t, dur, v);
    });
  }

  // struck bone
  function bone(out, t, f = 700, gain = 0.2) {
    tone(out, t, { f, to: f * 0.92, dur: 0.09, gain, attack: 0.001 });
    tone(out, t, { f: f * 2.41, dur: 0.045, gain: gain * 0.5, attack: 0.001 });
    noise(out, t, { dur: 0.02, gain: gain * 0.6, type: 'highpass', f: 3000, attack: 0.001 });
  }

  return { noise, tone, thump, squelch, growl, chitter, bowed, bone, env, filt, R };
}
