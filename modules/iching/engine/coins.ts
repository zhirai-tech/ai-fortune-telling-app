import type { CoinFace, CoinThrow, LineValue, YinYang } from './types.js';

/** Back = 2, front = 3. Three back = 6, three front = 9. */
export const COIN_FACE_VALUE: Readonly<Record<CoinFace, 2 | 3>> = Object.freeze({
  back: 2,
  front: 3,
});

export function isCoinFace(value: unknown): value is CoinFace {
  return value === 'back' || value === 'front';
}

export function facesToLineValue(faces: CoinThrow): LineValue {
  const sum = faces.reduce((total, face) => total + COIN_FACE_VALUE[face], 0);
  if (sum === 6 || sum === 7 || sum === 8 || sum === 9) return sum;
  throw new Error(`Invalid coin face sum: ${sum}`);
}

export function yinYangFromLineValue(value: LineValue): YinYang {
  return value === 6 || value === 8 ? 'yin' : 'yang';
}

export function isChangingLine(value: LineValue): boolean {
  return value === 6 || value === 9;
}
