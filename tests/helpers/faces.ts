import type { CastInput, CoinThrow, LineValue } from '../../modules/iching/engine/types.js';

export const FACES_BY_VALUE: Readonly<Record<LineValue, CoinThrow>> = {
  6: ['back', 'back', 'back'],
  7: ['back', 'back', 'front'],
  8: ['back', 'front', 'front'],
  9: ['front', 'front', 'front'],
};

export function facesForValue(value: LineValue): CoinThrow {
  return [...FACES_BY_VALUE[value]] as unknown as CoinThrow;
}

export function inputForValues(values: readonly LineValue[]): CastInput {
  if (values.length !== 6) throw new Error(`Expected six values, got ${values.length}`);
  return values.map((value) => facesForValue(value)) as unknown as CastInput;
}

/**
 * Build coin values from a top-to-bottom binary string. The six output values
 * are ordered bottom-to-top, matching the engine input order.
 */
export function valuesForBinary(binary: string, changing: boolean): LineValue[] {
  if (!/^[01]{6}$/.test(binary)) throw new Error(`Invalid binary: ${binary}`);
  const values: LineValue[] = [];
  for (let position = 1; position <= 6; position += 1) {
    const topIndex = 6 - position;
    const bit = binary[topIndex];
    if (bit === '1') values.push(changing ? 9 : 7);
    else values.push(changing ? 6 : 8);
  }
  return values;
}

export function expectedBinaryFromValues(values: readonly LineValue[]): string {
  return values
    .slice()
    .reverse()
    .map((value) => (value === 7 || value === 9 ? '1' : '0'))
    .join('');
}

export function expectedRelatingBinary(values: readonly LineValue[]): string {
  return values
    .slice()
    .reverse()
    .map((value) => {
      if (value === 6) return '1';
      if (value === 9) return '0';
      return value === 7 ? '1' : '0';
    })
    .join('');
}
