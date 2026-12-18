import { describe, expect, it } from 'vitest';
import { inputForValues } from '../helpers/faces.js';
import { engine } from '../helpers/engine.js';
import { loadLegacyEngine } from '../reference/legacy-engine.js';

const legacy = await loadLegacyEngine();
const vectors = [
  [6, 6, 6, 6, 6, 6],
  [9, 9, 9, 9, 9, 9],
  [7, 8, 7, 8, 7, 8],
  [6, 9, 6, 9, 6, 9],
  [9, 8, 7, 6, 9, 8],
  [6, 7, 8, 9, 6, 7],
] as const;

describe.skipIf(!legacy)('legacy engine oracle', () => {
  it('matches the legacy six-value vectors', () => {
    for (const values of vectors) {
      const expected = legacy!.computeHexagramsFromCoins([...values]);
      const actual = engine.cast(inputForValues([...values]));
      expect(actual.primaryBinary).toBe(expected.primaryBinary);
      expect(actual.relatingBinary).toBe(expected.relateBinary);
      expect(actual.changingLines).toEqual(expected.changingLines);
      expect(actual.lines.map((line) => (line.yinYang === 'yang' ? 1 : 0))).toEqual(
        expected.primaryLinesBottomToTop,
      );
      expect(actual.values).toEqual([...values]);
    }
  });

  it('matches the legacy six-value mapping for all 64 static and changing combinations', () => {
    for (let n = 0; n < 64; n += 1) {
      const binary = n.toString(2).padStart(6, '0');
      for (const changing of [false, true]) {
        const values = binary
          .split('')
          .reverse()
          .map((bit) => (bit === '1' ? (changing ? 9 : 7) : changing ? 6 : 8));
        const expected = legacy!.computeHexagramsFromCoins(values);
        const actual = engine.cast(inputForValues(values as never));
        expect(actual.primaryBinary).toBe(expected.primaryBinary);
        expect(actual.relatingBinary).toBe(expected.relateBinary);
        expect(actual.changingLines).toEqual(expected.changingLines);
      }
    }
  });
});
