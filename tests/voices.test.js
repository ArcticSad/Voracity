import { describe, it, expect } from 'vitest';
import { VOICES, lineOf } from '../src/config/voices.js';
import { RIVAL_STRAINS } from '../src/config/strains.js';

describe('rival voices', () => {
  it('every rival has something to say at every moment, and says it the same way for a seed', () => {
    const moments = Object.keys(VOICES.rot);
    expect(Object.keys(VOICES).sort()).toEqual([...RIVAL_STRAINS, 'hunger'].sort());
    for (const id of Object.keys(VOICES)) {
      expect(Object.keys(VOICES[id])).toEqual(moments);
      for (const m of moments) for (const seed of [0, 7, 2 ** 31 + 5]) { expect(lineOf(id, m, seed).length).toBeGreaterThan(5); expect(lineOf(id, m, seed)).toBe(lineOf(id, m, seed)); }
    }
    expect(lineOf('choir', 'dead', 1)).toBe('');
  });
});
