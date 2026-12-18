import type { RandomSource } from '../../modules/iching/engine/types.js';

/**
 * Test-only PRNG (mulberry32). It is reproducible and is NOT a security
 * random source. Production code uses node:crypto.randomBytes.
 */
export function createSeededRandomSource(seed: number): RandomSource {
  let state = seed >>> 0;
  return {
    nextFace() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      const ratio = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      return ratio < 0.5 ? 'back' : 'front';
    },
  };
}
