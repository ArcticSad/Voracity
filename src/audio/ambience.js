// Quiet per-biome bed (wind, drips, insects, embers, bone ticks) and the own Heart's beat up close.
const BIOMES = {
  dunes: { wind: [420, 0.8, 0.55], insects: 0.15 },
  boneflats: { wind: [620, 2.2, 0.9], ticks: 0.5 },
  redmarsh: { wind: [300, 0.8, 0.5], drips: 0.9, insects: 0.8 },
  fungal: { wind: [260, 0.9, 0.45], drips: 0.6, insects: 0.5 },
  reef: { wind: [340, 0.9, 0.5], drips: 0.35, ticks: 0.2 },
  archive: { wind: [760, 2.6, 0.8], ticks: 0.3 },
  caldera: { wind: [180, 0.7, 0.55], embers: 3 },
};

export function createAmbience(ac, s, out, now) {
  const level = ac.createGain();
  level.gain.value = 0;
  level.connect(out);
  const wind = ac.createGain();
  wind.gain.value = 0;
  const band = ac.createBiquadFilter();
  band.type = 'bandpass'; band.frequency.value = 400; band.Q.value = 0.8;
  const beats = ac.createGain();
  beats.connect(out);
  const src = ac.createBufferSource();
  const len = ac.sampleRate * 3, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0, last = 0; i < len; i++) { last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04; d[i] = last * 4; }
  // crossfade the seam so the loop never clicks
  for (let i = 0; i < 2000; i++) d[len - 2000 + i] = d[len - 2000 + i] * (1 - i / 2000) + d[0] * (i / 2000);
  src.buffer = buf; src.loop = true;
  src.connect(band); band.connect(wind); wind.connect(level); src.start();

  let biome = null, near = 0, clock = 0, nextBeat = 0;
  const chance = (rate, dt) => rate && Math.random() < rate * dt;

  return {
    set(id, heartNear = 0) {
      const next = BIOMES[id] ? id : null;
      near = next ? heartNear : 0;
      if (next === biome) return;
      biome = next;
      const t = now(), b = BIOMES[biome];
      level.gain.setTargetAtTime(b ? 1 : 0, t, 1.2);
      if (b) { band.frequency.setTargetAtTime(b.wind[0], t, 1); band.Q.setTargetAtTime(b.wind[1], t, 1); }
    },
    update(dt) {
      const b = BIOMES[biome];
      if (!b) return;
      const t = now();
      clock += dt;
      const gust = 0.65 + 0.35 * Math.sin(clock * 0.37) * Math.sin(clock * 0.13 + 2);
      wind.gain.setTargetAtTime(0.16 * b.wind[2] * gust, t, 0.4);
      if (chance(b.drips, dt)) s.tone(level, t + 0.02, { f: s.R(900, 1600), to: s.R(380, 600), dur: s.R(0.06, 0.14), gain: s.R(0.02, 0.05), attack: 0.004 });
      if (chance(b.insects, dt)) {
        const f = s.R(3600, 5200), n = 3 + (Math.random() * 7 | 0);
        for (let i = 0; i < n; i++) s.tone(level, t + 0.02 + i * 0.055, { f, dur: 0.035, gain: 0.006, attack: 0.008 });
      }
      if (chance(b.embers, dt)) s.noise(level, t + 0.02, { dur: s.R(0.01, 0.04), gain: s.R(0.03, 0.1), type: 'bandpass', f: s.R(1200, 2600), q: 3, attack: 0.001 });
      if (chance(b.ticks, dt)) s.bone(level, t + 0.02, s.R(500, 1200), s.R(0.015, 0.04));
      if (near > 0.05 && t >= nextBeat) {
        nextBeat = t + 1.15;
        s.thump(beats, t + 0.02, 66, 0.3, 0.4 * near);
        s.thump(beats, t + 0.24, 56, 0.38, 0.28 * near);
        s.squelch(beats, t + 0.02, { f: 70, dur: 0.25, gain: 0.08 * near, rate: 9 });
      }
    },
  };
}
