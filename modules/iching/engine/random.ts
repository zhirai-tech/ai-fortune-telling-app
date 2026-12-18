import { randomBytes } from 'node:crypto';
import type { CastInput, CoinFace, CoinThrow, RandomSource } from './types.js';

/**
 * System random source. Each byte is mapped to back/front by a 50/50 split;
 * this does not use Math.random and does not share mutable state between casts.
 */
export function createSystemRandomSource(): RandomSource {
  let buffer = randomBytes(256);
  let offset = 0;

  return {
    nextFace(): CoinFace {
      if (offset >= buffer.length) {
        buffer = randomBytes(256);
        offset = 0;
      }
      const byte = buffer[offset];
      offset += 1;
      if (byte === undefined) {
        throw new Error('System random source exhausted unexpectedly');
      }
      return byte < 128 ? 'back' : 'front';
    },
  };
}

export function generateRandomCastInput(
  source: RandomSource = createSystemRandomSource(),
): CastInput {
  const throws: CoinThrow[] = [];
  for (let throwIndex = 0; throwIndex < 6; throwIndex += 1) {
    const faces: CoinFace[] = [];
    for (let faceIndex = 0; faceIndex < 3; faceIndex += 1) {
      faces.push(source.nextFace());
    }
    throws.push(Object.freeze(faces) as unknown as CoinThrow);
  }
  return Object.freeze(throws) as unknown as CastInput;
}
