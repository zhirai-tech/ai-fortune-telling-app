import { describe, expect, it } from 'vitest';
import { generateRandomCastInput } from '../../modules/iching/engine/random.js';
import { inputForValues } from '../helpers/faces.js';
import { createSeededRandomSource } from '../helpers/seeded-random.js';
import { engine, index } from '../helpers/engine.js';

function flipAt(binary: string, positions: readonly number[]): string {
  const chars = binary.split('');
  for (const position of positions) {
    const index = 6 - position;
    const bit = chars[index];
    if (bit === '1') chars[index] = '0';
    else if (bit === '0') chars[index] = '1';
  }
  return chars.join('');
}

describe('cast properties', () => {
  it('is deterministic, frozen and preserves line order', () => {
    const input = inputForValues([6, 7, 8, 9, 6, 7]);
    const first = engine.cast(input);
    const second = engine.cast(input);
    expect(first).toEqual(second);
    expect(Object.isFrozen(first)).toBe(true);
    expect(Object.isFrozen(first.lines)).toBe(true);
    expect(Object.isFrozen(first.values)).toBe(true);
    expect(Object.isFrozen(first.changingLines)).toBe(true);
    for (const line of first.lines) expect(Object.isFrozen(line)).toBe(true);
    expect(first.lines.map((line) => line.position)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('flips only 6/9, keeps 7/8, and can recover the primary binary', () => {
    const source = createSeededRandomSource(20261025);
    for (let i = 0; i < 500; i += 1) {
      const input = generateRandomCastInput(source);
      const result = engine.cast(input);
      expect(result.relatingBinary).toBe(flipAt(result.primaryBinary, result.changingLines));
      expect(flipAt(result.relatingBinary, result.changingLines)).toBe(result.primaryBinary);
      for (const line of result.lines) {
        if (line.value === 7 || line.value === 8) expect(line.changing).toBe(false);
        if (line.value === 6 || line.value === 9) expect(line.changing).toBe(true);
      }
      expect(index.byBinary.get(result.primaryBinary)?.id).toBe(result.primaryHexagramId);
      expect(index.byBinary.get(result.relatingBinary)?.id).toBe(result.relatingHexagramId);
      expect(result.normalizedInput).toBe(input.map((faces) => faces.join('/')).join('|'));
    }
  });

  it('never returns a partial result for invalid input', () => {
    const invalid = inputForValues([7, 7, 7, 7, 7, 7]).slice(0, 5);
    expect(() => engine.cast(invalid)).toThrow();
  });
});
