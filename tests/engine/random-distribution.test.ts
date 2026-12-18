import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateRandomCastInput } from '../../modules/iching/engine/random.js';
import type { LineValue } from '../../modules/iching/engine/types.js';
import { createSeededRandomSource } from '../helpers/seeded-random.js';
import { engine } from '../helpers/engine.js';

const EXPECTED: Record<LineValue, number> = { 6: 12.5, 7: 37.5, 8: 37.5, 9: 12.5 };

describe('random cast distribution', () => {
  it(
    'produces the expected line-value distribution over 200,000 casts with a fixed seed',
    { timeout: 60000 },
    () => {
      const casts = 200000;
      const source = createSeededRandomSource(20261025);
      const counts: Record<LineValue, number> = { 6: 0, 7: 0, 8: 0, 9: 0 };
      const positions: Array<Record<LineValue, number>> = Array.from({ length: 6 }, () => ({
        6: 0,
        7: 0,
        8: 0,
        9: 0,
      }));
      const unique = new Set<string>();
      let previous = '';

      for (let i = 0; i < casts; i += 1) {
        const input = generateRandomCastInput(source);
        const result = engine.cast(input);
        unique.add(result.normalizedInput);
        expect(result.normalizedInput).not.toBe(previous);
        previous = result.normalizedInput;
        result.values.forEach((value, position) => {
          counts[value] += 1;
          positions[position]![value] += 1;
        });
      }

      const total = casts * 6;
      for (const value of [6, 7, 8, 9] as const) {
        const percentage = (counts[value] / total) * 100;
        expect(Math.abs(percentage - EXPECTED[value])).toBeLessThanOrEqual(0.4);
      }

      for (const position of positions) {
        for (const value of [6, 7, 8, 9] as const) {
          const percentage = (position[value] / casts) * 100;
          expect(Math.abs(percentage - EXPECTED[value])).toBeLessThanOrEqual(0.5);
        }
      }

      expect(unique.size).toBeGreaterThan(100000);
    },
  );

  it('uses a crypto-backed production source, not Math.random', () => {
    const source = readFileSync('modules/iching/engine/random.ts', 'utf8');
    expect(source).not.toMatch(/Math\.random\s*\(/);
    expect(source).toContain('randomBytes');
  });

  it('generates legal 18-face casts from the production system source', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i += 1) {
      const input = generateRandomCastInput();
      expect(input).toHaveLength(6);
      for (const faces of input) {
        expect(faces).toHaveLength(3);
        for (const face of faces) expect(face === 'back' || face === 'front').toBe(true);
      }
      seen.add(JSON.stringify(input));
    }
    expect(seen.size).toBeGreaterThan(1);
  });
});
