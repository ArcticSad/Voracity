// Offline audio check against the dev server: renders every sound, the score and a 60-voice battle,
// measures them and draws spectrograms. node scripts/audio-check.mjs [--calibrate] [url]
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';

const url = process.argv.slice(2).find((a) => !a.startsWith('--')) || 'http://localhost:5210';
const calibrate = process.argv.includes('--calibrate');
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));
page.on('console', (m) => m.type() === 'log' && console.log(m.text()));
await page.goto(`${url}/src/config/hazards.js`);

const out = await page.evaluate(async (calibrate) => {
  const { createAudio } = await import('/src/audio/audio.js');
  const { TRIM, SOUNDS } = await import('/src/audio/sounds.js');
  const SR = 48000;
  let seed = 1;
  Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const ev = (type, x = {}) => ({ type, team: 0, x: 0, y: 0, ...x });
  const L = { x: 0, y: 0, zoom: 14 };
  const hz = (kind, phase, x = {}) => ev('hazard', { kind, phase, x: undefined, warn: 5, dur: { worm: 5.5, eruption: 4, leech: 15, spores: 25, bonewind: 20 }[kind], ...x });
  // name, trim key, target momentary loudness (LUFS), seconds, trigger
  const list = [];
  const add = (name, key, target, secs, fire) => list.push({ name, key, target, secs, fire });
  const h = (name, e, target, secs, key = name) => add(name, key, target, secs, (a) => a.handle(e, L));
  for (const n of ['hover', 'click', 'place', 'deny', 'card', 'pick', 'boon', 'offer', 'alert']) {
    add('ui_' + n, 'ui_' + n, { hover: -45, click: -36, place: -34, deny: -31, card: -29, pick: -25, boon: -23, offer: -23, alert: -18 }[n], 4, (a) => a.ui(n));
  }
  h('hit', ev('hit'), -23, 1); add('attack_big', 'attack', null, 1.5, (a) => a.handle(ev('attack', { kind: 'behemoth' }), L)); add('hit_big', 'hit', null, 1, (a) => a.handle(ev('hit', { big: true }), L));
  for (const k of ['quill', 'sting', 'bile', 'arc']) h('shoot_' + k, ev('shoot', { kind: k }), -24, 1.5);
  h('attack', ev('attack', { kind: 'gnawer' }), -28, 1);
  h('death', ev('death', { kind: 'gnawer' }), -22, 1.5); add('death_huge', 'death', null, 2.5, (a) => a.handle(ev('death', { kind: 'behemoth' }), L));
  h('boom', ev('destroyed', { kind: 'pit', size: 3 }), -13, 5);
  h('bile', ev('explode', { kind: 'bile' }), -15, 4);
  h('volatile', ev('explode', { kind: 'volatile' }), -17, 2);
  h('arc', ev('arc'), -23, 1.5);
  h('heal', ev('heal'), -34, 2);
  h('hatch', ev('hatch', { kind: 'gnawer' }), -27, 1.5);
  h('hatch_big', ev('hatch', { kind: 'ravager' }), -22, 2);
  h('hatch_huge', ev('hatch', { kind: 'behemoth' }), -18, 3);
  h('place', ev('place'), -25, 1.5);
  h('grown', ev('grown'), -26, 2);
  h('demolished', ev('demolished'), -24, 1.5);
  h('craft', ev('craft'), -38, 1);
  for (const [k, t] of [['rage', -17], ['miasma', -19], ['quake', -14], ['spawnrain', -18]]) h('power_' + k, ev('power', { id: k }), t, 6);
  h('milestone', ev('milestone'), -21, 4); h('offer', ev('offer'), -21, 4); h('evolved', ev('evolved'), -18, 4);
  h('alert', ev('alert'), -19, 2); h('heartHit', ev('heartHit'), -17, 2); h('reject', ev('reject'), -27, 1);
  h('win', ev('gameover', { winner: 0 }), -17, 7); h('lose', ev('gameover', { winner: 1 }), -17, 7);
  h('boss_roar', ev('boss', { phase: 'roar' }), -13, 6);
  h('throes', ev('throes', { stage: 1, team: 1 }), -14, 5);
  h('omen_warn', ev('omen', { phase: 'warn', id: 'bloom' }), -19, 6);
  h('omen_open', ev('omen', { phase: 'open', id: 'bloom' }), -20, 5);
  h('omen_ours', ev('omen', { phase: 'claimed', id: 'bloom', team: 0 }), -18, 5);
  h('omen_theirs', ev('omen', { phase: 'claimed', id: 'bloom', team: 1 }), -18, 5);
  h('heart_death', ev('destroyed', { kind: 'heart', size: 4 }), -12, 8);
  for (const k of ['worm', 'eruption', 'leech', 'spores', 'bonewind']) {
    h(`hazard_${k}_warn`, hz(k, 'warn'), -19, 8);
    h(`hazard_${k}`, hz(k, 'strike'), { worm: -18, eruption: -14, leech: -21, spores: -25, bonewind: -20 }[k], { worm: 8, eruption: 6, leech: 17, spores: 27, bonewind: 23 }[k]);
  }
  h('worm_breach', hz('worm', 'strike', { breach: { x: 0, y: 0, r: 3 } }), -13, 4);

  async function render(secs, trim, drive, musicVol = 0.6) {
    seed = 7;
    const ac = new OfflineAudioContext(2, Math.ceil(secs * SR), SR);
    let t = 0.05;
    const a = createAudio({ context: ac, clock: () => t, trim });
    a.unlock();
    for (const [k, v] of Object.entries({ master: 0.8, sfx: 0.9, ui: 0.9, music: musicVol })) a.setVolume(k, v);
    drive(a, (v) => { t = v; });
    const b = await ac.startRendering();
    return [b.getChannelData(0), b.getChannelData(1)];
  }

  function biquad(x, [b0, b1, b2, a1, a2]) {
    const y = new Float32Array(x.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) {
      const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
    }
    return y;
  }
  // ITU-R BS.1770 K-weighting at 48 kHz
  const kw = (x) => biquad(biquad(x, [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585]), [1, -2, 1, -1.99004745483398, 0.99007225036621]);
  const db = (p) => 10 * Math.log10(p + 1e-20);
  function loudness(ch) {
    const k = ch.map(kw), win = 0.4 * SR, hop = 0.1 * SR, blocks = [];
    for (let s = 0; s + hop <= k[0].length; s += hop) {
      let p = 0;
      for (const c of k) for (let i = s; i < Math.min(s + win, c.length); i++) p += c[i] * c[i];
      blocks.push(p / win);
    }
    const lk = (p) => -0.691 + db(p);
    const mean = (a) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
    let g = blocks.filter((p) => lk(p) > -70);
    const rel = lk(mean(g)) - 10;
    g = g.filter((p) => lk(p) > rel);
    return { m: lk(Math.max(...blocks)), i: lk(mean(g)) };
  }

  function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const wr = Math.cos(-2 * Math.PI / len), wi = Math.sin(-2 * Math.PI / len);
      for (let i = 0; i < n; i += len) {
        let cr = 1, ci = 0;
        for (let j = 0; j < len / 2; j++) {
          const a = i + j, b = a + len / 2, vr = re[b] * cr - im[b] * ci, vi = re[b] * ci + im[b] * cr;
          re[b] = re[a] - vr; im[b] = im[a] - vi; re[a] += vr; im[a] += vi;
          [cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr];
        }
      }
    }
  }
  const N = 2048;
  function analyse(ch) {
    const x = ch[0].map((v, i) => (v + ch[1][i]) / 2);
    let peak = 0, sum = 0, sq = 0, clip = 0, jump = 0, last = 0;
    for (const c of ch) for (let i = 0; i < c.length; i++) {
      const v = c[i]; peak = Math.max(peak, Math.abs(v)); sum += v; sq += v * v;
      if (Math.abs(v) >= 0.999) clip++;
      if (i) jump = Math.max(jump, Math.abs(v - c[i - 1]));
      if (Math.abs(v) > 1e-3) last = Math.max(last, i);
    }
    const frames = [], avg = new Float64Array(N / 2), hop = Math.max(N / 2, Math.floor(x.length / 300));
    for (let s = 0; s < x.length; s += hop) {
      const re = new Float64Array(N), im = new Float64Array(N);
      for (let i = 0; i < N && s + i < x.length; i++) re[i] = x[s + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
      fft(re, im);
      const mag = new Float32Array(N / 2);
      for (let i = 0; i < N / 2; i++) { mag[i] = Math.hypot(re[i], im[i]) / (N / 4); avg[i] += mag[i] ** 2; }
      frames.push(mag);
    }
    let num = 0, den = 0, all = 0, band = 0, bmax = 0, nb = 0;
    for (let i = 1; i < N / 2; i++) {
      const f = i * SR / N, a = Math.sqrt(avg[i]);
      num += f * a; den += a; all += avg[i];
      if (f >= 2000 && f <= 5000) { band += avg[i]; bmax = Math.max(bmax, avg[i]); nb++; }
    }
    // loudest 5 ms window that drops straight to silence = a chopped tail
    const w = 240, rms = [];
    for (let s = 0; s + w <= x.length; s += w) { let p = 0; for (let i = s; i < s + w; i++) p += x[i] * x[i]; rms.push(db(p / w) / 1); }
    let chop = 0;
    for (let i = 1; i < rms.length; i++) if (rms[i - 1] > -30 && rms[i] < -70) chop++;
    const endTail = Math.max(...rms.slice(-4));
    const startJump = Math.max(...ch.map((c) => { const f = c.findIndex((v) => Math.abs(v) > 1e-6); return f < 0 ? 0 : Math.abs(c[f]); }));
    return {
      peak: 20 * Math.log10(peak + 1e-9), rms: db(sq / (ch[0].length * 2)), dc: sum / (ch[0].length * 2), clip, jump,
      centroid: num / (den || 1), harsh: band / (all || 1), ring: nb ? bmax / (band / nb || 1) : 0, chop, endTail, startJump,
      secs: last / SR, ...loudness(ch), frames,
    };
  }

  // calibrate trims so each sound lands on its target loudness
  const trim = { ...TRIM };
  if (calibrate) {
    for (let pass = 0; pass < 3; pass++) for (const s of list) {
      if (s.target == null) continue;
      const m = loudness(await render(s.secs, trim, (a) => s.fire(a))).m;
      if (m < -90) { console.log('SILENT', s.name); continue; }
      trim[s.key] = Math.max(0.05, Math.min(30, (trim[s.key] ?? 1) * 10 ** ((s.target - m) / 20 * 0.9)));
    }
  }

  const rows = [];
  const draw = [];
  const record = (name, ch, target) => { const r = analyse(ch); draw.push({ name, frames: r.frames }); delete r.frames; rows.push({ name, target, ...r }); };
  for (const s of list) record(s.name, await render(s.secs, trim, (a) => s.fire(a)), s.target);

  const score = (mood) => (a, at) => {
    a.setMood(mood);
    for (let t = 0.05; t < 40; t += 0.05) { at(t); a.update(0.05); }
  };
  for (const m of [0, 0.5, 1]) record(`music_${m}`, await render(40, trim, score(m)), null);
  record('music_title', await render(40, trim, (a, at) => { for (let t = 0.05; t < 40; t += 0.05) { at(t); a.update(0.05); } }), null);

  for (const biome of ['dunes', 'boneflats', 'redmarsh', 'fungal', 'caldera']) {
    record('amb_' + biome, await render(20, trim, (a, at) => {
      const world = { biome, over: false, teams: [{ heartId: 1 }], buildings: new Map() };
      a.setMood(0);
      for (let t = 0.05; t < 20; t += 0.05) { at(t); a.ambience(world, { x: 0, y: 0, dist: 14 }); a.update(0.05); }
    }, 0), null);
  }
  record('heartbeat', await render(10, trim, (a, at) => {
    const world = { biome: 'dunes', over: false, teams: [{ heartId: 1 }], buildings: new Map([[1, { cx: 0, cy: 0 }]]) };
    a.setMood(0);
    for (let t = 0.05; t < 10; t += 0.05) { at(t); a.ambience(world, { x: 0, y: 0, dist: 14 }); a.update(0.05); }
  }, 0), null);

  // a 60-voice battle: music at full mood plus a storm of events for 20 s
  record('battle_60', await render(20, trim, (a, at) => {
    a.setMood(1);
    const kinds = [ev('hit'), ev('hit', { big: true }), ev('shoot', { kind: 'quill' }), ev('shoot', { kind: 'sting' }), ev('shoot', { kind: 'bile' }), ev('arc'),
      ev('death', { kind: 'gnawer' }), ev('death', { kind: 'behemoth' }), ev('attack', { kind: 'ravager' }), ev('explode', { kind: 'bile' }), ev('destroyed', { size: 3 }),
      ev('explode', { kind: 'volatile' }), ev('hatch', { kind: 'gnawer' }), ev('power', { id: 'quake' }), ev('alert')];
    for (let t = 0.05; t < 19; t += 0.05) {
      at(t); a.update(0.05);
      for (let i = 0; i < 8; i++) a.handle({ ...kinds[Math.random() * kinds.length | 0], x: Math.random() * 6 - 3, y: Math.random() * 6 - 3 }, L);
      if (Math.abs(t - 6) < 0.025) { a.handle(ev('boss', { phase: 'roar' }), L); a.handle(ev('destroyed', { kind: 'heart', size: 4 }), L); }
    }
  }), null);

  // spectrograms: log frequency 40 Hz - 16 kHz, -90..0 dB
  const cols = 6, cw = 300, ch = 150, cv = document.createElement('canvas');
  cv.width = cols * cw; cv.height = Math.ceil(draw.length / cols) * ch;
  const g = cv.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
  draw.forEach((d, n) => {
    const img = g.createImageData(cw - 4, ch - 4);
    for (let px = 0; px < img.width; px++) {
      const f = d.frames[Math.floor(px / img.width * d.frames.length)];
      for (let py = 0; py < img.height; py++) {
        const freq = 40 * 400 ** (1 - py / img.height);
        const v = Math.max(0, Math.min(1, (20 * Math.log10(f[Math.min(N / 2 - 1, Math.round(freq * N / SR))] + 1e-9) + 90) / 80));
        img.data.set([255 * Math.min(1, v * 1.8), 255 * Math.max(0, v * 1.7 - 0.6), 255 * Math.max(0, v < 0.4 ? v * 1.4 : 1 - v * 1.6), 255], (py * img.width + px) * 4);
      }
    }
    const x = (n % cols) * cw, y = Math.floor(n / cols) * ch;
    g.putImageData(img, x + 2, y + 2);
    g.fillStyle = '#fff'; g.font = '12px sans-serif';
    g.fillText(`${d.name} ${rows[n].secs.toFixed(1)}s`, x + 6, y + 14);
    g.strokeStyle = '#444';
    for (const hzl of [2000, 5000]) { const py = y + 2 + (1 - Math.log(hzl / 40) / Math.log(400)) * (ch - 4); g.beginPath(); g.moveTo(x + 2, py); g.lineTo(x + 8, py); g.stroke(); }
  });
  return { rows, trim: Object.fromEntries(Object.entries(trim).map(([k, v]) => [k, Math.round(v * 100) / 100])), png: cv.toDataURL('image/png') };
}, calibrate);
await browser.close();

mkdirSync('shots', { recursive: true });
writeFileSync('shots/audio-spectrograms.png', Buffer.from(out.png.split(',')[1], 'base64'));
const f = (v, d = 1) => (v == null ? '-' : v.toFixed(d));
console.log('name                 tgt   maxM  integ  peak   rms   cent harsh ring   dc      clip jump chop end  dur');
for (const r of out.rows) {
  console.log(`${r.name.padEnd(20)} ${f(r.target, 0).padStart(4)} ${f(r.m).padStart(6)} ${f(r.i).padStart(6)} ${f(r.peak).padStart(5)} ${f(r.rms).padStart(5)} ${f(r.centroid, 0).padStart(6)} ${f(r.harsh, 2)} ${f(r.ring, 0).padStart(4)} ${f(r.dc, 4).padStart(7)} ${r.clip} ${f(r.jump, 2)} ${r.chop} ${f(r.endTail, 0)} ${f(r.secs)}`);
}
if (calibrate) console.log('TRIM', JSON.stringify(out.trim));
