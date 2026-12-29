// Sound recipes. Each entry: [max simultaneous voices, min seconds between starts, length, play(s, out, t, event)].
const BIG = new Set(['ravager', 'bombard', 'behemoth', 'mindreaver', 'alpha']);
const HUGE = new Set(['behemoth', 'mindreaver', 'alpha']);

export const SOUNDS = {
  hit: [5, 0.045, 0.15, (s, o, t, e) => {
    s.noise(o, t, { dur: 0.07, gain: e.big ? 0.4 : 0.22, type: 'bandpass', f: s.R(900, 2200), q: 1.5 });
    s.tone(o, t, { f: s.R(130, 200), to: 60, dur: 0.09, gain: e.big ? 0.3 : 0.14 });
  }],
  shoot_quill: [4, 0.06, 0.2, (s, o, t) => {
    s.noise(o, t, { dur: 0.13, gain: 0.16, type: 'bandpass', f: s.R(3200, 4600), to: 900, q: 4 });
    s.tone(o, t, { f: 420, to: 90, dur: 0.05, gain: 0.12 });
  }],
  shoot_sting: [3, 0.08, 0.2, (s, o, t) => s.tone(o, t, { type: 'sawtooth', f: s.R(900, 1300), to: 300, dur: 0.12, gain: 0.09, lp: 3000 })],
  shoot_bile: [3, 0.1, 0.45, (s, o, t) => {
    s.squelch(o, t, { f: s.R(130, 180), dur: 0.3, gain: 0.32, rate: 22 });
    s.thump(o, t, 120, 0.2, 0.35);
  }],
  shoot_arc: [3, 0.1, 0.3, (s, o, t) => zap(s, o, t, 0.16)],
  attack: [4, 0.07, 0.15, (s, o, t, e) => {
    s.noise(o, t, { dur: 0.1, gain: 0.12, type: 'bandpass', f: 700, to: 2600, q: 2, attack: 0.04 });
    if (BIG.has(e.kind)) { s.thump(o, t + 0.05, 75, 0.35, 0.55); s.noise(o, t + 0.05, { dur: 0.3, gain: 0.3, f: 500, src: 'brown' }); }
  }],
  death: [5, 0.06, 0.5, (s, o, t, e) => {
    const huge = HUGE.has(e.kind), big = BIG.has(e.kind);
    s.squelch(o, t, { f: huge ? 90 : big ? 150 : s.R(250, 380), dur: huge ? 0.6 : big ? 0.35 : 0.16, gain: 0.3 });
    if (big || Math.random() < 0.3) s.growl(o, t, { f: huge ? 55 : big ? 85 : s.R(210, 320), dur: huge ? 1.3 : big ? 0.6 : 0.22, gain: huge ? 0.6 : big ? 0.4 : 0.22, formants: [[800, 400], [1900, 900]] });
    if (huge) s.thump(o, t + 0.3, 70, 0.7, 0.7);
  }],
  boom: [3, 0.12, 2.6, (s, o, t, e) => {
    const k = Math.min(1.4, (e.size ?? e.r ?? 2) / 3 + 0.3);
    s.noise(o, t, { dur: 0.09, gain: 0.7 * k, type: 'highpass', f: 900, attack: 0.001 });
    s.thump(o, t, 105, 0.9 * k, 1.0 * k);
    s.thump(o, t + 0.02, 58, 1.4 * k, 0.8 * k);
    s.noise(o, t, { dur: 2.4 * k, gain: 0.9 * k, f: 1400, to: 90, src: 'brown' });
    s.noise(o, t + 0.01, { dur: 0.7, gain: 0.35 * k, f: 3000, to: 250 });
    for (let i = 0; i < 4; i++) s.squelch(o, t + s.R(0.1, 0.8), { f: s.R(90, 260), dur: s.R(0.15, 0.35), gain: 0.2 * k });
    s.chitter(o, t + 0.3, { n: 14, span: 0.9, f: 1300, gain: 0.14 });
  }],
  bile: [3, 0.12, 2, (s, o, t) => {
    s.thump(o, t, 95, 0.5, 0.7);
    s.noise(o, t, { dur: 1.9, gain: 0.3, type: 'highpass', f: 3800, to: 6500, attack: 0.05 });
    s.noise(o, t, { dur: 0.5, gain: 0.5, type: 'bandpass', f: 1200, to: 300, q: 1.2 });
    for (let i = 0; i < 7; i++) s.squelch(o, t + i * 0.09 + s.R(0, 0.1), { f: s.R(140, 420), dur: 0.16, gain: 0.18 });
  }],
  volatile: [3, 0.08, 0.8, (s, o, t) => {
    s.thump(o, t, 160, 0.35, 0.6);
    s.noise(o, t, { dur: 0.6, gain: 0.6, f: 4000, to: 200 });
    s.squelch(o, t, { f: 200, dur: 0.25, gain: 0.25 });
  }],
  arc: [3, 0.08, 0.6, (s, o, t) => { zap(s, o, t, 0.32); zap(s, o, t + 0.07, 0.18); }],
  heal: [2, 0.35, 0.9, (s, o, t) => { s.tone(o, t, { f: s.R(520, 600), dur: 0.8, gain: 0.05, attack: 0.2 }); s.tone(o, t + 0.1, { f: s.R(780, 900), dur: 0.7, gain: 0.04, attack: 0.2 }); }],
  hatch: [3, 0.12, 0.45, (s, o, t) => {
    s.chitter(o, t, { n: 7, span: 0.12, f: 1800, gain: 0.3 });
    s.squelch(o, t + 0.08, { f: s.R(200, 300), dur: 0.24, gain: 0.3 });
    s.growl(o, t + 0.2, { f: s.R(260, 340), dur: 0.2, gain: 0.14, formants: [[1200, 1800], [2600, 2000]] });
  }],
  place: [3, 0.04, 0.4, (s, o, t) => { s.squelch(o, t, { f: s.R(110, 160), dur: 0.25, gain: 0.35, rate: 20 }); s.thump(o, t, 80, 0.2, 0.4); }],
  grown: [2, 0.25, 0.9, (s, o, t) => { s.squelch(o, t, { f: 110, dur: 0.45, gain: 0.25, rate: 14 }); s.growl(o, t + 0.1, { f: s.R(70, 100), dur: 0.7, gain: 0.3, formants: [[300, 700], [900, 1400]], attack: 0.3 }); }],
  demolished: [2, 0.08, 0.5, (s, o, t) => { s.squelch(o, t, { f: 140, dur: 0.3, gain: 0.3 }); s.noise(o, t, { dur: 0.4, gain: 0.3, f: 900, to: 120, src: 'brown' }); }],
  craft: [1, 0.9, 0.4, (s, o, t) => { s.squelch(o, t, { f: s.R(80, 130), dur: 0.3, gain: 0.07, rate: 12 }); }],
  power_rage: [2, 0.5, 2, (s, o, t) => {
    for (let i = 0; i < 3; i++) s.growl(o, t + i * 0.07, { f: 70 + i * 33, dur: 1.5, gain: 0.5, formants: [[600, 1100], [1300, 1700]], rough: 34 });
    s.thump(o, t, 80, 0.9, 0.8);
  }],
  power_miasma: [2, 0.5, 4, (s, o, t) => {
    s.noise(o, t, { dur: 4, gain: 0.3, type: 'bandpass', f: 2600, to: 700, q: 1, attack: 0.4 });
    for (let i = 0; i < 14; i++) s.squelch(o, t + s.R(0, 2.8), { f: s.R(120, 400), dur: 0.2, gain: 0.1 });
  }],
  power_quake: [2, 0.5, 3, (s, o, t) => {
    s.noise(o, t, { dur: 2.8, gain: 1.1, f: 400, to: 60, src: 'brown' });
    for (let i = 0; i < 4; i++) { s.thump(o, t + i * 0.13, 75 - i * 8, 1.1, 0.9); s.noise(o, t + i * 0.13, { dur: 0.3, gain: 0.3, type: 'bandpass', f: 900, to: 200 }); }
  }],
  power_spawnrain: [2, 0.5, 2.5, (s, o, t) => {
    s.noise(o, t, { dur: 0.8, gain: 0.3, type: 'bandpass', f: 4000, to: 500, q: 3, attack: 0.3 });
    for (let i = 0; i < 8; i++) { const at = t + 0.4 + i * 0.09; s.thump(o, at, s.R(80, 130), 0.25, 0.45); s.squelch(o, at, { f: s.R(150, 300), dur: 0.2, gain: 0.2 }); }
  }],
  milestone: [1, 1, 2.5, (s, o, t) => [146.8, 220, 293.7].forEach((f, i) => s.tone(o, t + i * 0.16, { type: 'sawtooth', f, dur: 1.8 - i * 0.2, gain: 0.14, attack: 0.12, lp: 1100 }))],
  offer: [1, 1, 3, (s, o, t) => { [587, 880, 1175].forEach((f, i) => s.bowed(o, t + i * 0.1, { f: f / 2, dur: 2.6, gain: 0.07 })); s.thump(o, t, 70, 0.8, 0.5); }],
  evolved: [1, 1, 3, (s, o, t) => {
    for (const f of [73.4, 110, 146.8, 174.6]) s.growl(o, t, { f, dur: 2.6, gain: 0.24, formants: [[350, 800], [800, 1150]], rough: 6, attack: 0.8 });
    s.squelch(o, t, { f: 90, dur: 0.8, gain: 0.3, rate: 9 });
    s.thump(o, t + 1, 70, 1.2, 0.7);
  }],
  alert: [1, 2.5, 1.2, (s, o, t) => {
    for (const [at, f] of [[0, 196], [0.34, 185]]) { s.tone(o, t + at, { type: 'sawtooth', f, to: f * 0.96, dur: 0.45, gain: 0.22, attack: 0.04, lp: 1500 }); s.tone(o, t + at, { type: 'square', f: f * 1.5, dur: 0.4, gain: 0.07, attack: 0.04, lp: 1200 }); }
  }],
  heartHit: [1, 0.9, 0.8, (s, o, t) => { s.thump(o, t, 72, 0.3, 0.9); s.thump(o, t + 0.2, 60, 0.4, 0.7); }],
  reject: [1, 0.15, 0.3, (s, o, t) => { s.tone(o, t, { type: 'square', f: 130, dur: 0.11, gain: 0.14, lp: 800 }); s.tone(o, t + 0.12, { type: 'square', f: 98, dur: 0.16, gain: 0.14, lp: 800 }); }],
  win: [1, 3, 6, (s, o, t) => [146.8, 220, 293.7, 370, 440].forEach((f, i) => s.tone(o, t + i * 0.25, { type: 'sawtooth', f, dur: 4.5, gain: 0.11, attack: 0.5, lp: 1300 }))],
  lose: [1, 3, 6, (s, o, t) => { [146.8, 138.6, 103.8, 73.4].forEach((f, i) => s.tone(o, t + i * 0.55, { type: 'sawtooth', f, to: f * 0.94, dur: 3, gain: 0.14, attack: 0.3, lp: 700 })); s.thump(o, t + 2.2, 55, 2, 0.8); }],
};

function zap(s, o, t, gain) {
  s.noise(o, t, { dur: 0.16, gain, type: 'bandpass', f: s.R(2500, 5000), to: 700, q: 2, attack: 0.001 });
  s.tone(o, t, { type: 'sawtooth', f: s.R(1500, 2400), to: 80, dur: 0.14, gain: gain * 0.5 });
  s.chitter(o, t + 0.02, { n: 9, span: 0.2, f: 4200, gain: gain * 0.9 });
}

export const UI_SOUNDS = {
  hover: (s, o, t) => s.bone(o, t, 1500, 0.05),
  click: (s, o, t) => s.bone(o, t, 820, 0.2),
  place: (s, o, t) => { s.squelch(o, t, { f: 180, dur: 0.14, gain: 0.22 }); s.bone(o, t, 420, 0.15); },
  deny: (s, o, t) => SOUNDS.reject[3](s, o, t),
  card: (s, o, t) => { s.noise(o, t, { dur: 0.35, gain: 0.16, type: 'bandpass', f: 600, to: 3200, q: 1.5, attack: 0.15 }); s.bowed(o, t, { f: 440, dur: 1.4, gain: 0.07 }); },
  pick: (s, o, t) => { s.thump(o, t, 90, 0.6, 0.6); s.squelch(o, t, { f: 120, dur: 0.4, gain: 0.3 }); [293.7, 440, 587].forEach((f, i) => s.tone(o, t + i * 0.07, { type: 'triangle', f, dur: 1.2, gain: 0.1, attack: 0.05 })); },
};
