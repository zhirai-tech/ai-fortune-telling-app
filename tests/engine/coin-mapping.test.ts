import { describe, expect, it } from 'vitest';
import { facesToLineValue } from '../../modules/iching/engine/coins.js';
import type { CoinThrow, LineValue } from '../../modules/iching/engine/types.js';
import { inputForValues } from '../helpers/faces.js';
import { engine } from '../helpers/engine.js';

const combinations: Array<{ faces: CoinThrow; value: LineValue }> = [
  { faces: ['back', 'back', 'back'], value: 6 },
  { faces: ['back', 'back', 'front'], value: 7 },
  { faces: ['back', 'front', 'back'], value: 7 },
  { faces: ['back', 'front', 'front'], value: 8 },
  { faces: ['front', 'back', 'back'], value: 7 },
  { faces: ['front', 'back', 'front'], value: 8 },
  { faces: ['front', 'front', 'back'], value: 8 },
  { faces: ['front', 'front', 'front'], value: 9 },
];

describe('three-coin mapping', () => {
  it('exhausts all eight combinations', () => {
    expect(combinations).toHaveLength(8);
    for (const item of combinations) {
      expect(facesToLineValue(item.faces)).toBe(item.value);
    }
  });

  it('matches the theoretical combination counts (1/3/3/1)', () => {
    const counts = new Map<LineValue, number>();
    for (const item of combinations) {
      counts.set(item.value, (counts.get(item.value) ?? 0) + 1);
    }
    expect(counts.get(6)).toBe(1);
    expect(counts.get(7)).toBe(3);
    expect(counts.get(8)).toBe(3);
    expect(counts.get(9)).toBe(1);
  });

  it('is deterministic for the same coin combination', () => {
    const faces: CoinThrow = ['back', 'front', 'front'];
    expect(facesToLineValue(faces)).toBe(facesToLineValue(faces));
  });

  it('uses the same mapping through the engine', () => {
    const result = engine.cast(inputForValues([6, 7, 8, 9, 6, 7]));
    expect(result.values).toEqual([6, 7, 8, 9, 6, 7]);
    expect(result.lines.map((line) => line.value)).toEqual([6, 7, 8, 9, 6, 7]);
  });
});
