import { describe, expect, it } from 'vitest';
import { buildHexagramIndex } from '../../modules/iching/engine/hexagram-index.js';
import { CastInputError, HexagramDataError } from '../../modules/iching/engine/errors.js';
import { inputForValues } from '../helpers/faces.js';
import { dataset, engine } from '../helpers/engine.js';

function expectCastError(fn: () => unknown, code: string): void {
  try {
    fn();
    throw new Error(`Expected ${code}, but the call succeeded`);
  } catch (error) {
    expect(error).toBeInstanceOf(CastInputError);
    expect((error as CastInputError).code).toBe(code);
  }
}

describe('cast input errors', () => {
  it('rejects fewer or more than 18 coin faces', () => {
    expectCastError(() => engine.cast([]), 'INVALID_CAST_LENGTH');
    expectCastError(() => engine.cast([['back', 'back', 'back']]), 'INVALID_CAST_LENGTH');
    expectCastError(
      () => engine.cast(new Array(7).fill(['back', 'back', 'back'])),
      'INVALID_CAST_LENGTH',
    );
  });

  it('rejects a flat array instead of six grouped throws', () => {
    expectCastError(() => engine.cast(new Array(18).fill('back')), 'INVALID_THROW');
  });

  it('rejects a throw with missing or extra coins', () => {
    expectCastError(
      () =>
        engine.cast([
          ['back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
        ]),
      'INVALID_THROW',
    );
    expectCastError(
      () =>
        engine.cast([
          ['back', 'back', 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
        ]),
      'INVALID_THROW',
    );
  });

  it('rejects invalid coin faces and non-string values', () => {
    expectCastError(
      () =>
        engine.cast([
          ['heads', 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
        ]),
      'INVALID_COIN_FACE',
    );
    expectCastError(
      () =>
        engine.cast([
          [1, 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
        ]),
      'INVALID_COIN_FACE',
    );
    expectCastError(
      () =>
        engine.cast([
          [undefined, 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
        ]),
      'INVALID_COIN_FACE',
    );
  });

  it('rejects null, objects and strings', () => {
    expectCastError(() => engine.cast(null), 'INVALID_INPUT');
    expectCastError(() => engine.cast({}), 'INVALID_INPUT');
    expectCastError(() => engine.cast('back'), 'INVALID_INPUT');
  });

  it('rejects incomplete or duplicate hexagram datasets', () => {
    expect(() => buildHexagramIndex(dataset.hexagramsZh.slice(0, 63))).toThrow(HexagramDataError);
    const duplicateBinary = structuredClone(dataset.hexagramsZh);
    duplicateBinary[1]!.binary = duplicateBinary[0]!.binary;
    expect(() => buildHexagramIndex(duplicateBinary)).toThrow(HexagramDataError);
    const duplicateId = structuredClone(dataset.hexagramsZh);
    duplicateId[1]!.id = duplicateId[0]!.id;
    expect(() => buildHexagramIndex(duplicateId)).toThrow(HexagramDataError);
    const badBinary = structuredClone(dataset.hexagramsZh);
    badBinary[0]!.binary = '11111';
    expect(() => buildHexagramIndex(badBinary)).toThrow(HexagramDataError);
  });

  it('keeps derived changing-line positions within 1..6 for all 64 hexagrams', () => {
    for (let n = 0; n < 64; n += 1) {
      const binary = n.toString(2).padStart(6, '0');
      const values = binary
        .split('')
        .reverse()
        .map((bit) => (bit === '1' ? 9 : 6));
      const result = engine.cast(inputForValues(values as never));
      expect(result.changingLines.every((position) => position >= 1 && position <= 6)).toBe(true);
    }
  });
});
