// All UI art: inline SVG, engraved-plate manner (ink hairlines, hatching, flat organic colour).
import { RES_INFO } from './cfg.js';
const svg = (body, vb = '0 0 24 24', cls = '') =>
  `<svg class="${cls}" viewBox="${vb}" aria-hidden="true" focusable="false">${body}</svg>`;

const INK = '#140d0a';
const RES_SHAPES = {
  // muscle knot
  biomass: (c) => `<path d="M5 8c2-4 8-5 11-3s5 6 3 10-6 6-10 5-6-8-4-12z" fill="${c}"/><path d="M8 9c3 2 7 1 9 4M7 13c3 1 6 3 9 3M10 6.500c2 1 4 1 6 1" stroke="${INK}" stroke-width="1" fill="none"/>`,
  // crystal cluster
  calcite: (c) => `<path d="M4 20l1-9 3-2 3 4v7zM10 20V7l3-4 3 4v13zM15 20v-8l3-2 2 4-1 6z" fill="${c}" stroke="${INK}" stroke-width="1"/>`,
  // drop
  ichor: (c) => `<path d="M12 3c3 5 7 8 7 12a7 7 0 0 1-14 0c0-4 4-7 7-12z" fill="${c}"/><path d="M8.500 15a3.500 3.500 0 0 0 3 3.500" stroke="#fff3d0" stroke-width="1.500" fill="none" stroke-linecap="round"/>`,
  // fumarole
  brimstone: (c) => `<path d="M3 20l5-8 3 2 2-3 3 3 5 6z" fill="${c}" stroke="${INK}" stroke-width="1"/><path d="M11 9c-2-2 2-3 0-6M15 9c-1-1 1-2 0-4" stroke="${c}" stroke-width="1.500" fill="none" stroke-linecap="round"/>`,
  // overlapping plates
  chitin: (c) => `<path d="M4 8c3-5 13-5 16 0l-2 3c-3-3-9-3-12 0zM5 13c3-3 11-3 14 0l-2 3c-3-2-7-2-10 0zM7 18c2-2 8-2 10 0l-5 4z" fill="${c}" stroke="#d9c6e4" stroke-width=".8"/>`,
  // flask of bile
  acid: (c) => `<path d="M9 3h6v2h-1v5c3 1 5 4 5 6 0 4-3 6-7 6s-7-2-7-6c0-2 2-5 5-6V5H9z" fill="none" stroke="#efe6d2" stroke-width="1.200"/><path d="M6.500 15c3-2 7 2 11 0 0 4-2 6-5.500 6s-5.500-2-5.500-6z" fill="${c}"/>`,
  // nerve body
  neurogel: (c) => `<path d="M12 12L4 5M12 12l8-6M12 12l-7 8M12 12l8 7M12 12V2" stroke="${c}" stroke-width="1.500" stroke-linecap="round" fill="none"/><circle cx="12" cy="12" r="5" fill="${c}"/><circle cx="11" cy="11" r="1.800" fill="${INK}"/>`,
  // double helix
  strand: (c) => `<path d="M7 2c0 6 10 6 10 11s-10 4-10 9M17 2c0 6-10 6-10 11s10 4 10 9" stroke="${c}" stroke-width="2" fill="none"/><path d="M9 5h6M9 10h6M9 16h6M9 20h6" stroke="${c}" stroke-width="1"/>`,
};
export const resIcon = (id) => svg((RES_SHAPES[id] || RES_SHAPES.biomass)(RES_INFO[id]?.color || '#ccc'), '0 0 24 24', 'ri');

const L = (d, extra = '') => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const GLYPHS = {
  psyche: L('M12 4c-5 0-8 3-8 7 0 3 2 4 4 5v4h6v-3h3v-4l3-1-3-4c-1-3-2-4-5-4zM9 9c2-1 4 1 3 3s1 3 3 2'),
  pause: L('M9 5v14M15 5v14'),
  play: L('M8 5l10 7-10 7z'),
  fast: L('M4 6l8 6-8 6zM13 6l8 6-8 6z'),
  menu: L('M4 6h16M4 12h16M4 18h16'),
  // node types on the planet atlas
  battle: L('M5 5l14 14M19 5L5 19M3 8l5-5M16 3l5 5'),
  elite: L('M12 3l3 6 6 1-4 4 1 7-6-3-6 3 1-7-4-4 6-1z'),
  boss: L('M4 9l4 3 4-8 4 8 4-3-2 11H6zM9 16h.01M15 16h.01'),
  event: L('M2 12c4-7 16-7 20 0-4 7-16 7-20 0zM12 9a3 3 0 1 0 .01 0'),
  feast: L('M5 4c0 9 3 12 7 12s7-3 7-12M9 4c0 6 1 8 3 8s3-2 3-8M12 16v5M8 21h8'),
  market: L('M3 9l2-5h14l2 5M4 9v11h16V9M3 9c0 3 4 3 4.500 0 .5 3 4 3 4.500 0 .5 3 4 3 4.500 0 .5 3 4.500 3 4.500 0M9 20v-6h6v6'),
  bed: L('M4 4h16v16H4zM12 4v16M4 12h16'),
  echoes: L('M4 9v6M8 6v12M12 3v18M16 6v12M20 9v6'),
  tangle: L('M3 8c4-5 7 9 11 4s5-5 7-2M3 16c4 5 6-8 10-5s4 6 8 3M6 6.500v4M18 9v6'),
  splice: L('M7 3c0 5 5 5 5 9M17 3c0 5-5 5-5 9M7 21c0-3 2-4 3-5M17 21c0-3-2-4-3-5M8.500 6h7M3 12h5M16 12h5'),
  vault: L('M12 3l8 5v8l-8 5-8-5V8zM12 8a4 4 0 1 0 .01 0M12 3v5M4 16l4.500-2.500M20 16l-4.500-2.500'),
  vow: L('M3 12c4-6 14-6 18 0-4 6-14 6-18 0zM12 9.500a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5zM12 2v3M12 19v3'),
  rest: L('M19 14.500A8 8 0 1 1 10 4.500a6.500 6.500 0 0 0 9 10zM15 4h4l-4 4h4'),
  nest: L('M3 15c2 5 16 5 18 0M5 14c0-4 3-4 3 0M10 13c0-5 4-5 4 0M16 14c0-4 3-4 3 0'),
  start: L('M12 3a9 9 0 1 0 .01 0M12 8a4 4 0 1 0 .01 0'),
  // veins
  cat_Feed: L('M4 6c3 6 13 6 16 0M6 9l1 4 2-3 2 5 2-5 2 4 2-5M7 19h10'),
  cat_Refine: L('M9 3h6M10 3v5c-3 2-5 4-5 8 0 3 3 5 7 5s7-2 7-5c0-4-2-6-5-8V3M7 15c3-1 7 2 10 0'),
  cat_Hatch: L('M12 3c5 3 7 8 6 13-1 3-3 5-6 5s-5-2-6-5c-1-5 1-10 6-13zM12 7l-2 5 3 2-2 4'),
  cat_Defend: L('M12 3v18M12 9L6 4M12 13L4 9M12 9l6-5M12 13l8-4M8 21h8'),
  cat_Spread: L('M12 12c2 0 3 2 1 3s-5 0-5-3 3-5 6-4 5 4 3 8-8 5-11 2M19 6l2-3M4 6L3 4'),
  cat_Veins: L('M3 6c5 0 4 6 9 6s4 6 9 6M12 12c3 0 4-4 8-5'),
};
export const glyph = (id) => svg(GLYPHS[id] || GLYPHS.event, '0 0 24 24', 'gl');

// ---- engraved specimen ornaments per boon family ----
const hatch = (id, angle) => `<pattern id="${id}" width="3.2" height="3.2" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle})"><line x1="0" y1="0" x2="0" y2="3.2" stroke="#3a2418" stroke-width=".8"/></pattern>`;
const S = 'stroke="#2c1a10" stroke-width="1.3" fill="none" stroke-linecap="round"';
function frame(inner, label) {
  const ticks = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2, r = i % 4 ? 55 : 52;
    return `M${(70 + Math.cos(a) * 58).toFixed(1)} ${(60 + Math.sin(a) * 58).toFixed(1)}L${(70 + Math.cos(a) * r).toFixed(1)} ${(60 + Math.sin(a) * r).toFixed(1)}`;
  }).join('');
  return `<circle cx="70" cy="60" r="58" ${S} stroke-width=".8"/><path d="${ticks}" ${S} stroke-width=".6"/>${inner}${label}`;
}
const ORN = {
  swarm(n) {
    let s = '';
    const at = [[70, 58, 1.25, 0], [38, 42, .6, -35], [103, 40, .6, 30], [42, 86, .5, -120], [100, 85, .55, 125]];
    for (const [x, y, k, r] of at) {
      s += `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})"><path d="M0-22C9-20 11-9 7-3 14 3 13 20 0 27-13 20-14 3-7-3-11-9-9-20 0-22z" fill="url(#h${n})" ${S}/>
      <path d="M-7-3h14M0 0v24M-9 8h18M-8 16h16M-5-21C-8-30-15-31-18-28M5-21C8-30 15-31 18-28M-9-6l-13-9-4 6M9-6l13-9 4 6M-11 5l-15 1-3 9M11 5l15 1 3 9M-9 16l-10 10 1 8M9 16l10 10-1 8" ${S}/></g>`;
    }
    return s;
  },
  carapace(n) {
    let s = '';
    for (let i = 0; i < 6; i++) {
      const y = 20 + i * 13, w = 40 - Math.abs(i - 2) * 6;
      s += `<path d="M${70 - w} ${y + 9}C${70 - w * .7} ${y - 8} ${70 + w * .7} ${y - 8} ${70 + w} ${y + 9}C${70 + w * .5} ${y + 2} ${70 - w * .5} ${y + 2} ${70 - w} ${y + 9}z" fill="${i % 2 ? 'none' : `url(#h${n})`}" ${S}/>`;
      s += `<path d="M${70 - w} ${y + 9}l-9 ${5 + i}M${70 + w} ${y + 9}l9 ${5 + i}" ${S}/>`;
    }
    return s + `<path d="M70 14v92" ${S} stroke-dasharray="2 3"/>`;
  },
  venom(n) {
    return `<path d="M46 24C86 14 108 44 96 74 90 90 76 100 60 104 78 86 84 72 82 56 80 40 68 30 46 24z" fill="url(#h${n})" ${S}/>
    <path d="M46 24C78 30 90 56 76 84" ${S}/><path d="M46 24c-14 0-20 10-18 20 8 6 22 2 26-8M30 42c-10 6-12 16-6 24" ${S}/>
    <path d="M58 106c-5 7-6 11-2 13s8-2 6-7zM40 80c-4 6-5 10-1 11s6-2 4-6zM108 90c-3 5-4 8-1 9s5-1 3-5z" fill="#2c1a10"/>`;
  },
  mind(n) {
    let s = `<path d="M70 26c-24-6-42 8-40 28 1 16 12 22 24 22 4 8 10 12 14 12l2 24 6-24c14 2 32-10 34-30 2-22-16-38-40-32z" fill="url(#h${n})" ${S}/>`;
    s += `<path d="M70 26c-4 12 6 16 0 28s4 18 0 34M44 44c10-6 18 4 12 10s2 14 10 10M96 42c-10-4-18 6-10 12s-2 14-12 12M40 62c6 4 12 0 14 6M100 62c-6 6-14 0-16 8" ${S}/>`;
    for (const [x, y] of [[20, 24], [120, 28], [18, 92], [122, 90], [70, 8]]) s += `<circle cx="${x}" cy="${y}" r="3" fill="#2c1a10"/><path d="M${x} ${y}Q${(x + 70) / 2 + 8} ${(y + 58) / 2 - 8} 70 58" ${S} stroke-width=".6" stroke-dasharray="1 3"/>`;
    return s;
  },
  bloom(n) {
    let s = '';
    for (let i = 0; i < 9; i++) s += `<path transform="rotate(${i * 40} 70 60)" d="M70 46C58 34 62 16 70 8c8 8 12 26 0 38z" fill="${i % 2 ? `url(#h${n})` : 'none'}" ${S}/>`;
    s += `<circle cx="70" cy="60" r="15" fill="url(#h${n})" ${S}/><circle cx="70" cy="60" r="6" fill="#2c1a10"/>`;
    for (let i = 0; i < 9; i++) { const a = (i * 40 + 20) * Math.PI / 180; s += `<path d="M${70 + Math.cos(a) * 18} ${60 + Math.sin(a) * 18}Q${70 + Math.cos(a + .3) * 34} ${60 + Math.sin(a + .3) * 34} ${70 + Math.cos(a) * 46} ${60 + Math.sin(a) * 46}" ${S}/><circle cx="${70 + Math.cos(a) * 46}" cy="${60 + Math.sin(a) * 46}" r="2.200" fill="#2c1a10"/>`; }
    return s;
  },
};
let ornN = 0;
export function ornament(family, id = '') {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const n = ++ornN;
  return svg(`<defs>${hatch('h' + n, family === 'venom' ? -40 : 45)}</defs>${frame(`<g transform="rotate(${(h % 7) * 9 - 27} 70 60) translate(70 60) scale(${h & 8 ? -1 : 1} 1) translate(-70 -60)">${(ORN[family] || ORN.bloom)(n)}</g>`, `<path d="${Array.from({ length: 3 + (h % 5) }, (_, i) => { const a = (h % 63) / 10 + (i * 6.283) / (3 + (h % 5)); return `M${(70 + Math.cos(a) * 61).toFixed(1)} ${(60 + Math.sin(a) * 61).toFixed(1)}l.1.1`; }).join('')}" stroke="#7a1d15" stroke-width="4" stroke-linecap="round"/>`)}`, '0 0 140 122', 'orn');
}
/** fallback portrait when game.portrait(kind) is null */
export function sigil(name, color = '#b5443a') {
  return svg(`<path d="M32 6c14 2 24 12 24 26S46 58 32 58 8 46 8 32 18 4 32 6z" fill="${color}" opacity=".28"/><path d="M32 6c14 2 24 12 24 26S46 58 32 58 8 46 8 32 18 4 32 6z" fill="none" stroke="${color}" stroke-width="2"/><text x="32" y="41" text-anchor="middle" font-family="Palatino Linotype,Georgia,serif" font-size="26" fill="#efe6d2">${(name || '?')[0]}</text>`, '0 0 64 64', 'sigil');
}
