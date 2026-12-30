// Sound recipes. Each entry: [max simultaneous voices, min seconds between starts, length, play(s, out, t, event)].
// TRIM sets each sound's level (measured offline): UI < unit hits < explosions.
export const TRIM = {
  ui_hover: 0.85, ui_click: 1.11, ui_place: 1.71, ui_deny: 1.2, ui_card: 0.75, ui_pick: 0.55,
  ui_boon: 0.68, ui_offer: 0.78, ui_alert: 0.42, hit: 11.98, shoot_quill: 14.47, shoot_sting: 16.94,
  shoot_bile: 2.86, shoot_arc: 13.18, attack: 25.48, death: 24.13, boom: 1.26, bile: 1.54,
  shout: 2.2, song: 1,
  volatile: 3.37, arc: 5.82, heal: 1.08, hatch: 6.78, hatch_big: 1.54, hatch_huge: 1.06,
  place: 2.48, grown: 4.23, demolished: 7.08, craft: 11.34, power_rage: 1.36, power_miasma: 2.56,
  power_quake: 1.01, power_spawnrain: 1.44, power_replicate: 1.5, power_graft: 1.5, power_stasis: 1.4, power_unravel: 1.3, milestone: 1.88, offer: 1.43, evolved: 1.01, alert: 3.2,
  heartHit: 1.91, reject: 2.58, win: 2.54, lose: 0.87, boss_roar: 1.84, throes: 3.2, omen_warn: 1.1, omen_open: 1.71, omen_ours: 1.81, omen_theirs: 1.9, heart_death: 1.38,
  hazard_worm_warn: 0.94, hazard_worm: 1.3, hazard_eruption_warn: 1.24, hazard_eruption: 1.23, hazard_leech_warn: 5.88, hazard_leech: 4.25,
  hazard_spores_warn: 3.47, hazard_spores: 1.81, hazard_bonewind_warn: 3.39, hazard_bonewind: 3.13, worm_breach: 1.83,
};
export const BIG = new Set(['ravager', 'bombard', 'behemoth', 'mindreaver', 'alpha']);
export const HUGE = new Set(['behemoth', 'mindreaver', 'alpha']);

export const SOUNDS = {
  shout: [3, 0.25, 0.7, (s, o, t) => {
    s.tone(o, t, { type: 'sawtooth', f: s.R(196, 220), to: 147, dur: 0.55, gain: 0.14, attack: 0.04, lp: 1400 });
    s.tone(o, t + 0.02, { f: s.R(392, 440), to: 294, dur: 0.5, gain: 0.1, attack: 0.05 });
    s.noise(o, t, { dur: 0.4, gain: 0.12, type: 'bandpass', f: 800, to: 300, q: 1.2 });
  }],
  song: [1, 2.5, 1.6, (s, o, t) => [294, 370, 440].forEach((f, i) => s.tone(o, t + i * 0.12, { f: f * s.R(0.995, 1.005), dur: 1.2, gain: 0.025, attack: 0.4 }))],
  hit: [5, 0.045, 0.15, (s, o, t, e) => {
    s.noise(o, t, { dur: 0.07, gain: e.big ? 0.4 : 0.22, type: 'bandpass', f: s.R(900, 2200), q: 1.5 });
    s.tone(o, t, { f: s.R(130, 200), to: 60, dur: 0.09, gain: e.big ? 0.3 : 0.14 });
  }],
  shoot_quill: [4, 0.06, 0.2, (s, o, t) => {
    s.noise(o, t, { dur: 0.13, gain: 0.16, type: 'bandpass', f: s.R(2000, 2800), to: 700, q: 2 });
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
    // gains are small because TRIM.attack lifts this whole recipe
    if (BIG.has(e.kind)) { s.thump(o, t + 0.05, 75, 0.35, 0.05); s.noise(o, t + 0.05, { dur: 0.3, gain: 0.03, f: 500, src: 'brown' }); }
  }],
  death: [5, 0.06, 0.5, (s, o, t, e) => {
    const huge = HUGE.has(e.kind), big = BIG.has(e.kind);
    if (big) o = s.pad(o, huge ? 0.45 : 0.4); // big bodies are already far louder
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
  hatch_big: [2, 0.2, 0.9, (s, o, t) => {
    s.squelch(o, t, { f: 130, dur: 0.4, gain: 0.4, rate: 18 });
    s.thump(o, t + 0.05, 85, 0.35, 0.5);
    s.growl(o, t + 0.25, { f: s.R(120, 150), dur: 0.55, gain: 0.35, formants: [[600, 900], [1400, 1100]], attack: 0.08 });
  }],
  hatch_huge: [2, 0.4, 2, (s, o, t) => {
    s.squelch(o, t, { f: 70, dur: 0.8, gain: 0.45, rate: 11 });
    s.thump(o, t + 0.1, 70, 0.9, 0.8);
    s.growl(o, t + 0.4, { f: 62, dur: 1.5, gain: 0.55, formants: [[350, 700], [900, 1300]], rough: 19, attack: 0.25 });
  }],
  boss_roar: [1, 2, 4, (s, o, t) => {
    for (const [i, f] of [43, 57, 86].entries()) s.growl(o, t + i * 0.08, { f, dur: 3.4, gain: 0.45, formants: [[280, 620], [800, 1150], [1500, 900]], rough: 17 + i * 6, attack: 0.5 });
    s.bed(o, t, { dur: 3.6, gain: 0.5, type: 'lowpass', f: 500, to: 120, src: 'brown', attack: 0.5, release: 1.8 });
    s.thump(o, t + 0.4, 60, 1.6, 0.8);
  }],
  throes: [1, 2, 4, (s, o, t) => {
    // a fist closing, a held breath, then many small mouths
    s.thump(o, t, 82, 0.3, 0.9); s.thump(o, t + 0.17, 64, 0.5, 0.9);
    s.growl(o, t + 0.1, { f: 68, dur: 1.7, gain: 0.5, formants: [[420, 260], [1000, 620]], rough: 21, attack: 0.15 });
    for (let i = 0; i < 7; i++) s.growl(o, t + 0.9 + i * 0.13, { f: 150 + (i * 53) % 120, dur: 0.5, gain: 0.11, formants: [[700, 1200], [1700, 2300]], rough: 30, attack: 0.04 });
  }],
  heart_death: [1, 2, 6, (s, o, t) => {
    // three failing beats, the burst, then the long sigh
    [0, 0.55, 1.35].forEach((at, i) => { s.thump(o, t + at, 70 - i * 8, 0.35, 0.8); s.thump(o, t + at + 0.16, 56 - i * 6, 0.4, 0.55); });
    s.thump(o, t + 2.1, 90, 2, 1);
    s.noise(o, t + 2.1, { dur: 3, gain: 0.8, f: 1800, to: 70, src: 'brown' });
    for (let i = 0; i < 10; i++) s.squelch(o, t + 2.1 + s.R(0, 1.2), { f: s.R(70, 300), dur: s.R(0.2, 0.5), gain: 0.2 });
    s.growl(o, t + 2.4, { f: 90, dur: 3.2, gain: 0.4, formants: [[700, 300], [1200, 600]], rough: 8, attack: 0.3 });
  }],
  horn: [1, 3, 2.6, (s, o, t) => {
    s.horn(o, t, { f: 98, dur: 1.1, gain: 0.4 });
    s.horn(o, t + 1.0, { f: 130.8, dur: 1.5, gain: 0.45, release: 0.8 });
  }],
  hazard_worm_warn: [1, 2, 6, (s, o, t, e) => {
    const d = Math.min(7, e.warn ?? 6);
    s.bed(o, t, { dur: d, gain: 1, type: 'lowpass', f: 90, to: 240, src: 'brown', attack: d * 0.6, release: 0.6, rate: 5, depth: 0.5 });
    s.growl(o, t + d * 0.35, { f: 41, dur: d * 0.6, gain: 0.3, formants: [[180, 320], [420, 600]], rough: 7, attack: d * 0.3 });
  }],
  hazard_worm: [1, 2, 6, (s, o, t, e) => {
    const d = Math.min(8, e.dur ?? 5.5);
    s.bed(o, t, { dur: d, gain: 0.8, type: 'lowpass', f: 220, src: 'brown', attack: 0.4, release: 1.2, rate: 7, depth: 0.4 });
    s.bed(o, t, { dur: d, gain: 0.12, f: 1100, q: 0.6, attack: 1, release: 1.5, rate: 3, depth: 0.5 });
  }],
  worm_breach: [2, 0.4, 2.4, (s, o, t) => {
    s.thump(o, t, 80, 1.2, 1);
    s.noise(o, t, { dur: 1.8, gain: 0.7, f: 2200, to: 150, src: 'brown', attack: 0.02 });
    s.noise(o, t, { dur: 0.8, gain: 0.3, type: 'bandpass', f: 1400, to: 500, q: 0.8, attack: 0.05 });
    s.growl(o, t + 0.1, { f: 66, dur: 1.5, gain: 0.55, formants: [[500, 900], [1500, 800]], rough: 24, attack: 0.1 });
  }],
  hazard_eruption_warn: [1, 2, 5, (s, o, t, e) => {
    const d = Math.min(6, e.warn ?? 5);
    s.bed(o, t, { dur: d, gain: 0.7, type: 'lowpass', f: 100, to: 380, src: 'brown', attack: d * 0.7, release: 0.4 });
    for (let i = 0; i < 22; i++) s.bone(o, t + d * Math.sqrt(Math.random()) * 0.95, s.R(160, 420), 0.1);
  }],
  hazard_eruption: [1, 2, 4.5, (s, o, t) => {
    s.thump(o, t, 95, 1.4, 1);
    s.noise(o, t, { dur: 3.6, gain: 0.8, f: 2600, to: 90, src: 'brown' });
    s.bed(o, t + 0.1, { dur: 3.8, gain: 0.22, f: 900, to: 400, q: 0.6, attack: 0.1, release: 2.5 });
    for (let i = 0; i < 30; i++) s.noise(o, t + s.R(0.2, 3.2), { dur: 0.04, gain: s.R(0.05, 0.18), type: 'bandpass', f: s.R(900, 2400), q: 2 });
  }],
  hazard_leech_warn: [1, 2, 5, (s, o, t, e) => {
    const d = Math.min(6, e.warn ?? 5);
    s.bed(o, t, { dur: d, gain: 0.3, f: 300, to: 900, q: 1.2, src: 'brown', attack: d * 0.6, release: 0.8, rate: 2.5, depth: 0.5 });
    for (let i = 0; i < 16; i++) s.squelch(o, t + d * i / 17, { f: s.R(90, 220), dur: 0.22, gain: 0.08 + i * 0.008 });
  }],
  hazard_leech: [1, 2, 15, (s, o, t, e) => {
    const d = Math.min(16, e.dur ?? 15);
    s.bed(o, t, { dur: d, gain: 0.25, f: 420, q: 1.2, src: 'brown', attack: 1, release: 2.5, rate: 0.7, depth: 0.6 });
    for (let at = 0.2; at < d - 1.5; at += s.R(0.12, 0.4)) s.squelch(o, t + at, { f: s.R(110, 420), dur: s.R(0.1, 0.25), gain: s.R(0.05, 0.16), rate: s.R(20, 50) });
  }],
  hazard_spores_warn: [1, 2, 5, (s, o, t) => {
    s.bed(o, t, { dur: 4.5, gain: 0.22, f: 1500, to: 2400, q: 1.4, attack: 2.5, release: 1.5 });
    for (let i = 0; i < 5; i++) s.squelch(o, t + i * 0.7, { f: 90 + i * 12, dur: 0.5, gain: 0.2, rate: 9 });
  }],
  hazard_spores: [1, 2, 25, (s, o, t, e) => {
    const d = Math.min(26, e.dur ?? 25);
    s.bed(o, t, { dur: d, gain: 0.14, f: 1800, q: 0.9, attack: 2, release: 5, rate: 0.23, depth: 0.45 });
    for (let at = 0.5; at < d - 3; at += s.R(0.5, 1.4)) s.tone(o, t + at, { f: s.R(620, 1250), to: s.R(520, 900), dur: s.R(0.5, 1.1), gain: s.R(0.015, 0.045), attack: 0.15 });
  }],
  hazard_bonewind_warn: [1, 2, 5, (s, o, t, e) => {
    const d = Math.min(6, e.warn ?? 5);
    s.bed(o, t, { dur: d, gain: 0.5, f: 300, to: 850, q: 2.5, attack: d * 0.75, release: 0.6, rate: 0.6, depth: 0.25 });
    for (let i = 0; i < 14; i++) s.bone(o, t + d * (0.35 + 0.6 * Math.random()), s.R(380, 900), 0.09);
  }],
  hazard_bonewind: [1, 2, 20, (s, o, t, e) => {
    const d = Math.min(21, e.dur ?? 20);
    s.bed(o, t, { dur: d, gain: 0.5, f: 520, q: 3, attack: 1, release: 3.5, rate: 0.31, depth: 0.4 });
    s.bed(o, t, { dur: d, gain: 0.22, f: 900, q: 7, attack: 2, release: 4, rate: 0.19, depth: 0.3 });
    for (let at = 0.2; at < d - 2; at += s.R(0.15, 0.6)) s.bone(o, t + at, s.R(400, 1300), s.R(0.03, 0.1));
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
  // Omens: a strand rising a fifth at a time; opening; ours; theirs
  omen_warn: [1, 4, 5, (s, o, t) => {
    s.thump(o, t, 58, 1.6, 0.6);
    [98, 147, 220.5, 330.7].forEach((f, i) => s.bowed(o, t + i * 0.42, { f, dur: 3.2 - i * 0.4, gain: 0.1 }));
    for (let i = 0; i < 12; i++) s.tone(o, t + 1.2 + i * 0.09, { type: 'triangle', f: 660 * Math.pow(1.0595, [0, 7, 12, 3, 10, 15][i % 6]), dur: 0.4, gain: 0.03, attack: 0.01, lp: 3200 });
  }],
  omen_open: [1, 2, 2.5, (s, o, t) => {
    s.squelch(o, t, { f: 90, dur: 0.9, gain: 0.4, rate: 6 });
    [294, 441].forEach((f, i) => s.bowed(o, t + 0.1 + i * 0.14, { f, dur: 1.5, gain: 0.09 }));
  }],
  omen_ours: [1, 1, 3, (s, o, t) => {
    s.thump(o, t, 74, 0.8, 0.5);
    [220, 277.2, 329.6, 440, 554.4].forEach((f, i) => s.tone(o, t + i * 0.1, { type: 'triangle', f, dur: 1.4, gain: 0.09, attack: 0.02, lp: 3000 }));
    s.bowed(o, t + 0.2, { f: 220, dur: 2.2, gain: 0.1 });
  }],
  omen_theirs: [1, 1, 3, (s, o, t) => {
    s.thump(o, t, 60, 1, 0.5);
    [233, 220, 185, 146.8].forEach((f, i) => s.bowed(o, t + i * 0.24, { f, dur: 1.3, gain: 0.1 }));
  }],
  power_replicate: [2, 0.5, 2, (s, o, t) => {
    for (let i = 0; i < 9; i++) { s.tone(o, t + i * 0.07, { type: 'triangle', f: 220 * Math.pow(1.122, i), dur: 0.5, gain: 0.1, attack: 0.01, lp: 2600 }); s.squelch(o, t + i * 0.07, { f: 130 + i * 25, dur: 0.18, gain: 0.16 }); }
  }],
  power_graft: [2, 0.5, 2.5, (s, o, t) => {
    [196, 294, 392].forEach((f, i) => s.bowed(o, t + i * 0.12, { f, dur: 2, gain: 0.1 }));
    s.squelch(o, t, { f: 100, dur: 0.9, gain: 0.35, rate: 8 });
  }],
  power_stasis: [2, 0.5, 2.5, (s, o, t) => {
    s.noise(o, t, { dur: 1.2, gain: 0.3, type: 'bandpass', f: 200, to: 3800, q: 4, attack: 0.5 });
    [880, 1318, 1760].forEach((f, i) => s.tone(o, t + 0.3 + i * 0.05, { type: 'sine', f, dur: 2, gain: 0.06, attack: 0.05, lp: 4000 }));
    s.thump(o, t + 0.25, 60, 0.9, 0.7);
  }],
  power_unravel: [2, 0.5, 2.5, (s, o, t) => {
    for (let i = 0; i < 16; i++) s.bone(o, t + 0.45 + i * 0.03 + s.R(0, 0.02), s.R(500, 1900), 0.18);
    s.noise(o, t, { dur: 1, gain: 0.4, type: 'bandpass', f: 3000, to: 160, q: 3, attack: 0.3 });
    s.thump(o, t + 0.5, 70, 1.1, 0.9);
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
  alert: (s, o, t) => SOUNDS.horn[3](s, o, t),
  offer: (s, o, t) => SOUNDS.offer[3](s, o, t),
  boon: (s, o, t) => { UI_SOUNDS.pick(s, o, t); s.growl(o, t + 0.05, { f: 73.4, dur: 1.1, gain: 0.25, formants: [[350, 800], [800, 1150]], rough: 6, attack: 0.2 }); },
  card: (s, o, t) => { s.noise(o, t, { dur: 0.35, gain: 0.16, type: 'bandpass', f: 600, to: 3200, q: 1.5, attack: 0.15 }); s.bowed(o, t, { f: 440, dur: 1.4, gain: 0.07 }); },
  pick: (s, o, t) => { s.thump(o, t, 90, 0.6, 0.6); s.squelch(o, t, { f: 120, dur: 0.4, gain: 0.3 }); [293.7, 440, 587].forEach((f, i) => s.tone(o, t + i * 0.07, { type: 'triangle', f, dur: 1.2, gain: 0.1, attack: 0.05 })); },
};
