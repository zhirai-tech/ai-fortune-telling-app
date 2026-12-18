import { describe, expect, it } from 'vitest';
import type { LineValue } from '../../modules/iching/engine/types.js';
import {
  expectedBinaryFromValues,
  expectedRelatingBinary,
  inputForValues,
} from '../helpers/faces.js';
import { engine, index } from '../helpers/engine.js';

function verify(values: LineValue[]) {
  const result = engine.cast(inputForValues(values));
  const expectedPrimary = expectedBinaryFromValues(values);
  const expectedRelating = expectedRelatingBinary(values);
  const expectedChanging = values
    .map((value, i) => (value === 6 || value === 9 ? i + 1 : null))
    .filter((position): position is 1 | 2 | 3 | 4 | 5 | 6 => position !== null);

  expect(result.values).toEqual(values);
  expect(result.primaryBinary).toBe(expectedPrimary);
  expect(result.primaryHexagramId).toBe(index.byBinary.get(expectedPrimary)?.id);
  expect(result.relatingBinary).toBe(expectedRelating);
  expect(result.relatingHexagramId).toBe(index.byBinary.get(expectedRelating)?.id);
  expect(result.changingLines).toEqual(expectedChanging);
  return result;
}

describe('fixed cast vectors', () => {
  it('six old yin: Kun → Qian', () => {
    const result = verify([6, 6, 6, 6, 6, 6]);
    expect(result.primaryHexagramId).toBe(2);
    expect(result.relatingHexagramId).toBe(1);
    expect(result.changingLines).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('six old yang: Qian → Kun', () => {
    const result = verify([9, 9, 9, 9, 9, 9]);
    expect(result.primaryHexagramId).toBe(1);
    expect(result.relatingHexagramId).toBe(2);
    expect(result.changingLines).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('six young yang: Qian with no change', () => {
    const result = verify([7, 7, 7, 7, 7, 7]);
    expect(result.primaryHexagramId).toBe(1);
    expect(result.relatingHexagramId).toBe(1);
    expect(result.changingLines).toEqual([]);
  });

  it('six young yin: Kun with no change', () => {
    const result = verify([8, 8, 8, 8, 8, 8]);
    expect(result.primaryHexagramId).toBe(2);
    expect(result.relatingHexagramId).toBe(2);
    expect(result.changingLines).toEqual([]);
  });

  it('mixed yin/yang with multiple changing lines', () => {
    verify([6, 7, 8, 9, 6, 7]);
  });

  it('initial line changes', () => {
    const result = verify([6, 7, 7, 7, 7, 7]);
    expect(result.primaryBinary).toBe('111110');
    expect(result.relatingBinary).toBe('111111');
    expect(result.changingLines).toEqual([1]);
  });

  it('top line changes', () => {
    const result = verify([7, 7, 7, 7, 7, 9]);
    expect(result.primaryBinary).toBe('111111');
    expect(result.relatingBinary).toBe('011111');
    expect(result.changingLines).toEqual([6]);
  });

  it('middle line changes', () => {
    const result = verify([7, 7, 6, 7, 7, 7]);
    expect(result.primaryBinary).toBe('111011');
    expect(result.relatingBinary).toBe('111111');
    expect(result.changingLines).toEqual([3]);
  });
});
