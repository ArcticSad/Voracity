// Depths: harder planets for minds that have already eaten one. Each keeps everything above it.
export const DEPTHS = [
  { id: 1, name: 'Thick Blood', desc: 'Every rival begins with 1 more evolution.' },
  { id: 2, name: 'Lean Ground', desc: 'You begin each battle with 25% less biomass and calcite.' },
  { id: 3, name: 'Dear Letters', desc: 'Everything costs 15% more Codons.' },
  { id: 4, name: 'Crowned Land', desc: 'Entrenched regions are far more common.' },
  { id: 5, name: 'Sharp Air', desc: 'Every rival is fiercer.' },
  { id: 6, name: 'Old Growth', desc: 'Entrenched rivals carry 1 more trait.' },
  { id: 7, name: 'Thin Heart', desc: 'Your Heart has 20% less health.' },
  { id: 8, name: 'The Hunger Remembers', desc: 'The First Hunger has 2 more evolutions and 2 traits.' },
];
export const MAX_DEPTH = DEPTHS.length;

/** The rules a run at this depth plays by. */
export function depthEffects(depth = 0) {
  const at = (n) => depth >= n;
  return {
    rivalExtra: at(1) ? 1 : 0, start: at(2) ? 0.75 : 1, price: at(3) ? 1.15 : 1, elite: at(4) ? 0.55 : 0.3,
    difficulty: at(5) ? 0.1 : 0, affix: at(6) ? 1 : 0, heart: at(7) ? 0.8 : 1, boss: at(8),
    essence: Math.ceil(depth / 2),
  };
}
/** The deepest a record may start. */
export const deepest = (meta) => Math.min(MAX_DEPTH, Math.max(meta.depth ?? 0, meta.wins > 0 ? 1 : 0));
