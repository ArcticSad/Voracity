// Field-map: terrain, ore, creep, fog, bodies, camera frame. Turned to match the camera's heading.
import { perceives } from '../sim/signatures.js';
import { OMEN_BY_ID } from '../config/omens.js';
import { el } from './dom.js';
import { STRAINS, BIOMES, RES, RES_INFO } from './cfg.js';

const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const NEUTRAL = '#d9b56a';
export const teamColor = (world, t) => (t === 2 ? NEUTRAL : STRAINS[world.teams[t]?.strain?.id || world.teams[t]?.strain]?.color || (t ? '#7c9a2e' : '#c23b2e'));

export function createMinimap(game) {
  const canvas = el('canvas', { class: 'mm-canvas', 'aria-label': 'Battlefield map: click to look, right-click to order' });
  const node = el('div', 'minimap panel', canvas);
  const layer = document.createElement('canvas');
  let base = null, img = null, world = null, pings = [], last = 0;
  let rot = 0, scale = 1, size = 220;

  function init() {
    world = game.world;
    const { W, H, map } = world;
    layer.width = W; layer.height = H;
    const biome = typeof world.biome === 'string' ? BIOMES[world.biome] : world.biome;
    const g = (biome?.ground || ['#7a5638', '#946a44', '#553a26']).map(rgb), rock = rgb(biome?.rock || '#4a3a30');
    base = new Uint8ClampedArray(W * H * 3);
    for (let i = 0; i < W * H; i++) {
      const h = map.height?.[i] || 0;
      const e = i >= W ? h - (map.height?.[i - W] || 0) : 0;
      let c = map.tile[i] === 1 ? rock : map.tile[i] === 2 ? [38, 22, 20] : g[h > 0.55 ? 1 : h < 0.2 ? 2 : 0];
      const k = 0.8 + Math.max(-0.25, Math.min(0.3, e * 1.5));
      base.set([c[0] * k, c[1] * k, c[2] * k], i * 3);
    }
    img = layer.getContext('2d').createImageData(W, H);
    pings = [];
  }

  function paintTiles() {
    const { W, H, map, creep } = world;
    const vis = world.vis?.[game.local || 0];
    const cc = [rgb(teamColor(world, 0)), rgb(teamColor(world, 1))];
    const ore = RES.slice(0, 4).map((r) => rgb(RES_INFO[r].color));
    const d = img.data;
    for (let i = 0; i < W * H; i++) {
      let r = base[i * 3], g = base[i * 3 + 1], b = base[i * 3 + 2];
      const v = vis ? vis[i] : 2;
      const c = creep?.[i];
      if (c && (c === 1 || v === 2)) { const t = cc[c - 1]; r = r * 0.35 + t[0] * 0.45; g = g * 0.35 + t[1] * 0.45; b = b * 0.35 + t[2] * 0.45; }
      const o = map.ore[i];
      if (o && v > 0) { const t = ore[o - 1]; r = t[0]; g = t[1]; b = t[2]; }
      const f = v === 2 ? 1 : v === 1 ? 0.62 : 0.3;
      const j = i * 4;
      d[j] = r * f; d[j + 1] = g * f; d[j + 2] = b * f; d[j + 3] = 255;
    }
    layer.getContext('2d').putImageData(img, 0, 0);
  }

  function cameraFrame() {
    const rig = game.rig, dom = game.ctx?.renderer?.domElement;
    if (!rig?.screenToGround) return null;
    const r = dom?.getBoundingClientRect?.() || { left: 0, top: 0, width: innerWidth, height: innerHeight };
    const pts = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => rig.screenToGround(r.left + u * r.width, r.top + v * r.height));
    return pts.every(Boolean) ? pts.map((p) => ({ x: p.x, y: p.z ?? p.y })) : null;
  }

  function update() {
    if (!game.world) return;
    if (world !== game.world) init();
    const now = performance.now();
    if (now - last < 180) return;
    last = now;
    const dpr = Math.min(2, devicePixelRatio || 1);
    size = canvas.clientWidth || 220;
    const px = Math.round(size * dpr);
    if (canvas.width !== px) canvas.width = canvas.height = px;
    paintTiles();
    const frame = cameraFrame();
    if (frame) {
      // screen-up = map-up
      const ux = (frame[0].x + frame[1].x - frame[2].x - frame[3].x), uy = (frame[0].y + frame[1].y - frame[2].y - frame[3].y);
      if (ux || uy) rot = -Math.PI / 2 - Math.atan2(uy, ux);
    }
    const { W, H } = world;
    scale = size / (W * (Math.abs(Math.cos(rot)) + Math.abs(Math.sin(rot))));
    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#0e0907'; g.fillRect(0, 0, size, size);
    g.translate(size / 2, size / 2); g.rotate(rot); g.scale(scale, scale); g.translate(-W / 2, -H / 2);
    g.imageSmoothingEnabled = false;
    g.drawImage(layer, 0, 0);
    const me = game.local || 0, vis = world.vis?.[me];
    const seen = (x, y, min) => !vis || vis[Math.floor(y) * W + Math.floor(x)] >= min;
    for (const b of world.buildings.values()) {
      if (b.team !== me && !seen(b.cx, b.cy, 1)) continue;
      const s = Math.max(b.size, b.kind === 'vein' ? 0.7 : 1.6);
      g.fillStyle = teamColor(world, b.team);
      g.fillRect(b.cx - s / 2, b.cy - s / 2, s, s);
      if (b.kind === 'heart' || b.kind === 'lesser') { g.strokeStyle = '#f3e9d2'; g.lineWidth = 1 / scale * 1.5; g.strokeRect(b.cx - s / 2, b.cy - s / 2, s, s); }
    }
    for (const u of world.units.values()) {
      if (u.team !== me && (!seen(u.x, u.y, 2) || !perceives(me, u))) continue;
      const s = u.team === me ? 1.7 : 1.9;
      g.fillStyle = game.selection.has(u.id) ? '#fff' : u.team === me ? '#f3e9d2' : teamColor(world, u.team);
      g.fillRect(u.x - s / 2, u.y - s / 2, s, s);
    }
    if (frame) {
      g.strokeStyle = 'rgba(243,233,210,.9)'; g.lineWidth = 1.2 / scale;
      g.beginPath(); frame.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.stroke();
    }
    const om = world.omens?.active;
    if (om) {
      const s = 3.4 + (document.body.classList.contains('reduced') ? 0 : Math.sin(now / 260) * 0.6);
      g.fillStyle = OMEN_BY_ID[om.id].color; g.strokeStyle = '#140608'; g.lineWidth = 1.5 / scale;
      g.beginPath(); g.moveTo(om.x, om.y - s); g.lineTo(om.x + s, om.y); g.lineTo(om.x, om.y + s); g.lineTo(om.x - s, om.y); g.closePath(); g.fill(); g.stroke();
    }
    // a champion is felt from anywhere
    const lord = world.champion?.phase === 'here' ? world.champion.unit : null;
    if (lord && !lord.dead) { g.fillStyle = '#ff4a3a'; g.strokeStyle = '#ffe7a3'; g.lineWidth = 1.5 / scale; g.beginPath(); g.arc(lord.x, lord.y, 2.8, 0, 7); g.fill(); g.stroke(); }
    // the seals of the Many-Hearted are felt from anywhere
    if (world.boss?.sealed) for (const b of world.lists.lesser) {
      const k = document.body.classList.contains('reduced') ? 0.5 : (now / 1400 + b.id * 0.31) % 1;
      g.fillStyle = '#ff6fa5'; g.beginPath(); g.arc(b.cx, b.cy, 2.2, 0, 7); g.fill();
      g.strokeStyle = `rgba(255,111,165,${1 - k})`; g.lineWidth = 1.5 / scale; g.beginPath(); g.arc(b.cx, b.cy, 2.2 + k * 6, 0, 7); g.stroke();
    }
    pings = pings.filter((p) => now - p.t < 4000);
    const still = document.body.classList.contains('reduced');
    for (const p of pings) {
      const k = still ? 0.4 : ((now - p.t) % 1000) / 1000;
      g.strokeStyle = `rgba(255,196,90,${1 - k * 0.7})`; g.lineWidth = 2 / scale;
      g.beginPath(); g.arc(p.x, p.y, 2 + k * 8, 0, 7); g.stroke();
    }
  }

  function toMap(e) {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width * size - size / 2, y = (e.clientY - r.top) / r.height * size - size / 2;
    const c = Math.cos(-rot), s = Math.sin(-rot);
    const clamp = (v, m) => Math.max(0.5, Math.min(m - 0.5, v));
    return { x: clamp((x * c - y * s) / scale + world.W / 2, world.W), y: clamp((x * s + y * c) / scale + world.H / 2, world.H) };
  }
  let dragging = false;
  canvas.addEventListener('pointerdown', (e) => {
    if (!world) return;
    const p = toMap(e);
    if (e.button === 2) game.controls?.orderAt(p.x, p.y, e.shiftKey);
    else if (e.button === 0) {
      if (game.controls?.targeting) game.controls.targetAt(p.x, p.y, e.shiftKey);
      else { dragging = true; canvas.setPointerCapture(e.pointerId); game.rig?.focus(p.x, p.y); }
    }
  });
  canvas.addEventListener('pointermove', (e) => { if (dragging) { const p = toMap(e); game.rig?.focus(p.x, p.y); } });
  canvas.addEventListener('pointerup', () => { dragging = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return { node, update, ping(x, y) { pings.push({ x, y, t: performance.now() }); if (pings.length > 8) pings.shift(); } };
}
