import { describe, expect, it } from 'vitest';
import { binaryToTrigrams } from '../../modules/iching/engine/hexagram-index.js';
import { inputForValues, valuesForBinary } from '../helpers/faces.js';
import { dataset, engine, index } from '../helpers/engine.js';

function binaryFromNumber(value: number): string {
  return value.toString(2).padStart(6, '0');
}

describe('64-hexagram mapping', () => {
  it('maps every static six-line combination to the dataset ID', () => {
    for (let n = 0; n < 64; n += 1) {
      const binary = binaryFromNumber(n);
      const result = engine.cast(inputForValues(valuesForBinary(binary, false)));
      expect(result.primaryBinary).toBe(binary);
      expect(result.primaryHexagramId).toBe(index.byBinary.get(binary)?.id);
      expect(result.relatingBinary).toBe(binary);
      expect(result.relatingHexagramId).toBe(result.primaryHexagramId);
      expect(result.changingLines).toEqual([]);
      const { upper, lower } = binaryToTrigrams(binary);
      expect(Object.prototype.hasOwnProperty.call(dataset.trigrams, upper)).toBe(true);
      expect(Object.prototype.hasOwnProperty.call(dataset.trigrams, lower)).toBe(true);
    }
  });

  it('maps every fully-changing six-line combination and its complement', () => {
    for (let n = 0; n < 64; n += 1) {
      const binary = binaryFromNumber(n);
      const complement = binary
        .split('')
        .map((bit) => (bit === '1' ? '0' : '1'))
        .join('');
      const result = engine.cast(inputForValues(valuesForBinary(binary, true)));
      expect(result.primaryBinary).toBe(binary);
      expect(result.primaryHexagramId).toBe(index.byBinary.get(binary)?.id);
      expect(result.relatingBinary).toBe(complement);
      expect(result.relatingHexagramId).toBe(index.byBinary.get(complement)?.id);
      expect(result.changingLines).toEqual([1, 2, 3, 4, 5, 6]);
    }
  });

  it('round-trips every ID and binary in the index', () => {
    expect(index.byBinary.size).toBe(64);
    expect(index.byId.size).toBe(64);
    for (const [binary, entry] of index.byBinary) {
      expect(index.byId.get(entry.id)?.binary).toBe(binary);
    }
  });
});
